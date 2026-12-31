export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync") {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS pandawa_store (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)").run();
      if (request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT key, value, updated_at FROM pandawa_store").all();
        const data = {};
        for (const r of results || []) data[r.key] = { value: r.value, updated_at: r.updated_at };
        return Response.json({ ok: true, data });
      }
      if (request.method === "POST") {
        const body = await request.json();
        const items = body.items || {};
        const stmts = [];
        for (const [k, v] of Object.entries(items)) {
          stmts.push(env.DB.prepare("INSERT OR REPLACE INTO pandawa_store (key, value, updated_at) VALUES (?, ?, ?)").bind(k, String(v), Date.now()));
        }
        if (stmts.length) await env.DB.batch(stmts);
        return Response.json({ ok: true, saved: stmts.length });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
