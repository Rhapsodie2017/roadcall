// Looks for a newer Roadcall. Android itself refuses any update that isn't signed with the same key as the installed app.


export const newer = (a        , b        )          => { const n = (s        ) => s.replace(/^v/i, "").split(/[.-]/).map(x => parseInt(x) || 0), x = n(a), y = n(b); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
/** Accepts "name/repo" or a pasted GitHub link. Returns "" if it isn't one. */
export const repoOf = (s        )         => { const m = s.trim().match(/^(?:https:\/\/github\.com\/)?([\w-]{1,39})\/([\w.-]{1,100}?)(?:\.git)?(?:\/.*)?$/); return m ? `${m[1]}/${m[2]}` : ""; };
/** Reads latest.json from the repository: {"version":"1.3.0","file":"Roadcall-1.3.0.apk","notes":"What changed"}. */
async function checkFile(repo        , current        , fx         )                         {
  const j = JSON.parse((await fx(`https://raw.githubusercontent.com/${repo}/HEAD/latest.json`, 300)).text), v = String(j.version || ""), f = String(j.file || ""); if (!/^\d+\.\d+(\.\d+)?$/.test(v) || !/^[\w.-]+\.apk$/.test(f)) throw new Error("latest.json is not valid");
  return newer(v, current) ? { version: v, url: `https://github.com/${repo}/raw/HEAD/${f}`, notes: String(j.notes || "").slice(0, 140) } : null;
}
/** The file first, then GitHub's Releases page. */
export async function checkGithub(repo        , current        , fx         )                         { try { return await checkFile(repo, current, fx); } catch { return checkRelease(repo, current, fx); } }
export async function checkRelease(repo        , current        , fx         )                         {
  const j = JSON.parse((await fx(`https://api.github.com/repos/${repo}/releases/latest`, 300)).text), a = (Array.isArray(j.assets) ? j.assets : []).find((x     ) => /\.apk$/i.test(String(x?.name))), url = String(a?.browser_download_url || ""), v = String(j.tag_name || "").match(/\d+\.\d+(\.\d+)?/)?.[0];
  if (!v || !newer(v, current) || !url.toLowerCase().startsWith(`https://github.com/${repo.toLowerCase()}/releases/download/`)) return null; return { version: v, url, notes: String(j.body || "").replace(/[#*_`>]/g, "").trim().split("\n")[0].slice(0, 140) };
}
