import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);
const MAX_BASE64_CHARS = 22_000_000; // ~16 MB binary payload limit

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

const VALIDATOR_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    jenisDokumen: {
      type: 'string',
      description: 'Judul atau jenis dokumen resmi yang terbaca pada berkas, mis. SK Kenaikan Gaji Berkala, Surat Izin Belajar, Surat Cuti Tahunan.',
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
      description: 'Tanggal penetapan surat dalam format YYYY-MM-DD jika tersedia, atau string kosong "".',
    },
    tmtBerlaku: {
      type: 'string',
      description: 'Tanggal TMT berlaku / mulai berlaku (KGB/KP/Cuti/Tubel) format YYYY-MM-DD atau "".',
    },
    periodeBerakhir: {
      type: 'string',
      description: 'Tanggal selesai / berlaku sampai (Cuti/Tubel/STR) format YYYY-MM-DD atau "".',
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
      description: 'Golongan/ruang yang tercantum pada SK (mis. III/c atau IX), atau "" jika tidak terlihat.',
    },
    gajiLamaTertera: {
      type: 'number',
      description: 'Nominal gaji pokok lama (angka Rupiah tanpa titik) jika ada pada dokumen KGB, atau 0.',
    },
    gajiBaruTertera: {
      type: 'number',
      description: 'Nominal gaji pokok baru (angka Rupiah tanpa titik) jika ada pada dokumen KGB, atau 0.',
    },
    ringkasanValidator: {
      type: 'string',
      description: 'Ringkasan padat 2-3 kalimat bahasa Indonesia formal untuk membantu validator Super Admin Dinas Kesehatan memverifikasi berkas tanpa membaca tumpukan kertas.',
    },
    statusKecocokan: {
      type: 'string',
      enum: ['Cocok', 'Perlu Verifikasi', 'Tidak Sesuai'],
      description: 'Status kecocokan identitas & data dokumen terhadap profil Master Pegawai PANDAWA.',
    },
    catatanKecocokan: {
      type: 'string',
      description: 'Penjelasan singkat hasil pencocokan nama, NIP, tanggal TMT, atau selisih data dengan Master Data.',
    },
    poinValidasi: {
      type: 'array',
      items: { type: 'string' },
      description: 'Daftar 3-5 poin pemeriksaan penting bagi validator (mis. nomor SK, pejabat penandatangan, TMT, gaji baru, periode cuti/tubel).',
    },
    saranPembaruan: {
      type: 'object',
      properties: {
        tmtKgbTerakhir: { type: 'string', description: 'Format YYYY-MM-DD jika dokumen adalah SK KGB yang lebih baru, atau "".' },
        gajiPokok: { type: 'number', description: 'Gaji pokok baru dalam angka jika tertera pada SK KGB/Pangkat, atau 0.' },
        tubelMulai: { type: 'string', description: 'Tanggal mulai Tubel/Izin Belajar YYYY-MM-DD atau "".' },
        tubelSelesai: { type: 'string', description: 'Tanggal selesai Tubel/Izin Belajar YYYY-MM-DD atau "".' },
        tmtPangkatTerakhir: { type: 'string', description: 'TMT SK Pangkat YYYY-MM-DD atau "".' },
        golRuang: { type: 'string', description: 'Golongan ruang mis. III/c jika tertera pada SK Pangkat, atau "".' },
        pangkat: { type: 'string', description: 'Nama pangkat jika tertera pada SK Pangkat, atau "".' },
        strBerlakuSampai: { type: 'string', description: 'Tanggal berakhir STR/SIP YYYY-MM-DD atau "".' },
        keterangan: { type: 'string', description: 'Catatan ringkas referensi nomor surat untuk kolom Keterangan.' },
      },
      required: ['tmtKgbTerakhir', 'gajiPokok', 'tubelMulai', 'tubelSelesai', 'tmtPangkatTerakhir', 'golRuang', 'pangkat', 'strBerlakuSampai', 'keterangan'],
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pandawa-dinkesp2kb' });
  });

  app.post('/api/scan-document', async (req, res) => {
    try {
      const body = req.body as {
        fileBase64?: unknown;
        mimeType?: unknown;
        fileName?: unknown;
        kategoriHint?: unknown;
        employeeContext?: EmployeeScanContext;
      };

      const mimeType = boundStr(body?.mimeType, 80).toLowerCase();
      if (!ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Format berkas tidak didukung untuk pemindaian otomatis. Gunakan foto (JPG/PNG/WEBP) atau dokumen PDF.',
        });
        return;
      }

      const rawBase64 = typeof body?.fileBase64 === 'string' ? stripDataUrlPrefix(body.fileBase64) : '';
      if (!rawBase64 || rawBase64.length > MAX_BASE64_CHARS) {
        res.status(400).json({
          error: 'Ukuran berkas terlalu besar atau kosong. Maksimal 15 MB per berkas.',
        });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error: 'Layanan pemindai otomatis belum memiliki kunci API di Settings > Secrets (GEMINI_API_KEY). Berkas tetap dapat dilampirkan dan ditautkan ke Google Drive.',
        });
        return;
      }

      const fileName = boundStr(body?.fileName, 180) || 'dokumen-asn';
      const kategoriHint = boundStr(body?.kategoriHint, 60) || 'Lainnya';
      const emp = body?.employeeContext || {};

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
        'Ekstrak data penting untuk validator Super Admin Dinas Kesehatan Kabupaten Kupang. Bandingkan nama, NIP, tanggal efektif/TMT, periode berlaku, dan nominal gaji dengan Data Pegawai di DB di atas.',
        'Jika tanggal dalam bahasa Indonesia (mis. "1 Maret 2026"), konversikan ke YYYY-MM-DD. Jika tidak tercantum, isi "". Untuk nominal rupiah isi angka bulat (atau 0 jika tidak ada).',
      ].join('\n');

      const mediaBlock =
        mimeType === 'application/pdf'
          ? { type: 'document' as const, mime_type: 'application/pdf', data: rawBase64 }
          : { type: 'image' as const, mime_type: mimeType, data: rawBase64 };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Anda adalah mesin verifikator dokumen kepegawaian ASN/PPPK pada Dinas Kesehatan, Pengendalian Penduduk dan KB Kabupaten Kupang. Tugas Anda membaca dokumen fisik hasil pindai/foto (SK KGB, Izin/Tugas Belajar, Surat Cuti, SK Pangkat, STR) dan menyusun ringkasan validasi yang akurat, objektif, dan ringkas untuk validator agar verifikasi berjalan cepat tanpa memeriksa tumpukan kertas secara manual.',
        input: [
          mediaBlock,
          { type: 'text', text: promptText },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: VALIDATOR_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        res.status(502).json({
          error: 'Mesin pemindai tidak mengembalikan hasil pembacaan. Pastikan gambar/PDF terbaca jelas dan tidak buram.',
        });
        return;
      }

      const parsed = JSON.parse(rawOutput) as Record<string, unknown>;
      res.json({
        ...parsed,
        scannedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Document scan failed:', msg);
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        res.status(502).json({
          error: 'Kunci API pemindai belum aktif atau tidak valid di Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error: 'Batas permintaan pemindaian sesaat tercapai. Tunggu beberapa saat lalu pindai ulang.',
        });
        return;
      }
      res.status(500).json({
        error: 'Gagal memindai dokumen secara otomatis. Pastikan berkas jelas dan coba kembali.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use((req, res, next) => {
      const reqPath = (req.url || '').split('?')[0];
      const isStaticAsset =
        reqPath.startsWith('/node_modules/.vite/deps/') ||
        reqPath.startsWith('/assets/') ||
        /\.(png|jpe?g|webp|gif|svg|ico|woff2?|ttf|json)$/i.test(reqPath);
      if (!isStaticAsset) {
        delete req.headers['if-none-match'];
        delete req.headers['if-modified-since'];
        const origSetHeader = res.setHeader.bind(res);
        res.setHeader = ((name: string, value: number | string | readonly string[]) => {
          if (name.toLowerCase() === 'cache-control') {
            return origSetHeader(name, 'no-store, no-cache, must-revalidate');
          }
          return origSetHeader(name, value);
        }) as typeof res.setHeader;
        origSetHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        origSetHeader('Pragma', 'no-cache');
        origSetHeader('Expires', '0');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output tidak ditemukan. Jalankan npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PANDAWA server aktif pada port ${PORT}`);
  });
}

void startServer();
