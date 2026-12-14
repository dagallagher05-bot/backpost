// Two players: create a league, join by invite link, play, see the table.
import { chromium, devices, BASE, SHOTS, ok, report, watch, playGame, newPage } from "./helpers.mjs";
const b = await chromium.launch();
const errs = [];
const A = await newPage(b, devices["iPhone 13"], errs);
const B = await newPage(b, devices["Pixel 7"], errs);
await A.goto(BASE + "/"); await A.waitForTimeout(800);
await A.click("#lgh"); await A.click("#lgc");
await A.fill("#lgname", "x"); await A.fill("#lgnick", "Alice"); await A.click("#lgs"); await A.waitForFunction(() => !/…$/.test(document.getElementById("lgm").textContent));
{ const t = await A.textContent("#lgm"); ok(/League names need/.test(t), "short league name explained: " + t); }
await A.fill("#lgname", "QA Five-a-side"); await A.click("#lgs");
await A.waitForSelector(".lgcode"); const code = (await A.textContent(".lgcode")).replace("-", "");
ok(/^[A-Z2-9]{8}$/.test(code), "invite code shown " + code);
await A.screenshot({ path: SHOTS + "league_new.png" });
await B.goto(BASE + "/?join=" + code + "&s=lg"); await B.waitForSelector("#lgcode");
ok((await B.inputValue("#lgcode")) === code, "invite link fills the code");
ok(!(await B.evaluate(() => location.search.includes("join"))), "code removed from the address bar");
await B.fill("#lgnick", "alice"); await B.click("#lgs"); await B.waitForFunction(() => !/…$/.test(document.getElementById("lgm").textContent));
{ const t = await B.textContent("#lgm"); ok(/already has that nickname/.test(t), "duplicate nickname explained: " + t); }
await B.fill("#lgnick", "Bob"); await B.click("#lgs"); await B.waitForSelector(".lgt");
ok((await B.$$eval(".lgt tr", (r) => r.length)) === 2, "Bob sees two members");
ok(/Bob \(you\)/.test(await B.textContent(".lgt tr.me")), "Bob's row marked");
// Alice plays and her score lands on the table
await A.click("#mc"); await A.waitForTimeout(300);
const want = await playGame(A); await A.waitForFunction(() => S.done && S.done.sent, null, { timeout: 10000 });
await A.waitForTimeout(1200); 
await A.click("#lgr"); await A.waitForSelector(".lgt");
const top = await A.textContent(".lgt tr:first-child");
ok(top.includes("Alice") && top.includes(String(want)), `Alice top with ${want}: ${top}`);
await A.screenshot({ path: SHOTS + "league_table.png" });
await A.click("#t2"); await A.waitForTimeout(300); await A.waitForSelector(".lgt");
ok((await A.textContent(".lgt tr:first-child")).includes("1 day"), "7-day tab");
// Bob sees Alice's score but not her answers
await B.click("#t1"); await B.waitForTimeout(300); await B.waitForSelector(".lgt");
const bt = await B.textContent(".lgt"); ok(bt.includes(String(want)) && /yet to play/.test(bt), "Bob sees Alice's score and himself yet to play");
// device transfer link
const tok = await A.evaluate(() => S.leagues[0].tok);
const C = await newPage(b, {}, errs);
await C.goto(BASE + "/#lt=" + tok); await C.waitForSelector(".lgt");
ok(/Alice \(you\)/.test(await C.textContent(".lgt tr.me")), "transfer link signs in as Alice on a new device");
// leave
await B.click("#lglv"); await B.click("#lglv"); await B.waitForFunction(() => S.leagues.length === 0, null, { timeout: 5000 }).catch(() => {});
ok((await B.evaluate(() => S.leagues.length)) === 0, "Bob left");
ok(errs.length === 0, "no page errors: " + errs.join(" | "));
await b.close(); process.exit(report("League browser tests"));
