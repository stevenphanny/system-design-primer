// Sync check, run through Playwright: several "devices" share one simulated account store.
async (page) => {
  const URL = "http://127.0.0.1:8765/index.html", log = [], errors = [], browser = page.context().browser();
  const ok = (name, v) => log.push((v ? "ok   " : "FAIL ") + name);
  const db = { docs: {}, v: 0, writes: 0 }, KEY = "sdp-study-v1", tick = ms => new Promise(f => setTimeout(f, ms));
  const device = async (uid, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } }), net = { down: !!opts.down };
    await ctx.exposeBinding("__db", (_, op, path, data) => {
      if (net.down) return { err: "unavailable" };
      if (op === "set") { db.docs[path] = data; db.v++; db.writes++; return {}; }
      return { v: db.v, docs: Object.entries(db.docs).filter(([p]) => p.startsWith(path + "/")).map(([p, d]) => [p.split("/").pop(), d]) };
    });
    await ctx.addInitScript(({ uid, opts }) => {
      if (opts.blocked) Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
      if (opts.seed && !localStorage.getItem("sdp-study-v1")) localStorage.setItem("sdp-study-v1", JSON.stringify(opts.seed));
      if (opts.absent) return;
      const call = async (...a) => { const r = await window.__db(...a); if (r.err) throw { code: r.err, message: "" }; return r; };
      const coll = p => ({
        doc: id => ({ set: d => call("set", p + "/" + id, JSON.parse(JSON.stringify(d))) }),
        onSnapshot(next) { let seen = -1; const poll = async () => { try { const r = await call("list", p); if (r.v !== seen) { seen = r.v; next({ metadata: { fromCache: false }, docs: r.docs.map(([id, d]) => ({ id, data: () => Object.freeze(d) })) }); } } catch (e) { } setTimeout(poll, 60); }; setTimeout(poll, opts.slow || 30); return () => { }; }
      });
      window.claude = { use: async n => n === "db" ? { collection: coll } : n === "user" ? { id: async () => uid } : null };
    }, { uid, opts });
    const p = await ctx.newPage();
    p.on("pageerror", e => errors.push(String(e)));
    await p.goto(URL); await p.waitForTimeout(350);
    return { p, net, at: async h => { await p.evaluate(h => { location.hash = h; }, h); await p.waitForTimeout(60); }, state: () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY), say: () => p.locator("[data-sync]").first().innerText(), close: () => ctx.close() };
  };

  const a = await device("u_1", { seed: { v: 1, done: { dns: 5 }, gaps: {}, q: {}, cards: {}, quiz: {}, all: false } });
  await tick(700);
  ok("progress already in the browser moves to the account", db.docs["data/users/u_1/topics"]?.body.done.dns === 5);
  ok("says it is saved to the account", /Saved to your Claude account/.test(await a.say()));
  const w0 = db.writes; await tick(1500); ok("no writes while idle", db.writes === w0);

  const b = await device("u_1");
  ok("second device picks it up", (await b.state()).done.dns === 5 && /2% done/.test(await b.p.locator("#side-progress").innerText()));
  ok("opening a page writes nothing", db.writes === w0);
  await b.at("t-cdn"); await b.p.click("[data-act=done-next]"); await tick(2000);
  ok("a change shows up live on the first device", (await a.state()).done.cdn > 0 && /5% done/.test(await a.p.locator("#side-progress").innerText()));

  await a.at("q-pastebin"); await a.p.locator("textarea").first().fill("typed on the laptop"); await tick(2000);
  await b.at("q-pastebin"); ok("draft follows to the other device", await b.p.locator("textarea").first().inputValue() === "typed on the laptop");
  await b.p.locator("textarea").first().pressSequentially(" then the phone"); await tick(2000);
  ok("open draft updates in place", await a.p.locator("textarea").first().inputValue() === "typed on the laptop then the phone");

  a.net.down = b.net.down = true;
  await a.p.locator("textarea").nth(1).fill("laptop offline"); await b.p.locator("textarea").nth(1).fill("phone offline");
  await a.at("t-lb"); await a.p.click("[data-act=done-next]"); await b.at("t-sql"); await b.p.click("[data-act=done-next]"); await tick(1600);
  await a.at("home"); ok("says so when the account can't be reached", /Can't reach/.test(await a.say()));
  a.net.down = b.net.down = false; await tick(11000);
  const sa = await a.state(), sb = await b.state();
  ok("offline changes on both devices are all kept", [sa, sb].every(s => s.done.lb && s.done.sql && /laptop offline/.test(s.q.pastebin.draft[1]) && /phone offline/.test(s.q.pastebin.draft[1])));
  ok("both devices end up the same", JSON.stringify(sa.q) === JSON.stringify(sb.q));

  const s = await device("u_2"); ok("another account sees none of it", !Object.keys((await s.state()).done).length); await s.close();
  const x = await device("u_1", { blocked: true }); ok("works with browser storage blocked", /11%|10% done/.test(await x.p.locator("#side-progress").innerText()) && !(await x.p.locator("#warn").isVisible())); await x.close();
  const n = await device("u_1", { absent: true }); await tick(2300); ok("falls back to the browser without an account", /this browser only/.test(await n.say())); await n.at("t-dns"); await n.p.click("[data-act=done-next]"); ok("and still saves there", (await n.state()).done.dns > 0); await n.close();

  await a.p.reload(); await tick(500); ok("reload keeps everything", (await a.state()).done.lb > 0);
  await a.at("progress"); const code = JSON.stringify(await a.state());
  await a.p.click("[data-act=reset]"); await a.p.click("[data-act=reset-yes]"); await tick(2500);
  ok("erase reaches every device", !Object.keys((await b.state()).done).length && db.docs["data/users/u_1/topics"].body === null);
  await a.p.fill("#restore", code); await a.p.click("[data-act=restore]"); await tick(2500);
  ok("restore reaches every device", (await b.state()).done.lb > 0 && /laptop offline/.test((await b.state()).q.pastebin.draft[1]));
  await a.close(); await b.close();
  ok("no page errors " + errors.slice(0, 4).join(" | "), !errors.length);
  return log.join("\n");
}
