// Step 2: turn the primer's text into HTML and assemble the single index.html.
// Usage: node build/build.mjs <primer clone> <prepare.py output dir> <dir with node_modules/marked> <dir with body.woff2 and head.woff2>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const [repo, data, modules, fonts] = process.argv.slice(2).map(p => path.resolve(p));
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { marked } = createRequire(path.join(modules, "x.js"))("marked");
const read = p => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const src = f => read(path.join(here, "src", f));

const topicsJs = src("content-topics.js"), questionsJs = src("content-questions.js");
const { TOPICS, QUESTIONS } = new Function(topicsJs + questionsJs + ";return {TOPICS, QUESTIONS}")();
const images = JSON.parse(read(path.join(data, "images.json")));
const decks = JSON.parse(read(path.join(data, "anki.json")));
const used = new Set();

// ---------- which part of the README belongs to which topic ----------
const lines = read(path.join(repo, "README.md")).split("\n");
const at = h => { const i = lines.indexOf(h); if (i < 0) throw Error("Heading not found: " + h); return i; };
const R = {
  approach: [["## Study guide", "## System design interview questions with solutions"], ["## System design topics: start here", "## Performance vs scalability"]],
  scalability: [["## Performance vs scalability", "## Latency vs throughput"]],
  latency: [["## Latency vs throughput", "## Availability vs consistency"]],
  cap: [["## Availability vs consistency", "## Consistency patterns"]],
  consistency: [["## Consistency patterns", "## Availability patterns"]],
  availability: [["## Availability patterns", "## Domain name system"]],
  dns: [["## Domain name system", "## Content delivery network"]],
  cdn: [["## Content delivery network", "## Load balancer"]],
  lb: [["## Load balancer", "## Reverse proxy (web server)"]],
  proxy: [["## Reverse proxy (web server)", "## Application layer"]],
  app: [["## Application layer", "## Database"]],
  sql: [["## Database", "#### Federation"]],
  sqlscale: [["#### Federation", "#### SQL tuning"]],
  tuning: [["#### SQL tuning", "### NoSQL"]],
  nosql: [["### NoSQL", "### SQL or NoSQL"]],
  choose: [["### SQL or NoSQL", "## Cache"]],
  cache: [["## Cache", "### When to update the cache"], ["### Disadvantage(s): cache", "## Asynchronism"]],
  cacheup: [["### When to update the cache", "### Disadvantage(s): cache"]],
  async: [["## Asynchronism", "## Communication"]],
  http: [["## Communication", "### Remote procedure call (RPC)"]],
  rpc: [["### Remote procedure call (RPC)", "## Security"]],
  security: [["## Security", "## Appendix"]],
  numbers: [["## Appendix", "### Additional system design interview questions"]],
  more: [["### Additional system design interview questions", "## Contact info"]]
};
const slug = h => h.replace(/^#+\s*/, "").toLowerCase().replace(/[^\w\- ]/g, "").replace(/ /g, "-");
const anchors = {};
for (const [id, ranges] of Object.entries(R)) for (const [a, b] of ranges)
  for (let i = at(a); i < at(b); i++) if (/^#+ /.test(lines[i])) anchors[slug(lines[i])] = id === "more" ? "#more" : "#t-" + id;
Object.assign(anchors, { "index-of-system-design-topics": "#topics", "system-design-interview-questions-with-solutions": "#practice", "object-oriented-design-interview-questions-with-solutions": "#practice" });
const SOL = { pastebin: "pastebin", twitter: "twitter", web_crawler: "crawler", mint: "mint", social_graph: "social", query_cache: "cache", sales_rank: "sales", scaling_aws: "aws" };
const GH = "https://github.com/donnemartin/system-design-primer";

// ---------- HTML clean-up: an allow-list, with links and images rewritten ----------
const ALLOW = new Set("p br ul ol li strong b em i code pre table thead tbody tr th td h1 h2 h3 h4 h5 h6 blockquote a sup sub hr img".split(" "));
const esc = s => s.replace(/&(?!#?\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attr = (s, n) => { const m = s.match(new RegExp("\\b" + n + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i")); return m ? (m[1] ?? m[2] ?? m[3]) : ""; };
function link(href, self) {
  href = href.replace(/&amp;/g, "&");
  let m = href.match(/^(?:https?:\/\/github\.com\/donnemartin\/system-design-primer(?:\/blob\/master\/README\.md)?)?#([\w-]+)$/);
  if (m) return anchors[m[1]] ?? (m[1] === "contributing" ? GH + "#contributing" : "");
  m = href.match(/(?:solutions\/system_design|^\.\.)\/(\w+)\/README/);
  if (m && SOL[m[1]]) return "#q-" + SOL[m[1]];
  if (/^https?:\/\//.test(href)) return href;
  return /^[\w.]/.test(href) ? GH + "/blob/master/" + href : "";
}
function imageId(url) {
  const camo = url.match(/camo\.githubusercontent\.com\/\w+\/([0-9a-f]+)/);
  if (camo) url = Buffer.from(camo[1], "hex").toString();
  const id = path.basename(url).replace(/\.\w+$/, "");
  return images[id] ? id : null;
}
function clean(html, self = "", alt = "Diagram from the original", swap = null) {
  const open = []; // whether each <a> was kept
  let n = 0;
  return html.replace(/<!--[\s\S]*?-->/g, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g, (_, close, tag, rest) => {
    tag = tag.toLowerCase();
    if (tag === "span" && /font-weight:\s*(?:bold|[6-9]00)/.test(rest)) return "<b>";
    if (!ALLOW.has(tag)) return "";
    if (tag === "img") {
      const raw = attr(rest, "src"), id = swap?.[n++] ?? imageId(raw);
      if (!id) return "";
      used.add(id);
      return `<img data-i="${id}" width="${images[id].w}" height="${images[id].h}" alt="${esc(alt)}">`;
    }
    if (tag === "a") {
      if (close) return open.pop() ? "</a>" : "";
      const h = link(attr(rest, "href"), self), keep = h && h !== self;
      open.push(keep);
      return keep ? `<a href="${esc(h)}"${h[0] === "#" ? "" : ' target="_blank" rel="noopener"'}>` : "";
    }
    const hm = tag.match(/^h(\d)$/);
    if (hm) tag = "h" + Math.min(6, Math.max(3, +hm[1] + 1));
    return `<${close}${tag}>`;
  }).replace(/<b>([^<]*)(?!<\/b>)(?=<|$)/g, "<b>$1</b>").replace(/<\/b><\/b>/g, "</b>")
    .replace(/<p>(?:\s|<br>|<i><\/i>)*<\/p>/g, "").replace(/<(h\d)>\s*<\/\1>/g, "").replace(/&nbsp;/g, " ");
}
const md = (text, self, alt, swap) => clean(marked.parse(text.replace(/:\+1:/g, "Yes"), { gfm: true }), self, alt, swap);

// ---------- place the dated / take care notes inside the original text ----------
const LABEL = { dated: "Dated", check: "Take care" };
function annotate(html, flags, where) {
  for (const f of flags) {
    let text = "", map = [];
    for (let i = 0; i < html.length; i++) {
      if (html[i] === "<") { i = html.indexOf(">", i); continue; }
      let ch = html[i], s = i;
      if (ch === "&") { const m = html.slice(i, i + 8).match(/^&(#39|quot|amp|lt|gt);/); if (m) { ch = { "#39": "'", quot: '"', amp: "&", lt: "<", gt: ">" }[m[1]]; i += m[0].length - 1; } }
      if (/\s/.test(ch)) { if (text.endsWith(" ")) continue; ch = " "; }
      text += ch; map.push(s);
    }
    const p = text.indexOf(f.find);
    if (p < 0) { f.miss = true; continue; }
    f.miss = false;
    const from = map[p + f.find.length - 1];
    const m = /<\/(?:p|h\d|pre)>|<\/li>|<ul>|<ol>/g; m.lastIndex = from;
    const hit = m.exec(html);
    const cut = /^<\/(p|h|pre)/.test(hit[0]) ? hit.index + hit[0].length : hit.index;
    html = html.slice(0, cut) + `<aside class="note ${f.k}"><b>${LABEL[f.k]}.</b> ${esc(f.t)}</aside>` + html.slice(cut);
    f.placed = true;
  }
  return html;
}
const mustPlace = (flags, where) => { for (const f of flags) if (!f.placed) throw Error(`Note not placed in ${where}: ${f.find}`); };

// ---------- nest the original under its headings, so size and indent show what belongs to what ----------
const plain = h => h.replace(/<[^>]+>/g, "").replace(/&[^;]+;/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
function outline(html, where) {
  const parts = html.split(/(?=<h[3-6]>)/), heads = [];
  for (const p of parts) { const m = p.match(/^<h([3-6])>([\s\S]*?)<\/h\1>/); if (m) heads.push({ lv: +m[1], t: m[2], body: p.slice(m[0].length) }); }
  if (!heads.length) return html;
  const ranks = [...new Set(heads.map(h => h.lv))].sort(); // no skipped levels, and each piece starts at the top one
  let out = /^<h[3-6]>/.test(parts[0]) ? "" : parts[0], open = [], prev = [];
  for (const h of heads) {
    const bal = h.body.match(/<(\/?)(ul|ol|li|table|blockquote|pre|aside)\b/g) || [];
    if (bal.filter(x => x[1] === "/").length * 2 !== bal.length) throw Error(`Heading inside another element in ${where}: ${h.t}`);
    let lv = 3 + ranks.indexOf(h.lv);
    const cost = h.t.match(/^Disadvantage\(s\):?\s*(.+)/i); // "Disadvantage(s): failover" belongs under "Fail-over"
    if (cost && prev[lv] && plain(prev[lv]) === plain(cost[1]) && lv < 6) lv++; else { prev[lv] = h.t; prev.length = lv + 1; }
    while (open.length && open.at(-1) >= lv) { out += "</div>"; open.pop(); }
    open.push(lv);
    out += `<div class="sec s${lv}${/further reading/i.test(h.t) ? " refs" : ""}"><h${lv}>${h.t}</h${lv}>${h.body}`;
  }
  return out + "</div>".repeat(open.length);
}

// ---------- originals ----------
const D = { topics: {}, q: {}, anki: [], more: "", img: {} };
for (const [id, ranges] of Object.entries(R)) {
  const text = ranges.map(([a, b]) => lines.slice(at(a), at(b)).join("\n")).join("\n\n");
  const T = TOPICS.find(t => t.id === id);
  let html = md(text, id === "more" ? "#more" : "#t-" + id, T ? T.t + ", diagram from the original" : undefined);
  if (T) { html = annotate(html, T.flags, id); mustPlace(T.flags, id); D.topics[id] = outline(html, id); } else D.more = outline(html, id);
}
for (const Q of QUESTIONS) {
  const flags = Q.flags;
  if (Q.k === "sys") {
    const dir = Object.keys(SOL).find(k => SOL[k] === Q.id);
    const text = read(path.join(repo, "solutions/system_design", dir, "README.md"));
    const cut = text.indexOf("## Step 2:");
    const swap = dir === "scaling_aws" ? [1, 2, 3, 4, 5, 7].map(i => "scaling_aws_" + i) : [dir + "_basic", dir];
    D.q[Q.id] = {
      scope: outline(annotate(md(text.slice(text.indexOf("### Use cases"), cut), "#q-" + Q.id), flags, Q.id), Q.id),
      rest: outline(annotate(md(text.slice(cut), "#q-" + Q.id, Q.t + ", diagram from the original", swap), flags.filter(f => !f.placed), Q.id), Q.id)
    };
  } else {
    const nb = JSON.parse(read(path.join(repo, "solutions/object_oriented_design", Q.file + ".ipynb")));
    const cells = nb.cells.map(c => [c.cell_type, c.source.join("")]);
    const scope = cells.find(c => /^## Constraints/.test(c[1]))[1];
    const code = cells.filter(c => c[0] === "code" && c[1].trim()).map(c => c[1].replace(/^%%writefile.*\n/, "")).join("\n\n");
    D.q[Q.id] = { scope: md(scope), rest: "<pre><code>" + esc(code.replace(/&/g, "&amp;")) + "</code></pre>" };
  }
  mustPlace(flags, Q.id);
}

// ---------- Anki decks ----------
const DECK = { "Performance vs scalability": "scalability", "Latency vs throughput": "latency", "Consistency patterns": "consistency", "Availability patterns": "availability", "Availability vs consistency": "cap", "Domain name system": "dns", "Content delivery network": "cdn", "Load balancer": "lb", "Reverse proxy (web server)": "proxy", "Application layer": "app", "Database": "sql", "Federation": "sqlscale", "Sharding": "sqlscale", "Denormalization": "sqlscale", "SQL tuning": "tuning", "NoSQL": "nosql", "Key-value store": "nosql", "Document store": "nosql", "Wide column store": "nosql", "Graph database": "nosql", "SQL or NoSQL": "choose", "Cache": "cache", "Cache locations": "cache", "Database caching, what to cache": "cache", "Cache-aside": "cacheup", "Write-through": "cacheup", "Write-behind (write-back)": "cacheup", "Refresh-ahead": "cacheup", "Asynchronism": "async", "Communication": "http", "Hypertext transfer protocol (HTTP)": "http", "Transmission control protocol (TCP)": "http", "User datagram protocol (UDP)": "http", "Remote procedure call (RPC)": "rpc", "Representational state transfer (REST)": "rpc", "Security": "security", "Powers of two table": "numbers", "Latency numbers every programmer should know": "numbers", "MD5": "approach", "Base 62": "approach", "What is HATEOAS?": "rpc", "RPC and REST calls comparison": "rpc" };
for (const [id, front, back] of decks["System Design"]) {
  const f = front.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  if (!DECK[f]) throw Error("Unmapped Anki card: " + f);
  D.anki.push({ id: "a" + id, t: DECK[f], f, b: clean(back, "", f + ", diagram from the original") });
}
for (const id of used) D.img[id] = images[id].src;

// ---------- assemble ----------
const font = f => "data:font/woff2;base64," + fs.readFileSync(path.join(fonts, f)).toString("base64");
const css = src("style.css").replace("BODY_FONT", font("body.woff2")).replace("HEAD_FONT", font("head.woff2"));
const json = JSON.stringify(D).replace(/</g, "\\u003c");
const out = src("page.html")
  .replace("/*CSS*/", () => css)
  .replace("/*CONTENT*/", () => topicsJs + "\n" + questionsJs)
  .replace("/*APP*/", () => src("app.js").replace("/*SYNC*/", () => src("sync.js")))
  .replace("/*DATA*/", () => json);
fs.writeFileSync(path.join(here, "index.html"), out);
console.log("index.html", (out.length / 1048576).toFixed(2), "MB;", used.size, "images;", D.anki.length, "deck cards;",
  TOPICS.reduce((a, t) => a + t.cards.length, 0), "quick cards;", TOPICS.reduce((a, t) => a + t.quiz.length, 0), "quiz questions;",
  [...TOPICS, ...QUESTIONS].reduce((a, t) => a + t.flags.length, 0), "notes");
