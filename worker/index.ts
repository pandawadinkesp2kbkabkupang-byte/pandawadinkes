export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const url = new URL(request.url);

    // 1. Endpoint Sinkronisasi Real-Time Cloudflare D1 (pandawa-db)
    // Fitur maksimum: monotonic revision anti-clock-skew, automatic chunking (>400KB), reassembly transparan, batch atomik, & JSON error safety
    if (url.pathname === "/api/sync") {
      const SYNC_HEADERS = {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "Pragma": "no-cache",
      };
      const REV_KEY = "__pandawa_rev__";
      const CHUNK_META_SUFFIX = "__chunk_meta";
      const CHUNK_SIZE = 400_000;
      const MAX_BATCH = 60;

      if (!env.DB) {
        return Response.json(
          { ok: false, error: "Cloudflare D1 binding (DB) belum terpasang." },
          { status: 503, headers: SYNC_HEADERS }
        );
      }

      try {
        await env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS pandawa_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)"
        ).run();

        if (request.method === "GET") {
          const { results } = await env.DB.prepare(
            "SELECT key, value, updated_at FROM pandawa_store"
          ).all();
          const rows = (results || []) as Array<{ key: string; value: string; updated_at: number }>;
          const rowMap = new Map<string, { value: string; updated_at: number }>();
          let revFromRow = 0;
          let maxRowTs = 0;

          for (const r of rows) {
            const ts = Number(r.updated_at) || 0;
            if (r.key === REV_KEY) {
              const parsedRev = Number(r.value);
              revFromRow = Math.max(
                Number.isFinite(parsedRev) && parsedRev > 0 ? Math.floor(parsedRev) : 0,
                ts
              );
              continue;
            }
            rowMap.set(r.key, { value: String(r.value ?? ""), updated_at: ts });
            if (ts > maxRowTs) maxRowTs = ts;
          }

          const currentRev = revFromRow > 0 ? revFromRow : maxRowTs;
          const data: Record<string, { value: string; updated_at: number }> = {};
          const reassembledKeys = new Set<string>();

          // Reassemble chunked entries transparently
          for (const [key, entry] of rowMap.entries()) {
            if (!key.endsWith(CHUNK_META_SUFFIX)) continue;
            const baseKey = key.slice(0, -CHUNK_META_SUFFIX.length);
            if (!baseKey || baseKey.startsWith("__pandawa_")) continue;
            try {
              const meta = JSON.parse(entry.value) as { chunks?: number; totalLength?: number };
              const chunkCount = Math.floor(Number(meta?.chunks) || 0);
              if (chunkCount <= 0) continue;
              const parts: string[] = [];
              let complete = true;
              for (let i = 0; i < chunkCount; i++) {
                const part = rowMap.get(`${baseKey}__chunk_${i}`);
                if (!part) {
                  complete = false;
                  break;
                }
                parts.push(part.value);
              }
              if (complete) {
                const assembled = parts.join("");
                const expectedLen = Number(meta?.totalLength);
                if (!Number.isFinite(expectedLen) || expectedLen <= 0 || assembled.length === expectedLen) {
                  data[baseKey] = { value: assembled, updated_at: entry.updated_at };
                  reassembledKeys.add(baseKey);
                }
              }
            } catch {
              // Skip corrupt chunk metadata safely
            }
          }

          // Include unchunked normal keys
          for (const [key, entry] of rowMap.entries()) {
            if (key.startsWith("__pandawa_")) continue;
            if (key.endsWith(CHUNK_META_SUFFIX)) continue;
            if (/__chunk_\d+$/.test(key)) continue;
            if (reassembledKeys.has(key)) continue;
            data[key] = entry;
          }

          return Response.json(
            { ok: true, rev: currentRev, data, serverTime: Date.now() },
            { headers: SYNC_HEADERS }
          );
        }

        if (request.method === "POST") {
          let body: any;
          try {
            body = await request.json();
          } catch {
            return Response.json(
              { ok: false, error: "Payload JSON tidak valid." },
              { status: 400, headers: SYNC_HEADERS }
            );
          }

          if (!body || typeof body !== "object" || !body.items || typeof body.items !== "object" || Array.isArray(body.items)) {
            return Response.json(
              { ok: false, error: "Format payload items tidak valid." },
              { status: 400, headers: SYNC_HEADERS }
            );
          }

          const items = body.items as Record<string, unknown>;
          const force = body.force === true;
          const now = Date.now();

          const rawBaseRev = body.baseRev !== undefined ? Number(body.baseRev) : NaN;
          const rawClientTs = Number(body.clientUpdatedAt);
          const incomingBaseRev =
            Number.isFinite(rawBaseRev) && rawBaseRev > 0
              ? Math.floor(rawBaseRev)
              : Number.isFinite(rawClientTs) && rawClientTs > 0
                ? Math.floor(rawClientTs)
                : 0;

          // Read key list + timestamps (avoid reading large chunk blobs on write)
          const existingRes = await env.DB.prepare(
            "SELECT key, updated_at FROM pandawa_store"
          ).all();
          const existingKeys = new Set<string>();
          let maxExistingTs = 0;
          for (const r of (existingRes.results || []) as Array<{ key: string; updated_at: number }>) {
            existingKeys.add(r.key);
            const ts = Number(r.updated_at) || 0;
            if (ts > maxExistingTs) maxExistingTs = ts;
          }

          let revFromRow = 0;
          if (existingKeys.has(REV_KEY)) {
            const revRow: any = await env.DB.prepare(
              "SELECT value, updated_at FROM pandawa_store WHERE key = ?"
            ).bind(REV_KEY).first();
            if (revRow) {
              const parsed = Number(revRow.value);
              revFromRow = Math.max(
                Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0,
                Number(revRow.updated_at) || 0
              );
            }
          }
          const prevRev = revFromRow > 0 ? revFromRow : maxExistingTs;

          // Optimistic concurrency guard: reject stale devices atomically without touching any row
          if (!force && prevRev > 0 && incomingBaseRev < prevRev) {
            return Response.json(
              {
                ok: true,
                conflict: true,
                saved: 0,
                skippedStale: 1,
                latestRev: prevRev,
                latestUpdatedAt: prevRev,
                serverTime: now,
              },
              { headers: SYNC_HEADERS }
            );
          }

          const entries = Object.entries(items).filter(([k]) => k && !k.startsWith("__pandawa_"));
          if (entries.length === 0) {
            return Response.json(
              {
                ok: true,
                conflict: false,
                saved: 0,
                skippedStale: 0,
                latestRev: prevRev,
                latestUpdatedAt: prevRev,
                serverTime: now,
              },
              { headers: SYNC_HEADERS }
            );
          }

          const nextRev = Math.max(now, prevRev + 1);
          const dataStmts: any[] = [];
          const commitStmts: any[] = [];
          const cleanupStmts: any[] = [];

          for (const [k, rawVal] of entries) {
            const strVal = typeof rawVal === "string" ? rawVal : String(rawVal ?? "");
            const metaKey = `${k}${CHUNK_META_SUFFIX}`;
            const chunkPrefix = `${k}__chunk_`;

            if (strVal.length > CHUNK_SIZE) {
              const chunkCount = Math.ceil(strVal.length / CHUNK_SIZE);
              for (let i = 0; i < chunkCount; i++) {
                const slice = strVal.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
                dataStmts.push(
                  env.DB.prepare(
                    "INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)"
                  ).bind(`${chunkPrefix}${i}`, slice, nextRev)
                );
              }
              commitStmts.push(
                env.DB.prepare(
                  "INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)"
                ).bind(
                  metaKey,
                  JSON.stringify({ chunks: chunkCount, totalLength: strVal.length }),
                  nextRev
                )
              );
              if (existingKeys.has(k)) {
                cleanupStmts.push(
                  env.DB.prepare("DELETE FROM pandawa_store WHERE key = ?").bind(k)
                );
              }
              for (const existingKey of existingKeys) {
                if (existingKey.startsWith(chunkPrefix)) {
                  const idx = Number(existingKey.slice(chunkPrefix.length));
                  if (Number.isInteger(idx) && idx >= chunkCount) {
                    cleanupStmts.push(
                      env.DB.prepare("DELETE FROM pandawa_store WHERE key = ?").bind(existingKey)
                    );
                  }
                }
              }
            } else {
              commitStmts.push(
                env.DB.prepare(
                  "INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)"
                ).bind(k, strVal, nextRev)
              );
              if (existingKeys.has(metaKey)) {
                cleanupStmts.push(
                  env.DB.prepare("DELETE FROM pandawa_store WHERE key = ?").bind(metaKey)
                );
              }
              for (const existingKey of existingKeys) {
                if (existingKey.startsWith(chunkPrefix)) {
                  cleanupStmts.push(
                    env.DB.prepare("DELETE FROM pandawa_store WHERE key = ?").bind(existingKey)
                  );
                }
              }
            }
          }

          commitStmts.push(
            env.DB.prepare(
              "INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)"
            ).bind(REV_KEY, String(nextRev), nextRev)
          );

          const allStmts = [...dataStmts, ...commitStmts, ...cleanupStmts];
          if (allStmts.length <= MAX_BATCH) {
            await env.DB.batch(allStmts);
          } else {
            // Write chunk payloads first, then commit manifest + revision, then prune old chunks
            for (let i = 0; i < dataStmts.length; i += MAX_BATCH) {
              await env.DB.batch(dataStmts.slice(i, i + MAX_BATCH));
            }
            for (let i = 0; i < commitStmts.length; i += MAX_BATCH) {
              await env.DB.batch(commitStmts.slice(i, i + MAX_BATCH));
            }
            for (let i = 0; i < cleanupStmts.length; i += MAX_BATCH) {
              await env.DB.batch(cleanupStmts.slice(i, i + MAX_BATCH));
            }
          }

          return Response.json(
            {
              ok: true,
              conflict: false,
              saved: entries.length,
              skippedStale: 0,
              latestRev: nextRev,
              latestUpdatedAt: nextRev,
              serverTime: now,
            },
            { headers: SYNC_HEADERS }
          );
        }

        return Response.json(
          { ok: false, error: "Method tidak diizinkan." },
          { status: 405, headers: SYNC_HEADERS }
        );
      } catch (err: any) {
        return Response.json(
          { ok: false, error: err?.message || "Terjadi kesalahan sinkronisasi D1." },
          { status: 500, headers: SYNC_HEADERS }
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
