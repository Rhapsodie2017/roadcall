// The closure alarm. It only sounds for an official closure, or when several independent signs agree that one is close.
// It has to be right: an alarm that cries wolf gets ignored on the day it matters.
                                                import { HOUR } from "./score.js";



const GRAVE = /road closures?\b[^.]{0,50}\b(possible|likely|expected|probable)|\b(roads?|highways?)\b[^.]{0,40}\b(may|could|will|might) (be )?clos|travel[^.]{0,80}\bimpossible\b/i, SEVERE = /blizzard|ice storm|snow squall|winter storm|freezing rain|extreme wind|avalanche/i;
/** The highway that makes up most of the 60 km around a point. Says "Your road" when that isn't clear, because a wrong name is worse than none. */
const roadAt = (b        , km        ) => {
  const by = new Map                (); for (const x of b.roads) { const len = Math.min(x.b, km + 30) - Math.max(x.a, km - 30), on = km >= x.a - 1 && km <= x.b + 1; if (len > 0 && x.ref?.[0]) by.set(x.ref[0], (by.get(x.ref[0]) || 0) + len * (on ? 1.5 : 1)); }
  const [r, n] = [...by].sort((x, y) => y[1] - x[1])[0] || ["", 0]; // The route service sometimes files a whole highway under its town bypass, such as 11A for 11.
  return n >= 20 && !/\dA$/.test(r) ? (/^\d/.test(r) ? `Highway ${r}` : r) : "Your road";
};
export function alarm(b        , c      )               {
  const half = b.samples.length > 1 ? b.km / (b.samples.length - 1) / 2 : b.km, shut = c.legs.find(l => l.closed);
  if (shut) {
    const r = b.reports.filter(r => r.kind === "closed" && r.km[1] >= shut.km - half && r.km[0] <= shut.km + half && !(r.start && r.start > shut.eta) && !(r.end && r.end < shut.eta))[0];
    if (r) return { level: "closed", key: "c" + r.id, road: r.road, near: shut.near, km: r.km[0], signs: [{ text: r.text, from: r.source }], since: r.start && r.start < b.made ? r.start : undefined, source: r.source, url: r.url, temp: shut.temp };
  }
  let best                                     = null;
  for (const l of c.legs) {
    if (l.eta - b.made > 24 * HOUR) continue;
    const signs         = []; let score = 0, official = false;
    const al = b.alerts.filter(a => a.samples?.includes(l.i) && a.from <= l.eta + 4 * HOUR && a.to >= l.eta && /warning|emergency/i.test(a.name) && SEVERE.test(a.name)).sort((x, y) => +GRAVE.test(y.text) - +GRAVE.test(x.text) || y.hazard - x.hazard)[0];
    if (al) { const g = al.text.match(GRAVE), shuts = /road closures?\b[^.]{0,50}\b(possible|likely|expected|probable)|\bclos(e|ed|ing)\b/i.test(al.text); official = true; score += g ? 3 : 2; signs.push({ text: g ? `${al.name}. It says ${shuts ? "road closures are possible" : "travel could be impossible"}.` : `${al.name}${al.from > l.eta ? " starting soon" : ""}.`, from: al.url?.includes("weather.gov") ? "U.S. National Weather Service" : "Environment Canada" }); }
    const rep = b.reports.filter(r => r.kind !== "closed" && r.kind !== "work" && r.hazard >= 41 && r.km[1] >= l.km - half && r.km[0] <= l.km + half).sort((x, y) => y.hazard - x.hazard)[0];
    if (rep && l.eta - b.made < 8 * HOUR) { official = true; score += 2; signs.push({ text: `${rep.brief || rep.text}.`, from: rep.source }); }
    const w = b.wx[l.i]; if (w?.t.length) {
      const k = w.t.map((t, i) => t >= l.eta - 9 * HOUR && t <= l.eta + 4 * HOUR ? i : -1).filter(i => i >= 0), on = k.filter(i => w.t[i] >= l.eta - HOUR), snow = k.reduce((q, i) => q + (w.snow[i] ?? 0), 0), vis = Math.min(...on.map(i => w.vis[i] ?? 9e4)), gust = Math.max(0, ...on.map(i => w.gust[i] ?? 0)), white = snow > 1 || on.some(i => (w.depth[i] ?? 0) > .05 && (w.temp[i] ?? 9) < -2);
      if (snow >= 10) { score++; signs.push({ text: `${Math.round(snow)} cm of snow piling up in about 12 hours.`, from: "Forecast" }); }
      if (white && vis <= 500) { score++; signs.push({ text: `Visibility down to ${Math.max(50, Math.round(vis / 50) * 50)} m.`, from: "Forecast" }); }
      else if (white && gust >= 60) { score++; signs.push({ text: `Gusts to ${Math.round(gust)} km/h with loose snow.`, from: "Forecast" }); }
    }
    const past = (b.closures || []).filter(p => Math.abs((p.km ?? -99) - l.km) <= Math.max(20, half) && b.made - p.last > 6 * HOUR); if (past.length) { score++; signs.push({ text: `This stretch has closed ${past.length === 1 ? "once" : past.length + " times"} before since ${new Date(b.closuresSince || b.made).toLocaleDateString("en-CA", { month: "long", day: "numeric" })}.`, from: "Roadcall’s closure log" }); }
    if (official && score >= 4 && signs.length > 1 && (!best || score + l.hazard / 100 > best.score)) best = { score: score + l.hazard / 100, a: { level: "near", key: "n" + (al?.name || "") + roadAt(b, l.km), road: roadAt(b, l.km), near: l.near, km: l.km, signs, url: al?.url || rep?.url, temp: l.temp } };
  }
  return best?.a ?? null;
}
