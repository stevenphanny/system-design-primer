// Browser check, run through Playwright: walks the whole study loop and looks for errors and sideways scroll.
async (page) => {
  const URL = "http://127.0.0.1:8765/index.html", log = [], errors = [];
  const ok = (name, v) => log.push((v ? "ok   " : "FAIL ") + name);
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.location().url)) errors.push(m.text()); });
  const at = async h => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(40); };
  const txt = s => page.locator(s).first().innerText();
  const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("sdp-study-v1")));

  await page.setViewportSize({ width: 1280, height: 820 });
  await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.goto(URL);
  ok("starts at 0%", /0% done/.test(await txt("#side-progress")));
  ok("first step is the approach topic", /How to approach/.test(await txt(".next")));
  ok("map has 12 boxes", await page.locator("#map svg a").count() === 12);
  ok("review is empty before any topic", (await at("review"), /Nothing to review/.test(await txt("#run"))));

  await at("t-dns");
  await page.click("[data-act=cover]"); ok("cover hides answers", await page.locator("[data-act=uncover]").count() === 4);
  await page.locator("[data-act=uncover]").first().click(); ok("uncover shows one", await page.locator("[data-act=uncover]").count() === 3);
  const n = await page.locator("fieldset").count();
  for (let i = 0; i < n; i++) await page.locator("fieldset").nth(i).locator(".opt").first().click();
  ok("quiz answers explain", await page.locator(".why").count() === n);
  await page.click("details.orig > summary");
  ok("original text opens with image and notes", await page.locator(".src img").count() === 1 && await page.locator(".src .note").count() === 2);
  ok("image decoded", await page.evaluate(async () => { const i = document.querySelector(".src img"); await i.decode(); return i.naturalWidth > 50; }));
  await page.click("[data-act=done-next]"); await page.waitForTimeout(50);
  ok("done moves to the next topic", /#t-cdn/.test(page.url()) && (await state()).done.dns > 0);

  await at("review");
  ok("cards unlocked", /4 left/.test(await txt(".card header")));
  await page.keyboard.press("Space"); await page.keyboard.press("2");
  await page.waitForTimeout(40); await page.keyboard.press("Space"); await page.waitForTimeout(40); await page.keyboard.press("1"); await page.waitForTimeout(40);
  let s = await state(), c = Object.values(s.cards);
  ok("knew it is scheduled for tomorrow, didn't is due now", c.length === 2 && c[0].box === 1 && c[1].box === 0 && c[0].due === c[1].due + 1);
  ok("missed card comes back this session", /3 left/.test(await txt(".card header")));
  for (let i = 0; i < 3; i++) { await page.click("[data-act=flip]"); await page.click("[data-k='1']"); }
  ok("session ends with a summary", /3 of 4 known first time/.test(await txt("#run")));
  await page.click("[data-m=explain]"); await page.click("[data-act=flip]"); ok("original deck card shows", (await txt(".back")).length > 200);
  await page.click("[data-m=quiz]");
  for (let i = 0; i < 3; i++) { await page.locator(".opt").first().click(); await page.click("[data-act=quiz-next]"); }
  ok("mixed quiz scores", /of 3 right/.test(await txt("#run")));

  await at("q-pastebin");
  ok("solution hidden and gated", await page.locator("#reveal").isDisabled() && !(await page.locator("[data-mark]").count()) && !(await page.locator("[data-src^='s:']").count()));
  await page.locator("textarea").first().fill("<img src=x onerror=alert(1)> " + "scope words here ".repeat(12));
  ok("gate opens after 30 words", await page.locator("#reveal").isEnabled());
  await page.reload(); ok("draft survives reload", /scope words/.test(await page.locator("textarea").first().inputValue()));
  await page.click("#reveal"); await page.waitForTimeout(40);
  ok("own answer shown as text, not markup", /onerror/.test(await txt(".mine")) && !(await page.locator(".mine img").count()));
  for (const i of [0, 1, 2, 3, 5, 6, 7, 9]) await page.check(`[data-mark='${i}']`);
  ok("missed topics suggested", await page.locator("[data-miss]:checked").count() === 2);
  await page.click("[data-act=finish]"); await page.waitForTimeout(40);
  s = await state(); ok("gaps saved", s.gaps.cache && s.gaps.approach && s.q.pastebin.hist[0].hit === 8);
  await page.click(".saved .chip >> nth=1"); await page.waitForTimeout(40);
  ok("links back to the missed topic", await page.locator(".gap").count() === 1);
  await page.click("[data-act=ungap]"); ok("gap clears", Object.keys((await state()).gaps).length === 1);
  await at("home"); ok("today points to the remaining gap", /Close a gap/.test(await txt(".next")));
  ok("overall percent moved", /8% done/.test(await txt("#side-progress")));

  await page.fill("#find-side", "consistent hashing"); ok("search finds it", /Federation/.test(await txt("#side-list")));
  await page.fill("#find-side", "");
  await at("t-numbers"); ok("estimator", /400/.test(await txt("#c-out")) && /1 TB/.test(await txt("#c-out")) && /36 TB/.test(await txt("#c-out")));
  await page.fill("#d-a", "4k"); await page.click("[data-act=drill]"); ok("drill answers", /per second/.test(await txt("#d-r")));
  await at("progress"); const code = JSON.stringify(await state());
  await page.click("[data-act=reset]"); await page.click("[data-act=reset-yes]"); ok("erase", !Object.keys((await state()).done).length);
  await page.fill("#restore", "nonsense"); await page.click("[data-act=restore]"); ok("bad backup refused", /isn't a backup/.test(await txt("#restore-msg")));
  await page.fill("#restore", code); await page.click("[data-act=restore]"); ok("backup restores", (await state()).done.dns > 0);

  // every page, every width: no sideways scroll, every solution and original opens, links resolve
  const routes = await page.evaluate(() => ["home", "topics", "practice", "review", "more", "progress", ...TOPICS.map(t => "t-" + t.id), ...QUESTIONS.map(q => "q-" + q.id)]);
  const wide = [], dead = new Set();
  for (const w of [360, 720, 1280]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const r of routes) {
      await at(r);
      if (r.startsWith("q-") && await page.locator("[data-act=peek]").count()) { if (w !== 360) await page.click("[data-act=peek]"); }
      const bad = await page.evaluate(() => {
        for (const d of document.querySelectorAll("#view details")) d.open = true;
        return new Promise(f => setTimeout(() => f({
          over: document.documentElement.scrollWidth - innerWidth,
          dead: [...document.querySelectorAll("#view a[href^='#']")].map(a => a.getAttribute("href").slice(1)).filter(h => !/^(home|topics|practice|review|more|progress)$/.test(h) && !(h.startsWith("t-") && TOPICS.some(t => t.id === h.slice(2))) && !(h.startsWith("q-") && QUESTIONS.some(q => q.id === h.slice(2))))
        }), 30));
      });
      if (bad.over > 0) wide.push(`${r}@${w}:+${bad.over}`);
      bad.dead.forEach(h => dead.add(h));
    }
  }
  ok("no sideways scroll on any page at 360, 720, 1280 " + wide.join(" "), !wide.length);
  ok("no dead internal links " + [...dead].join(" "), !dead.size);
  ok("no page errors " + errors.slice(0, 4).join(" | "), !errors.length);
  await page.evaluate(() => localStorage.clear());
  return log.join("\n");
}
