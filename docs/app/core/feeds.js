
import { decodePolyline } from "./geo.js";
import { isClosure, textHazard } from "./hazard.js"; import { countryOf, REGION } from "./regions.js";


const str = (x         )         => x === null || x === undefined ? "" : Array.isArray(x) ? x.map(str).filter(Boolean).join(", ") : typeof x === "object" ? "" : String(x).trim();
const num = (x         )              => { const n = typeof x === "string" && x.trim() ? Number(x) : x; return typeof n === "number" && Number.isFinite(n) ? n : null; };
/** 511 sites send Unix seconds; some builds send ISO text. Returns ms or 0. */
export const when = (x         )         => { const n = num(x); if (n) return n > 1e11 ? n : n * 1000; const d = typeof x === "string" ? Date.parse(x) : NaN; return Number.isFinite(d) ? d : 0; };
export const roadNums = (s        )           => [...new Set([...(s || "").matchAll(/\b(\d{1,3})([A-Z]{1,2})?\b/g)].map(m => String(+m[1]) + (m[2] && !/^(KM|M|AM|PM|TH|ST)$/.test(m[2]) ? m[2] : "")))];
const clean = (s        ) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#8217;/g, "’").replace(/&#8216;/g, "‘").replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(+n); } catch { return ""; } }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const list = (j         )        => Array.isArray(j) ? j : [];

/** "Compact snow and Slippery sections" becomes "Compact snow, slippery sections". */
export const tidy = (s        ) => { const p = s.split(/ and |, /i).map(x => x.trim()).filter(Boolean).map((x, i) => i ? (/^[A-Z][a-z]/.test(x) ? x.charAt(0).toLowerCase() : x.charAt(0)) + x.slice(1) : x.charAt(0).toUpperCase() + x.slice(1)); return p.join(", "); };
// ---------- The 511 platform shared by most provinces ----------

export const SITES         = [
  { prov: "AB", name: "511 Alberta", base: "https://511.alberta.ca", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
  { prov: "SK", name: "Saskatchewan Highway Hotline", base: "https://hotline.gov.sk.ca", cond: ["v2/get/winterroads", "v3/get/winterroads"], gone: "Saskatchewan took its public data feed down" },
  { prov: "MB", name: "Manitoba 511", base: "https://www.manitoba511.ca", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
  { prov: "ON", name: "Ontario 511", base: "https://511on.ca", cond: ["v3/get/roadconditions", "v2/get/roadconditions"] },
  { prov: "NB", name: "New Brunswick 511", base: "https://511.gnb.ca", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
  { prov: "NS", name: "Nova Scotia 511", base: "https://511.novascotia.ca", cond: ["v2/get/winterroads", "v3/get/winterroads"] },
  { prov: "PE", name: "Prince Edward Island 511", base: "https://511.gov.pe.ca", cond: ["v2/get/winterroads", "v3/get/winterroads"] },
  { prov: "NL", name: "Newfoundland and Labrador 511", base: "https://511nl.ca", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
  { prov: "YT", name: "Yukon 511", base: "https://511yukon.ca", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
  { prov: "AK", name: "Alaska 511", base: "https://511.alaska.gov", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
  { prov: "AZ", name: "Arizona 511", base: "https://az511.com", cond: [], wzdx: "https://az511.gov/api/wzdx" },
  { prov: "CT", name: "Connecticut 511", base: "https://ctroads.org", cond: [] },
  { prov: "GA", name: "Georgia 511", base: "https://511ga.org", cond: [] },
  { prov: "ID", name: "Idaho 511", base: "https://511.idaho.gov", cond: ["v2/get/winterroads", "v3/get/winterroads"], wzdx: "https://511.idaho.gov/api/wzdx" },
  { prov: "LA", name: "Louisiana 511", base: "https://www.511la.org", cond: [] },
  { prov: "NV", name: "Nevada 511", base: "https://www.nvroads.com", cond: ["v2/get/winterroads", "v3/get/winterroads"], wzdx: "https://www.nvroads.com/api/wzdx" },
  { prov: "UT", name: "Utah 511", base: "https://www.udottraffic.utah.gov", cond: ["v2/get/winterroads", "v3/get/winterroads"], wzdx: "https://udottraffic.utah.gov/api/wzdx" },
  { prov: "WI", name: "Wisconsin 511", base: "https://511wi.gov", cond: ["v3/get/winterroads", "v2/get/winterroads"] },
];
/** For the Setup screen: feeds that need nothing, and places with nothing to connect. */
export const OPEN = [["BC", "DriveBC"], ["QC", "Québec 511"], ["CA", "California (Caltrans)"], ["NM", "New Mexico (NMRoads)"]].map(([prov, name]) => ({ prov, name, state: "open" }));
export const NOFEED = [["NT", "Northwest Territories"], ["OTHER", "Other U.S. states"], ["MX", "Mexico"]].map(([prov, name]) => ({ prov, name, state: "none" }));
export function parseIbiConditions(j         , site      )           {
  return list(j).map((r, i) => {
    const get = (...k          ) => { for (const q of k) if (r[q] !== undefined && r[q] !== null) return r[q]; return undefined; };
    const prim = str(get("Primary Condition", "PrimaryCondition", "Primary Status", "PrimaryStatus", "Condition")), sec = str(get("Secondary Conditions", "SecondaryConditions")), vis = str(get("Visibility")), drift = str(get("Drifting"));
    const text = [prim, sec, vis && !/good|bonne|^n\/?a$|unknown/i.test(vis) ? `Visibility ${vis.toLowerCase()}` : "", /^(yes|true)$/i.test(drift) ? "Drifting snow" : ""].filter(Boolean).join(", ");
    const lines           = (Array.isArray(r.EncodedPolyline) ? r.EncodedPolyline : [r.EncodedPolyline]).filter((x         ) => typeof x === "string" && x);
    const shut = /^closed\b|^fermée?\b|road closed|^closed$/i.test(prim), road = str(r.RoadwayName);
    return { id: `${site.prov}-c${str(r.Id) || i}`, brief: tidy(text), prov: site.prov, road: road && /^\d/.test(road) ? `Highway ${road}` : road || str(r.LocationDescription), kind: shut ? "closed" : "condition", text: `${text || "No condition given"}${r.LocationDescription ? ` (${str(r.LocationDescription)})` : ""}`, hazard: shut ? 99 : textHazard(text), path: lines.flatMap(l => decodePolyline(l)), updated: when(r.LastUpdated), source: site.name, url: site.base }          ;
  }).filter(r => r.path.length);
}
export function parseIbiEvents(j         , site      )           {
  return list(j).map((r, i) => {
    const text = clean(str(r.Description) || str(r.Details)), type = str(r.EventType), sub = str(r.EventSubType), shut = r.IsFullClosure === true || str(r.IsFullClosure) === "true";
    const lat = num(r.Latitude), lon = num(r.Longitude), la2 = num(r.LatitudeSecondary), lo2 = num(r.LongitudeSecondary);
    let path = r.EncodedPolyline ? decodePolyline(str(r.EncodedPolyline)) : []; if (!path.length && lat !== null && lon !== null) { path = [[lat, lon]]; if (la2 && lo2) path.push([la2, lo2]); }
    const kind = shut ? "closed" : /accident|incident/i.test(type) ? "incident" : /roadwork|construct/i.test(type) ? "work" : "incident", road = str(r.RoadwayName);
    const h = shut ? 99 : Math.max(textHazard(text), kind === "incident" && /accident|incident/i.test(type) ? 22 : 4);
    return { id: `${site.prov}-e${str(r.ID ?? r.Id) || i}`, brief: text.split(/[.;]/)[0], prov: site.prov, dir: dirOf(r.DirectionOfTravel), road: road && /^\d/.test(road) ? `Highway ${road}` : road || "This road", kind, text: text || sub || type, hazard: kind === "work" ? Math.min(h, 14) : h, path, updated: when(r.LastUpdated), start: when(r.StartDate) || undefined, end: when(r.PlannedEndDate) || undefined, source: site.name, url: site.base }          ;
  }).filter(r => r.path.length);
}
export function parseIbiCameras(j         , site      )           {
  return list(j).flatMap((c)           => {
    const lat = num(c.Latitude), lon = num(c.Longitude); if (!lat || !lon) return [];
    const views = Array.isArray(c.Views) && c.Views.length ? c.Views : [{ Id: c.Id, Url: c.Url, Status: c.Status }];
    return views.filter((v     ) => /^https:\/\//.test(str(v?.Url)) && !/disabled/i.test(str(v?.Status))).map((v     ) => ({ id: `${site.prov}-${c.Id}-${v.Id ?? 0}`, prov: site.prov, name: str(c.Location ?? c.Name) || str(v.Description) || "Highway camera", road: str(c.Roadway ?? c.RoadwayName), lat, lon, img: str(v.Url), page: site.base }));
  });
}
const geo = (g     )       => (g?.type === "Point" ? [g.coordinates] : g?.type === "LineString" ? g.coordinates : g?.type === "MultiLineString" || g?.type === "Polygon" ? g.coordinates.flat() : []).map((c          ) => [c[1], c[0]]      );
const dirOf = (s         )                     => { const m = str(s).match(/^(north|south|east|west|n|s|e|w)(bound)?$/i); return m ? m[1][0].toUpperCase() : undefined; };
// ---------- Work zone data exchange, used by several U.S. states ----------
/** `full` states publish every kind of event this way; the rest publish work zones only. */
export function parseWzdx(j     , prov        , source        , url        , now        )           {
  return list(j?.features).flatMap((f, i)           => { const p = f.properties || {}, d = p.core_details || {}, t = str(d.event_type), text = clean(str(d.description)).split(/\.?\s+Start time:/)[0] || str(d.name) || t, imp = str(p.vehicle_impact || d.vehicle_impact), road = str(d.road_names) || str(d.name), start = when(p.start_date), end = when(p.end_date);
    if (end && end < now - 36e5 || start > now + 3 * 864e5 || /\bramps?\b|rest area|weigh station/i.test(road + " " + text.slice(0, 60))) return []; const work = /work-zone|construct|roadwork/i.test(t), shut = imp === "all-lanes-closed" && !work || /^(seasonal )?closure$/i.test(t), path = geo(f.geometry); if (!path.length) return [];
    const h = shut ? 99 : imp === "all-lanes-closed" ? 62 : Math.max(textHazard(text), textHazard(t), work ? 4 : 10); return [{ id: `${prov}-w${str(p.road_event_id ?? f.id) || i}`, prov, road: road || "This road", kind: shut ? "closed" : work ? "work" : /condition/i.test(t) ? "condition" : "incident", brief: shut ? undefined : imp === "all-lanes-closed" ? "Full closure for roadwork, expect a detour" : tidy(text.split(/[.;]/)[0]).slice(0, 90), text, hazard: work && imp !== "all-lanes-closed" ? Math.min(h, 14) : h, path, updated: when(p.update_date || d.update_date) || now, start: start || undefined, end: end || undefined, dir: dirOf(str(d.direction).replace("bound", "")), source, url }]; });
}
// ---------- California ----------
export const calDistricts                   = [[1, { s: 38.7, n: 42.1, w: -124.5, e: -122.2 }], [2, { s: 39.7, n: 42.1, w: -123.9, e: -119.9 }], [3, { s: 38, n: 40.2, w: -122.5, e: -119.8 }], [4, { s: 36.8, n: 38.9, w: -123.6, e: -121.1 }], [5, { s: 34.3, n: 37.3, w: -122.4, e: -119.4 }], [6, { s: 34.7, n: 37.8, w: -121, e: -117.6 }], [7, { s: 33.7, n: 34.9, w: -119.5, e: -117.6 }], [8, { s: 33.4, n: 35.9, w: -117.9, e: -114.1 }], [9, { s: 34.8, n: 38.7, w: -119.7, e: -115.6 }], [10, { s: 36.7, n: 38.9, w: -121.6, e: -119.2 }], [11, { s: 32.5, n: 33.6, w: -117.7, e: -114.4 }], [12, { s: 33.3, n: 34, w: -118.2, e: -117.4 }]];
const CAL = "https://quickmap.dot.ca.gov";
export function parseCalChains(j     )           {
  return list(j?.data).flatMap((r)           => { const c = r.cc, l = c?.location, st = str(c?.statusData?.status).toUpperCase(); if (!l || str(c.inService) !== "true" || !["R-1", "R-2", "R-3", "TS", "ROAD CLOSED"].includes(st)) return []; const la = num(l.latitude), lo = num(l.longitude); if (!la || !lo) return []; const shut = st === "ROAD CLOSED";
    const say                         = { "R-1": "Chains or snow tires required (R1)", "R-2": "Chains required, except four-wheel drive with snow tires (R2)", "R-3": "Chains required on every vehicle (R3)", TS: "Trucks being checked for chains" }; return [{ id: "CA-cc" + str(c.index), prov: "CA", road: str(l.route), kind: shut ? "closed" : "condition", brief: say[st], text: shut ? `${str(l.route)} closed at ${str(l.locationName)}` : `${say[st]} at ${str(l.locationName)}`, hazard: shut ? 99 : { "R-1": 30, "R-2": 46, "R-3": 74, TS: 16 }[st] , path: [[la, lo]], updated: 0, dir: dirOf(l.direction), source: "Caltrans", url: CAL }]; });
}
export function parseCalClosures(j     , now        )           {
  return list(j?.data).flatMap((r)           => { const l = r.lcs, c = l?.closure, b = l?.location?.begin, e = l?.location?.end, t = c?.closureTimestamp; if (!c || !b || !t || c.typeOfClosure !== "Full" || !/^(Mainline|Conventional Hwy)$/.test(str(c.facility))) return []; const st = when(t.closureStartEpoch), en = str(t.isClosureEndIndefinite) === "true" ? 0 : when(t.closureEndEpoch); if (en && en < now || st > now + 3 * 864e5) return [];
    const a     = [num(b.beginLatitude) || 0, num(b.beginLongitude) || 0], z     = [num(e?.endLatitude) || 0, num(e?.endLongitude) || 0]; if (!a[0]) return []; const planned = /work|paving|maint|construct|repair|bridge|striping|sign|electr|drain|landscap|utility|sweep|barrier|guard/i.test(str(c.typeOfWork));
    return [{ id: "CA-l" + str(l.index), prov: "CA", road: str(b.beginRoute), kind: planned ? "incident" : "closed", brief: planned ? "Full closure for roadwork, expect a detour" : undefined, text: `${str(b.beginRoute)} ${str(l.location.travelFlowDirection).toLowerCase()}bound closed near ${str(b.beginNearbyPlace)} (${str(c.typeOfWork).toLowerCase()})`, hazard: planned ? 62 : 99, path: z[0] ? [a, z] : [a], updated: when(l.recordTimestamp?.recordEpoch), start: st || undefined, end: en || undefined, dir: dirOf(l.location.travelFlowDirection), source: "Caltrans", url: CAL }]; });
}
export function parseCalCams(j     )           { return list(j?.data).flatMap((r)           => { const c = r.cctv, l = c?.location, img = str(c?.imageData?.static?.currentImageURL), la = num(l?.latitude), lo = num(l?.longitude); return c && str(c.inService) === "true" && la && lo && /^https:/.test(img) ? [{ id: "CA-" + str(l.district) + "-" + str(c.index), prov: "CA", name: str(l.locationName), road: str(l.route), lat: la, lon: lo, img, page: CAL }] : []; }); }
// ---------- U.S. National Weather Service ----------
export function parseNws(j     )          {
  return list(j?.features).filter(f => DRIVE.test(str(f.properties?.event)) && str(f.properties?.status || "Actual") === "Actual" && !/marine|small craft|gale|surf|beach|rip current|fire weather|red flag|hydrologic/i.test(str(f.properties?.event))).map((f, i) => { const p = f.properties, n = str(p.event), soft = /cold|air quality|smoke|chill/i.test(n) ? .5 : 1, base = /emergency/i.test(n) ? 80 : /blizzard|ice storm|tornado|hurricane|extreme wind|snow squall/i.test(n) && /warning/i.test(n) ? 66 : /warning/i.test(n) ? 44 : /watch/i.test(n) ? 20 : /advisory/i.test(n) ? 24 : 8;
    return { id: str(p.id ?? f.id) || "n" + i, name: n, area: str(p.areaDesc).split(";").slice(0, 3).join(",").slice(0, 120), colour: str(p.severity).toLowerCase(), hazard: Math.round(base * soft), text: clean(`${str(p.headline)}. ${str(p.description)}`).slice(0, 1500), from: when(p.onset || p.effective), to: when(p.ends || p.expires) || Date.now() + 12 * 36e5, rings: [], url: "https://www.weather.gov/alerts" }; });
}
// ---------- News beyond Canada, from the open GDELT index ----------
export function gdeltUrl(country             , codes          )         {
  const st = codes.filter(c => countryOf(c) === country).slice(0, 5).map(c => `"${REGION[c].name}"`), what = country === "US" ? '("highway closed" OR "interstate closed" OR "road closed" OR blizzard OR "highway reopens")' : '(narcobloqueo OR narcobloqueos OR "bloqueo carretero" OR "cierre de carretera" OR "autopista cerrada")';
  return `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(`${what} ${st.length > 1 ? `(${st.join(" OR ")})` : st[0]} sourcecountry:${country}`)}&mode=artlist&format=json&timespan=2d&maxrecords=60&sort=datedesc`;
}
export function parseGdelt(j     , codes          )                              {
  if (!j || typeof j !== "object") throw new Error("unexpected reply"); return list(j.articles).filter(a => /^https:\/\//.test(str(a.url))).map(a => { const d = str(a.seendate).replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z"), t = clean(str(a.title)), hit = codes.find(c => t.toLowerCase().includes(REGION[c].name.toLowerCase())); return { title: t, desc: "", link: str(a.url), at: Date.parse(d) || 0, outlet: str(a.domain), prov: hit || codes[0] }; });
}
// ---------- British Columbia ----------
export function parseOpen511(j     )           {
  return list(j?.events).map(e => {
    const g = e.geography || {}, co        = g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.type === "MultiLineString" ? g.coordinates.flat() : [];
    const roads = list(e.roads), text = clean(str(e.description)).replace(/\s*(Last|Next) update:.*$/i, ""), shut = roads.some(r => r.state === "CLOSED"), t = str(e.event_type);
    const iv = str(list(e.schedule?.intervals)[0]).split("/"), z = (s        ) => s ? when(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : s + "Z") : 0;
    const kind = shut ? "closed" : t === "ROAD_CONDITION" ? "condition" : t === "CONSTRUCTION" ? "work" : "incident";
    // The conditions come before "between ..."; reading only that part keeps place names like "Slide Creek" out of it.
    const lead = t === "ROAD_CONDITION" || t === "CONSTRUCTION" ? text.split(/ (between|from|at|near|on) /i)[0] : text;
    const h = shut ? 99 : Math.max(textHazard(lead), e.severity === "MAJOR" ? 34 : t === "INCIDENT" ? 14 : 4);
    const brief = tidy(t === "ROAD_CONDITION" ? lead : text.split(/[.;]| between /)[0]);
    return { id: "BC-" + str(e.id).split("/").pop(), dir: dirOf(roads.find(r => r.state === "CLOSED")?.direction ?? roads[0]?.direction), brief, prov: "BC", road: str(roads[0]?.name) || "This road", kind, text, hazard: kind === "work" && e.severity !== "MAJOR" ? Math.min(h, 14) : h, path: co.filter(c => Array.isArray(c) && c.length > 1).map(c => [c[1], c[0]]      ), updated: when(e.updated), start: z(iv[0]) || undefined, end: z(iv[1]) || undefined, source: "DriveBC", url: "https://www.drivebc.ca" }          ;
  }).filter(r => r.path.length);
}
export function parseBcCams(j         )           {
  return list(j).filter(c => c.is_on !== false && c.should_appear !== false && c.location?.coordinates).map(c => ({ id: "BC-" + c.id, prov: "BC", name: str(c.name), road: str(c.highway_display), lat: c.location.coordinates[1], lon: c.location.coordinates[0], img: `https://www.drivebc.ca/images/${Number(c.id)}.jpg`, page: `https://www.drivebc.ca/cameras/${Number(c.id)}`, updated: when(c.last_update_modified) || undefined, stale: !!(c.marked_stale || c.marked_delayed) }));
}
// ---------- Québec ----------
/** Québec timestamps carry no zone; they are Eastern local time. */
export function eastern(s        )         { const u = Date.parse(s + "Z"); if (!Number.isFinite(u)) return 0; try { const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(u)); const g = (t        ) => +p.find(x => x.type === t) .value; return u + (u - Date.UTC(g("year"), g("month")-1, g("day"), g("hour") % 24, g("minute"))); } catch { return u + 5 * 3600e3; } }
const QC = "Québec 511", QU = "https://www.quebec511.info";
export function parseQcConditions(j     )           {
  return list(j?.features).map((f, i) => { const p = f.properties || {}, st = str(p.DescriptionEtatChausseeEN || p.DescriptionEtatChausseeFR), vis = str(p.DescriptionVisibiliteEN), text = [st, vis && !/good/i.test(vis) ? `Visibility ${vis.toLowerCase()}` : "", p.IndicateurPresenceLamesNeige === "O" ? "Drifting snow" : ""].filter(Boolean).join(", "), shut = /^closed|^fermée?/i.test(st);
    return { id: "QC-c" + (p.NumeroSegment ?? i), brief: tidy(text), prov: "QC", road: `Route ${str(p.NumeroRoute)}`, kind: shut ? "closed" : "condition", text: `${text} (${str(p.LocalisationDebutEN)} to ${str(p.LocalisationFinEN)})`, hazard: shut ? 99 : textHazard(text), path: geo(f.geometry), updated: eastern(str(p.EnVigueurDepuis)), source: QC, url: QU }          ; }).filter(r => r.path.length);
}
export function parseQcEvents(j     )           {
  return list(j?.features).map((f, i) => { const p = f.properties || {}, where = clean(str(p.localisation)), low = where.match(/hauteur libre[^.]*?(\d+[,.]\d+)\s*m/i), e = low ? `Height limit ${low[1].replace(",", ".")} m` : clean(str(p.entrave)), shut = /^fermeture/i.test(e) && !/voie|accès|bretelle/i.test(e), text = [e, where, str(p.cause) && `Cause : ${clean(str(p.cause))}`].filter(Boolean).join(". "), nr = str(p.numeroRoute).replace(/^0+/, "");
    return { id: "QC-e" + (p.identifiant ?? i), brief: e, prov: "QC", road: nr ? `Route ${nr}` : "Local road", kind: shut ? "closed" : /travaux/i.test(str(p.cause)) ? "work" : "incident", text, hazard: shut ? 99 : low ? 6 : Math.max(8, textHazard(text)), path: geo(f.geometry), updated: eastern(str(p.enVigueurDepuis)), source: QC, url: QU }          ; }).filter(r => r.path.length);
}
export function parseQcCams(j     )           { return list(j?.features).map(f => { const p = f.properties || {}, c = f.geometry?.coordinates || []; return { id: "QC-" + p.IDEcamera, prov: "QC", name: str(p.DescriptionLocalisationEn || p.DescriptionLocalisationFr), road: str(p.NumeroRoute).replace(/^0+/, ""), lat: c[1], lon: c[0], page: str(p.URL_FLUX_DONNEE) }; }).filter(c => num(c.lat) !== null && /^https:/.test(c.page)); }
// ---------- Environment Canada alerts ----------
const DRIVE = /flood|snow|blizzard|winter|ice|icing|freez|fog|wind|rain|squall|storm|thunder|tornado|hurricane|cold|smoke|air quality|flash|arctic|tropical|dust/i;
export function parseAlerts(j     )          {
  return list(j?.features).filter(f => { const p = f.properties || {}; return DRIVE.test(str(p.alert_name_en)) && !/ended|cancel|expired/i.test(str(p.status ?? p.status_en)); }).map((f, i) => {
    const p = f.properties, c = str(p.risk_colour_en).toLowerCase(), n = str(p.alert_name_en), g = f.geometry, soft = /cold|air quality|smoke/i.test(n) ? .5 : 1;
    const base = c === "red" ? 66 : c === "orange" ? 46 : c === "yellow" ? 26 : /warning/i.test(n) ? 36 : /watch|advisory/i.test(n) ? 20 : 8;
    const extra = /blizzard|freezing rain|snow ?squall|flash freeze/i.test(n) ? 12 : 0;
    const polys = g?.type === "Polygon" ? [g.coordinates] : g?.type === "MultiPolygon" ? g.coordinates : [];
    return { id: str(p.id ?? f.id) || "a" + i, name: n.charAt(0).toUpperCase() + n.slice(1), area: str(p.feature_name_en), colour: c, hazard: Math.round((base + extra) * soft), text: clean(str(p.alert_text_en)).slice(0, 1500), from: when(p.validity_datetime) || when(p.publication_datetime), to: when(p.event_end_datetime) || when(p.expiration_datetime) || Date.now() + 12 * 3600e3, rings: polys.map((q     ) => q[0].map((x          ) => [x[1], x[0]]      )), url: "https://weather.gc.ca/warnings/index_e.html" };
  });
}
// ---------- Weather ----------
export function parseWx(j     )       {
  return (Array.isArray(j) ? j : [j]).map(o => { const h = o?.hourly || {}, a = (k        ) => list(h[k]).map(num); const rain = a("rain"), sh = a("showers"); return { t: list(h.time).map((t        ) => Date.parse(t + "Z")), temp: a("temperature_2m"), snow: a("snowfall"), rain: rain.map((x, i) => x === null ? null : x + (sh[i] || 0)), vis: a("visibility"), gust: a("wind_gusts_10m"), code: a("weather_code"), depth: a("snow_depth"), day: a("is_day") }; });
}
// ---------- News ----------
export const NEWS                                     = {
  BC: [["Global News", "https://globalnews.ca/bc/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-britishcolumbia"]],
  AB: [["Global News", "https://globalnews.ca/calgary/feed/"], ["Global News", "https://globalnews.ca/edmonton/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-calgary"]],
  SK: [["Global News", "https://globalnews.ca/saskatoon/feed/"], ["Global News", "https://globalnews.ca/regina/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-saskatchewan"]],
  MB: [["Global News", "https://globalnews.ca/winnipeg/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-manitoba"]],
  ON: [["Global News", "https://globalnews.ca/toronto/feed/"], ["Global News", "https://globalnews.ca/ottawa/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-sudbury"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-thunderbay"]],
  QC: [["Global News", "https://globalnews.ca/montreal/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-montreal"]],
  NB: [["Global News", "https://globalnews.ca/new-brunswick/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-newbrunswick"]],
  NS: [["Global News", "https://globalnews.ca/halifax/feed/"], ["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-novascotia"]],
  PE: [["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-pei"]], NL: [["CBC", "https://www.cbc.ca/webfeed/rss/rss-canada-newfoundland"]],
  YT: [["CBC North", "https://www.cbc.ca/webfeed/rss/rss-canada-north"]], NT: [["CBC North", "https://www.cbc.ca/webfeed/rss/rss-canada-north"]], NU: [["CBC North", "https://www.cbc.ca/webfeed/rss/rss-canada-north"]],
};
export function parseRss(xml        , outlet        , prov        )                                                                                            {
  if (!/<(rss|feed)\b/i.test(xml)) throw new Error("not a news feed");
  return [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(m => { const g = (t        ) => { const x = m[0].match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, "i")); return x ? x[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "") : ""; }; return { title: clean(g("title")), desc: clean(g("description")).slice(0, 600), link: clean(g("link")), at: Date.parse(g("pubDate")) || 0, outlet, prov }; }).filter(x => x.title && /^https:\/\//.test(x.link));
}
const ROADISH = /carretera|autopista|bloqueo|interstate|\bI-\d+|highway|hwy\b|trans-canada|coquihalla|autoroute|\broads?\b|motorist|travel (not|advis)|traffic|commut|driving condition/i, TROUBLE = /bloqueo|cierre|cerrada|accidente|volcadura|clos(ed|ure|es)|shut|crash|collision|pile-?up|storm|snow|blizzard|\bice\b|icy|freezing|strand|ditch|re-?open|avalanche|washout|flood|wildfire|evacuat|jackknif|travel not|slippery|fog/i;
/** Keeps stories about this route, then checks each claim against the official feed. */
export function checkNews(items                             , refs          , towns          , provs          , closures                    , live             , now        )         {
  const num2 = new Set(refs.flatMap(roadNums)), seen = new Set        (), shut = new Set(closures.flatMap(c => roadNums(c.road)));
  const out         = [];
  for (const it of items) {
    if (!it.at || now - it.at > 40 * 3600e3 || !provs.includes(it.prov)) continue; const t = `${it.title}. ${it.desc}`; if (!ROADISH.test(t) || !TROUBLE.test(t)) continue;
    const key = it.title.toLowerCase().replace(/\W/g, "").slice(0, 60); if (seen.has(key)) continue;
    const said = roadNums([...t.matchAll(/(?:interstate|i-(?=\d)|carretera|autopista|highways?|hwys?\.?|autoroutes?|routes?)\s+((?:\d{1,3}[A-Z]?(?:,| and | & )?\s*)+)/gi)].map(m => m[1]).join(" ")), hit = said.filter(n => num2.has(n)), place = towns.filter(x => x.length > 3 && new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(t));
    const wide = /travel not|province[- ]wide|across (the )?(province|\w+ (sask|alberta|manitoba))|storm|blizzard/i.test(it.title); if (!hit.length && !place.length && !wide) continue; if (said.length && !hit.length) continue; seen.add(key);
    const re = /re-?open/i.test(it.title), cl = !re && isClosure(it.title); let status                 = "related", note = "Related to this route";
    if ((re || cl) && hit.length) { const off = hit.some(n => shut.has(n)), can = live.has(it.prov);
      if (!can) { status = "uncheckable"; note = "Can’t check: no official feed connected here"; } else if (cl) { status = off ? "confirmed" : "unconfirmed"; note = off ? "Matches the official road feed" : "Not in the official feed right now"; } else { status = off ? "conflict" : "reopened"; note = off ? "News says open, but the official feed still shows a closure" : "Reopened, and the official feed agrees"; } }
    out.push({ title: it.title, link: it.link, at: it.at, outlet: it.outlet, prov: it.prov, status, note, score: hit.length * 3 + place.length + (cl || re ? 2 : 0) - (now - it.at) / 864e5 });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}
// ---------- Loading a province, with its status ----------
const MIN = 60;
async function first(fx         , urls          , ttl        ) { let err         ; for (const u of urls) try { const r = await fx(u, ttl); const j = JSON.parse(r.text); if (!Array.isArray(j)) throw new Error(str(j?.Message ?? j?.message) || "unexpected reply"); return { j, r }; } catch (e) { err = e; } throw err; }

export async function loadProvince(prov        , box      , fx         , keys      , use                                   )                    {
  const out           = { reports: [], cameras: [], sources: [] };
  const run = async (id        , name        , site        , fn                                                          ) => {
    try { const r = await fn(); out.sources.push({ id, name, prov, site, state: r.stale ? "stale" : "live", at: r.at, count: r.n }); } catch (e) { out.sources.push({ id, name, prov, site, state: "error", note: String((e         )?.message || e).replace(/key=[^&\s]+/g, "key=…").slice(0, 120) }); } };
  if (prov === "BC") {
    await Promise.all([
      run("road-BC", "DriveBC road events", "https://www.drivebc.ca", async () => { let off = 0, at = Date.now(), stale = false, n = 0; const bb = [box.w, box.s, box.e, box.n].map(x => x.toFixed(2)).join(","); for (;;) { const r = await fx(`https://api.open511.gov.bc.ca/events?format=json&status=ACTIVE&limit=500&offset=${off}&bbox=${bb}`, 4 * MIN), j = JSON.parse(r.text); if (!Array.isArray(j?.events)) throw new Error("unexpected reply"); out.reports.push(...parseOpen511(j)); n += j.events.length; at = Math.min(at, r.at); stale ||= r.stale; if (j.events.length < 500 || off > 3000) break; off += 500; } return { n, at, stale }; }),
      run("cam-BC", "DriveBC cameras", "https://www.drivebc.ca/cameras", async () => { const r = await fx("https://www.drivebc.ca/api/webcams/", 30 * MIN), c = parseBcCams(JSON.parse(r.text)); out.cameras.push(...c); return { n: c.length, at: r.at, stale: r.stale }; })]);
  } else if (prov === "QC") {
    const u = (t        ) => `https://ws.mapserver.transports.gouv.qc.ca/swtq?service=wfs&version=2.0.0&request=getfeature&typename=ms:${t}&srsname=EPSG:4326&outputformat=geojson`;
    const q = async (t        , ttl        ) => { const r = await fx(u(t), ttl), j = JSON.parse(r.text); if (!Array.isArray(j?.features)) throw new Error("unexpected reply"); return { r, j }; };
    await Promise.all([
      run("road-QC", "Québec 511 closures", QU, async () => { const { r, j } = await q("evenements", 4 * MIN), x = parseQcEvents(j); out.reports.push(...x); return { n: x.length, at: r.at, stale: r.stale }; }),
      run("cond-QC", "Québec 511 winter conditions", QU, async () => { const { r, j } = await q("conditions_routieres", 6 * MIN), x = parseQcConditions(j); out.reports.push(...x); return { n: x.length, at: r.at, stale: r.stale }; }),
      run("cam-QC", "Québec 511 cameras", QU, async () => { const { r, j } = await q("infos_cameras", 12 * 60 * MIN), x = parseQcCams(j); out.cameras.push(...x); return { n: x.length, at: r.at, stale: r.stale }; })]);
  } else if (prov === "CA") {
    const ds = calDistricts.filter(([, b]) => b.s < box.n && b.n > box.s && b.w < box.e && b.e > box.w).map(([d]) => d).filter(d => !use || use(d)), p2 = (d        ) => String(d).padStart(2, "0"), u = (d        , k        ) => `https://cwwp2.dot.ca.gov/data/d${d}/${k}/${k}StatusD${p2(d)}.json`;
    const all = async (k        , ttl        , f                    , skip           = []) => { let at = Date.now(), stale = false, n = 0; await Promise.all(ds.filter(d => !skip.includes(d)).map(async d => { const r = await fx(u(d, k), ttl), j = JSON.parse(r.text); if (!Array.isArray(j?.data)) throw new Error("unexpected reply"); n += f(j); at = Math.min(at, r.at); stale ||= r.stale; })); return { n, at, stale }; };
    await Promise.all([run("road-CA", "Caltrans closures", CAL, () => all("lcs", 5 * MIN, j => { const x = parseCalClosures(j, Date.now()); out.reports.push(...x); return x.length; })), run("cond-CA", "Caltrans chain controls", CAL, () => all("cc", 5 * MIN, j => { const x = parseCalChains(j); out.reports.push(...x); return x.length; }, [4, 5, 12])), run("cam-CA", "Caltrans cameras", CAL, () => all("cctv", 60 * MIN, j => { const x = parseCalCams(j); out.cameras.push(...x); return x.length; }))]);
  } else if (prov === "NM") {
    await run("road-NM", "New Mexico NMRoads", "https://nmroads.com", async () => { const r = await fx("https://nmroads.com/nmroads.json", 5 * MIN), j = JSON.parse(r.text); if (!Array.isArray(j?.features)) throw new Error("unexpected reply"); const x = parseWzdx(j, "NM", "NMRoads", "https://nmroads.com", Date.now()); out.reports.push(...x); return { n: x.length, at: r.at, stale: r.stale }; });
  } else {
    const s = SITES.find(x => x.prov === prov);
    if (!s) { out.sources.push({ id: "road-" + prov, name: prov === "NT" ? "Northwest Territories highways" : `Road reports in ${REGION[prov]?.name || "this area"}`, prov, state: "none", note: countryOf(prov) === "US" ? "No open feed connected yet" : "No public data feed exists for this territory", site: prov === "NT" ? "https://www.inf.gov.nt.ca/en/highway-conditions" : countryOf(prov) === "US" ? "https://ops.fhwa.dot.gov/Weather/resources/links.htm" : undefined }); return out; }
    const key = keys[prov], k = key ? `&key=${encodeURIComponent(key)}` : "", U = (p        ) => `${s.base}/api/${p}?format=json&lang=en${k}`;
    if (!key && s.gone) { out.sources.push({ id: "road-" + prov, name: s.name, prov, state: "none", site: s.base, note: s.gone }); return out; }
    // Work zones only, so it helps but never counts as a road report.
    if (!key && s.wzdx) await run("work-" + prov, `${s.name} work zones`, s.base, async () => { const r = await fx(s.wzdx , 10 * MIN), j = JSON.parse(r.text); if (!Array.isArray(j?.features)) throw new Error("unexpected reply"); const x = parseWzdx(j, prov, s.name, s.base, Date.now()); out.reports.push(...x); return { n: x.length, at: r.at, stale: r.stale }; });
    if (!key) { out.sources.push({ id: "road-" + prov, name: s.name, prov, state: "needs-key", site: s.base + "/developers/doc", note: "Needs a free developer key" }); return out; }
    await run("road-" + prov, s.name + " closures and incidents", s.base, async () => { const { j, r } = await first(fx, [U("v2/get/event")], 4 * MIN), x = parseIbiEvents(j, s); out.reports.push(...x); return { n: x.length, at: r.at, stale: r.stale }; });
    if (s.cond.length) await run("cond-" + prov, s.name + " road conditions", s.base, async () => { const { j, r } = await first(fx, s.cond.map(U), 6 * MIN), x = parseIbiConditions(j, s); out.reports.push(...x); return { n: x.length, at: r.at, stale: r.stale }; });
    await run("cam-" + prov, s.name + " cameras", s.base, async () => { const { j, r } = await first(fx, [U("v2/get/cameras")], 6 * 60 * MIN), x = parseIbiCameras(j, s); out.cameras.push(...x); return { n: x.length, at: r.at, stale: r.stale }; });
  }
  return out;
}
