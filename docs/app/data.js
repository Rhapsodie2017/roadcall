// Where the data comes from: the website's server, the phone itself (Android app), or a saved snapshot (preview).


import { cached } from "./core/cache.js"; import { mirrorName, unwrap } from "./core/mirror.js";
import { buildTrip, findPlaces, withShared } from "./core/trip.js";
import { APP } from "./config.js"; import { checkGithub, newer } from "./core/update.js";
import { canonical, GENESIS, hashRec, sha256 } from "./core/chain.js";
import { makeCall } from "./core/score.js";

import { NOFEED, OPEN, SITES } from "./core/feeds.js";

const native = window.RoadcallNative, snapUrl = document.querySelector                 ('meta[name="roadcall-snapshot"]')?.content;
const COPIES = `https://raw.githubusercontent.com/${APP.updates}/feeds`;
/** Set on the iPhone page: the app runs by itself in the browser, and this is where the feed copies live. */
const copies = document.querySelector                 ('meta[name="roadcall-static"]')?.content; export const isPage = !!copies;
export const store = { get   (k        , d   )    { try { const s = native ? native.load(k) : localStorage.getItem("rc." + k); return s ? JSON.parse(s) : d; } catch { return d; } }, set(k        , v         ) { try { const s = JSON.stringify(v); native ? native.save(k, s) : localStorage.setItem("rc." + k, s); } catch { /* private mode: carry on without saving */ } } };
export const site = () => native ? store.get("site", APP.site) : copies ? "" : location.origin;
export const mode = ()                                  => snapUrl ? "snapshot" : copies || native && !store.get("site", APP.site) ? "phone" : "server";
let snap                = null; export const clockNow = () => snap ? snap.made : Date.now();
export async function loadSnapshot()                         { if (!snapUrl) return null; return snap = await (await fetch(snapUrl)).json(); }
async function call(path        , body          )               {
  let r          ; try { r = await fetch((native ? site() : "") + path, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new Error(navigator.onLine ? "Can’t reach the Roadcall website. Try again in a moment." : "You’re offline. Reconnect to get a fresh call."); }
  const j = await r.json().catch(() => null); if (!r.ok || j === null) throw new Error(j?.error || "Something went wrong. Try again."); return j;
}
async function web(u        ) { const f = mirrorName(u), get = async (x        , ms        ) => { const r = await fetch(x, { signal: AbortSignal.timeout(ms), credentials: "omit" }); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); };
  if (!f) return get(u, 25000); if (/open511|weather\.gc/.test(u)) try { return await get(u, 9000); } catch { /* use the copy */ } return unwrap(u, await get(`${copies}/${f}`, 25000)); }
const fx = cached(async u => { if (copies) return web(u); const r = await fetch(native ? "/__fetch?url=" + encodeURIComponent(u) : u); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
let P                   = null; const provinces = async () => P ||= await (await fetch(new URL("./provinces.json", import.meta.url))).json();
export const places = async (q        )                   => mode() === "server" ? call("/api/places?q=" + encodeURIComponent(q)) : findPlaces(q, mode() === "phone" ? fx : async () => { throw new Error("offline"); });
const arg = (p       ) => encodeURIComponent([p.lat, p.lon, p.prov, p.name].join(","));
export async function trip(a       , b       )                  {
  if (snapUrl) { const s = (await loadSnapshot()) ; const same = (p       , q       ) => p.name === q.name && p.prov === q.prov; if (!(same(a, s.from) && same(b, s.to))) throw new Error(`This preview holds one saved trip, ${s.from.name} to ${s.to.name}. The installed app does any trip in Canada, the U.S. or Mexico, live.`); return s; }
  if (mode() === "server") return call(`/api/trip?from=${arg(a)}&to=${arg(b)}`);
  try { return await buildTrip(a, b, fx, store.get("keys", {}), await provinces(), Date.now(), COPIES); } catch (e) { const m = String((e         ).message); throw new Error(/fetch|HTTP|not answering/i.test(m) ? (navigator.onLine ? "The route service isn’t answering. Try again in a minute." : "You’re offline. Reconnect to get a fresh call.") : m); }
}
// The phone keeps its own chain when it isn't connected to a website.
export async function record(b        , depart        , profile         )                      {
  if (mode() === "snapshot") return null; if (mode() === "server") return call("/api/calls", { trip: b.id, depart, profile });
  const log = store.get       ("log", []), k = b.id + depart + canonical(profile), last = log[log.length-1]; if (store.get("lastKey", "") === k) return last;
  const c = makeCall(b, depart, profile), r = { seq: (last?.seq || 0) + 1, at: Date.now(), type: "call"         , prev: last?.hash || GENESIS, body: JSON.parse(canonical({ from: `${b.from.name}, ${b.from.prov}`, to: `${b.to.name}, ${b.to.prov}`, km: b.km, depart, arrive: c.arrive, verdict: c.verdict, risk: c.risk, closure: +c.closure.toFixed(4), confidence: c.confidence, headline: c.headline, coverage: b.coverage, evidence: await sha256(canonical(b)) })) }, rec      = { ...r, hash: await hashRec(r) };
  store.set("log", [...log, rec].slice(-300)); store.set("lastKey", k); return rec;
}
export const recent = async ()                 => mode() === "server" ? call("/api/log?limit=30") : store.get       ("log", []).slice().reverse();
/** Fetches the whole log and re-computes every hash on this device. */
export async function audit(tell                     )                                                             {
  const { verifyChain } = await import("./core/chain.js"); if (mode() !== "server") { const l = store.get       ("log", []); return verifyChain(l, l[0]?.prev); }
  let after = 0, prev = GENESIS, n = 0; for (;;) { const p = await call("/api/log?after=" + after); const recs        = p.records; if (!recs.length) return { ok: true, checked: n }; const v = await verifyChain(recs, prev); n += v.checked; if (!v.ok || recs[0].seq !== after + 1) return { ok: false, checked: n, badSeq: v.badSeq ?? after + 1 }; prev = recs[recs.length-1].hash; after = recs[recs.length-1].seq; tell(n); }
}
export const scorecard = () => mode() === "server" ? call("/api/scorecard") : Promise.resolve(null);
export const board = () => mode() === "server" ? call("/api/board") : Promise.resolve(null);
export const plan = (b        , depart        , profile         , name        ) => call("/api/plans", { trip: b.id, depart, profile, name });
export const getPlan = (t        ) => call("/api/plans/" + t); export const arrived = (t        , secret        ) => call(`/api/plans/${t}/arrived`, { secret });
export async function feeds()                                                                          { if (mode() === "server") return call("/api/sources"); const own = store.get                        ("keys", {}), { keys: k } = await withShared(fx, own, COPIES); return [...OPEN, ...SITES.map(s => ({ prov: s.prov, name: s.name, state: k[s.prov] === "shared" ? "open" : k[s.prov] ? "key" : s.gone ? "gone" : "needs-key", site: s.gone ? s.base : s.base + "/developers/doc" })), ...NOFEED]; }
export async function testSite(u        )                   { try { const r = await fetch(u + "/api/health"); return (await r.json()).ok === true; } catch { return false; } }
export async function share(text        , url         )                                          { const full = url ? text + "\n" + url : text; if (native) { native.share(full); return "shared"; } if (navigator.share) { try { await navigator.share(url ? { text, url } : { text }); return "shared"; } catch (e) { if ((e         ).name === "AbortError") return "shared"; } } try { await navigator.clipboard.writeText(full); return "copied"; } catch { return "failed"; } }
export const isNative = !!native;
export const updatesFrom = () => store.get("updates", APP.updates);
/** Android app only: the website version updates itself. Throws if the place it looks can't be reached. */
export async function findUpdate(fresh = false)                         {
  if (!native) return null; if (site()) { const j = await call("/api/health"); return j.apk && newer(String(j.version), APP.version) ? { version: String(j.version), url: site() + "/roadcall.apk", notes: "" } : null; }
  const repo = updatesFrom(); return repo ? checkGithub(repo, APP.version, fresh ? cached(u => fx(u, 0).then(r => r.text)) : fx) : null;
}
export const hasApk = async ()                   => mode() === "server" && !native && (await call("/api/health")).apk === true;
