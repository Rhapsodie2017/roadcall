// The iPhone version runs in Safari, which blocks road sites that don't allow other pages to read them.
// A scheduled job copies those open feeds next to the app; every copy carries the time it was fetched, and the app shows that time.
import { calDistricts, NEWS, SITES } from "./feeds.js";
export const MIRROR_MAX = 3 * 36e5, FRESH = 40 * 6e4;
const EC = "https://api.weather.gc.ca/collections/weather-alerts/items?f=json", cal = (d        , k        ) => `https://cwwp2.dot.ca.gov/data/d${d}/${k}/${k}StatusD${String(d).padStart(2, "0")}.json`, BC = "https://api.open511.gov.bc.ca/events", qc = (t        ) => `https://ws.mapserver.transports.gouv.qc.ca/swtq?service=wfs&version=2.0.0&request=getfeature&typename=ms:${t}&srsname=EPSG:4326&outputformat=geojson`;
/** Everything the job copies. British Columbia is stored whole and cut into pages when read. */
export const MIRRORED           = [...new Set([BC, EC + "&limit=1000", "https://www.drivebc.ca/api/webcams/", ...["evenements", "conditions_routieres", "infos_cameras"].map(qc), ...calDistricts.flatMap(([d]) => ["lcs", "cc", "cctv"].filter(k => k !== "cc" || ![4, 5, 12].includes(d)).map(k => cal(d, k))), "https://nmroads.com/nmroads.json", ...SITES.flatMap(s => s.wzdx ? [s.wzdx] : []), ...Object.values(NEWS).flat().map(n => n[1]), "https://mx.usembassy.gov/category/alert/feed/", "https://data.international.gc.ca/travel-voyage/cta-cap-MX.json", "https://travel.state.gov/_res/rss/TAsTWs.xml"])];
/** Feeds that need a developer key. The job holds the keys as GitHub secrets. Copies are filed under the address without its key. */
export const KEYED = SITES.filter(s => !s.gone).map(s => ({ prov: s.prov, urls: [["v2/get/event"], s.cond, ["v2/get/cameras"]].map(g => g.map(p => `${s.base}/api/${p}?format=json&lang=en`)).filter(g => g.length) }));
const SHARED = new Set(KEYED.flatMap(k => k.urls.flat())); export const bare = (u        ) => u.replace(/&key=[^&]*/, "");
const base = (u        ) => u.startsWith(BC) ? BC : u.startsWith(EC) ? EC + "&limit=1000" : u, SET = new Set(MIRRORED);
export const mirrorName = (u        )                => { const b = base(u); return SET.has(b) || SHARED.has(b) ? b.replace(/^https:\/\//, "").replace(/[^a-z0-9]+/gi, "-").slice(0, 120) + ".json" : null; };
export const wrap = (text        , at        ) => JSON.stringify({ at, text });
/** Reads a stored copy. Throws when it is too old to rely on, so the app says the feed isn't answering. */
export function unwrap(url        , body        , now = Date.now())                                               {
  const j = JSON.parse(body); if (typeof j?.text !== "string" || !(j.at > 0)) throw new Error("unexpected reply"); if (now - j.at > MIRROR_MAX) throw new Error("saved copy is too old");
  let text         = j.text; if (url.startsWith(BC)) { const q = new URL(url).searchParams, off = +(q.get("offset") || 0), lim = +(q.get("limit") || 500); text = JSON.stringify({ events: JSON.parse(text).events.slice(off, off + lim) }); }
  return { text, at: j.at, stale: now - j.at > FRESH };
}
