{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const D = JSON.parse($("#data").textContent);
const view = $("#view");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const topic = id => TOPICS.find(t => t.id === id), question = id => QUESTIONS.find(q => q.id === id);
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 60000) / 864e5); };
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

/* ---------- saved progress ---------- */
const KEY = "sdp-study-v1";
const blank = () => ({ v: 1, done: {}, gaps: {}, q: {}, cards: {}, quiz: {}, all: false });
const isObj = x => x && typeof x === "object" && !Array.isArray(x);
function tidy(x) { // accept only the shape this page writes, so an old or edited backup can't break it
  const s = blank(); if (!isObj(x)) return s;
  for (const t of TOPICS) {
    if (isObj(x.done) && +x.done[t.id]) s.done[t.id] = +x.done[t.id];
    if (isObj(x.gaps) && typeof x.gaps[t.id] === "string") s.gaps[t.id] = x.gaps[t.id].slice(0, 200);
    const z = isObj(x.quiz) && x.quiz[t.id]; if (isObj(z)) s.quiz[t.id] = { hit: +z.hit || 0, n: +z.n || 0 };
  }
  for (const q of QUESTIONS) {
    const o = isObj(x.q) && x.q[q.id]; if (!isObj(o)) continue;
    s.q[q.id] = { draft: STEPS.map((_, i) => typeof o.draft?.[i] === "string" ? o.draft[i] : ""), scope: !!o.scope, shown: !!o.shown,
      hit: Array.isArray(o.hit) ? o.hit.filter(i => Number.isInteger(i) && q.marks[i]) : [], miss: Array.isArray(o.miss) ? o.miss.filter(topic) : null,
      hist: Array.isArray(o.hist) ? o.hist.filter(isObj).map(h => ({ at: +h.at || 0, hit: +h.hit || 0, n: +h.n || 1 })).slice(-20) : [], done: +o.done || 0, time: +o.time || 0 };
  }
  for (const c of CARDS) { const o = isObj(x.cards) && x.cards[c.id]; if (isObj(o)) s.cards[c.id] = { box: Math.min(6, Math.max(0, o.box | 0)), due: o.due | 0 }; }
  s.all = !!x.all;
  return s;
}
const CARDS = [
  ...TOPICS.flatMap(t => t.cards.map(([q, a]) => ({ id: t.id + "-" + hash(q), deck: "quick", t: t.id, q, a }))),
  ...D.anki.map(c => ({ id: c.id, deck: "explain", t: c.t, q: c.f, html: c.b }))
];
let S, stored = true;
try { S = tidy(JSON.parse(localStorage.getItem(KEY) || "null")); localStorage.setItem(KEY + "-test", "1"); localStorage.removeItem(KEY + "-test"); }
catch (e) { stored = false; S = S || blank(); }
const blankQ = () => ({ draft: STEPS.map(() => ""), scope: false, shown: false, hit: [], miss: null, hist: [], done: 0, time: 0 });
const Q = id => S.q[id] ??= blankQ();
const words = id => Q(id).draft.join(" ").trim().split(/\s+/).filter(Boolean).length;

/* ---------- spaced repetition: each "knew it" moves a card up a box, "didn't" sends it back ---------- */
const WAIT = [0, 1, 3, 7, 14, 30, 60];
const unlocked = c => S.all || S.done[c.t];
const dueCards = deck => CARDS.filter(c => c.deck === deck && unlocked(c) && (!S.cards[c.id] || S.cards[c.id].due <= today()));
const grade = (c, knew) => { const b = S.cards[c.id]?.box || 0, box = knew ? Math.min(6, b + 1) : 0; S.cards[c.id] = { box, due: today() + WAIT[box] }; save(); };
const nextWait = c => WAIT[Math.min(6, (S.cards[c.id]?.box || 0) + 1)];

/*SYNC*/

/* ---------- progress and what to do next ---------- */
const nDone = () => TOPICS.filter(t => S.done[t.id]).length, qDone = () => QUESTIONS.filter(q => S.q[q.id]?.done).length;
const percent = () => Math.floor(100 * (nDone() + qDone()) / (TOPICS.length + QUESTIONS.length));
const gapIds = () => TOPICS.filter(t => S.gaps[t.id]).map(t => t.id);
const nextTopic = () => TOPICS.find(t => !S.done[t.id]);
function nextStep() {
  const g = gapIds()[0];
  if (g) return { b: "Close a gap", h: topic(g).t, p: S.gaps[g], a: "#t-" + g, go: "Revisit this topic" };
  const open = QUESTIONS.find(q => S.q[q.id] && !S.q[q.id].done && words(q.id) > 0);
  if (open) return { b: "Unfinished attempt", h: open.t, p: S.q[open.id].shown ? "Compare your answer with the solution." : "Your draft is saved.", a: "#q-" + open.id, go: "Continue" };
  const due = dueCards("quick").length, seen = dueCards("quick").filter(c => S.cards[c.id]).length;
  if (seen >= 5) return { b: "Review", h: plural(due, "card") + " due", p: "Cards come back just as you're about to forget them.", a: "#review", go: "Review cards" };
  const t = nextTopic();
  if (t) return { b: nDone() ? "Next topic" : "Start here", h: t.t, p: t.gist, a: "#t-" + t.id, go: "Read this topic" };
  if (due >= 5) return { b: "Review", h: plural(due, "card") + " due", p: "Cards come back just as you're about to forget them.", a: "#review", go: "Review cards" };
  const q = QUESTIONS.find(q => !S.q[q.id]?.done);
  if (q) return { b: "Attempt this unaided", h: q.t, p: q.brief, a: "#q-" + q.id, go: "Start the question" };
  const last = q => S.q[q.id].hist.at(-1), weak = [...QUESTIONS].sort((a, b) => (last(a)?.hit / last(a)?.n || 0) - (last(b)?.hit / last(b)?.n || 0))[0];
  return { b: "Go again", h: weak.t, p: "Your lowest score so far. Try it from scratch.", a: "#q-" + weak.id, go: "Open the question" };
}

/* ---------- shared pieces ---------- */
const col = c => `--c:var(--${c})`;
const tlink = (t, cur) => `<a class="tlink ${S.done[t.id] ? "on" : ""}" style="${col(t.c)}" href="#t-${t.id}" ${cur === t.id ? 'aria-current="page"' : ""}><span class="box"></span><span>${t.t}${S.done[t.id] ? '<span class="skip"> (done)</span>' : ""}</span>${S.gaps[t.id] ? '<span class="tag">Revisit</span>' : ""}</a>`;
const topicList = cur => GROUPS.map(([g, name]) => `<div class="group"><b>${name}</b>${TOPICS.filter(t => t.g === g).map(t => tlink(t, cur)).join("")}</div>`).join("");
const chip = t => `<a class="chip ${S.done[t.id] ? "on" : ""}" style="${col(t.c)}" href="#t-${t.id}"><span class="box"></span>${t.t}</a>`;
const orig = (key, label) => `<details class="orig" data-src="${key}"><summary>${label}</summary><div class="src"></div></details>`;
function hydrate(root) { for (const i of $$("img[data-i]", root)) { i.src = D.img[i.dataset.i] || ""; i.removeAttribute("data-i"); } for (const t of $$("table", root)) if (!t.closest(".scroll")) { const d = document.createElement("div"); d.className = "scroll"; d.tabIndex = 0; t.before(d); d.append(t); } }
const SRC = { t: id => D.topics[id], s: id => D.q[id].rest, m: () => D.more };
let toastT; const toast = s => { const t = $("#toast"); t.textContent = s; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 3200); };

function side(cur) {
  const p = percent(), due = dueCards("quick").filter(c => S.cards[c.id]).length, g = gapIds().length;
  $("#side-progress").innerHTML = `<div class="meter-label"><span>Overall</span><b>${p}% done</b></div><div class="meter" role="progressbar" aria-label="Overall progress" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><i style="width:${p}%"></i></div>`;
  if (!$("#find-side").value.trim()) $("#side-list").innerHTML = topicList(cur);
  const here = cur ? "topics" : route.split("-")[0] === "q" || route === "more" ? "practice" : route;
  for (const a of $$("#tabs a")) {
    const k = a.dataset.tab, n = k === "review" ? due : k === "topics" ? g : 0;
    k === here ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
    a.innerHTML = a.textContent.replace(/\d.*/, "").trim() + (n ? ` <span class="n" aria-label="${n} ${k === "review" ? "cards due" : "to revisit"}">${n}</span>` : "");
  }
}

/* ---------- the map ---------- */
const NODES = [ // id, label, topics, wide [x,y,w,h], narrow [x,y,w,h], shape
  ["you", "You", ["approach"], [0, 172, 92, 62], [120, 10, 100, 50]],
  ["dns", "DNS", ["dns"], [205, 22, 120, 60], [0, 10, 92, 50]],
  ["cdn", "CDN", ["cdn"], [205, 322, 120, 60], [248, 10, 92, 50]],
  ["http", "HTTP, TCP", ["http"], [106, 186, 86, 34], [122, 84, 96, 32], "pill"],
  ["lb", "Load balancer", ["lb"], [203, 168, 146, 70], [95, 140, 150, 54], "stack"],
  ["proxy", "Web server", ["proxy"], [384, 168, 122, 70], [95, 232, 150, 54], "stack"],
  ["rpc", "RPC, REST", ["rpc"], [524, 186, 86, 34], [122, 320, 96, 32], "pill"],
  ["app", "App servers", ["app"], [626, 168, 126, 70], [95, 376, 150, 54], "stack"],
  ["cache", "Cache", ["cache", "cacheup"], [850, 10, 150, 72], [0, 478, 142, 62], "stack"],
  ["sql", "SQL", ["sql", "sqlscale", "tuning"], [850, 112, 150, 78], [200, 476, 142, 70], "db"],
  ["nosql", "NoSQL", ["nosql", "choose"], [850, 216, 150, 78], [200, 572, 142, 70], "db"],
  ["queue", "Queue", ["async"], [850, 322, 150, 68], [0, 574, 142, 60], "stack"]
];
const WIRES = [["you", "dns"], ["you", "cdn"], ["you", "lb"], ["lb", "proxy"], ["proxy", "app"], ["app", "cache"], ["app", "sql"], ["app", "nosql"], ["app", "queue"]];
const GROUND = ["scalability", "latency", "cap", "consistency", "availability", "security", "numbers"];
const narrow = matchMedia("(max-width:760px)");
function drawMap() {
  const box = $("#map"); if (!box) return;
  const wide = !narrow.matches, k = wide ? 3 : 4, N = Object.fromEntries(NODES.map(n => [n[0], n[k]]));
  const nx = nextStep().a, cueId = NODES.find(n => n[2].some(t => "#t-" + t === nx))?.[0];
  const wire = ([a, b]) => {
    const [ax, ay, aw, ah] = N[a], [bx, by, bw, bh] = N[b];
    if (wide) {
      if (a === "you" && b !== "lb") { const up = b === "dns"; return `M${ax + 46} ${up ? ay : ay + ah}C${ax + 46} ${by + bh / 2} ${ax + 110} ${by + bh / 2} ${bx - 4} ${by + bh / 2}`; }
      const x1 = ax + aw, y1 = ay + ah / 2, x2 = bx - 4, y2 = by + bh / 2, m = (x1 + x2) / 2; return `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`;
    }
    if (a === "you" && b !== "lb") return b === "dns" ? `M${ax} ${ay + ah / 2}H${bx + bw + 4}` : `M${ax + aw} ${ay + ah / 2}H${bx - 4}`;
    const x1 = ax + aw / 2, y1 = ay + ah, x2 = bx + bw / 2, y2 = by - 4;
    if (a === "app") { const left = bx < 100, y = by + bh / 2, tx = 177; return `M${tx} ${y1 + 8}V${y - 10}Q${tx} ${y} ${tx + (left ? -8 : 8)} ${y}H${left ? bx + bw + 13 : bx - 4}`; }
    return `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`;
  };
  const node = ([id, label, ts, w, n, shape]) => {
    const [x, y, bw, bh] = wide ? w : n, c = topic(ts[0]).c, d = ts.filter(t => S.done[t]).length, full = d === ts.length;
    const tint = `color-mix(in srgb,var(--${c}) 20%,var(--paper))`, fill = full ? `var(--${c})` : d ? `url(#g-${id})` : tint;
    const path = shape === "db" ? `M${x} ${y + 11}C${x} ${y - 3} ${x + bw} ${y - 3} ${x + bw} ${y + 11}V${y + bh - 11}C${x + bw} ${y + bh + 3} ${x} ${y + bh + 3} ${x} ${y + bh - 11}Z`
      : shape === "pill" ? `M${x + bh / 2} ${y}H${x + bw - bh / 2}A${bh / 2} ${bh / 2} 0 0 1 ${x + bw - bh / 2} ${y + bh}H${x + bh / 2}A${bh / 2} ${bh / 2} 0 0 1 ${x + bh / 2} ${y}Z`
      : `M${x} ${y + 2}L${x + bw - 1} ${y}L${x + bw} ${y + bh - 2}L${x + 2} ${y + bh}Z`;
    const go = ts.find(t => S.gaps[t]) || ts.find(t => !S.done[t]) || ts[0], multi = ts.length > 1;
    return `<a href="#t-${go}" class="${full ? "full" : d ? "part" : ""}" aria-label="${label}: ${ts.length > 1 ? `${d} of ${ts.length} topics done` : d ? "done" : "not done"}">
      ${d && !full ? `<linearGradient id="g-${id}"><stop offset="${d / ts.length}" style="stop-color:var(--${c})"/><stop offset="${d / ts.length}" style="stop-color:${tint}"/></linearGradient>` : ""}
      ${shape === "stack" ? [10, 5].map(o => `<path class="shape" style="fill:${full ? fill : tint}" transform="translate(${o} ${o})" d="${path}"/>`).join("") : ""}
      <path class="shape" style="fill:${fill}" d="${path}"/>
      ${shape === "db" ? `<path class="shape" style="fill:none" d="M${x} ${y + 11}C${x} ${y + 25} ${x + bw} ${y + 25} ${x + bw} ${y + 11}"/>` : ""}
      <text x="${x + bw / 2}" y="${y + bh / 2 + (shape === "db" ? 8 : 0) - (multi ? 8 : 0)}" font-size="${shape === "pill" ? 14 : 17}">${label}</text>
      ${multi ? `<text x="${x + bw / 2}" y="${y + bh / 2 + (shape === "db" ? 8 : 0) + 12}" font-size="14">${d} of ${ts.length}</text>` : ""}
      ${id === cueId ? `<rect class="cue" x="${x + bw / 2 - 25}" y="${y - 17}" width="50" height="23" rx="4"/><text class="cue-t" style="fill:#101010" x="${x + bw / 2}" y="${y - 5}">Next</text>` : ""}</a>`;
  };
  box.innerHTML = `<svg viewBox="${wide ? "-3 -10 1018 416" : "-3 -10 350 662"}" role="group" aria-label="Map of a typical system. Each box opens a topic."><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10Z" style="fill:var(--ink)"/></marker></defs>${WIRES.map(w => `<path class="wire" marker-end="url(#arr)" d="${wire(w)}"/>`).join("")}${NODES.map(node).join("")}</svg>`;
}
narrow.addEventListener("change", drawMap);

/* ---------- pages ---------- */
const PAGES = {
  home() {
    const n = nextStep(), due = dueCards("quick").length, g = gapIds();
    view.innerHTML = `<div class="wrap stack">
      <div><div class="today"><div><h1 tabindex="-1">${percent() ? `${percent()}% of the system filled in` : "Fill in the system, one box at a time"}</h1>
        <p class="soft">This is the path a request takes. Open a box to learn it, finish it, and it fills with colour.</p></div>
        <div class="next"><b>${n.b}</b><h2>${esc(n.h)}</h2><p>${esc(n.p)}</p><a class="btn" href="${n.a}">${n.go}</a></div></div>
      <div id="map"></div>
      <div class="ground"><b>Behind every box</b><div class="chips">${GROUND.map(i => chip(topic(i))).join("")}</div></div></div>
      <section><h2>The study loop</h2><div class="loop">
        <a href="#topics"><strong>${nDone()} of ${TOPICS.length}</strong><b>Skim the topics</b><span>Broad first. Short summaries.</span></a>
        <a href="#practice"><strong>${qDone()} of ${QUESTIONS.length}</strong><b>Attempt a question</b><span>Write your answer, then compare.</span></a>
        <a href="${g[0] ? "#t-" + g[0] : "#topics"}"><strong>${g.length}</strong><b>Revisit gaps</b><span>Topics you missed.</span></a>
        <a href="#review"><strong>${due}</strong><b>Review cards</b><span>${due ? "Due now." : nDone() ? "All caught up." : "Finish a topic to unlock its cards."}</span></a></div>
        ${g.length ? `<div class="chips">${g.map(i => chip(topic(i))).join("")}</div>` : ""}</section>
      <p class="soft small read"><span data-sync></span> <a href="#progress">Progress and backup</a></p></div>`;
    drawMap();
  },
  topics() {
    view.innerHTML = `<div class="wrap stack"><div><h1 tabindex="-1">Topics</h1><p class="soft" style="margin-top:8px">${nDone()} of ${TOPICS.length} done. Skim them all before you go deep on any.</p></div>
      <div class="find read"><label for="find-main">Search summaries, questions and the full original text</label><input id="find-main" type="search" autocomplete="off" placeholder="sharding, TTL, 503"></div>
      <div id="main-list"><div class="cols">${topicList()}</div></div></div>`;
  },
  t(id) {
    const t = topic(id), i = TOPICS.indexOf(t), nx = TOPICS.find((x, j) => j > i && !S.done[x.id]) || nextTopic(), done = !!S.done[id];
    const used = QUESTIONS.filter(q => q.marks.some(m => m[1] === id));
    quizzes = t.quiz.map(q => mkQuiz(q, id));
    const other = nx && nx.id !== id ? nx : null;
    view.innerHTML = `<header class="band" style="${col(t.c)}"><div><span>${GROUPS.find(g => g[0] === t.g)[1]}</span><h1 tabindex="-1">${t.t}</h1><p>${esc(t.gist)}</p>
        <button class="btn" data-act="done" data-id="${id}" aria-pressed="${done}">${done ? "Done" : "Mark as done"}</button></div></header>
      <div class="wrap stack read">
      ${S.gaps[id] ? `<div class="gap"><span><b>On your revisit list.</b> ${esc(S.gaps[id])}</span><button class="btn" data-act="ungap" data-id="${id}">I've got it now</button></div>` : ""}
      <section><div class="row spread"><h2>Key points</h2><button class="text" data-act="cover" aria-pressed="false">Cover the answers</button></div>
        <dl class="pts">${t.pts.map(([h, x]) => `<div><dt>${esc(h)}</dt><dd>${esc(x)}</dd></div>`).join("")}</dl></section>
      ${t.cons.length ? `<section><h2>What it costs you</h2><ul class="plain">${t.cons.map(c => `<li>${esc(c)}</li>`).join("")}</ul></section>` : ""}
      ${id === "numbers" ? NUMBERS : ""}
      ${t.flags.length ? `<section><h2>Out of date or worth a caveat</h2>${t.flags.map(f => `<aside class="note ${f.k}"><b>${f.k === "dated" ? "Dated" : "Take care"}.</b> ${esc(f.t)}</aside>`).join("")}<p class="soft small">These notes were added for this site and aren't from the original.</p></section>` : ""}
      <section><h2>Check yourself</h2><div class="quiz">${quizzes.map(quizHtml).join("")}</div></section>
      <section><h2>Go deeper</h2>${orig("t:" + id, "Read the full original text")}
        ${used.length ? `<p>Comes up in: ${used.map(q => `<a href="#q-${q.id}">${q.t}</a>`).join(", ")}</p>` : ""}</section>
      <div class="row">${done ? (other ? `<a class="btn" href="#t-${other.id}">Next: ${other.t}</a>` : `<a class="btn" href="#practice">Practice a question</a>`) : `<button class="btn" data-act="done-next" data-id="${id}" data-next="${other ? "t-" + other.id : "practice"}">Mark done${other ? `, next: ${other.t}` : " and practice a question"}</button>`}
        <a class="btn ghost" href="#topics">All topics</a></div></div>`;
    if (id === "numbers") numbers();
  },
  practice() {
    const row = q => { const o = S.q[q.id], h = o?.hist.at(-1);
      const tag = h ? `<span class="tag ${h.hit / h.n >= .7 ? "good" : ""}">${h.hit} of ${h.n} covered</span>` : o && words(q.id) ? '<span class="tag plain">Draft saved</span>' : `<span class="soft small">${q.k === "sys" ? q.level : ""}</span>`;
      return `<a href="#q-${q.id}"><div><h3>${q.t}</h3><p>${esc(q.brief)}</p></div>${tag}</a>`; };
    view.innerHTML = `<div class="wrap stack"><div class="read"><h1 tabindex="-1">Practice</h1><p class="soft" style="margin-top:8px">Write your own answer before you look. A rough attempt shows you what you don't know yet, which reading the solution first won't.</p></div>
      <section class="read"><h2>System design</h2><div class="list">${QUESTIONS.filter(q => q.k === "sys").map(row).join("")}</div></section>
      <section class="read"><h2>Object-oriented design</h2><p class="soft">Smaller coding questions. Some of the original's solutions are sketches with methods left to fill in.</p><div class="list">${QUESTIONS.filter(q => q.k === "oo").map(row).join("")}</div></section>
      <section class="read"><h2>Want more?</h2><p>The primer lists many more questions with reading links but no solutions, plus real architectures from known companies. <a href="#more">See the lists</a></p></section></div>`;
  },
  q(id) {
    const q = question(id), o = Q(id), sys = q.k === "sys", fields = sys ? STEPS : [["Your answer", "Clarify the rules, then list the classes, what each one holds, and its main methods. Code or plain words both work."]];
    const head = `<header class="band" style="${col(sys ? "apricot" : "lime")}"><div><a href="#practice">Practice</a><h1 tabindex="-1">${q.t}</h1><p>${esc(q.brief)}</p></div></header>`;
    const scope = `<details class="orig" ${o.shown ? "" : `${o.scope ? "open" : ""} data-scope="${id}"`}><summary>${o.shown ? (sys ? "Use cases, assumptions and load estimate" : "The rules") : sys ? "Ask the interviewer: show the assumptions" : "Ask the interviewer: show the rules"}</summary><div class="src">${D.q[id].scope}</div></details>`;
    if (!o.shown) {
      view.innerHTML = head + `<div class="wrap stack read">
        <div class="row spread"><p>${sys ? "Work through the four steps on your own. Rough notes are fine." : "Try it on your own first."} Your text saves as you type.</p><div class="row"><span id="clock" role="timer" aria-label="Time spent"></span><button class="text" data-act="clock">Start timer</button></div></div>
        <div class="steps">${fields.map(([h, p], i) => `<div class="field"><label for="ans-${id}-${i}">${h}</label><p>${p}</p><textarea id="ans-${id}-${i}" data-i="${i}" rows="${sys ? 5 : 12}"></textarea></div>${i === 0 ? `<div><p class="soft small" style="margin-bottom:8px">Write your own ${sys ? "questions" : "answer"} first, then open this to see what you'd be told.</p>${scope}</div>` : ""}`).join("")}</div>
        <div class="gate row spread"><span id="gate-msg" class="small"></span><div class="row"><button class="text" data-act="peek" data-id="${id}">I'm stuck, show it anyway</button><button class="btn" id="reveal" data-act="reveal" data-id="${id}">Compare with the solution</button></div></div></div>`;
      $$("textarea", view).forEach((t, i) => { t.value = o.draft[i]; t.addEventListener("input", () => { o.draft[i] = t.value; save(); gate(id); }); });
      hydrate(view); gate(id); tick();
      return;
    }
    if (!o.miss) o.miss = suggest(q, o);
    const mine = fields.map(([h], i) => o.draft[i].trim() ? `<div><b>${h}</b>\n${esc(o.draft[i].trim())}</div>` : "").join("");
    const last = o.hist.at(-1);
    view.innerHTML = head + `<div class="wrap stack read">
      ${o.done ? `<section class="saved"><h2>Saved: you covered ${last ? `${last.hit} of ${last.n}` : "this question"}</h2>${o.miss.length ? `<p>Revisit these, then come back and try again.</p><div class="chips">${o.miss.map(i => chip(topic(i))).join("")}</div>` : "<p>No topics to revisit.</p>"}
        <div class="row"><a class="btn" href="${o.miss.find(i => S.gaps[i]) ? "#t-" + o.miss.find(i => S.gaps[i]) : "#practice"}">${o.miss.find(i => S.gaps[i]) ? "Revisit " + topic(o.miss.find(i => S.gaps[i])).t : "Pick another question"}</a><button class="btn ghost" data-act="again" data-id="${id}">Try again from scratch</button></div>
        ${o.hist.length > 1 ? `<p class="soft">Attempts so far: ${o.hist.map(h => `${h.hit} of ${h.n}`).join(", then ")}</p>` : ""}</section>` : ""}
      <section><h2>Your answer</h2><div class="mine">${mine || "<span>You revealed this one without writing an answer.</span>"}</div></section>
      <section><h2>The solution</h2>${scope}${orig("s:" + id, sys ? "Read the full solution and diagrams" : "Read the code")}</section>
      <section><h2>What did you cover?</h2><p class="soft">Tick what was in your answer. Be strict: it only counts if you wrote it or said it.</p>
        <div class="ticks">${q.marks.map((m, i) => `<label><input type="checkbox" id="mark-${id}-${i}" data-mark="${i}" ${o.hit.includes(i) ? "checked" : ""}><span>${esc(m[0])}</span></label>`).join("")}</div></section>
      ${sys || q.marks.some(m => m[1]) ? `<section><h2>Topics to revisit</h2><p class="soft">Picked from what you didn't tick. Change them if you like.</p><div class="ticks" id="miss"></div></section>` : ""}
      <div class="row"><button class="btn" data-act="finish" data-id="${id}">${o.done ? "Save changes" : "Save and finish"}</button>${o.done ? "" : `<button class="text" data-act="edit" data-id="${id}">Back to my answer</button>`}</div></div>`;
    hydrate(view); missList(q, o);
  },
  review() {
    const n = { quick: dueCards("quick").length, explain: dueCards("explain").length };
    if (!run || run.over) run = run?.over ? run : start(mode);
    view.innerHTML = `<div class="wrap stack read"><div><h1 tabindex="-1">Review</h1><p class="soft" style="margin-top:8px">Answer in your head or out loud before you check. Cards you know come back after 1, 3, 7, 14, 30, then 60 days.</p></div>
      <div class="seg"><button data-act="mode" data-m="quick" aria-pressed="${mode === "quick"}">Quick cards<small>${n.quick} ready</small></button><button data-act="mode" data-m="explain" aria-pressed="${mode === "explain"}">Explain it<small>${n.explain} ready</small></button><button data-act="mode" data-m="quiz" aria-pressed="${mode === "quiz"}">Mixed quiz<small>10 questions</small></button></div>
      <div id="run"></div>
      <label class="tickrow"><input type="checkbox" id="all-cards" ${S.all ? "checked" : ""}><span>Include topics I haven't finished</span></label>
      <p class="soft small">Quick cards test one fact each and are condensed from the primer's text. Explain it uses the 42 original Anki cards from the System Design deck. The other two decks, system design and object-oriented exercises, are the questions on the <a href="#practice">Practice</a> page.</p></div>`;
    drawRun();
  },
  more() {
    view.innerHTML = `<div class="wrap stack read"><div><h1 tabindex="-1">More questions and real architectures</h1><p class="soft" style="margin-top:8px">The primer's reading lists, in full. Many links are old and some no longer work.</p></div><div class="src" style="border:0;padding-inline:0">${D.more}</div></div>`;
    hydrate(view);
  },
  progress() {
    const boxes = [["New", c => !S.cards[c.id]], ["Learning", c => S.cards[c.id] && S.cards[c.id].box < 3], ["Known for a week or more", c => S.cards[c.id]?.box >= 3]].map(([l, f]) => [l, CARDS.filter(c => c.deck === "quick" && f(c)).length]);
    view.innerHTML = `<div class="wrap stack read"><h1 tabindex="-1">Progress and backup</h1>
      <section><p><b>${percent()}% done:</b> ${nDone()} of ${TOPICS.length} topics and ${qDone()} of ${QUESTIONS.length} questions.</p><p>Quick cards: ${boxes.map(([l, n]) => `${n} ${l.toLowerCase()}`).join(", ")}.</p></section>
      <section><h2>Where it's saved</h2><p data-sync role="status"></p><p class="soft">A copy also stays in this browser. A backup code holds everything, if you want one of your own.</p>
        <div class="row"><button class="btn" data-act="copy">Copy backup code</button></div><textarea id="code" rows="3" readonly hidden aria-label="Backup code"></textarea></section>
      <section><h2>Restore</h2><div class="field"><p>Paste a backup code. It replaces your current progress on every synced device.</p><textarea id="restore" rows="3" aria-label="Paste backup code"></textarea></div><div class="row"><button class="btn ghost" data-act="restore">Restore</button><span id="restore-msg" role="status"></span></div></section>
      <section><h2>Start over</h2><div class="row" id="reset-row"><button class="btn ghost" data-act="reset">Erase all progress</button></div></section></div>`;
  }
};

/* ---------- quiz ---------- */
let quizzes = [];
const mkQuiz = (q, t) => ({ q: q[0], t, opts: shuffle(q[1].map((x, i) => [x, i === 0])), why: q[2], pick: null });
const quizHtml = (z, i) => `<fieldset data-quiz="${i}"><legend>${esc(z.q)}</legend>${z.opts.map(([x, ok], j) => { const p = z.pick !== null, c = !p ? "" : ok ? "right" : z.pick === j ? "wrong" : "";
  return `<button class="opt ${c}" data-act="pick" data-i="${i}" data-j="${j}" ${p ? "disabled" : ""}><span>${esc(x)}</span>${c === "right" ? "<b>Correct</b>" : c === "wrong" ? "<b>Your answer</b>" : ""}</button>`; }).join("")}${z.pick !== null ? `<p class="why" tabindex="-1" role="status">${z.opts[z.pick][1] ? "Right." : "Not quite."} ${esc(z.why)}</p>` : ""}</fieldset>`;

/* ---------- attempt helpers ---------- */
const NEED = 30;
function gate(id) {
  const n = words(id), b = $("#reveal"); if (!b) return;
  b.disabled = n < NEED;
  $("#gate-msg").textContent = n < NEED ? `${n} of ${NEED} words before you can compare` : `${n} words written`;
}
const suggest = (q, o) => [...new Set(q.marks.filter((m, i) => m[1] && !o.hit.includes(i)).map(m => m[1]))];
function missList(q, o) {
  const box = $("#miss"); if (!box) return;
  const ids = [...new Set(q.marks.map(m => m[1]).filter(Boolean))];
  box.innerHTML = ids.map(i => `<label><input type="checkbox" id="miss-${i}" data-miss="${i}" ${o.miss.includes(i) ? "checked" : ""}><span>${topic(i).t}</span></label>`).join("");
}
let clock = 0;
const tick = () => { const c = $("#clock"); if (!c) return stopClock(); const s = Q(route.slice(2)).time; c.textContent = s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : ""; };
const stopClock = () => { clearInterval(clock); clock = 0; };

/* ---------- card and quiz sessions ---------- */
let run = null, mode = "quick";
function start(m) {
  if (m === "quiz") {
    const pool = TOPICS.filter(t => S.all || S.done[t.id]).flatMap(t => t.quiz.map(q => [q, t.id]));
    return { m, list: shuffle(pool).slice(0, 10).map(([q, t]) => mkQuiz(q, t)), i: 0 };
  }
  const due = dueCards(m), old = shuffle(due.filter(c => S.cards[c.id])), fresh = due.filter(c => !S.cards[c.id]);
  return { m, list: [...old, ...shuffle(fresh.slice(0, 20))].slice(0, m === "quick" ? 20 : 8), i: 0, open: false, knew: 0, seen: new Set(), missed: new Set() };
}
function drawRun(focus) {
  const box = $("#run"); if (!box) return;
  const r = run;
  if (!r.list.length) {
    const any = TOPICS.some(t => S.done[t.id]) || S.all;
    box.innerHTML = any ? `<div class="stack"><section><h2>All caught up</h2><p>No cards are due in this deck today.</p><div class="row"><a class="btn" href="${nextStep().a === "#review" ? "#practice" : nextStep().a}">${nextTopic() ? "Read the next topic" : "Practice a question"}</a></div></section></div>`
      : `<div class="stack"><section><h2>Nothing to review yet</h2><p>Finishing a topic unlocks its cards and quiz questions. You can also include unfinished topics below.</p><div class="row"><a class="btn" href="#t-${nextTopic().id}">Start with ${nextTopic().t}</a></div></section></div>`;
    return;
  }
  if (r.i >= r.list.length) {
    r.over = true;
    const ids = r.m === "quiz" ? [...new Set(r.list.filter(z => !z.opts[z.pick][1]).map(z => z.t))] : [...r.missed];
    const n = r.m === "quiz" ? `${r.list.filter(z => z.opts[z.pick][1]).length} of ${r.list.length} right` : `${r.knew} of ${r.seen.size} known first time`;
    box.innerHTML = `<div class="stack"><section><h2 tabindex="-1">${n}</h2>${ids.length ? `<p>You slipped on ${ids.length === 1 ? "this topic" : "these topics"}:</p><div class="chips">${ids.map(i => chip(topic(i))).join("")}</div>` : "<p>Nothing missed.</p>"}
      <div class="row">${ids.length ? `<button class="btn" data-act="add-gaps" data-ids="${ids.join()}">Add to my revisit list</button>` : ""}<button class="btn ${ids.length ? "ghost" : ""}" data-act="mode" data-m="${r.m}">${r.m === "quiz" ? "New quiz" : "Keep going"}</button></div></section></div>`;
    if (focus) $("h2", box).focus();
    return;
  }
  if (r.m === "quiz") {
    const z = r.list[r.i]; quizzes = r.list;
    box.innerHTML = `<div class="stack" style="gap:16px"><p class="soft">Question ${r.i + 1} of ${r.list.length}</p><div class="quiz">${quizHtml(z, r.i)}</div>${z.pick !== null ? `<div class="row"><button class="btn" data-act="quiz-next">${r.i + 1 < r.list.length ? "Next question" : "See result"}</button><a class="small" href="#t-${z.t}">${topic(z.t).t}</a></div>` : ""}</div>`;
    if (focus) ($("[data-act=quiz-next]", box) || $(".opt", box))?.focus({ preventScroll: true });
    return;
  }
  const c = r.list[r.i], t = topic(c.t), w = nextWait(c);
  box.innerHTML = `<article class="card" style="${col(t.c)}"><header><span>${t.t}</span><span>${r.list.length - r.i} left</span></header>
    <div class="body"><p class="q">${c.deck === "explain" ? "Explain: " : ""}${esc(c.q)}</p>${r.open ? (c.html ? `<div class="back" tabindex="0">${c.html}</div>` : `<p class="a">${esc(c.a)}</p>`) : c.deck === "explain" ? '<p class="soft">Say it out loud as if to an interviewer: what it is, when to use it, what it costs.</p>' : ""}</div>
    <div class="act">${r.open ? `<button class="btn ghost" data-act="grade" data-k="0">Didn't know<small>Again this session</small></button><button class="btn" data-act="grade" data-k="1">Knew it<small>Back in ${plural(w, "day")}</small></button>` : '<button class="btn" data-act="flip">Show answer</button>'}</div></article>
    <p class="soft small" style="margin-top:10px">On a keyboard: Space to show, 1 for didn't know, 2 for knew it.</p>`;
  hydrate(box);
  if (focus) (r.open ? $("[data-k='1']", box) : $("[data-act=flip]", box)).focus({ preventScroll: true });
}

/* ---------- numbers page tools ---------- */
const LAT = [["L1 cache reference", .5], ["Main memory reference", 100], ["Compress 1 KB, or send it over 1 Gbps", 1e4], ["Read 4 KB randomly from SSD", 15e4], ["Read 1 MB from memory", 25e4], ["Round trip in a data center", 5e5], ["Read 1 MB from SSD", 1e6], ["HDD seek", 1e7], ["Read 1 MB from HDD", 3e7], ["California to Netherlands and back", 15e7]];
const ns = n => n < 1e3 ? n + " ns" : n < 1e6 ? n / 1e3 + " µs" : n / 1e6 + " ms";
const NUMBERS = `<section><h2>How long things take</h2><p class="soft">The scale is compressed: each short step to the right means 10 times slower. The longest bar is 300 million times the shortest.</p><div class="bars">${LAT.map(([l, n]) => `<div class="${n >= 1e7 ? "far" : ""}"><b style="font-weight:400">${l}</b><i style="width:${(4 + 96 * Math.log10(n / .5) / Math.log10(3e8)).toFixed(1)}%"></i><span>${ns(n)}</span></div>`).join("")}</div></section>
  <section><h2>Estimator</h2><div class="calc"><div><label for="c-n">Requests a month</label><div class="pair"><input id="c-n" inputmode="decimal" value="1"><select id="c-nu" aria-label="Unit"><option value="1e6">million</option><option value="1e9" selected>billion</option></select></div></div><div><label for="c-s">Size of each</label><div class="pair"><input id="c-s" inputmode="decimal" value="1"><select id="c-su" aria-label="Size unit"><option value="1">bytes</option><option value="1e3" selected>KB</option><option value="1e6">MB</option></select></div></div></div><div class="outs" id="c-out" aria-live="polite"></div></section>
  <section><h2>Estimate it yourself</h2><p id="d-q"></p><div class="row"><input id="d-a" style="max-width:190px" aria-label="Your estimate" placeholder="400 or 4k" autocomplete="off"><button class="btn" data-act="drill">Check</button><button class="text" data-act="drill-new">New one</button></div><p id="d-r" role="status"></p></section>`;
const num = s => { const m = String(s).replace(/,/g, "").trim().match(/^(\d*\.?\d+)\s*(k|m|b|thousand|million|billion)?/i); return m ? m[1] * ({ k: 1e3, t: 1e3, m: 1e6, b: 1e9 }[(m[2] || "")[0]?.toLowerCase()] || 1) : NaN; };
const fmt = n => n >= 10 ? Math.round(+n.toPrecision(2)).toLocaleString("en-US") : String(+n.toPrecision(2));
const bytes = n => { for (const [u, k] of [["PB", 1e15], ["TB", 1e12], ["GB", 1e9], ["MB", 1e6], ["KB", 1e3]]) if (n >= k) return +(n / k).toPrecision(3) + " " + u; return Math.round(n) + " bytes"; };
let drill;
function newDrill() {
  const [n, u] = [[10, "million"], [50, "million"], [100, "million"], [500, "million"], [1, "billion"], [5, "billion"], [10, "billion"], [15, "billion"], [100, "billion"], [250, "billion"]][Math.random() * 10 | 0], w = ["reads", "writes", "searches", "uploads"][Math.random() * 4 | 0];
  drill = { total: n * (u === "million" ? 1e6 : 1e9), say: `${n} ${u} ${w} a month` };
  $("#d-q").textContent = `${drill.say}. About how many per second?`; $("#d-a").value = ""; $("#d-r").textContent = "";
}
function numbers() {
  const calc = () => { const n = num($("#c-n").value) * $("#c-nu").value, s = num($("#c-s").value) * $("#c-su").value;
    $("#c-out").innerHTML = isFinite(n) && isFinite(s) ? `<div><strong>${fmt(n / 2.5e6)}</strong>per second on average</div><div><strong>${bytes(n * s)}</strong>a month</div><div><strong>${bytes(n * s * 36)}</strong>in 3 years</div>` : "<p>Enter two numbers.</p>"; };
  for (const i of ["c-n", "c-nu", "c-s", "c-su"]) $("#" + i).addEventListener("input", calc);
  $("#d-a").addEventListener("keydown", e => { if (e.key === "Enter") ACT.drill(); });
  calc(); newDrill();
}

/* ---------- search ---------- */
const strip = h => { const d = document.createElement("template"); d.innerHTML = h.replace(/<\/(p|li|h\d|td|th|pre)>/g, " "); return d.content.textContent.replace(/\s+/g, " "); };
let index;
function find(q) {
  index ??= [...TOPICS.map(t => ({ h: "#t-" + t.id, t: t.t, k: "Topic", s: [t.gist, ...t.pts.flat(), ...t.cons, ...t.flags.map(f => f.t)].join(" "), o: strip(D.topics[t.id]) })), ...QUESTIONS.map(x => ({ h: "#q-" + x.id, t: x.t, k: "Question", s: x.brief, o: "" }))];
  const ql = q.toLowerCase(), hits = [];
  for (const e of index) {
    const a = e.t.toLowerCase().indexOf(ql), b = e.s.toLowerCase().indexOf(ql), c = e.o.toLowerCase().indexOf(ql);
    if (a < 0 && b < 0 && c < 0) continue;
    const txt = b >= 0 ? e.s : c >= 0 ? e.o : "", p = b >= 0 ? b : c;
    hits.push([a >= 0 ? 0 : b >= 0 ? 1 : 2, e, txt ? (p > 40 ? "…" : "") + esc(txt.slice(Math.max(0, p - 40), p)) + `<mark>${esc(txt.slice(p, p + q.length))}</mark>` + esc(txt.slice(p + q.length, p + q.length + 70)) + "…" : esc(e.s.slice(0, 90))]);
  }
  hits.sort((x, y) => x[0] - y[0]);
  return `<div class="hits">${hits.length ? hits.map(([r, e, s]) => `<a href="${e.h}"><b>${e.t}</b>${r === 2 ? "In the original text: " : ""}${s}</a>`).join("") : `<p>Nothing matches “${esc(q)}”. Try a shorter word.</p>`}</div>`;
}

/* ---------- actions ---------- */
const go = h => { location.hash === "#" + h ? render(true) : location.hash = h; };
const finishTopic = id => { const was = S.done[id]; S.done[id] = Date.now(); delete S.gaps[id]; save(); if (!was && (!run || run.m !== "quiz")) run = null; return was ? 0 : topic(id).cards.length; };
const ACT = {
  skip() { view.focus(); },
  done(b) { const id = b.dataset.id; if (S.done[id]) { delete S.done[id]; save(); } else toast(`Done. ${plural(finishTopic(id), "card")} added to your review.`); const y = scrollY; render(); scrollTo(0, y); $(`[data-act=done]`)?.focus({ preventScroll: true }); },
  "done-next"(b) { toast(`Done. ${plural(finishTopic(b.dataset.id), "card")} added to your review.`); go(b.dataset.next); },
  ungap(b) { delete S.gaps[b.dataset.id]; S.done[b.dataset.id] ??= Date.now(); save(); toast("Taken off your revisit list."); render(); },
  cover(b) { const l = $(".pts"), on = !l.classList.contains("hide"); l.classList.toggle("hide", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "Show all" : "Cover the answers";
    const t = topic(route.slice(2)); $$("dd", l).forEach((d, i) => { if (on) d.innerHTML = `<button data-act="uncover" data-i="${i}">Say it, then tap to check</button>`; else d.textContent = t.pts[i][1]; }); },
  uncover(b) { const d = b.parentNode; d.textContent = topic(route.slice(2)).pts[b.dataset.i][1]; $(".pts dd>button")?.focus({ preventScroll: true }); },
  pick(b) { const z = quizzes[b.dataset.i]; z.pick = +b.dataset.j; if (route === "review") return drawRun(true);
    const f = b.closest("fieldset"); f.outerHTML = quizHtml(z, b.dataset.i); $(`[data-quiz="${b.dataset.i}"] .why`).focus({ preventScroll: true });
    if (quizzes.every(x => x.pick !== null)) { const hit = quizzes.filter(x => x.opts[x.pick][1]).length; S.quiz[z.t] = { hit, n: quizzes.length }; save(); } },
  "quiz-next"() { run.i++; drawRun(true); },
  clock(b) { const id = route.slice(2); if (clock) { stopClock(); save(); b.textContent = "Resume timer"; } else { b.textContent = "Pause timer"; tick(); clock = setInterval(() => { if (route !== "q-" + id || !$("#clock")) return stopClock(); Q(id).time++; if (Q(id).time % 10 === 0) store(); tick(); }, 1000); } },
  reveal(b) { const o = Q(b.dataset.id); o.shown = true; o.miss = null; stopClock(); save(); render(true); },
  peek(b) { ACT.reveal(b); },
  edit(b) { Q(b.dataset.id).shown = false; save(); render(true); },
  finish(b) { const id = b.dataset.id, q = question(id), o = Q(id), rec = { at: Date.now(), hit: o.hit.length, n: q.marks.length };
    if (o.done) o.hist[Math.max(0, o.hist.length - 1)] = rec; else o.hist.push(rec);
    o.done = Date.now(); for (const i of o.miss) S.gaps[i] = `You missed this in “${q.t}”.`;
    save(); toast(o.miss.length ? `Saved. ${plural(o.miss.length, "topic")} on your revisit list.` : "Saved."); render(true); },
  again(b) { const o = Q(b.dataset.id); Object.assign(o, { draft: STEPS.map(() => ""), scope: false, shown: false, hit: [], miss: null, done: 0, time: 0 }); save(); render(true); },
  mode(b) { mode = b.dataset.m; run = start(mode); render(); $(`[data-m=${mode}]`)?.focus({ preventScroll: true }); },
  flip() { run.open = true; drawRun(true); },
  grade(b) { const c = run.list[run.i], knew = b.dataset.k === "1", first = !run.seen.has(c.id); run.seen.add(c.id); if (first && knew) run.knew++; if (!knew) { run.missed.add(c.t); run.list.push(c); } grade(c, knew); run.i++; run.open = false; drawRun(true); side(); },
  "add-gaps"(b) { const ids = b.dataset.ids.split(","); for (const i of ids) S.gaps[i] = run.m === "quiz" ? "You missed this in a mixed quiz." : "You missed a card on this."; save(); b.disabled = true; b.textContent = "Added"; side(); },
  drill() { const v = num($("#d-a").value), want = drill.total / 2.5e6, r = $("#d-r"); if (!isFinite(v)) return r.textContent = "Type a number, such as 400 or 4k.";
    r.textContent = `${v >= want * .7 && v <= want * 1.4 ? "Close enough." : "Not close."} ${drill.say} ÷ 2.5 million seconds ≈ ${fmt(want)} per second.`; },
  "drill-new"() { newDrill(); $("#d-a").focus(); },
  copy() { const code = JSON.stringify(S), t = $("#code"); const show = () => { t.hidden = false; t.value = code; t.focus(); t.select(); toast("Select and copy the code in the box."); };
    try { navigator.clipboard.writeText(code).then(() => toast("Backup code copied."), show); } catch (e) { show(); } },
  restore() { const m = $("#restore-msg"); let x; try { x = JSON.parse($("#restore").value); } catch (e) { } if (!isObj(x) || x.v !== 1 || !isObj(x.done)) return m.textContent = "That isn't a backup code from this site. Copy the whole code and try again."; S = tidy(x); run = null; save(true); toast("Progress restored."); render(); },
  reset() { $("#reset-row").innerHTML = `<span>This erases every tick, answer and card on every synced device. It can't be undone.</span><button class="btn" data-act="reset-yes">Erase everything</button><button class="btn ghost" data-act="reset-no">Keep it</button>`; $("[data-act=reset-no]").focus(); },
  "reset-yes"() { S = blank(); run = null; save(true); toast("Progress erased."); render(); },
  "reset-no"() { render(); }
};
addEventListener("click", e => { const b = e.target.closest?.("[data-act]"); if (!b || b.disabled) return; if (b.dataset.act === "skip") e.preventDefault(); ACT[b.dataset.act](b); });
addEventListener("toggle", e => { const d = e.target; if (d.dataset?.src && d.open) { const b = $(".src", d); if (!b.innerHTML) { const [k, i] = d.dataset.src.split(":"); b.innerHTML = SRC[k](i); hydrate(b); } } if (d.dataset?.scope) { Q(d.dataset.scope).scope = d.open; save(); } }, true);
addEventListener("change", e => {
  const x = e.target;
  if (x.dataset.mark) { const q = question(route.slice(2)), o = Q(q.id), i = +x.dataset.mark; o.hit = x.checked ? [...new Set([...o.hit, i])] : o.hit.filter(j => j !== i); o.miss = suggest(q, o); save(); missList(q, o); }
  if (x.dataset.miss) { const o = Q(route.slice(2)); o.miss = x.checked ? [...new Set([...o.miss, x.dataset.miss])] : o.miss.filter(j => j !== x.dataset.miss); save(); }
  if (x.id === "all-cards") { S.all = x.checked; save(); run = start(mode); render(); $("#all-cards").focus({ preventScroll: true }); }
});
addEventListener("input", e => {
  const q = e.target.value?.trim();
  if (e.target.id === "find-side") $("#side-list").innerHTML = q.length > 1 ? find(q) : topicList(route.startsWith("t-") ? route.slice(2) : "");
  if (e.target.id === "find-main") $("#main-list").innerHTML = q.length > 1 ? find(q) : `<div class="cols">${topicList()}</div>`;
});
addEventListener("keydown", e => {
  if (route !== "review" || !run || run.m === "quiz" || run.i >= run.list.length || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (!run.open && e.key === " " && !e.target.closest("button,a")) { e.preventDefault(); ACT.flip(); }
  else if (run.open && (e.key === "1" || e.key === "2")) ACT.grade({ dataset: { k: e.key === "2" ? "1" : "0" } });
});

/* ---------- routing ---------- */
let route = "home";
function render(top) {
  const r = location.hash.slice(1), [k, ...rest] = r.split("-"), id = rest.join("-");
  if (r === "view") return;
  stopClock();
  route = k === "t" && topic(id) || k === "q" && question(id) ? r : PAGES[r] && r.length > 1 ? r : "home";
  if (route.startsWith("t-")) PAGES.t(id); else if (route.startsWith("q-")) PAGES.q(id); else { if (route !== "review" && run?.over) run = null; PAGES[route](); }
  side(route.startsWith("t-") ? id : "");
  tellSync();
  if (top) { scrollTo(0, 0); $("h1", view)?.focus({ preventScroll: true }); $("#side-list [aria-current]")?.scrollIntoView({ block: "nearest" }); }
}
addEventListener("hashchange", () => render(true));
loadMeta();
render();
connect();
}
