// Tamper-evident log. Every record carries the hash of the one before it, so changing or deleting an old forecast breaks every hash after it.
export function canonical(x         )         {
  if (x === null || typeof x !== "object") return JSON.stringify(x === undefined ? null : x);
  if (Array.isArray(x)) return "[" + x.map(canonical).join(",") + "]";
  const o = x                           ; return "{" + Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => JSON.stringify(k) + ":" + canonical(o[k])).join(",") + "}";
}
export async function sha256(s        )                  { const d = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); }

export const GENESIS = "0".repeat(64);
export const hashRec = (r                   ) => sha256(canonical({ seq: r.seq, at: r.at, type: r.type, body: r.body, prev: r.prev }));
export async function verifyChain(recs       , start = GENESIS)                                                             {
  let prev = start; for (let i = 0; i < recs.length; i++) { const r = recs[i]; if (r.prev !== prev || await hashRec(r) !== r.hash || (i && r.seq !== recs[i-1].seq + 1)) return { ok: false, checked: i, badSeq: r.seq }; prev = r.hash; } return { ok: true, checked: recs.length };
}
