
import { TOWNS } from "./towns.js";
const R = Math.PI / 180;
export function km(a    , b    )         {
  const s = Math.sin((b[0]-a[0])*R/2)**2 + Math.cos(a[0]*R)*Math.cos(b[0]*R)*Math.sin((b[1]-a[1])*R/2)**2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}
export function decodePolyline(s        , precision = 5)       {
  const out       = [], f = 10 ** precision; let i = 0, la = 0, lo = 0;
  const next = () => { let b, sh = 0, r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i <= s.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { la += next(); lo += next(); const p     = [la / f, lo / f]; if (Math.abs(p[0]) > 90 || Math.abs(p[1]) > 180 || p.some(Number.isNaN)) break; out.push(p); }
  return out;
}
/** Points every `step` km, with distance from the start. Long gaps are filled in. */
export function resample(line      , step        )                          {
  if (!line.length) return [];
  const out = [{ p: line[0], km: 0 }]; let d = 0, next = step;
  for (let i = 1; i < line.length; i++) {
    const a = line[i-1], b = line[i], len = km(a, b); if (!len) continue;
    while (next <= d + len) { const t = (next - d) / len; out.push({ p: [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t], km: next }); next += step; }
    d += len;
  }
  if (d - out[out.length-1].km > 0.01) out.push({ p: line[line.length-1], km: d });
  return out;
}
/** Douglas-Peucker, iterative, tolerance in km. */
export function simplify(line      , tol        )       {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length); keep[0] = keep[line.length-1] = 1;
  const st                     = [[0, line.length-1]];
  while (st.length) {
    const [a, b] = st.pop() ; const A = line[a], B = line[b], kx = 111.32*Math.cos(A[0]*R), ky = 110.57;
    const bx = (B[1]-A[1])*kx, by = (B[0]-A[0])*ky, L = bx*bx + by*by; let m = 0, mi = -1;
    for (let i = a+1; i < b; i++) { const px = (line[i][1]-A[1])*kx, py = (line[i][0]-A[0])*ky; const t = L ? Math.max(0, Math.min(1, (px*bx+py*by)/L)) : 0; const d = Math.hypot(px-t*bx, py-t*by); if (d > m) { m = d; mi = i; } }
    if (m > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return line.filter((_, i) => keep[i]);
}
/** Finds how far along the route a point is, and how far off it. */
export class RouteIndex {
  pts                         ; cell = 0.02; grid = new Map                  (); total        ;
  constructor(line      , step = 0.15) {
    this.pts = resample(line, step); this.total = this.pts.length ? this.pts[this.pts.length-1].km : 0;
    this.pts.forEach((q, i) => { const k = this.key(q.p); const g = this.grid.get(k); g ? g.push(i) : this.grid.set(k, [i]); });
  }
  key(p    ) { return Math.floor(p[0]/this.cell) + "," + Math.floor(p[1]/this.cell); }
  near(p    , maxKm        )                                     {
    const ry = Math.ceil(maxKm/110.57/this.cell), rx = Math.ceil(maxKm/(111.32*Math.max(.15, Math.cos(p[0]*R)))/this.cell);
    const cy = Math.floor(p[0]/this.cell), cx = Math.floor(p[1]/this.cell); let best = Infinity, at = 0;
    for (let y = cy-ry; y <= cy+ry; y++) for (let x = cx-rx; x <= cx+rx; x++) for (const i of this.grid.get(y+","+x) || []) { const d = km(p, this.pts[i].p); if (d < best) { best = d; at = this.pts[i].km; } }
    return best <= maxKm ? { off: best, km: at } : null;
  }
}
export function inRing(p    , ring      )          { // ring is [lat,lon]
  let c = false; for (let i = 0, j = ring.length-1; i < ring.length; j = i++) { const [yi, xi] = ring[i], [yj, xj] = ring[j]; if ((yi > p[0]) !== (yj > p[0]) && p[1] < (xj-xi)*(p[0]-yi)/(yj-yi)+xi) c = !c; } return c;
}
                                                              // GeoJSON order: [lon,lat]
export function provinceOf(p    , P           )         {
  for (const k in P) for (const r of P[k]) { let c = false; for (let i = 0, j = r.length-1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > p[0]) !== (yj > p[0]) && p[1] < (xj-xi)*(p[0]-yi)/(yj-yi)+xi) c = !c; } if (c) return k; }
  // Simplified coastlines leave bridges and shorelines just outside: use the nearest town when one is close.
  const t = nearestTown(p); return t.d < 40 ? t.place.prov : "";
}
export function nearestTown(p    )                              { let b = TOWNS[0], d = Infinity; for (const t of TOWNS) { const k = km(p, [t.lat, t.lon]); if (k < d) { d = k; b = t; } } return { place: b, d }; }
