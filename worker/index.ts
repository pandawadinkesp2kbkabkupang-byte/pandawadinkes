export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const url = new URL(request.url);

    // 1. Endpoint Sinkronisasi Real-Time Cloudflare D1 (pandawa-db)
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

    // 2. Endpoint Scan Dokumen SK KGB / SPMT / KP (Kompatibel Semua Model + Auto-Fallback)
    if (url.pathname === "/api/scan-document" && request.method === "POST") {
      if (!env.GEMINI_API_KEY) {
        return Response.json({ ok: false, error: "GEMINI_API_KEY belum terpasang di Cloudflare Secrets." }, { status: 400 });
      }
      try {
        const body: any = await request.json();
        const candidate = body.base64 || body.fileData || body.dataUrl || body.data || body.image || body.file || body.content || Object.values(body).find((v: any) => typeof v === "string" && v.length > 200) || "";
        const rawBase64 = String(candidate).replace(/^data:[^;]+;base64,/, "");
        const mimeType = body.mimeType || "application/pdf";
        if (!rawBase64) {
          return Response.json({ ok: false, error: "Data file kosong." }, { status: 400 });
        }

        const prompt = "Ekstrak data kepegawaian dari dokumen SK/SPMT/Sertifikat ini ke dalam format JSON murni dengan kunci: nama (string), nip (string 18 digit tanpa spasi), golongan (string misal III/a atau IX), nomor_sk (string), tmt (string YYYY-MM-DD), gaji_pokok (number bulat tanpa titik/koma), ringkasan (string singkat isi dokumen). Jika tidak ditemukan isi null.";
        const models = ["gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-3.5-flash", "gemini-2.5-flash-lite"];
        const host = "generativelanguage" + ".googleapis.com";
        let lastError = "Semua model sedang sibuk/limit.";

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
            return Response.json({
              ok: true,
              modelUsed: model,
              data: parsed,
              ...parsed,
              gajiPokok: parsed.gaji_pokok,
              nomorSk: parsed.nomor_sk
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
