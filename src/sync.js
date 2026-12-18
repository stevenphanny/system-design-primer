/* ---------- saved progress: this browser first, then the viewer's Claude account ----------
   Progress is split into parts (topics, cards, one per question). Each part is one document in the
   viewer's private area. `rev` names a write: a part whose rev we already know has nothing new in it.
   dirty: 0 in step, 1 changed here, 2 replace whatever is stored (erase, restore). */
const PARTS = ["topics", "cards", ...QUESTIONS.map(q => "q-" + q.id)];
const META = KEY + "-sync";
const part = (n, s) => {
  if (n === "topics") return s.all || [s.done, s.gaps, s.quiz].some(o => Object.keys(o).length) ? { done: s.done, gaps: s.gaps, quiz: s.quiz, all: s.all } : null;
  if (n === "cards") return Object.keys(s.cards).length ? s.cards : null;
  const o = s.q[n.slice(2)];
  return o && (o.draft.some(x => x.trim()) || o.scope || o.shown || o.hist.length || o.done || o.time) ? o : null;
};
const wrap = (n, body) => tidy(!body ? null : n === "topics" ? body : n === "cards" ? { cards: body } : { q: { [n.slice(2)]: body } });
const text = (n, s) => JSON.stringify(part(n, s)); // s must come from tidy(), which fixes the key order

function put(n, s) { // in place: an open question page holds on to its own object
  if (n === "topics") Object.assign(S, { done: s.done, gaps: s.gaps, quiz: s.quiz, all: s.all });
  else if (n === "cards") S.cards = s.cards;
  else { const id = n.slice(2); if (s.q[id] || S.q[id]) Object.assign(Q(id), s.q[id] || blankQ()); }
}
function merge(n, a, b) { // both sides changed: keep everything
  if (n === "topics") return { ...blank(), done: { ...b.done, ...a.done }, gaps: { ...b.gaps, ...a.gaps }, quiz: { ...b.quiz, ...a.quiz }, all: a.all || b.all };
  if (n === "cards") {
    const cards = { ...b.cards }, day = c => c.due - WAIT[c.box];
    for (const [id, c] of Object.entries(a.cards)) { const o = cards[id]; if (!o || day(c) > day(o) || day(c) === day(o) && c.box < o.box) cards[id] = c; }
    return { ...blank(), cards };
  }
  const id = n.slice(2), x = a.q[id], y = b.q[id];
  if (!x || !y) return x ? a : b;
  const hist = [...new Map([...y.hist, ...x.hist].map(h => [h.at, h])).values()].sort((p, q) => p.at - q.at);
  const draft = x.draft.map((d, i) => { const e = y.draft[i]; return d.includes(e) ? d : e.includes(d) ? e : d + "\n\nFrom your other device:\n" + e; });
  return { ...blank(), q: { [id]: { draft, scope: x.scope || y.scope, shown: x.shown || y.shown, hit: [...new Set([...x.hit, ...y.hit])].sort((p, q) => p - q), miss: x.miss && y.miss ? [...new Set([...x.miss, ...y.miss])] : x.miss || y.miss, hist, done: Math.max(x.done, y.done), time: Math.max(x.time, y.time) } } };
}

let meta = null, last = {}, sync = "wait", col_ = null, ready = false, busy = false, pushT = 0, tries = 0;
const seen = new Set(), flying = {};
function loadMeta() {
  let m = null; try { m = JSON.parse(localStorage.getItem(META) || "null"); } catch (e) { }
  const t = tidy(S);
  meta = { uid: typeof m?.uid === "string" ? m.uid : null, p: {} };
  for (const n of PARTS) {
    last[n] = text(n, t);
    const o = isObj(m?.p) && m.p[n];
    meta.p[n] = isObj(o) ? { base: typeof o.base === "string" ? o.base : null, dirty: [1, 2].includes(o.dirty) ? o.dirty : 0 } : { base: null, dirty: last[n] === "null" ? 0 : 1 };
  }
}
function store() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(META, JSON.stringify(meta)); stored = true; } catch (e) { stored = false; }
  tellSync();
}
function mark(force) {
  const t = tidy(S); let any = false;
  for (const n of PARTS) { const j = text(n, t); if (force || j !== last[n]) { last[n] = j; meta.p[n].dirty = force ? 2 : Math.max(1, meta.p[n].dirty); any = true; } }
  return any;
}
function save(force) { const any = mark(force === true); store(); if (any) queue(1200); }
function queue(ms) { clearTimeout(pushT); if (ready) { pushT = setTimeout(push, ms); tellSync(); } }

async function push() {
  clearTimeout(pushT);
  if (!ready || busy) return;
  busy = true; tellSync();
  let wait = 0;
  for (const n of PARTS) {
    const m = meta.p[n]; if (!m.dirty) continue;
    const j = last[n], body = JSON.parse(j);
    if (!body && !m.base) { m.dirty = 0; continue; }
    const rev = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
    flying[n] = rev; seen.add(rev);
    try {
      await col_.doc(n).set({ v: 1, rev, at: Date.now(), body });
      m.base = rev; if (last[n] === j) m.dirty = 0;
      tries = 0; if (sync !== "ok") sync = "ok";
    } catch (e) {
      seen.delete(rev);
      if (["revoked", "not_granted", "capability_disabled", "capability_removed"].includes(e?.code)) { ready = false; sync = "lost"; break; }
      if (["invalid_argument", "quota_exceeded", "transform_error"].includes(e?.code)) { sync = "refused"; continue; }
      sync = "late"; wait = Math.min(60000, 2000 * 2 ** tries++) * (1 + Math.random() / 2); break;
    } finally { delete flying[n]; }
  }
  busy = false; store();
  if (wait) queue(wait); else if (ready && sync !== "refused" && PARTS.some(n => meta.p[n].dirty)) queue(1200);
}

function receive(snap) {
  if (snap.metadata.fromCache) return; // an old copy: this browser's own copy is as good
  const docs = Object.fromEntries(snap.docs.map(d => [d.id, d.data()])), changed = [];
  for (const n of PARTS) {
    const m = meta.p[n], d = docs[n];
    if (!isObj(d) || typeof d.rev !== "string") { if (!flying[n]) { m.base = null; if (last[n] !== "null") m.dirty ||= 1; } continue; }
    if (d.rev === m.base || seen.has(d.rev)) continue;
    seen.add(d.rev); m.base = d.rev;
    if (m.dirty === 2) continue;
    const theirs = wrap(n, d.body), tj = text(n, theirs), next = m.dirty ? tidy(merge(n, tidy(S), theirs)) : theirs, nj = text(n, next);
    m.dirty = nj === tj ? 0 : 1;
    if (nj !== last[n]) { put(n, next); last[n] = nj; changed.push(n); }
  }
  ready = true; if (sync !== "refused") sync = "ok";
  store();
  if (changed.length) refresh(changed);
  if (PARTS.some(n => meta.p[n].dirty)) queue(300);
}

function refresh(changed) { // show what came in without disturbing what the person is doing
  const y = scrollY, again = () => { render(); scrollTo(0, y); }, typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && view.contains(document.activeElement);
  if (route.startsWith("q-")) {
    if (changed.includes(route)) {
      const o = Q(route.slice(2)), boxes = $$("textarea", view);
      if (o.shown || !boxes.length) again();
      else { boxes.forEach((t, i) => { if (t.value !== o.draft[i]) { const p = t.selectionStart; t.value = o.draft[i]; if (t === document.activeElement) t.setSelectionRange(p, p); } }); gate(route.slice(2)); }
    }
    side();
  } else if (route.startsWith("t-")) {
    const id = route.slice(2), b = $("[data-act=done]", view);
    if (changed.includes("topics") && (b?.getAttribute("aria-pressed") !== String(!!S.done[id]) || !!$(".gap", view) !== !!S.gaps[id])) again(); else side(id);
  } else if (route === "review" || route === "more" || typing) { if (route === "review" && run && !run.list.length) { run = null; again(); } else side(); }
  else again();
}

const SAY = {
  wait: "Connecting to your Claude account. Your progress is safe in this browser meanwhile.",
  ok: "Saved to your Claude account. Open this page on any device you're signed in on and it picks up where you left off.",
  late: "Can't reach your Claude account right now. Your progress is saved in this browser and will sync once it's back.",
  local: "Saved in this browser only, because this view can't reach your Claude account. Open the page signed in to Claude to sync it.",
  lost: "Syncing stopped. Your progress is still saved in this browser. Reload the page to reconnect.",
  refused: "Your Claude account didn't accept the last save. Your progress is still saved in this browser. Copy a backup code to be safe."
};
function tellSync() {
  const s = sync === "ok" && (busy || PARTS.some(n => meta.p[n].dirty)) ? "Saving to your Claude account…" : SAY[sync];
  for (const e of $$("[data-sync]")) if (e.textContent !== s) e.textContent = s;
  $("#warn").hidden = stored || sync === "ok" || sync === "wait";
}

async function connect() {
  const late = setTimeout(() => { if (sync === "wait") { sync = "late"; tellSync(); } }, 10000);
  try {
    for (let i = 0; i < 20 && !window.claude?.use; i++) await new Promise(f => setTimeout(f, 100));
    const [db, user] = window.claude?.use ? await Promise.all([claude.use("db"), claude.use("user")]) : [];
    const uid = db && user ? await user.id() : null;
    if (!uid) { sync = "local"; return; }
    if (meta.uid && meta.uid !== uid) { // someone else signed in on this browser: keep the two apart
      try { localStorage.setItem(KEY + "-of-" + meta.uid, JSON.stringify({ s: S, m: meta })); } catch (e) { }
      let old = null; try { old = JSON.parse(localStorage.getItem(KEY + "-of-" + uid) || "null"); } catch (e) { }
      S = tidy(old?.s); try { old?.m ? localStorage.setItem(META, JSON.stringify(old.m)) : localStorage.removeItem(META); } catch (e) { }
      loadMeta(); run = null; render();
    }
    meta.uid = uid; store();
    col_ = db.collection("data/users/" + uid);
    col_.onSnapshot(s => { clearTimeout(late); receive(s); }, e => { clearTimeout(late); ready = false; sync = "lost"; tellSync(); });
  } catch (e) { sync = "local"; }
  finally { if (sync === "local") clearTimeout(late); tellSync(); }
}
addEventListener("visibilitychange", () => { if (document.hidden && ready) { mark(); store(); push(); } });
addEventListener("storage", e => { // the same browser, another tab: that tab syncs first, this one only backs it up
  if (e.key !== KEY || !e.newValue) return;
  let t; try { t = tidy(JSON.parse(e.newValue)); } catch (x) { return; }
  const changed = PARTS.filter(n => text(n, t) !== last[n]);
  if (!changed.length) return;
  for (const n of changed) { put(n, t); last[n] = text(n, t); meta.p[n].dirty ||= 1; }
  refresh(changed); queue(5000);
});
