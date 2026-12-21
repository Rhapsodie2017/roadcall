
import { combine, wxHazards } from "./hazard.js"; import { countryOf, regionName } from "./regions.js";
export const HOUR = 3600e3;
export const WORD                          = { go: "Go", slow: "Go slow", wait: "Wait", stop: "Don’t go", think: "Think twice", check: "Check first", unknown: "No call" };
/** Driving hours to clock hours: 10% for stops, and an 8 hour rest after every 10 hours at the wheel. */
export function clock(drive        )         { return drive * 1.1 + 8 * Math.floor(Math.max(0, drive - 1e-6) / 10); }
const nz = (x                           ) => x ?? 0;
const tuned = (h        , kind        , p         ) => {
  let m = 1; if (kind === "wind") m = p.vehicle === "tow" ? 1.45 : p.vehicle === "truck" ? 1.1 : 1;
  if (kind === "ice" || kind === "snow" || kind === "road") m = (p.winterTires ? 1 : 1.35) * (p.vehicle === "tow" ? 1.12 : 1);
  return Math.min(95, h * m);
};
function legsAt(b        , depart        , p         )        {
  return b.samples.map((s, i) => {
    const eta = depart + clock(s.hours) * HOUR, w = b.wx[i], f           = []; let closed = false;
    let k = -1; if (w && w.t.length) { k = w.t.findIndex(t => t > eta); k = k < 0 ? (eta - w.t[w.t.length-1] < HOUR * 4 ? w.t.length-1 : -1) : Math.max(0, k-1); if (k >= 0 && w.t[k+1] && Math.abs(w.t[k+1]-eta) < Math.abs(w.t[k]-eta)) k++; }
    let temp = null               , snow = 0, vis = null               , gust = null               , code = null               , day = true;
    if (k >= 0) {
      const stepH = w.t.length > 1 ? (w.t[1]-w.t[0]) / HOUR : 1; temp = w.temp[k]; snow = nz(w.snow[k]) / stepH; vis = w.vis[k]; gust = w.gust[k]; code = w.code[k]; day = !!w.day[k];
      const back = Math.max(0, k - Math.round(12 / stepH)), b6 = Math.max(0, k - Math.round(6 / stepH));
      const sum = (a        ) => w.snow.slice(Math.max(0, a), k+1).reduce        ((q, x) => q + nz(x), 0), recentSnow = sum(back), daySnow = sum(k - Math.round(24 / stepH)), warmBefore = w.temp.slice(b6, k).some(x => nz(x) > 1) && w.rain.slice(b6, k+1).some(x => nz(x) > .2);
      for (const h of wxHazards({ temp, snow, rain: nz(w.rain[k]) / stepH, vis, gust, code, depth: w.depth[k], day, recentSnow, daySnow, warmBefore })) f.push({ label: h.label, hazard: tuned(h.hazard, h.kind, p), kind: h.kind });
    }
    const half = b.samples.length > 1 ? b.km / (b.samples.length-1) / 2 : b.km, lead = (eta - b.made) / HOUR;
    const road           = [];
    for (const r of b.reports) {
      if (r.km[1] < s.km - half || r.km[0] > s.km + half) continue;
      if (r.start && r.start > eta || r.end && r.end < eta) continue;
      const fade = lead <= 3 ? 1 : Math.max(.2, .5 ** ((lead-3) / 10));
      if (r.kind === "closed") { if (r.end ? r.end > eta : lead < 6) { closed = true; road.push({ label: `${r.road} closed`, hazard: 99, official: true, detail: r.text }); } else road.push({ label: `${r.road} is closed now and may still be`, hazard: Math.max(30, 90 * fade), official: true, detail: r.text }); }
      else if (r.hazard > 0) road.push({ label: r.brief || r.text, hazard: tuned(r.hazard, "road", p) * fade, official: true, detail: r.text });
    }
    road.sort((a, c) => c.hazard - a.hazard); road.slice(1).forEach(x => x.hazard *= .15);
    // A road report that already describes the snow or ice makes the forecast's version mostly the same news.
    if (road[0]?.hazard >= 14) f.forEach(x => { if (x.kind === "snow" || x.kind === "ice") x.hazard *= .5; });
    f.push(...road.slice(0, 4));
    for (const a of b.alerts) if (a.samples?.includes(i) && a.from <= eta && a.to >= eta) f.push({ label: a.name, hazard: a.hazard, official: true, detail: a.area });
    // Storms come early and trips run late, so a warning about to start counts for part of its weight.
    else if (a.samples?.includes(i) && a.from > eta && a.from - eta <= 4 * HOUR && /warning/i.test(a.name)) f.push({ label: `${a.name} starts soon`, hazard: Math.round(a.hazard * .6), official: true, detail: a.area });
    let hz = combine(f.map(x => x.hazard)); if (hz >= 12 && !day) hz = Math.min(99, hz + 4);
    f.sort((a, c) => c.hazard - a.hazard);
    return { i, km: s.km, near: s.near, prov: s.prov, eta, hazard: hz, factors: f, temp, snow, vis, gust, day, code, closed, sec: s.sec?.level ?? 0 };
  });
}
/** Security outranks good weather. Order: do not travel, a live alert, night driving in Mexico, then standing advice. */
export function security(b        , legs       )                   {
  if (!legs.some(l => countryOf(l.prov) === "MX")) return "none"; if (legs.some(l => l.sec === 2)) return "forbidden";
  if (b.secAlerts?.some(a => a.here && !a.over && b.made - a.at < 3 * 24 * HOUR)) return "alert"; if (legs.some(l => countryOf(l.prov) === "MX" && !l.day && l.temp !== null)) return "night"; return legs.some(l => l.sec === 1) ? "advice" : "none";
}
function verdictOf(b        , legs       )                                                      {
  const hs = legs.map(l => l.hazard).sort((a, c) => c - a), wxKnown = legs.filter(l => l.temp !== null).length / Math.max(1, legs.length);
  const risk = Math.round((hs[0] || 0) * .8 + (hs.slice(0, 3).reduce((a, x) => a + x, 0) / Math.max(1, Math.min(3, hs.length))) * .2);
  const shut = legs.some(l => l.closed), closure = shut ? .97 : Math.min(.6, .002 * Math.exp((hs[0] || 0) / 17));
  const verdict          = shut || risk >= 70 ? "stop" : risk >= 52 ? "wait" : risk >= 28 ? "slow" : wxKnown < .6 ? "unknown" : b.coverage < .75 ? "check" : "go";
  const sec = security(b, legs); if (sec === "forbidden") return { verdict: "stop", risk: Math.max(risk, 90), closure }; if (sec !== "none" && RANK[verdict] < RANK.think) return { verdict: "think", risk: Math.max(risk, 40), closure };
  return { verdict, risk, closure };
}
const short = (x        ) => { x = x.replace(/\.$/, ""); return x.length > 72 ? x.slice(0, 70).replace(/\s\S*$/, "") + "…" : x; };
const RANK                          = { go: 0, check: 1, slow: 2, think: 3, unknown: 4, wait: 5, stop: 6 };

export function outlook(b        , p         , from        , hours = 48)         {
  // First slot is "now"; the rest sit on the hour.
  const top = Math.ceil((from + 5 * 6e4) / HOUR) * HOUR, out         = []; for (let h = 0; h < hours; h++) { const depart = h ? top + (h - 1) * HOUR : from; const l = legsAt(b, depart, p), v = verdictOf(b, l); out.push({ depart, verdict: v.verdict, risk: v.risk, security: security(b, l) }); } return out;
}
export function makeCall(b        , depart        , p         , all         )       {
  const legs = legsAt(b, depart, p), v = verdictOf(b, legs), worst = legs.reduce          ((a, l) => !a || l.hazard > a.hazard ? l : a, null);
  const lead = (depart - b.made) / HOUR, wx = legs.filter(l => l.temp !== null).length / Math.max(1, legs.length);
  const confidence = b.coverage >= .75 && wx > .9 && lead < 12 && !b.sources.some(s => (s.id === "alerts" || s.id === "nws" || s.id === "sec-embassy") && s.state === "error") ? "High" : (b.coverage >= .4 || lead < 24) && wx > .6 ? "Medium" : "Low";
  const shut = legs.find(l => l.closed), missing = [...new Set(b.samples.map(s => s.prov))].filter(x => !b.sources.some(s => (s.prov === x || s.prov === "MX" && countryOf(x) === "MX") && s.id.startsWith("road") && (s.state === "live" || s.state === "stale")));
  const sec = security(b, legs), at2 = b.samples.find(s => s.sec?.level === 2)?.sec, at1 = b.samples.find(s => s.sec?.level === 1)?.sec, live = b.secAlerts?.find(a => a.here && !a.over); let headline        ;
  if (sec === "forbidden") headline = at2 .head;
  else if (shut) headline = `${shut.factors[0].label} near ${shut.near}.`;
  else if (v.verdict === "think") headline = sec === "alert" ? `U.S. Embassy alert: ${live .title.replace(/^security alert:?\s*/i, "")}.` : sec === "night" ? "You’d be driving in Mexico after dark. Canada advises against that." : at1 .head;
  else if (v.verdict === "unknown") headline = "The weather forecast isn’t available, so there’s nothing honest to say yet.";
  else if (v.verdict === "check") headline = `The forecast looks fine, but we have no official road report for ${missing.map(regionName).slice(0, 3).join(", ") || "part of this route"}${missing.length > 3 ? " and more" : ""}.`;
  else if (!worst || worst.hazard < 28) headline = lead > 6 ? "Nothing serious in the forecast. Check again before you leave." : worst && worst.hazard >= 12 ? `No closures reported. ${short(worst.factors[0].label)} near ${worst.near} is the worst of it.` : "No closures reported, and nothing serious in the forecast.";
  else headline = `${short(worst.factors[0].label)} near ${worst.near}.`;
  const call       = { verdict: v.verdict, risk: v.risk, closure: v.closure, closureBand: v.closure < .05 ? "Low" : v.closure < .2 ? "Raised" : "High", confidence, security: sec, depart, arrive: depart + clock(b.hours) * HOUR, headline, legs, worst };
  if (sec !== "forbidden" && v.verdict !== "go" && v.verdict !== "check" && v.verdict !== "unknown") {
    const o = (all || outlook(b, p, depart)).filter(x => x.depart > depart).filter(x => sec === "night" ? x.security !== "night" && RANK[x.verdict] <= RANK[v.verdict] : RANK[x.verdict] < RANK[v.verdict] && x.risk <= v.risk - 8);
    // The soonest good window beats a slightly better one half a day later.
    if (o.length) { const top = Math.min(...o.map(x => RANK[x.verdict])), g = o.filter(x => RANK[x.verdict] === top), floor = Math.min(...g.map(x => x.risk)); call.best = g.find(x => x.risk <= Math.max(floor + 6, 20)) ; }
  }
  return call;
}
