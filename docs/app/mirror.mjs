// Copies the open feeds into a folder: node scripts/mirror.ts out-folder [previous-copy-address]
// A feed that fails keeps its last copy, with its old time, until it is too old to use.
import { mkdirSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { MIRRORED, MIRROR_MAX, mirrorName, wrap } from "./core/mirror.js";
const [out, prev] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const get = async (u        ) => { const r = await fetch(u, { signal: AbortSignal.timeout(/cbc\.ca/.test(u) ? 12000 : 40000), headers: { "User-Agent": "Roadcall/1.3 (+https://github.com/Rhapsodie2017/roadcall)", Accept: "application/json, application/rss+xml, */*" } }); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); };
async function load(u        )                  {
  if (!u.includes("open511.gov.bc.ca")) { const t = await get(u); if (/\.json$|geojson|webcams|wzdx|weather\.gc/.test(u)) JSON.parse(t); else if (!/<(rss|feed)\b/i.test(t)) throw new Error("not a feed"); return t; }
  const events            = []; for (let off = 0; off <= 5000; off += 500) { const j = JSON.parse(await get(`${u}?format=json&status=ACTIVE&limit=500&offset=${off}`)); if (!Array.isArray(j?.events)) throw new Error("unexpected reply"); events.push(...j.events); if (j.events.length < 500) return JSON.stringify({ events }); } throw new Error("too many pages");
}
const status                         = {}, todo = [...MIRRORED];
await Promise.all(Array.from({ length: 6 }, async () => { for (let u; (u = todo.shift());) { const f = mirrorName(u) ; try { const at = Date.now(), t = await load(u); writeFileSync(join(out, f), wrap(t, at)); status[f] = "ok"; } catch (e) { status[f] = String((e         ).message).slice(0, 80); try { if (prev) { const t = await get(`${prev}/${f}`); if (Date.now() - JSON.parse(t).at < MIRROR_MAX) writeFileSync(join(out, f), t); } } catch { /* no earlier copy */ } } } }));
const ok = Object.values(status).filter(s => s === "ok").length; writeFileSync(join(out, "status.json"), JSON.stringify({ at: Date.now(), ok, of: MIRRORED.length, status }, null, 1));
console.log(`${ok} of ${MIRRORED.length} feeds copied`); for (const [f, s] of Object.entries(status)) if (s !== "ok") console.log(`  ${s}  ${f}`); if (!ok) process.exit(1);
