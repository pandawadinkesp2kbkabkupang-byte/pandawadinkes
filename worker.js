export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync") {
      const SYNC_HEADERS = {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "Pragma": "no-cache",
      };
      const REV_KEY = "__pandawa_rev__";
      const CHUNK_META_SUFFIX = "__chunk_meta";
      const CHUNK_SIZE = 400000;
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
          const rows = results || [];
          const rowMap = new Map();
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
          const data = {};
          const reassembledKeys = new Set();

          for (const [key, entry] of rowMap.entries()) {
            if (!key.endsWith(CHUNK_META_SUFFIX)) continue;
            const baseKey = key.slice(0, -CHUNK_META_SUFFIX.length);
            if (!baseKey || baseKey.startsWith("__pandawa_")) continue;
            try {
              const meta = JSON.parse(entry.value);
              const chunkCount = Math.floor(Number(meta?.chunks) || 0);
              if (chunkCount <= 0) continue;
              const parts = [];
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
          let body;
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

          const items = body.items;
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

          const existingRes = await env.DB.prepare(
            "SELECT key, updated_at FROM pandawa_store"
          ).all();
          const existingKeys = new Set();
          let maxExistingTs = 0;
          for (const r of existingRes.results || []) {
            existingKeys.add(r.key);
            const ts = Number(r.updated_at) || 0;
            if (ts > maxExistingTs) maxExistingTs = ts;
          }

          let revFromRow = 0;
          if (existingKeys.has(REV_KEY)) {
            const revRow = await env.DB.prepare(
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
          const dataStmts = [];
          const commitStmts = [];
          const cleanupStmts = [];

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
      } catch (err) {
        return Response.json(
          { ok: false, error: err?.message || "Terjadi kesalahan sinkronisasi D1." },
          { status: 500, headers: SYNC_HEADERS }
        );
      }
    }
    return env.ASSETS.fetch(request);
  }
};

