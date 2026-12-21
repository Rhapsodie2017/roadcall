// Finds the news that matters to a drive: closures, storms, serious crashes, border trouble and cartel violence.
// Stories link to, or play in, the broadcaster's own player. Nothing is copied beyond the headline and a short line.
import { parseRss } from "./feeds.js";



const PLACES                             = ([
  ["BC", "", "British Columbia|B\\.C\\.|\\bBC\\b"], ["BC", "Vancouver", "Vancouver(?! Island)|Lower Mainland|Metro Vancouver"], ["BC", "Kamloops", "Kamloops|Coquihalla"], ["BC", "Hope", "Hope, B\\.?C"], ["BC", "Merritt", "Merritt"], ["BC", "Kelowna", "Kelowna|Okanagan"], ["BC", "Prince George", "Prince George"], ["BC", "Revelstoke", "Revelstoke|Rogers Pass"], ["BC", "Golden", "Golden, B\\.?C|Kicking Horse"], ["BC", "Abbotsford", "Abbotsford|Fraser Valley"], ["BC", "Victoria", "Victoria, B|Vancouver Island"],
  ["AB", "", "Alberta(?!n Rose)|\\bAlta\\b"], ["AB", "Calgary", "Calgary"], ["AB", "Edmonton", "Edmonton"], ["AB", "Red Deer", "Red Deer"], ["AB", "Banff", "Banff"], ["AB", "Fort McMurray", "Fort McMurray"], ["AB", "Lethbridge", "Lethbridge"], ["AB", "Medicine Hat", "Medicine Hat"], ["AB", "Grande Prairie", "Grande Prairie"], ["AB", "Jasper", "Jasper"],
  ["SK", "", "Saskatchewan|\\bSask\\b"], ["SK", "Regina", "Regina"], ["SK", "Saskatoon", "Saskatoon"], ["SK", "Moose Jaw", "Moose Jaw"], ["SK", "Swift Current", "Swift Current"], ["SK", "Prince Albert", "Prince Albert"], ["SK", "North Battleford", "Battlefords?"], ["SK", "Yorkton", "Yorkton"], ["SK", "Davidson", "Davidson, Sask"], ["SK", "Lloydminster", "Lloydminster"],
  ["MB", "", "Manitoba"], ["MB", "Winnipeg", "Winnipeg"], ["MB", "Brandon", "Brandon, Man|in Brandon"], ["ON", "", "Ontario|\\bOnt\\b"], ["ON", "Toronto", "Toronto|\\bGTA\\b"], ["ON", "Ottawa", "Ottawa"], ["ON", "Windsor", "Windsor|Ambassador Bridge"], ["ON", "London", "London, Ont"], ["ON", "Kingston", "Kingston, Ont"], ["ON", "Barrie", "Barrie"], ["ON", "Sudbury", "Sudbury"], ["ON", "Thunder Bay", "Thunder Bay"], ["ON", "Sault Ste. Marie", "Sault Ste"], ["ON", "Kenora", "Kenora"], ["ON", "Niagara Falls", "Niagara|Peace Bridge"], ["ON", "Sarnia", "Sarnia"],
  ["QC", "", "Quebec|Québec"], ["QC", "Montréal", "Montr[eé]al"], ["QC", "Québec", "Quebec City|Québec City"], ["QC", "Saguenay", "Saguenay"], ["NB", "", "New Brunswick|\\bN\\.B\\."], ["NB", "Moncton", "Moncton"], ["NB", "Fredericton", "Fredericton"], ["NS", "", "Nova Scotia|\\bN\\.S\\.|Cobequid"], ["NS", "Halifax", "Halifax"], ["PE", "", "Prince Edward Island|\\bP\\.E\\.I\\."], ["NL", "", "Newfoundland|Labrador|\\bN\\.L\\."], ["NL", "St. John's", "St\\. John[’']s"], ["YT", "", "Yukon|Whitehorse"], ["NT", "", "Northwest Territories|Yellowknife"],
]                              ).map(([p, t, r]) => [p, t, new RegExp(`(?<![A-Za-z])(?:${r})(?![a-z])`)]);
/** CTV files its clips by newsroom. */
const DESK                                   = { vancouver: ["BC", "Vancouver"], "vancouver-island": ["BC", "Victoria"], calgary: ["AB", "Calgary"], lethbridge: ["AB", "Lethbridge"], edmonton: ["AB", "Edmonton"], regina: ["SK", "Regina"], yorkton: ["SK", "Yorkton"], saskatoon: ["SK", "Saskatoon"], "prince-albert": ["SK", "Prince Albert"], winnipeg: ["MB", "Winnipeg"], toronto: ["ON", "Toronto"], ottawa: ["ON", "Ottawa"], kitchener: ["ON", ""], london: ["ON", "London"], windsor: ["ON", "Windsor"], barrie: ["ON", "Barrie"], "northern-ontario": ["ON", "Sudbury"], montreal: ["QC", "Montréal"], atlantic: ["NS", ""] };
const MEX = /\bMexic(o|an)\b|Tijuana|Sinaloa|Canc[uú]n|Jalisco|Guadalajara|Puerto Vallarta|Sonora|Ju[aá]rez|Monterrey/;
const ROADY = "(?:highways?|hwys?\\.?|roads?|freeway|autoroute|trans-canada|coquihalla|interstate|the 401|qe ?ii|mountain pass|ring road|bridge|border crossing)";
const RULES                    = [
  ["cartel", /\bcartels?\b|\bnarco|(?=.*(?:\bmexic|tijuana|sinaloa|canc[uú]n))(?:.*(?:kidnap|gunfire|shootout|roadblocks?|shelter in place|travel advisor|violence erupt|abduct))/i],
  ["closure", new RegExp(`\\b${ROADY}\\b[^.!?]{0,70}\\b(?:clos(?:ed|es|ure|ures|ing)|shut(?:s|down)?|re-?open(?:s|ed)?|impassable|blocked)\\b|\\b(?:clos(?:ed|es|ure|ures)|shuts? down|re-?open(?:s|ed)?)\\b[^.!?]{0,50}\\b${ROADY}\\b|travel (?:is )?not (?:recommended|advised)|stranded (?:drivers|motorists|travell?ers)|avoid (?:all )?(?:non-essential )?travel`, "i")],
  ["border", /\bborder (?:crossings?|closures?|agents?|services|officers?|security|wait|delays?|patrol|guards?|restrictions?|shut|closed|checks?)|\bCBSA\b|\bCBP\b|canada[- ]u\.?s\.? border|(?:at|cross(?:ed|ing)?|across) the (?:canadian |u\.?s\.? |american |mexican |canada-u\.?s\.? )?border\b|ports? of entry/i],
  ["storm", /\bblizzards?\b(?! entertainment)|\b(?:winter|snow|ice|wind|vigorous|major|powerful|spring|dust) ?storms?\b|\bsnow ?storm|snowfall warning|freezing rain|white-?outs?\b|\bsnow squalls?|heavy snow|centimetres of snow|\bcm of snow|blowing snow|winter driving|slippery roads|icy roads|avalanche (?:risk|danger|warning|control)|extreme cold/i],
  ["crash", new RegExp(`pile-?up|jack-?knif|multi-vehicle|\\b(?:crash|collision|rollover)(?:es|s)?\\b[^.!?]{0,60}\\b${ROADY}\\b|\\b${ROADY}\\b[^.!?]{0,60}\\b(?:crash|collision|rollover)`, "i")],
];
const SKIP = /^\s*(sponsored|advertis|contest)|\bsponsored:|\b(NHL|NFL|NBA|MLB|CFL|WHL|hockey|playoffs?|box office|video game|Netflix|recipe|horoscope)\b/i;
const CAST = /^(?:watch:? *)?(?:ctv|global) (?:morning )?news\b.{0,40}?\b(?:at|@) ?(?:noon|five|six|5|6|11(?::30)?)(?![\d:])/i;
/** A full local newscast. Useful to have, but never the lead. */
export const isCast = (title        ) => CAST.test(title);
export const topicOf = (title        , desc        )               => { const t = `${title}. ${desc}`; if (isCast(title)) return "news"; if (SKIP.test(t)) return null; for (const [k, r] of RULES) if (r.test(t)) return k; return null; };
export function placesIn(text        )                                       { const provs = new Set        (), towns = new Set        (); for (const [p, t, r] of PLACES) if (r.test(text)) { provs.add(p); if (t) towns.add(t); } if (MEX.test(text)) provs.add("MX"); return { provs: [...provs], towns: [...towns] }; }
const brief = (t        ) => t.replace(/^Watch .{3,200} Videos? Online,.*$/is, "").replace(/\s*(For more info,? please go to|Subscribe to (?:Global|CTV)|Connect with (?:CTV|Global)|https?:\/\/).*$/is, "").slice(0, 240).trim();
const tidy = (t        ) => t.replace(/\s*\|\s*(CTV News|Global News|FULL|Watch News|Globalnews)\b.*$/i, "").replace(/^watch(?: live)?:\s*/i, "").trim();
function story(x                                                                                                                       , home                   )               {
  const topic = topicOf(x.title, x.desc); if (!topic || !x.at || !/^https:\/\//.test(x.link)) return null; const p = placesIn(`${x.title}. ${x.desc}`); if (!p.provs.length && home) { p.provs = [home[0]]; if (home[1]) p.towns = [home[1]]; }
  return { ...x, title: tidy(x.title), desc: brief(x.desc), topic, ...p };
}
const un = (s        ) => s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]*>/g, "").replace(/&#0?38;|&amp;/g, "&").replace(/&#8216;/g, "‘").replace(/&#8217;|&#0?39;|&apos;/g, "’").replace(/&#8220;|&#8221;|&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#8211;|&#8212;/g, "–").replace(/\s+/g, " ").trim();
const tag = (x        , t        ) => un(x.match(new RegExp(`<${t}\\b[^>]*>([\\s\\S]*?)</${t}>`, "i"))?.[1] || "");
export const CTV = (day        ) => `https://www.ctvnews.ca/arc/outboundfeeds/sitemap-video-by-day/${day}/`;
export const TUBE = ["https://www.youtube.com/feeds/videos.xml?channel_id=UChLtXXpo4Ge1ReTEboVvTDg", "https://www.youtube.com/feeds/videos.xml?channel_id=UCi7Zk9baY1tvdlgxIML8MXg"];
/** Global's own feeds by subject, beside its local ones. */
export const GLOBAL = ["https://globalnews.ca/canada/feed/", "https://globalnews.ca/world/feed/", "https://globalnews.ca/tag/winter-storm/feed/", "https://globalnews.ca/tag/road-closures/feed/", "https://globalnews.ca/tag/canada-us-border/feed/", "https://globalnews.ca/tag/mexico/feed/", "https://globalnews.ca/tag/cartel/feed/"];
export function parseCtv(xml        )          {
  if (!/<urlset\b/i.test(xml)) throw new Error("not a video list");
  return [...xml.matchAll(/<url>[\s\S]*?<\/url>/gi)].flatMap(m => { const u = m[0], link = tag(u, "loc"), id = tag(u, "video:player_loc").match(/^https:\/\/embed\.jasperplayer\.com\/?\?.*\bcontentId=(\d+)/)?.[1], desk = link.match(/ctvnews\.ca\/([a-z-]+)\/video\//)?.[1] || "";
    const s = story({ title: tag(u, "video:title"), desc: tag(u, "video:description"), link, at: Date.parse(tag(u, "lastmod")), outlet: "CTV News", img: tag(u, "video:thumbnail_loc").replace(/width=\d+&height=\d+/, "width=640&height=360"), secs: +tag(u, "video:duration") || undefined, ...(id ? { play: `https://embed.jasperplayer.com/?brand=CTV_NEWS&destination=ctvnews_web&language=en&contentId=${id}` } : {}) }, DESK[desk]); return s ? [s] : []; });
}
export function parseTube(xml        )          {
  if (!/<feed\b/i.test(xml)) throw new Error("not a video list"); const outlet = /<name>[^<]*CTV/i.test(xml) ? "CTV News" : "Global News";
  return [...xml.matchAll(/<entry>[\s\S]*?<\/entry>/gi)].flatMap(m => { const e = m[0], id = tag(e, "yt:videoId"); if (!/^[\w-]{11}$/.test(id)) return []; const s = story({ title: tag(e, "title"), desc: tag(e, "media:description"), link: `https://www.youtube.com/watch?v=${id}`, at: Date.parse(tag(e, "published")), outlet, img: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, play: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&autoplay=1` }); return s ? [s] : []; });
}
/** Global's articles, with their picture. */
export function parseArticles(xml        , home                   )          {
  const pic = new Map([...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map(m => [tag(m[0], "link"), un(m[0].match(/<enclosure url="([^"]+)"[^>]*type="image/i)?.[1] || "")]));
  return parseRss(xml, "Global News", home?.[0] || "").flatMap(x => { const s = story({ title: x.title, desc: x.desc, link: x.link, at: x.at, outlet: x.outlet, img: pic.get(x.link) || undefined }, home); return s ? [s] : []; });
}
/** Video links on one of Global's local video pages: the id, the link, and whatever title the page gives. */
export function globalLinks(html        )                                                {
  const by = new Map                                                     (); for (const m of html.matchAll(/<a\b[^>]*href="(?:https:\/\/globalnews\.ca)?\/video\/(\d+)\/([a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/gi)) { const slug = m[2].replace(/-/g, " "), t = un(m[3]).replace(/\b\d{1,2}:\d\d\b/g, "").trim(), o = by.get(m[1]), title = t || o?.title || slug; by.set(m[1], { id: m[1], link: `https://globalnews.ca/video/${m[1]}/${m[2]}/`, title }); } return [...by.values()];
}
const meta = (h        , p        ) => { const m = h.match(new RegExp(`<meta\\b[^>]*(?:property|name)="${p}"[^>]*>`, "i"))?.[0] || ""; return un(m.match(/content="([^"]*)"/i)?.[1] || ""); };
/** One of Global's video pages. */
export function parseGlobalVideo(html        , x                              , home                   )               {
  const at = Date.parse(html.match(/"uploadDate"\s*:\s*"([^"]+)"/)?.[1] || meta(html, "article:published_time") || html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] || ""), d = html.match(/"duration"\s*:\s*"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/), secs = d ? (+(d[1] || 0)) * 3600 + (+(d[2] || 0)) * 60 + +(d[3] || 0) : 0, img = meta(html, "og:image");
  return story({ title: meta(html, "og:title").replace(/\s*\|\s*Globalnews\.ca.*$/i, "").replace(/^Global News Video\s*[:|-]\s*/i, ""), desc: meta(html, "og:description"), link: x.link, at, outlet: "Global News", play: `https://globalnews.ca/video/embed/${x.id}/`, img: /^https:/.test(img) ? img : undefined, secs: secs || undefined }, home);
}
/** The broadcaster's own player, rather than YouTube's. */
const own = (s       ) => !!s.play && !s.play.includes("youtube");
const key = (s       ) => s.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 70);
/** One list, newest first. The first time a story was seen is kept, so an edit doesn't make it look new. */
export function mergeStories(lists           , now        , days = 5)          {
  const by = new Map               (); for (const q of lists.flat()) { const s = { ...q, title: tidy(q.title), desc: brief(q.desc) }; if (s.at > now + 36e5 || now - s.at > days * 864e5) continue; const o = by.get(key(s)); if (!o) by.set(key(s), s); else by.set(key(s), { ...o, title: s.title, ...(s.play && (!o.play || own(s) && !own(o)) ? { play: s.play, link: s.link, img: s.img || o.img, secs: s.secs } : {}), at: Math.min(o.at, s.at), provs: [...new Set([...o.provs, ...s.provs])], towns: [...new Set([...o.towns, ...s.towns])] }); }
  return [...by.values()].sort((a, b) => b.at - a.at).slice(0, 400);
}

/** The stories for one trip, newest first. A border story needs a border to cross, and a cartel story needs Mexico. */
export function pickStories(all         , r       , now        )           {
  const mex = r.countries.includes("MX"), cross = r.countries.length > 1, towns = new Set(r.towns.map(t => t.toLowerCase()));
  return all.flatMap((s)           => {
    if (now - s.at > 5 * 864e5 || s.topic === "news") return []; const t = `${s.title}. ${s.desc}`;
    if (s.topic === "cartel") return mex ? [{ ...s, here: r.towns.some(x => x.length > 4 && t.includes(x)), why: "Security in Mexico" }] : [];
    if (s.topic === "border") { if (!cross) return []; const us = /\bU\.?S\.?\b|United States|American|CBP|Canada/i.test(t), mx = /mexic/i.test(t); if (mx && !mex) return []; if (!mx && mex && !r.countries.includes("CA")) return []; if (!us && !mx) return []; const local = s.provs.some(p => r.provs.includes(p)); if (s.provs.filter(p => p !== "MX").length && !local) return []; return [{ ...s, here: local, why: "You cross a border on this trip" }]; }
    const said = [...t.matchAll(/(?:highways?|hwys?\.?|autoroutes?|routes?|interstate|i-)\s*(\d{1,3}[A-Z]?)/gi)].map(m => m[1].toUpperCase()), road = said.find(n => r.refs.some(x => x === n || x === n + "A")), inProv = s.provs.some(p => r.provs.includes(p)); if (!inProv) return [];
    const town = s.towns.find(x => towns.has(x.toLowerCase())) || r.towns.find(x => x.length > 4 && new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)); if (s.topic === "crash" && !road && !town) return [];
    if (s.topic === "closure" && said.length && !road) return []; return [{ ...s, here: !!(road || town), why: road ? `Names Highway ${road}, on your route` : town ? `${town} is on your route` : "In a province you drive through" }];
  }).slice(0, 14).concat(casts(all, r, now)).sort((a, b) => b.at - a.at);
}
/** The last newscast from each outlet, for each province on the route, if it is from the last day. Towns on the route come first. */
function casts(all         , r       , now        )           {
  const seen = new Set        (), near = (s       ) => s.towns.some(t => r.towns.includes(t)), c = all.filter(s => s.topic === "news" && s.play && now - s.at < 864e5 && s.provs.some(p => r.provs.includes(p))).sort((a, b) => +near(b) - +near(a) || b.at - a.at);
  return c.flatMap((s)           => { const k = s.outlet + s.provs[0]; if (seen.has(k)) return []; seen.add(k); return [{ ...s, here: false, why: "The full local newscast" }]; }).slice(0, 4);
}
/** The one to lead with: the newest that touches the route in the last day, or else the newest for the area. */
export const leadStory = (list          , now        )                => { const f = list.filter(s => s.topic !== "news" && now - s.at < 24 * 36e5); return f.find(s => s.here) || f[0] || null; };
