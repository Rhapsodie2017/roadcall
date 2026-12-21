// Government travel advice for Mexico, state by state. This is a dated copy: the app also looks for newer versions and says so when it finds one.
// It never claims an area is safe, and it can't see cartel activity as it happens.

import { km } from "./geo.js";                                            import { parseRss } from "./feeds.js"; import { REGION, regionName } from "./regions.js";
export const US_DATE = "2026-05-29", CA_DATE = "2026-12-03", US_URL = "https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories/mexico-travel-advisory.html", CA_URL = "https://travel.gc.ca/destinations/mexico", ALERTS_URL = "https://mx.usembassy.gov/category/alert/";
// us: U.S. State Department level. ca: true where Canada says avoid non-essential travel. More: what the advice says about driving there.
const S                                                                            = {
  COL: { us: 4, ca: true, why: "terrorism, crime and kidnapping" }, GRO: { us: 4, ca: true, why: "terrorism, crime and kidnapping", more: "Armed groups run their own roadblocks. All of the state is off limits to U.S. government staff, Acapulco included." },
  MIC: { us: 4, ca: true, why: "terrorism and crime", more: "U.S. government staff may only pass through on toll Highway 15D." }, SIN: { us: 4, ca: true, why: "terrorism and crime", more: "Canada reports armed groups stopping vehicles on the Culiacán to Mazatlán highway. Both governments limit visits to a few areas reached by air or sea, not by road." },
  TAM: { us: 4, ca: true, why: "terrorism, crime and kidnapping", more: "U.S. government staff may not drive between cities here on interior highways." }, ZAC: { us: 4, ca: true, why: "terrorism and crime", more: "U.S. government staff may reach Zacatecas city only by air." },
  BCN: { us: 3, why: "terrorism, crime and kidnapping", more: "Stay on main highways. The Mexicali Valley is restricted for U.S. government staff." }, CHP: { us: 3, ca: true, why: "terrorism and crime" },
  CHH: { us: 3, ca: true, why: "terrorism, crime and kidnapping", more: "The Copper Canyon is off limits to U.S. government staff." }, GUA: { us: 3, ca: true, why: "terrorism, crime and kidnapping", more: "Both governments single out Highway 45D and everything south of it, including Celaya, Salamanca and Irapuato." },
  JAL: { us: 3, why: "terrorism, crime and kidnapping", more: "Canada advises against non-essential travel within 50 km of Michoacán." }, MOR: { us: 3, why: "terrorism and crime" },
  SON: { us: 3, ca: true, why: "terrorism and crime", more: "U.S. government staff drive between Nogales and Hermosillo only in daylight, and only on Highway 15." },
  COA: { us: 2, why: "terrorism and crime", more: "The U.S. text says to reconsider travel, and keeps its staff out of the area north of Highways 53 and 23." }, DUR: { us: 2, why: "terrorism and crime", more: "U.S. government staff may not go west or south of Highway 45." },
  NLE: { us: 2, why: "terrorism, crime and kidnapping", more: "Avoid Highways 85, 85D, 54, 40 and 40D between the border and Monterrey after dark. Drivers have been robbed there even in daylight." }, OAX: { us: 2, why: "terrorism and crime", more: "The Isthmus, including Juchitán and Salina Cruz, and Highway 200 near Guerrero are off limits to U.S. government staff." },
  NAY: { us: 2, why: "terrorism and crime", more: "Canada advises against non-essential travel within 20 km of Sinaloa and Durango." }, MEX: { us: 2, why: "terrorism, crime and kidnapping" }, CMX: { us: 2, why: "terrorism and crime" }, PUE: { us: 2, why: "terrorism and crime" }, ROO: { us: 2, why: "terrorism and crime" }, VER: { us: 2, why: "terrorism and crime" },
  AGU: { us: 2, why: "" }, BCS: { us: 2, why: "" }, HID: { us: 2, why: "" }, QUE: { us: 2, why: "" }, SLP: { us: 2, why: "" }, TAB: { us: 2, why: "" }, TLA: { us: 2, why: "" }, CAM: { us: 1, why: "" }, YUC: { us: 1, why: "" },
};
const LV = ["", "exercise normal precautions", "exercise increased caution", "reconsider travel", "do not travel"];
const nearRegion = (p    , code        , d        , P           ) => (P[code] || []).some(r => r.some(q => km(p, [q[1], q[0]]) < d));
/** Advice for one point on the route. Level 2 means a government says do not travel; level 1 means reconsider or avoid non-essential travel. */
export function adviceAt(p    , code        , P           )                 {
  const s = S[code]; if (!s) return REGION[code]?.country === "MX" ? { code, level: 1, us: "", ca: "", head: `No advice on file for ${regionName(code)}.` } : null; const name = regionName(code);
  const ca = s.ca || (code === "JAL" && nearRegion(p, "MIC", 50, P)) || (code === "NAY" && (nearRegion(p, "SIN", 25, P) || nearRegion(p, "DUR", 25, P))) || (code === "NLE" && km(p, [25.68, -100.31]) > 35);
  const soft = code === "COA" || code === "DUR" || (code === "OAX" && ((p[1] > -95.7 && p[0] < 17.3) || p[1] < -98)); const level = s.us === 4 ? 2 : s.us === 3 || ca || soft ? 1 : 0;
  const head = s.us === 4 ? `The U.S. government says do not travel to ${name}${ca ? ", and Canada says avoid non-essential travel" : ""}.` : ca && s.us === 3 ? `Canada says avoid non-essential travel in this part of ${name}, and the U.S. says reconsider.` : ca ? `Canada says avoid non-essential travel in this part of ${name}.` : s.us === 3 ? `The U.S. government says reconsider travel to ${name}.` : soft ? `Parts of ${name} carry stronger U.S. warnings.` : `Usual caution for ${name}.`;
  return { code, level, us: `U.S.: ${LV[s.us]}${s.why ? ` (${s.why})` : ""}`, ca: ca ? "Canada: avoid non-essential travel (organized crime and violence)" : "Canada: high degree of caution", head, more: s.more };
}
const GONE = /cleared|reopen|re-open|lifted|update: .*open|expired/i;
export function pickAlerts(xml        , codes          , towns          , now        )             {
  const words = [...codes.map(regionName), ...towns].filter(w => w.length > 3).map(w => w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
  return parseRss(xml, "U.S. Embassy", "MX").filter(x => now - x.at < 14 * 864e5 && x.at <= now + 864e5).map(x => { const t = `${x.title} ${x.desc}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); return { title: x.title, link: x.link, at: x.at, over: GONE.test(x.title + " " + x.desc), here: words.some(w => t.includes(w)), wide: /multiple states|nationwide|throughout mexico|various locations/.test(t) }; }).filter(x => x.here || x.wide).sort((a, b) => b.at - a.at).slice(0, 6);
}
/** Looks for anything newer than the copy above, plus current embassy alerts. */
export async function loadSecurity(codes          , towns          , fx         , now        )                                                                            {
  const alerts             = [], stale           = [], sources                 = []; let checked = 0; const day = (d        ) => new Date(d).toISOString().slice(0, 10);
  const run = async (id        , name        , site        , fn                                                           ) => { try { const r = await fn(); sources.push({ id, name, prov: "MX", site, state: r.stale ? "stale" : "live", at: r.at, count: r.n }); } catch (e) { sources.push({ id, name, prov: "MX", site, state: "error", note: String((e         )?.message || e).slice(0, 100) }); } };
  await Promise.all([
    run("sec-embassy", "U.S. Embassy alerts for Mexico", ALERTS_URL, async () => { const r = await fx("https://mx.usembassy.gov/category/alert/feed/", 600), a = pickAlerts(r.text, codes, towns, now); alerts.push(...a); return { at: r.at, stale: r.stale, n: a.length }; }),
    run("sec-ca", "Canada’s Mexico travel advice", CA_URL, async () => { const r = await fx("https://data.international.gc.ca/travel-voyage/cta-cap-MX.json", 3600); JSON.parse(r.text); const d = [...r.text.matchAll(/\b(20\d\d-\d\d-\d\d)[T ]\d\d/g)].map(m => m[1]).filter(x => x <= day(now)).sort().pop(); if (!d) throw new Error("no date found"); checked++; if (d > CA_DATE) stale.push(`Canada updated its Mexico advice on ${d}, after this app’s copy.`); return { at: r.at, stale: r.stale }; }),
    run("sec-us", "U.S. Mexico travel advisory", US_URL, async () => { const r = await fx("https://travel.state.gov/_res/rss/TAsTWs.xml", 3600), it = parseRss(r.text.replace(/<link>http:/g, "<link>https:"), "", "").find(x => /^mexico\b/i.test(x.title)); if (!it?.at) throw new Error("Mexico entry not found"); checked++; if (day(it.at) > US_DATE) stale.push(`The U.S. updated its Mexico advisory on ${day(it.at)}, after this app’s copy.`); return { at: r.at, stale: r.stale }; }),
  ]);
  const age = Math.round((now - Date.parse(CA_DATE)) / 864e5); if (checked < 2) stale.push(`Couldn’t check ${checked ? "one of the governments" : "either government"} for newer advice just now. This copy is ${age} days old, so open the links below.`);
  return { alerts, stale, sources };
}
