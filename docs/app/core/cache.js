
/** A raw reply is text fetched just now, or an earlier copy with the time it was really fetched. */

/** One shared copy of every feed: no feed is asked twice at once, and an old copy (up to 90 minutes) is used, and marked stale, if a site goes down. */
export function cached(raw     , now = () => Date.now(), max = 400)                               {
  const m = new Map                                                                   (), busy = new Map                                (), hold = new Map                ();
  const f = async (url        , ttl        ) => {
    const c = m.get(url), t = now(); if (c && t - c.got < ttl * 1000) return { text: c.text, at: c.at, stale: c.stale };
    const old = () => { if (c && t - c.at < Math.max(ttl * 1000, 90 * 60e3)) return { text: c.text, at: c.at, stale: true }; return null; };
    if ((hold.get(url) || 0) > t) { const o = old(); if (o) return o; throw new Error("feed not answering"); }
    let p = busy.get(url); if (!p) { p = raw(url); busy.set(url, p); p.finally(() => busy.delete(url)).catch(() => {}); }
    try { const v = await p, e = typeof v === "string" ? { text: v, at: now(), got: now(), stale: false } : { ...v, got: now() }; m.delete(url); m.set(url, e); hold.delete(url); while (m.size > max) m.delete(m.keys().next().value ); return { text: e.text, at: e.at, stale: e.stale }; }
    catch (e) { hold.set(url, now() + 45e3); const o = old(); if (o) return o; throw e; }
  };
  return Object.assign(f, { size: () => m.size });
}
