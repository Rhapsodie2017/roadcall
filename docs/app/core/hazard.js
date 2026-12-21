// Turns the words road agencies use into one 0-100 hazard number.
const RULES                     = [
  [/travel (is )?not (recommended|advised)|no travel|avoid (all )?travel|circulation (déconseillée|non recommandée)/i, 74],
  [/freezing rain|pluie verglaçante|black ice|glace noire/i, 52],
  [/ice[- ]covered|covered (with|in) ice|fully ice|^ice$|^glacée?$|glare ice|icy road/i, 54],
  [/whiteout|zero visibility|visibilité nulle|near zero/i, 62],
  [/partly ice|ice patches|icy (sections|patches)|partially ice|glacée? par endroits|partiellement glacée?|\bicy\b/i, 38],
  [/slippery|glissant|slick|difficult driving/i, 32],
  [/(partly|partially)[- ](snow|covered)|partially snow|enneigée? par endroits|partiellement enneigée?|snow[- ]packed sections/i, 22],
  [/snow[- ]covered|snow[- ]packed|compact(ed)? snow|enneigée?|neige (durcie|tapée)|packed snow/i, 34],
  [/blowing snow|poudrerie/i, 32], [/drifting|swirling|lames de neige|snow ?drift/i, 26],
  [/slush|fondante|gadoue/i, 24], [/heavy snow/i, 34], [/\bsnowing\b|neige$/i, 14],
  [/severe driving/i, 48], [/chains? (are )?required|chain law/i, 40], [/flood|washout|inondation|landslide|mudslide|rock ?slide|éboulis|avalanche/i, 40],
  [/smoke|wildfire|forest fire|feu de forêt/i, 34], [/\bfog\b|brouillard/i, 18],
  [/\b(poor|reduced|limited|mauvaise|réduite|nulle)\b.*visib|visib\w*:? ?(poor|reduced|nil|mauvaise|réduite|nulle)/i, 32],
  [/collision|accident|crash|incident|véhicule (en panne|immobilisé|accidenté)|choque|volcadura/i, 24], [/debris|spill|stalled/i, 14],
  [/single[- ]lane alternating|alternance|lane closed|lanes? closed|fermeture de \d+ voie/i, 12],
  [/wet|mouillée?|humide/i, 6], [/construction|road ?work|travaux|maintenance|utility/i, 5],
];
export function combine(h          )         { return Math.round(100 * (1 - h.reduce((a, x) => a * (1 - Math.min(99, Math.max(0, x)) / 100), 1))); }
/** Highest matching phrase counts fully; the rest add a little. Clauses are read separately so "partly ice" beats "ice". */
export function textHazard(text        )         {
  const t = (text || "").replace(/bare (and )?(dry|wet)?/ig, m => /wet/i.test(m) ? "wet" : "");
  const hits           = [];
  for (const clause of t.split(/[.;,]| and | with | et /)) { let hit = 0; for (const [re, v] of RULES) if (re.test(clause.trim())) { if (/partly|partial|sections|patches|par endroits/i.test(clause)) hit = hit ? Math.min(hit, v) : v; else hit = Math.max(hit, v); } if (hit) hits.push(hit); }
  hits.sort((a, b) => b - a); return hits.length ? combine([hits[0], ...hits.slice(1, 4).map(x => x * .2)]) : 0;
}
/** True only when the road itself is shut, not a lane, ramp or rest area. */
export function isClosure(text        )          {
  const t = (text || "").toLowerCase();
  if (/re-?open(ed|s)?\b|réouverture|rouverte/.test(t) && !/remains closed|still closed/.test(t)) return false;
  if (/(lane|ramp|rest area|shoulder|exit|bretelle|voie|weigh scale|campground|sidewalk)s? (is |are |will be )?(permanently |temporarily )?(closed|fermée?s?)|fermeture (de )?(\d+ )?(voies?|bretelles?|accès)|fermeture accès/.test(t)) return false;
  if (/\blanes? closed|closed lanes?\b/.test(t)) return false;
  return /\b(road|interstate|i-\d+|highway|hwy|route|bridge|pont)?\s*(is |remains |still |temporarily )?closed( in both| to |\b)|^fermeture\b|\bfermée?\b|cierre total|carretera cerrada|autopista cerrada|bloqueo (total|carretero)|narcobloqueo/.test(t);
}
export function wxHazards(w                                                                                                                                                                                                       ) {
  const f                                                    = []; const add = (label        , hazard        , kind        ) => { if (hazard > 0) f.push({ label, hazard, kind }); };
  const { temp, snow, rain, vis, gust, code } = w, cold = temp !== null && temp <= 0.5;
  if (vis !== null) { const lbl = vis < 1000 ? `Visibility near ${Math.max(50, Math.round(vis/50)*50)} m` : `Visibility near ${(vis/1000).toFixed(1)} km`; add((code === 45 || code === 48 ? "Fog. " : "") + lbl, vis < 200 ? 46 : vis < 400 ? 38 : vis < 1000 ? 26 : vis < 2000 ? 12 : 0, "vis"); }
  if (code !== null && [56, 57, 66, 67].includes(code)) add("Freezing rain", code === 57 || code === 67 ? 56 : 46, "ice");
  else if (cold && rain >= .2) add("Rain falling on a freezing road", 40, "ice");
  else if (rain >= 10) add(`Heavy rain, ${Math.round(rain)} mm an hour`, 24, "rain"); else if (rain >= 4) add("Steady rain", 10, "rain");
  if (snow >= .1) add(snow >= 1.5 ? `Heavy snow, ${snow.toFixed(1)} cm an hour` : snow >= .5 ? `Snow, ${snow.toFixed(1)} cm an hour` : "Light snow", snow >= 3 ? 42 : snow >= 1.5 ? 32 : snow >= .5 ? 18 : 7, "snow");
  // Piled-up snow is what spins out trucks and closes passes, even when the hourly rate looks modest.
  if (temp !== null && temp < 1.5) { const cm = Math.round(w.recentSnow); if (w.recentSnow >= 6) add(`${cm} cm of fresh snow in 12 hours`, cm >= 30 ? 44 : cm >= 20 ? 34 : cm >= 12 ? 24 : 14, "snow"); else if (w.daySnow >= 5) add("Snow left on the road", 16, "snow"); }
  const loose = (w.recentSnow >= 1 || snow >= .2) && temp !== null && temp < -1;
  if (gust !== null) { if (loose && gust >= 45) add(`Blowing snow, gusts ${Math.round(gust)} km/h`, gust >= 80 ? 52 : gust >= 65 ? 40 : gust >= 55 ? 28 : 16, "wind"); else add(`Gusts to ${Math.round(gust)} km/h`, gust >= 100 ? 42 : gust >= 80 ? 28 : gust >= 65 ? 14 : 0, "wind"); }
  if (w.warmBefore && temp !== null && temp <= -2) add("Flash freeze risk", 26, "ice");
  if (temp !== null) add(`Extreme cold, ${Math.round(temp)}°C`, temp <= -38 ? 18 : temp <= -30 ? 9 : 0, "cold");
  if (code !== null && code >= 95) add("Thunderstorms", 16, "storm");
  return f;
}
