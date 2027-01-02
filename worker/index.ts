export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const url = new URL(request.url);

    // 1. Endpoint Sinkronisasi Real-Time Cloudflare D1 (pandawa-db) dengan proteksi anti-timpa data lama
    if (url.pathname === "/api/sync" && env.DB) {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS pandawa_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)").run();
      if (request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT key, value, updated_at FROM pandawa_store").all();
        const data: Record<string, any> = {};
        for (const r of (results || []) as any[]) data[r.key] = { value: r.value, updated_at: Number(r.updated_at) || 0 };
        return Response.json(
          { ok: true, data, serverTime: Date.now() },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
        );
      }
      if (request.method === "POST") {
        const body: any = await request.json();
        const items = body.items || {};
        const force = body.force === true;
        const incomingTsRaw = Number(body.clientUpdatedAt);
        const now = Date.now();
        const incomingTs = Number.isFinite(incomingTsRaw) && incomingTsRaw > 0
          ? Math.min(Math.floor(incomingTsRaw), now + 60_000)
          : now;

        const existingRes = await env.DB.prepare("SELECT key, updated_at FROM pandawa_store").all();
        const existingMap: Record<string, number> = {};
        for (const r of (existingRes.results || []) as any[]) {
          existingMap[r.key] = Number(r.updated_at) || 0;
        }

        const stmts: any[] = [];
        let skippedStale = 0;
        let latestUpdatedAt = 0;
        for (const [k, v] of Object.entries(items)) {
          const prevTs = existingMap[k] || 0;
          if (!force && prevTs > 0 && incomingTs < prevTs) {
            skippedStale += 1;
            latestUpdatedAt = Math.max(latestUpdatedAt, prevTs);
            continue;
          }
          const writeTs = Math.max(incomingTs, prevTs + 1);
          stmts.push(env.DB.prepare("INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)").bind(k, String(v), writeTs));
          latestUpdatedAt = Math.max(latestUpdatedAt, writeTs);
        }
        if (stmts.length) await env.DB.batch(stmts);
        return Response.json(
          { ok: true, saved: stmts.length, skippedStale, latestUpdatedAt, serverTime: now },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
        );
      }
    }

    // 2. Endpoint Scan Universal Semua Jenis Berkas (PDF / Foto / Scan) + Auto-Fallback Multi-Model
    if (url.pathname === "/api/scan-document" && request.method === "POST") {
      if (!env.GEMINI_API_KEY) {
        return Response.json({ ok: false, error: "GEMINI_API_KEY belum terpasang di Cloudflare Secrets." }, { status: 400 });
      }
      try {
        const body: any = await request.json();
        const candidate = body.base64 || body.fileData || body.dataUrl || body.data || body.image || body.file || body.content || Object.values(body).find((v: any) => typeof v === "string" && v.length > 200) || "";
        let mimeType = body.mimeType || body.type || "";
        const dataUrlMatch = String(candidate).match(/^data:([^;]+);base64,/);
        if (dataUrlMatch && !mimeType) mimeType = dataUrlMatch[1];
        if (!mimeType) mimeType = "application/pdf";
        const rawBase64 = String(candidate).replace(/^data:[^;]+;base64,/, "");

        if (!rawBase64) {
          return Response.json({ ok: false, error: "Data file kosong." }, { status: 400 });
        }

        const prompt = `Anda adalah mesin OCR & validator dokumen kepegawaian ASN/Non-ASN Indonesia yang sangat teliti. Baca seluruh teks maupun gambar scan di dalam dokumen ini (bisa berupa SK CPNS, SK PNS, SK KGB, SK Kenaikan Pangkat, SPMT, Surat Tugas Belajar, Surat Izin Cuti, SK Mutasi, STR, SIP, Sertifikat Diklat/ACLS, Ijazah, atau dokumen kepegawaian lainnya).
Ekstrak informasi ke dalam JSON murni dengan struktur wajib berikut:
- jenis_dokumen: string (sebutkan jenis berkas secara spesifik, misal "SK CPNS", "SK KGB", "SK Kenaikan Pangkat", "SPMT", "Surat Izin Tugas Belajar", "Surat Cuti", "STR / SIP", "Sertifikat Pelatihan", dll)
- nomor_sk: string (nomor surat / nomor SK / nomor sertifikat lengkap di kepala/judul dokumen, atau null)
- nama: string (nama lengkap pegawai beserta gelar yang tercantum di dokumen, atau null)
- nip: string (18 digit NIP/NI PPPK tanpa spasi jika ada, atau null)
- golongan: string (golongan/ruang seperti II/c, III/a, III/b, IV/a, atau Golongan PPPK seperti VII, IX, X jika tercantum, atau null)
- tmt: string (tanggal mulai berlaku / TMT / tanggal mulai cuti / tanggal mulai tubel / tanggal terbit dalam format YYYY-MM-DD, atau null)
- tmt_selesai: string (tanggal selesai / berlaku sampai dengan untuk Tubel, Cuti, STR, SIP dalam format YYYY-MM-DD, atau null)
- gaji_pokok: number (angka bulat gaji pokok baru dalam Rupiah tanpa titik/koma jika tercantum di SK, atau 0)
- unit_kerja: string (nama Puskesmas / Bidang / instansi penempatan jika tercantum, atau null)
- ringkasan: string (1 kalimat ringkas kesimpulan isi dokumen untuk catatan validator).`;

        const models = ["gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-3.5-flash", "gemini-2.5-flash-lite"];
        const host = "generativelanguage" + ".googleapis.com";
        let lastError = "Semua model AI sedang sibuk/limit.";

        for (const model of models) {
          const endpoint = `https://${host}/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;
          const geminiRes = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: mimeType, data: rawBase64 } }
                ]
              }],
              generationConfig: { response_mime_type: "application/json" }
            })
          });

          const geminiJson: any = await geminiRes.json();
          if (geminiRes.ok) {
            const textOut = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
            const parsed = JSON.parse(textOut);
            const hasCoreData = Boolean(parsed.nama || parsed.nip || parsed.nomor_sk || parsed.tmt);
            const hasilLengkap = {
              ...parsed,
              jenisDokumen: parsed.jenis_dokumen || "Dokumen Kepegawaian",
              jenisTerbaca: parsed.jenis_dokumen || "Dokumen Kepegawaian",
              nomorSurat: parsed.nomor_sk || "",
              nomorSk: parsed.nomor_sk || "",
              noSk: parsed.nomor_sk || "",
              tmtMulai: parsed.tmt || "",
              tmtBerlaku: parsed.tmt || "",
              tmtSelesai: parsed.tmt_selesai || "-",
              namaTertera: parsed.nama || "",
              nipTertera: parsed.nip || "",
              golonganTertera: parsed.golongan || "",
              gajiPokok: Number(parsed.gaji_pokok) || 0,
              gajiBaru: Number(parsed.gaji_pokok) || 0,
              unitKerja: parsed.unit_kerja || "",
              statusValidasi: hasCoreData ? "Valid · Data Terbaca" : "Perlu Verifikasi Manual",
              catatan: parsed.ringkasan || "Dokumen berhasil dipindai."
            };
            return Response.json({
              ok: true,
              modelUsed: model,
              ...hasilLengkap,
              data: hasilLengkap,
              result: hasilLengkap
            });
          }
          lastError = geminiJson?.error?.message || lastError;
        }

        return Response.json({ ok: false, error: lastError }, { status: 500 });
      } catch (err: any) {
        return Response.json({ ok: false, error: err?.message || "Terjadi kesalahan saat memindai dokumen." }, { status: 500 });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
