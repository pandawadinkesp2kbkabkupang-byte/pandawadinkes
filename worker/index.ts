import { GoogleGenAI } from '@google/genai';

interface WorkerEnv {
  GEMINI_API_KEY?: string;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
}

interface EmployeeScanContext {
  nama?: string;
  nip?: string;
  golRuang?: string;
  pangkat?: string;
  jabatan?: string;
  tempatBertugas?: string;
  statusKepegawaian?: string;
  tmtKgbTerakhir?: string;
  tmtPangkatTerakhir?: string;
  gajiPokok?: number;
  tubelMulai?: string;
  tubelSelesai?: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);
const MAX_BASE64_CHARS = 22_000_000;

const VALIDATOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    jenisDokumen: {
      type: 'string',
      description:
        'Judul atau jenis dokumen resmi yang terbaca pada berkas, mis. SK Kenaikan Gaji Berkala, Surat Izin Belajar, Surat Cuti Tahunan.',
    },
    kategoriTerdeteksi: {
      type: 'string',
      enum: ['SK KGB', 'Izin/Tugas Belajar', 'Surat Cuti', 'SK Pangkat', 'STR/SIP', 'Lainnya'],
      description: 'Kategori dokumen kepegawaian yang paling sesuai.',
    },
    nomorSurat: {
      type: 'string',
      description: 'Nomor surat / SK resmi yang tertera, atau "-" jika tidak terlihat.',
    },
    tanggalSurat: {
      type: 'string',
      description: 'Tanggal penetapan surat format YYYY-MM-DD, atau "".',
    },
    tmtBerlaku: {
      type: 'string',
      description: 'Tanggal TMT berlaku / mulai berlaku format YYYY-MM-DD, atau "".',
    },
    periodeBerakhir: {
      type: 'string',
      description: 'Tanggal selesai / berlaku sampai format YYYY-MM-DD, atau "".',
    },
    namaTertera: {
      type: 'string',
      description: 'Nama pegawai yang tercantum pada dokumen.',
    },
    nipTertera: {
      type: 'string',
      description: 'NIP / NIPPPK yang tercantum pada dokumen.',
    },
    golonganTertera: {
      type: 'string',
      description: 'Golongan/ruang yang tercantum pada SK (mis. III/c atau IX), atau "".',
    },
    gajiLamaTertera: {
      type: 'number',
      description: 'Nominal gaji pokok lama (angka Rupiah tanpa titik) jika ada, atau 0.',
    },
    gajiBaruTertera: {
      type: 'number',
      description: 'Nominal gaji pokok baru (angka Rupiah tanpa titik) jika ada, atau 0.',
    },
    ringkasanValidator: {
      type: 'string',
      description:
        'Ringkasan padat 2-3 kalimat bahasa Indonesia formal untuk membantu validator memverifikasi berkas.',
    },
    statusKecocokan: {
      type: 'string',
      enum: ['Cocok', 'Perlu Verifikasi', 'Tidak Sesuai'],
      description: 'Status kecocokan identitas & data dokumen terhadap profil Master Pegawai PANDAWA.',
    },
    catatanKecocokan: {
      type: 'string',
      description: 'Penjelasan singkat hasil pencocokan nama, NIP, golongan, TMT, atau selisih data.',
    },
    poinValidasi: {
      type: 'array',
      items: { type: 'string' },
      description: 'Daftar 3-5 poin pemeriksaan penting bagi validator.',
    },
    saranPembaruan: {
      type: 'object',
      properties: {
        tmtKgbTerakhir: { type: 'string' },
        gajiPokok: { type: 'number' },
        tubelMulai: { type: 'string' },
        tubelSelesai: { type: 'string' },
        tmtPangkatTerakhir: { type: 'string' },
        golRuang: { type: 'string' },
        pangkat: { type: 'string' },
        strBerlakuSampai: { type: 'string' },
        keterangan: { type: 'string' },
      },
      required: [
        'tmtKgbTerakhir',
        'gajiPokok',
        'tubelMulai',
        'tubelSelesai',
        'tmtPangkatTerakhir',
        'golRuang',
        'pangkat',
        'strBerlakuSampai',
        'keterangan',
      ],
    },
  },
  required: [
    'jenisDokumen',
    'kategoriTerdeteksi',
    'nomorSurat',
    'tanggalSurat',
    'tmtBerlaku',
    'periodeBerakhir',
    'namaTertera',
    'nipTertera',
    'golonganTertera',
    'gajiLamaTertera',
    'gajiBaruTertera',
    'ringkasanValidator',
    'statusKecocokan',
    'catatanKecocokan',
    'poinValidasi',
    'saranPembaruan',
  ],
};

function stripDataUrlPrefix(raw: string): string {
  const idx = raw.indexOf('base64,');
  return idx >= 0 ? raw.slice(idx + 7).trim() : raw.trim();
}

function boundStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function handleScanDocument(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = (await request.json().catch(() => null)) as {
      fileBase64?: unknown;
      mimeType?: unknown;
      fileName?: unknown;
      kategoriHint?: unknown;
      employeeContext?: EmployeeScanContext;
    } | null;

    if (!body) {
      return jsonResponse({ error: 'Permintaan tidak valid.' }, 400);
    }

    const mimeType = boundStr(body.mimeType, 80).toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return jsonResponse(
        {
          error:
            'Format berkas tidak didukung untuk pemindaian otomatis. Gunakan foto (JPG/PNG/WEBP) atau dokumen PDF.',
        },
        400
      );
    }

    const rawBase64 =
      typeof body.fileBase64 === 'string' ? stripDataUrlPrefix(body.fileBase64) : '';
    if (!rawBase64 || rawBase64.length > MAX_BASE64_CHARS) {
      return jsonResponse(
        { error: 'Ukuran berkas terlalu besar atau kosong. Maksimal 15 MB per berkas.' },
        400
      );
    }

    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      return jsonResponse(
        {
          error:
            'Kunci API pemindai belum dikonfigurasi pada Cloudflare Worker Secret (GEMINI_API_KEY). Anda tetap dapat menyimpan lampiran dan menggunakan Input Manual SK.',
        },
        503
      );
    }

    const fileName = boundStr(body.fileName, 180) || 'dokumen-asn';
    const kategoriHint = boundStr(body.kategoriHint, 60) || 'Lainnya';
    const emp = body.employeeContext || {};

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const promptText = [
      `Nama berkas diunggah: ${fileName}`,
      `Kategori pilihan operator: ${kategoriHint}`,
      'Data Pegawai di Master PANDAWA saat ini (untuk dicocokkan):',
      `- Nama: ${boundStr(emp.nama, 160) || '-'}`,
      `- NIP/NIPPPK: ${boundStr(emp.nip, 40) || '-'}`,
      `- Pangkat/Golongan: ${boundStr(emp.pangkat, 80)} (${boundStr(emp.golRuang, 20)})`,
      `- Jabatan: ${boundStr(emp.jabatan, 140)}`,
      `- Unit Penempatan: ${boundStr(emp.tempatBertugas, 140)}`,
      `- TMT KGB Terakhir di DB: ${boundStr(emp.tmtKgbTerakhir, 20) || '-'}`,
      `- TMT Pangkat Terakhir di DB: ${boundStr(emp.tmtPangkatTerakhir, 20) || '-'}`,
      `- Gaji Pokok di DB: Rp ${Number(emp.gajiPokok) || 0}`,
      `- Tugas Belajar di DB: ${boundStr(emp.tubelMulai, 20) || '-'} s.d. ${boundStr(emp.tubelSelesai, 20) || '-'}`,
      '',
      'Instruksi: Baca seluruh isi dokumen/foto ini secara teliti (SK KGB, Surat Pemberitahuan Kenaikan Gaji, Surat Izin/Tugas Belajar, Surat Cuti, SK Pangkat, STR/SIP, atau surat dinas lainnya).',
      'Ekstrak NIP, Nama, Golongan/Ruang, Nomor SK, tanggal TMT berlaku, Gaji Pokok Lama, dan Gaji Pokok Baru (angka bulat Rupiah tanpa titik).',
      'Jika tanggal dalam bahasa Indonesia (mis. "1 Maret 2026"), konversikan ke YYYY-MM-DD. Jika tidak tercantum, isi "".',
    ].join('\n');

    const mediaBlock =
      mimeType === 'application/pdf'
        ? { type: 'document' as const, mime_type: 'application/pdf', data: rawBase64 }
        : { type: 'image' as const, mime_type: mimeType, data: rawBase64 };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Anda adalah mesin verifikator dokumen kepegawaian ASN/PPPK pada Dinas Kesehatan, Pengendalian Penduduk dan KB Kabupaten Kupang. Ekstrak data akurat dalam format JSON sesuai skema.',
      input: [mediaBlock, { type: 'text', text: promptText }],
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: VALIDATOR_RESPONSE_SCHEMA,
      },
      store: false,
    });

    const rawOutput = interaction.output_text?.trim();
    if (!rawOutput) {
      return jsonResponse(
        {
          error:
            'Mesin pemindai tidak mengembalikan hasil pembacaan. Pastikan gambar/PDF terbaca jelas atau gunakan Input Manual SK.',
        },
        502
      );
    }

    const parsed = JSON.parse(rawOutput) as Record<string, unknown>;
    return jsonResponse({
      ...parsed,
      scannedAt: new Date().toISOString(),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      return jsonResponse(
        {
          error:
            'Kunci API pemindai belum aktif atau tidak valid di Cloudflare Worker Secret (GEMINI_API_KEY).',
        },
        502
      );
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return jsonResponse(
        {
          error:
            'Batas permintaan pemindaian sesaat tercapai. Tunggu beberapa saat atau gunakan Input Manual SK.',
        },
        429
      );
    }
    return jsonResponse(
      {
        error:
          'Gagal memindai dokumen secara otomatis. Pastikan berkas jelas atau gunakan Input Manual SK.',
      },
      500
    );
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/sync" && env.DB) {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS pandawa_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)").run();
      if (request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT key, value, updated_at FROM pandawa_store").all();
        const data: Record<string, any> = {};
        for (const r of (results || []) as any[]) data[r.key] = { value: r.value, updated_at: r.updated_at };
        return Response.json({ ok: true, data });
      }
      if (request.method === "POST") {
        const body: any = await request.json();
        const items = body.items || {};
        const stmts: any[] = [];
        for (const [k, v] of Object.entries(items)) {
          stmts.push(env.DB.prepare("INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)").bind(k, String(v), Date.now()));
        }
        if (stmts.length) await env.DB.batch(stmts);
        return Response.json({ ok: true, saved: stmts.length });
      }
    }


    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'pandawa-dinkesp2kb', runtime: 'cloudflare-worker' });
    }

    if (url.pathname === '/api/scan-document' && request.method === 'POST') {
      return handleScanDocument(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
