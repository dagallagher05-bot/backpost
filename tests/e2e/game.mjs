// The daily game in a browser: layouts on 6 screen sizes, a full game, scoring,
// spoiler-free sharing, streaks, saved progress, accessibility (axe-core if
// AXE=path/to/axe.min.js is set) and rough performance numbers.
import { chromium, devices, BASE, SHOTS, ok, report, watch, playGame, by, newPage } from "./helpers.mjs";
import { existsSync } from "fs";
const b = await chromium.launch();
const errs = [];
const SIZES = [["iphone-se", { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ["iphone-13", devices["iPhone 13"]], ["pixel-7", devices["Pixel 7"]], ["ipad", devices["iPad (gen 7)"]],
  ["desktop", { viewport: { width: 1440, height: 900 } }], ["phone-landscape", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]];

// ---- layouts ----
for (const [name, dev] of SIZES) {
  const p = await newPage(b, dev, errs);
  await p.goto(BASE + "/"); await p.waitForTimeout(900);
  const m = await p.evaluate(() => {
    const vis = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1; };
    return { over: document.documentElement.scrollWidth > innerWidth + 1, play: vis("play"), lg: vis("lgh"), st: vis("st") };
  });
  ok(!m.over, `${name}: no sideways scrolling`);
  ok(m.play && m.lg && m.st, `${name}: Kick off, Leagues and Stats fit on screen ${JSON.stringify(m)}`);
  await p.screenshot({ path: SHOTS + `home-${name}.png` });
  // question screen
  await p.click("#play"); await p.waitForSelector("#ask:not(.hide)", { timeout: 20000 }); await p.waitForTimeout(400);
  const q = await p.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); const i = r("in"), g = r("go"), s = r("skip"); return { inp: i.bottom <= innerHeight && i.width > 150, go: g.bottom <= innerHeight, skip: s.bottom <= innerHeight + 1, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
  ok(q.inp && q.go && q.skip && !q.over, `${name}: question, answer box and buttons fit ${JSON.stringify(q)}`);
  ok(!(await p.evaluate(() => [...document.querySelectorAll('img[alt*="Gaffer"]')].some((i) => { const r = i.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(i.closest(".ov") || i).display !== "none" && !i.closest(".hide"); }))), `${name}: the Gaffer stays off the question screen`);
  await p.screenshot({ path: SHOTS + `question-${name}.png` });
  await p.context().close();
}

// ---- first visit ----
{ const f = await (await b.newContext({ ...devices["iPhone 13"] })).newPage(); watch(f, errs);
  await f.goto(BASE + "/"); await f.waitForSelector("#wk", { timeout: 5000 }).catch(() => {});
  ok(!!(await f.$("#wk")), "first visit shows the welcome card");
  await f.screenshot({ path: SHOTS + "welcome.png" });
  await f.click("#wk"); await f.waitForSelector("#ask:not(.hide)", { timeout: 20000 });
  ok(true, "welcome Kick off starts the game");
  await f.reload(); await f.waitForTimeout(1200); ok(!(await f.$("#wk")), "welcome shows only once");
  await f.context().close(); }

// ---- a full game on a phone ----
const ctx = await b.newContext({ ...devices["iPhone 13"] });
await ctx.addInitScript(() => { try { if (!localStorage.getItem("backpost-v1")) localStorage.setItem("backpost-v1", JSON.stringify({ stats: { best: 0, streak: 0, last: "", played: 0 }, intro: 1 })); } catch (e) {} });
await ctx.addInitScript(() => { window.__shared = []; navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); }; navigator.canShare = () => false; });
const p = await ctx.newPage(); watch(p, errs);
await p.goto(BASE + "/"); await p.waitForTimeout(800);
// pretend yesterday was played with a 3-day streak
await p.evaluate(() => { const y = new Date(Date.parse(day) - 864e5).toISOString().slice(0, 10); S.stats.streak = 3; S.stats.last = y; S.stats.played = 3; S.stats.best = 400; save(); });
const page = await p.content(); ok(!/"(10|25|45|70|100|150)":"[A-Z]/.test(page) && !page.includes("var DATA=(function"), "page has no answers in it");
const t0 = Date.now(); const want = await playGame(p, [10, 25, 0, 45, 70, 100, 150]);
const d = await p.evaluate(() => ({ score: S.done.score, streak: S.stats.streak, played: S.stats.played, pb: S.done.pb, log: S.log.length, hist: S.hist[day] }));
const plan = [10, 25, 0, 45, 70, 100, 150], ids = await p.evaluate(() => ord.map((q) => q.id));
const expect = plan.reduce((a, t, i) => a + (t && by[ids[i]].a[t] ? t : 0), 0);
ok(d.score === expect && d.hist === expect, `score ${d.score} = ${expect}`);
ok(d.streak === 4 && d.played === 4, "streak carried on from yesterday (3 -> 4)");
ok(d.log === 7, "Scout logged 7 questions");
ok(await p.waitForFunction(() => { const i = document.querySelector("#res .gv img"); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).then(() => true, () => false), "the Gaffer gives his verdict on the results screen");
ok(await p.evaluate(() => { const i = document.querySelector("#hgaf img"); return !!i && i.naturalWidth > 0; }), "the Gaffer is on the home screen");
await p.waitForTimeout(1500);
await p.screenshot({ path: SHOTS + "results.png", fullPage: false });
// sharing
await p.click("#shb"); await p.waitForTimeout(300);
const shared = await p.evaluate(() => window.__shared.map((x) => (x.text || "") + "\n" + (x.url || "")).join("\n"));
ok(new RegExp("I scored " + expect + " on today.s BACK POST").test(shared) && /beat me/.test(shared), "share message has the score and a challenge"); ok(!/🟩|🟦|⬜/.test(shared), "share message has no coloured squares");
const names = ids.flatMap((id) => Object.values(by[id].a).join(";").split(";").map((x) => x.split("|")[0])).filter((n) => n.length > 3);
ok(!names.some((n) => shared.includes(n)), "share text gives no answers away");
ok(/https:\/\/backpost\.io\/r\/\d{4}-[0-6]{7}/.test(shared), "share text has a backpost.io/r/ link with a preview");
{ const code = shared.match(/\/r\/(\d{4}-[0-6]{7})/)[1]; const f = await newPage(b, devices["Pixel 7"], errs);
  await f.goto(BASE + "/r/" + code); await f.waitForTimeout(1500);
  const ch = await f.evaluate(() => S.chal && S.chal.score);
  ok(ch === expect, `opening the link sets the sharer's ${expect} as today's challenge (${ch})`); await f.context().close(); }
// without a share sheet (computers, previews) a list of apps appears instead
await p.evaluate(() => { window.__ns = navigator.share; navigator.share = undefined; });
await p.click("#shb"); await p.waitForSelector(".apps");
{ const hrefs = await p.$$eval(".apps a", (a) => a.map((x) => x.href)); ok(hrefs.length === 5 && hrefs[0].startsWith("https://wa.me/") && hrefs[0].includes("backpost.io%2Fr%2F"), "no share sheet: WhatsApp, Messages, X, Facebook and Email options with the link"); }
await p.screenshot({ path: SHOTS + "share-menu.png" });
await p.evaluate(() => { navigator.share = window.__ns; }); await p.click("#mc"); await p.waitForTimeout(300);
await p.click("#play"); await p.waitForSelector("#res:not(.hide)");
await p.click("#shp"); await p.waitForSelector("#shi");
ok(await p.evaluate(() => document.getElementById("shi").src.startsWith("data:image/png")), "score picture made");
await p.click("#sh5"); await p.waitForTimeout(300);
// reload keeps everything; home says see today's result
await p.reload(); await p.waitForTimeout(900);
const after = await p.evaluate(() => ({ btn: document.getElementById("play").textContent, streak: S.stats.streak, done: S.done && S.done.day === day }));
ok(after.done && after.streak === 4 && /result/i.test(after.btn), "progress and streak survive a reload");
await p.click("#st"); await p.waitForSelector("#shr");
{ const t = await p.textContent("#mod"); ok(/Your Stats/.test(t) && /scout report/i.test(t) && /played/.test(t), "Stats shows stats and the Gaffer's scout report together"); }
await p.click("#shr"); ok(await p.evaluate(() => S.noshare === true), "answer sharing switch works"); await p.click("#shr");
ok((await p.$$("#cab>div")).length === 7 && (await p.$$("#cab .tic")).length === 7, "trophy cabinet shows all seven trophies");
await p.click("#mc"); await p.waitForTimeout(300);
// winning a trophy: it shows in the cabinet
await p.evaluate(() => { S.cab = { "The Stanley Cup": 2 }; save(); }); await p.click("#st"); await p.waitForSelector("#cab");
ok((await p.$$("#cab .got")).length === 1 && /×2/.test(await p.textContent("#cab")), "a won trophy shows in colour with how many times");
await p.screenshot({ path: SHOTS + "cabinet.png" }); await p.click("#mc"); await p.waitForTimeout(300);
// a missed day resets the streak
await p.evaluate(() => { S.stats.last = new Date(Date.parse(day) - 2 * 864e5).toISOString().slice(0, 10); S.stats.streak = 9; S.done = null; S.cur = null; save(); });
await p.reload(); await p.waitForTimeout(800);
await playGame(p, [0, 0, 0, 0, 0, 0, 10]);
ok((await p.evaluate(() => S.stats.streak)) === 1, "a missed day starts the streak again at 1");
// resuming mid-game after closing the tab
await p.evaluate(() => { S.done = null; S.cur = { day, res: [{ p: 10, n: "x", id: 0, q: "" }, { p: 0, n: "", id: 1, q: "" }], start: 0 }; save(); });
await p.reload(); await p.waitForTimeout(800);
ok(/Resume/i.test(await p.textContent("#play")), "half-played game offers Resume");
await p.click("#play"); await p.waitForSelector("#ask:not(.hide)");
ok((await p.evaluate(() => document.querySelectorAll("#qn i.d").length)) === 2, "resumes at question 3");

// ---- accessibility ----
const AXE = process.env.AXE;
if (AXE && existsSync(AXE)) {
  const a = await newPage(b, devices["iPhone 13"]);
  await a.goto(BASE + "/"); await a.waitForTimeout(800);
  const run = async (label) => { await a.addScriptTag({ path: AXE }); const r = await a.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"], rules: { "color-contrast": { enabled: false } } })).violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(", ")}`)); ok(r.length === 0, `axe ${label}: ${r.join(" | ")}`); };
  await run("home");
  await a.click("#play"); await a.waitForSelector("#ask:not(.hide)"); await run("question");
  await a.goto(BASE + "/"); await a.waitForTimeout(600); await a.click("#lgh"); await a.waitForTimeout(300); await run("leagues");
  await a.click("#lgc"); await a.waitForTimeout(300); await run("create league form");
  await a.context().close();
} else console.log("  (accessibility checks skipped: set AXE=/path/to/axe.min.js)");

// ---- performance ----
{ const pp = await newPage(b, devices["Pixel 7"]); const c = pp.context();
  const cdp = await c.newCDPSession(pp); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let bytes = 0; pp.on("response", async (r) => { try { bytes += (await r.body()).length; } catch {} });
  const s = Date.now(); await pp.goto(BASE + "/", { waitUntil: "load" }); const load = Date.now() - s;
  await pp.waitForTimeout(500);
  const fps = await pp.evaluate(() => new Promise((res) => { let n = 0; const t = performance.now(); (function f() { n++; if (performance.now() - t < 2000) requestAnimationFrame(f); else res(Math.round(n / 2)); })(); }));
  console.log(`  perf (4x slower CPU, local server): load ${load} ms, ${Math.round(bytes / 1024)} KB downloaded, ${fps} frames/s on the home screen`);
  ok(fps >= 20, `home screen animates at ${fps} fps on a 4x slower CPU`);
  ok(bytes < 600 * 1024, `first visit under 600 KB (${Math.round(bytes / 1024)} KB)`);
  await c.close(); }

ok(errs.length === 0, "no page errors: " + [...new Set(errs)].join(" | "));
await b.close(); process.exit(report("Game browser tests"));
