import { CTV, mergeStories, parseCtv, parseTube, pickStories, TUBE } from "./stories.js";                                                                        import { bare, mirrorName, unwrap } from "./mirror.js";
import { decodePolyline, inRing, km, nearestTown, provinceOf, resample, RouteIndex, simplify } from "./geo.js";

import { calDistricts, checkNews, gdeltUrl, loadProvince, NEWS, parseGdelt, parseNws, parseAlerts, parseRss, parseWx, roadNums } from "./feeds.js";

import { TOWNS } from "./towns.js";
import { clock } from "./score.js";
import { codeFor, countryOf, regionName } from "./regions.js"; import { adviceAt, loadSecurity } from "./security.js";
const fold = (s        ) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’.]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\bsaint\b/g, "st").replace(/\s+/g, " ").trim();
export async function findPlaces(q        , fx         )                   {
  const f = fold(q); if (f.length < 2) return []; const local = TOWNS.filter(t => fold(t.name).startsWith(f)).sort((a, b) => +(fold(b.name) === f) - +(fold(a.name) === f) || b.pop - a.pop).slice(0, 5).map(({ name, prov, lat, lon })        => ({ name, prov, lat, lon }));
  try { const r = await fx(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=40&language=en&format=json`, 7 * 864e2); const j = JSON.parse(r.text);
    for (const x of j.results || []) { if (!/^PPL/.test(x.feature_code || "PPL")) continue; const p = { name: String(x.name), prov: codeFor(String(x.country_code), String(x.admin1 || "")), lat: +x.latitude, lon: +x.longitude }; if (p.prov && !local.some(l => l.prov === p.prov && km([l.lat, l.lon], [p.lat, p.lon]) < 12)) local.push(p); }
  } catch { /* offline: the built-in towns still work */ }
  return local.slice(0, 8);
}

async function route(pts      , fx         )                 {
  const r = await fx(`https://router.project-osrm.org/route/v1/driving/${pts.map(p => p[1].toFixed(5) + "," + p[0].toFixed(5)).join(";")}?overview=full&geometries=polyline&steps=true`, 7 * 864e2), j = JSON.parse(r.text);
  if (j.code !== "Ok" || !j.routes?.length) throw new Error("No road connects those two places."); const o = j.routes[0];
  return { line: decodePolyline(o.geometry), km: o.distance / 1000, hours: o.duration / 3600, steps: (o.legs || []).flatMap((l     ) => (l.steps || []).map((s     ) => ({ ref: String(s.ref || ""), pts: s.geometry ? decodePolyline(s.geometry) : [] }))) };
}
// Stops that keep a long trip on the Canadian side of the Great Lakes and Maine.
const VIA       = [[49.77, -94.49], [48.38, -89.25], [46.52, -84.35], [46.49, -80.99], [47.37, -68.33]];
/** Puts each official report on the route, or drops it. Closures need a real match, so a shut side road never closes the highway. */
export function place(reports          , idx            , refsAt                          )                 {
  const out                 = [];
  for (const r of reports) {
    if (r.kind !== "closed" && r.hazard <= 0) continue; const nums = roadNums(r.road), pts = r.path.length > 1 ? resample(r.path, Math.max(.2, 0)).slice(0, 4000) : [{ p: r.path[0], km: 0 }];
    const hits = pts.map(q => idx.near(q.p, .5)).filter(Boolean)                                 ; if (!hits.length) continue;
    const ks = hits.map(h => h.km).sort((a, b) => a - b), lo = ks[Math.floor(ks.length * .02)], hi = ks[Math.ceil(ks.length * .98) - 1], mid = ks[ks.length >> 1], here = [lo, mid, hi].flatMap(refsAt), same = nums.length > 0 && nums.some(n => here.includes(n)), known = here.length > 0;
    const overlap = hi - lo, share = hits.length / pts.length;
    // Same highway number, or (when a number is missing on either side) the shape itself follows the route.
    const ok = same ? pts.length === 1 || overlap > .1 || share > .5 : (!nums.length || !known) ? pts.length > 1 && overlap >= 1 && share > .6 : false;
    // A closure on the other side of the highway isn’t your problem.
    if (ok && r.dir) { const at = (k        ) => idx.pts[Math.max(0, Math.min(idx.pts.length-1, Math.round(k / .15)))].p, a = at(mid - 12), b = at(mid + 12), dy = b[0] - a[0], dx = (b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), L = Math.hypot(dx, dy) || 1, go = { N: dy, S: -dy, E: dx, W: -dx }[r.dir] ?? 0; if (go / L < -.3) continue; }
    if (!ok) continue; const { path, ...rest } = r; out.push({ ...rest, km: [lo, hi], at: idx.pts[Math.min(idx.pts.length-1, Math.round(mid / .15))]?.p || path[0] });
  }
  const seen = new Set        (); return out.filter(r => { const k = r.kind + r.road + r.text; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => a.km[0] - b.km[0]);
}
export const roadLookup = (roads                 ) => (k        ) => roads.filter(r => r.b >= k - .4 && r.a <= k + .4).flatMap(r => r.ref);
/** Provinces whose key lives with Roadcall's own feed job: read its copy, unless this phone has a key of its own. */
export async function withShared(fx         , keys      , copies        )                                       {
  let on           = []; try { on = JSON.parse((await fx(`${copies}/status.json`, 600)).text).keyed || []; } catch { /* carry on with what this phone has */ }
  const k = { ...keys }; for (const p of on) k[p] ||= "shared";
  return { keys: k, fx: async (u, ttl) => { if (!u.endsWith("&key=shared")) return fx(u, ttl); const f = mirrorName(bare(u)); if (!f) throw new Error("unexpected reply"); return unwrap(bare(u), (await fx(`${copies}/${f}`, Math.min(ttl, 600))).text); } };
}
/** The shared story list, or CTV's and Global's own lists when that copy is old and this phone can reach them. */
async function loadStories(fx         , copies        , r           , now        )                    {
  const lists            = []; let at = 0; if (copies) try { const j = JSON.parse((await fx(`${copies}/stories.json`, 300)).text); if (Array.isArray(j.items)) { lists.push(j.items); at = j.at; } } catch { /* none yet */ }
  if (now - at > 30 * 6e4) await Promise.all([...[0, 1].map(d => async () => parseCtv((await fx(CTV(new Date(now - d * 864e5).toISOString().slice(0, 10)), 600)).text)), ...TUBE.map(u => async () => parseTube((await fx(u, 600)).text))].map(async f => { try { lists.push(await f()); } catch { /* that one isn't reachable from here */ } }));
  return pickStories(mergeStories(lists, now), r, now);
}
export async function buildTrip(from       , to       , fx         , keys      , P           , now = Date.now(), copies = "")                  {
  if (copies) ({ fx, keys } = await withShared(fx, keys, copies));
  const A     = [from.lat, from.lon], B     = [to.lat, to.lon], notes           = []; if (km(A, B) < 5) throw new Error("Those places are too close together. Roadcall is for highway trips.");
  let R = await route([A, B], fx); const provAt = (l      ) => resample(l, 10).map(q => provinceOf(q.p, P));
  const both = countryOf(from.prov) === "CA" && countryOf(to.prov) === "CA", inUs = (l      ) => provAt(l).filter(x => countryOf(x) === "US").length * 10; let us = both ? inUs(R.line) : 0;
  if (us > 40) { const w = Math.min(A[1], B[1]), e = Math.max(A[1], B[1]), v = VIA.filter(p => p[1] > w + .5 && p[1] < e - .5).sort((a, b) => (a[1] - b[1]) * (A[1] < B[1] ? 1 : -1)); if (v.length) try { const R2 = await route([A, ...v, B], fx), u2 = inUs(R2.line); if (u2 < us / 2) { R = R2; us = u2; notes.push("The fastest route cuts through the United States, so this one stays in Canada."); } } catch { /* keep the first route */ } }
  if (us > 20) notes.push(`About ${us} km of this route is in the United States, so you’ll need a passport.`);
  if (R.hours > 10) notes.push("Arrival includes stops, plus an 8 hour rest after every 10 hours of driving.");
  const idx = new RouteIndex(R.line), total = idx.total, n = Math.max(3, Math.min(48, Math.ceil(total / 22) + 1)), stepKm = total / (n - 1);
  const refK                                            = []; let d = 0; for (const s of R.steps) { let len = 0; for (let i = 1; i < s.pts.length; i++) len += km(s.pts[i-1], s.pts[i]); refK.push({ a: d, b: d + len, ref: roadNums(s.ref) }); d += len; }
  const roads                  = []; for (const r of refK) { const q = roads[roads.length-1]; if (q && q.ref.join() === r.ref.join()) q.b = r.b; else roads.push({ ...r }); }
  const refsAt = roadLookup(roads);
  const samples           = Array.from({ length: n }, (_, i) => { const k = i * stepKm, q = idx.pts[Math.min(idx.pts.length-1, Math.round(k / .15))].p; return { lat: +q[0].toFixed(3), lon: +q[1].toFixed(3), km: Math.round(k), hours: R.hours * i / (n-1), prov: provinceOf(q, P), near: i === 0 ? from.name : i === n-1 ? to.name : nearestTown(q).place.name }; });
  const pad = .1, box = R.line.reduce((b, p) => ({ s: Math.min(b.s, p[0]-pad), n: Math.max(b.n, p[0]+pad), w: Math.min(b.w, p[1]-pad), e: Math.max(b.e, p[1]+pad) }), { s: 90, n: -90, w: 180, e: -180 });
  for (const s of samples) { const a = adviceAt([s.lat, s.lon], s.prov, P); if (a) s.sec = a; }
  const provs = [...new Set(samples.map(s => s.prov))].filter(Boolean), lands = [...new Set(provs.map(countryOf))], roadful = provs.filter(p => countryOf(p) !== "MX"), mx = provs.filter(p => countryOf(p) === "MX"), usPts = samples.filter(s => countryOf(s.prov) === "US"); if (lands.length > 1) notes.push("This route crosses a border. Waiting time isn’t included, so check it before you go."); if (mx.length && countryOf(from.prov) !== "MX") notes.push("Foreign-plated vehicles need Mexican insurance everywhere, and a temporary import permit once you’re about 20 km past the border.");
  const calUse = (d        ) => { const b = calDistricts.find(x => x[0] === d) [1]; return samples.some(s => s.prov === "CA" && s.lat > b.s && s.lat < b.n && s.lon > b.w && s.lon < b.e); }; const sources                 = []; let wx       = [], alerts          = [], usAlerts          = [];
  const hours = Math.min(16 * 24 - 12, Math.ceil(48 + clock(R.hours) + 3));
  const soft = async (s                             , fn                                                           ) => { try { const r = await fn(); sources.push({ ...s, state: r.stale ? "stale" : "live", at: r.at, count: r.n }); } catch (e) { sources.push({ ...s, state: "error", note: String((e         )?.message || e).slice(0, 120) }); } };
  const [data] = await Promise.all([
    Promise.all(roadful.map(p => loadProvince(p, box, fx, keys, calUse))),
    soft({ id: "wx", name: "Weather along the route", prov: "", site: "https://open-meteo.com" }, async () => { const r = await fx(`https://api.open-meteo.com/v1/forecast?latitude=${samples.map(s => s.lat)}&longitude=${samples.map(s => s.lon)}&hourly=temperature_2m,snowfall,rain,showers,visibility,wind_gusts_10m,weather_code,snow_depth,is_day&past_hours=24&forecast_hours=${hours}&timezone=UTC`, 1200); wx = parseWx(JSON.parse(r.text)); if (wx.length !== samples.length || !wx[0].t.length) { wx = []; throw new Error("forecast incomplete"); } return { at: r.at, stale: r.stale, n: wx.length }; }),
    lands.includes("US") ? soft({ id: "nws", name: "U.S. National Weather Service alerts", prov: "", site: "https://www.weather.gov/alerts" }, async () => { const step = Math.max(1, Math.ceil(usPts.length / 16)), ask = usPts.filter((_, i) => i % step === (step >> 1) || i === usPts.length-1), seen = new Map               (); let at = now, stale = false; for (let i = 0; i < ask.length; i += 4) await Promise.all(ask.slice(i, i + 4).map(async s => { const r = await fx(`https://api.weather.gov/alerts/active?point=${s.lat.toFixed(2)},${s.lon.toFixed(2)}`, 300), j = JSON.parse(r.text); if (!Array.isArray(j?.features)) throw new Error("unexpected reply"); at = Math.min(at, r.at); stale ||= r.stale; const k0 = samples.indexOf(s); for (const a of parseNws(j)) { const e = seen.get(a.id) || a; e.samples = [...new Set([...(e.samples || []), ...samples.flatMap((q, k) => countryOf(q.prov) === "US" && Math.abs(k - k0) <= step / 2 ? [k] : [])])]; seen.set(a.id, e); } })); usAlerts = [...seen.values()]; return { at, stale, n: usAlerts.length }; }) : null,
    !lands.includes("CA") ? null : soft({ id: "alerts", name: "Environment Canada alerts", prov: "", site: "https://weather.gc.ca/warnings/index_e.html" }, async () => { const r = await fx(`https://api.weather.gc.ca/collections/weather-alerts/items?f=json&limit=500&bbox=${[box.w, box.s, box.e, box.n].map(x => x.toFixed(2)).join(",")}`, 300); const j = JSON.parse(r.text); if (!Array.isArray(j.features)) throw new Error("unexpected reply"); alerts = parseAlerts(j); return { at: r.at, stale: r.stale, n: alerts.length }; }),
  ]);
  const cams           = []; for (const x of data) { sources.push(...x.sources); for (const c of x.cameras) { const h = idx.near([c.lat, c.lon], 1.2); if (h) cams.push({ ...c, km: Math.round(h.km) }); } }
  const reports = place(data.flatMap(x => x.reports), idx, refsAt);
  if (mx.length) sources.push({ id: "road-MX", name: "Mexican highways", prov: "MX", state: "none", note: "We found no open live feed for Mexico’s highways. Call 088 for the National Guard’s highway line", site: "https://www.gob.mx/capufe" });
  for (const a of alerts) a.samples = samples.flatMap((s, i) => a.rings.some(r => inRing([s.lat, s.lon], r)) ? [i] : []);
  alerts.push(...usAlerts);
  const ok = new Set(sources.filter(s => s.id.startsWith("road-") && (s.state === "live" || s.state === "stale")).map(s => s.prov)), coverage = samples.filter(s => ok.has(s.prov)).length / samples.length;
  const refs = [...new Set(refK.filter(r => r.b - r.a > 2).flatMap(r => r.ref))]; const raw                              = []; let nOk = 0, nBad = 0, nAt = now, seen = 0;
  await Promise.all(provs.flatMap(p => (NEWS[p] || []).map(async ([o, u]) => { try { const r = await fx(u, 600), it = parseRss(r.text, o, p); raw.push(...it); nOk++; nAt = Math.min(nAt, r.at); seen += it.length; } catch { nBad++; } })));
  for (const c of ["US", "MX"]         ) { const cs = provs.filter(p => countryOf(p) === c); if (cs.length) try { const r = await fx(gdeltUrl(c, cs), 900), it = parseGdelt(JSON.parse(r.text), cs); raw.push(...it); nOk++; nAt = Math.min(nAt, r.at); seen += it.length; } catch { nBad++; } }
  sources.push({ id: "news", name: "Local news", prov: "", state: nOk ? "live" : "error", at: nAt, count: seen, note: nBad ? `${nOk} of ${nOk + nBad} outlets answered` : undefined });
  const towns = [...new Set(samples.flatMap(s => s.near))]; const news         = checkNews(raw, refs, [...towns, ...provs.filter(p => countryOf(p) !== "CA").map(regionName)], provs, reports.filter(r => r.kind === "closed"), ok, now);
  const stories = await loadStories(fx, copies, { provs, towns: [...towns, from.name, to.name], refs, countries: [...new Set(provs.map(countryOf))] }, now);
  const sec = mx.length ? await loadSecurity(mx, towns, fx, now) : null; if (sec) sources.push(...sec.sources);
  let closures                    , closuresSince                    ;
  if (copies) try { const h = JSON.parse((await fx(`${copies}/history.json`, 1800)).text); closuresSince = h.since; closures = (h.items                                   ).flatMap(p => { const q = idx.near(p.at, 2); return q ? [{ ...p, km: Math.round(q.km) }] : []; }); } catch { /* no history yet */ }
  const b         = { v: 1, id: "", made: now, from, to, km: Math.round(R.km), hours: R.hours, line: simplify(R.line, total > 1500 ? .5 : total > 400 ? .2 : .08).map(p => [+p[0].toFixed(4), +p[1].toFixed(4)]), refs, roads: roads.map(r => ({ a: +r.a.toFixed(1), b: +r.b.toFixed(1), ref: r.ref })), samples, wx, reports, alerts: alerts.filter(a => a.samples .length).map(a => ({ ...a, rings: [] })), cameras: cams.sort((a, b) => a.km  - b.km ).slice(0, 90), news, sources, coverage, usKm: us, notes, ...(stories.length ? { stories } : {}), ...(closures?.length ? { closures, closuresSince } : {}), ...(sec ? { secAlerts: sec.alerts, secStale: sec.stale } : {}) };
  b.id = Math.random().toString(36).slice(2, 10) + now.toString(36); return b;
}
