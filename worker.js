export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync" && env.DB) {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS pandawa_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)").run();
      if (request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT key, value, updated_at FROM pandawa_store").all();
        const data = {};
        for (const r of results || []) data[r.key] = { value: r.value, updated_at: Number(r.updated_at) || 0 };
        return Response.json(
          { ok: true, data, serverTime: Date.now() },
          { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
        );
      }
      if (request.method === "POST") {
        const body = await request.json();
        const items = body.items || {};
        const force = body.force === true;
        const incomingTsRaw = Number(body.clientUpdatedAt);
        const now = Date.now();
        const incomingTs = Number.isFinite(incomingTsRaw) && incomingTsRaw > 0
          ? Math.min(Math.floor(incomingTsRaw), now + 60000)
          : now;

        const existingRes = await env.DB.prepare("SELECT key, updated_at FROM pandawa_store").all();
        const existingMap = {};
        for (const r of existingRes.results || []) {
          existingMap[r.key] = Number(r.updated_at) || 0;
        }

        const stmts = [];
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
    return env.ASSETS.fetch(request);
  }
};
