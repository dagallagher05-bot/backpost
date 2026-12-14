// Shared helpers for the browser tests. Needs Playwright (npm i -D playwright) and
// `npx wrangler dev` running. BASE defaults to http://localhost:8787.
import { createRequire } from "module";
const require = createRequire(import.meta.url);
export const { chromium, devices } = require("playwright");
export const BASE = process.env.BASE || "http://localhost:8787";
export const SHOTS = process.env.SHOTS || "/tmp/backpost-shots/";
import { mkdirSync } from "fs"; mkdirSync(SHOTS, { recursive: true });
import { BANK } from "../../src/questions.gen.js";
export const by = Object.fromEntries(BANK.map((q) => [q.id, q]));
let pass = 0; export const fails = [];
export const ok = (c, m) => { if (c) pass++; else { fails.push(m); console.log("  FAIL " + m); } };
export const report = (name) => { console.log(`${name}: ${pass} passed, ${fails.length} failed`); return fails.length ? 1 : 0; };
export function watch(p, errs) { p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); }
// Play today's seven: plan[i] = tier to answer with, 0 to skip
export async function playGame(p, plan) {
  const ids = await p.evaluate(() => ord.map((q) => q.id));
  await p.click("#play");
  let want = 0;
  for (let i = 0; i < 7; i++) {
    await p.waitForSelector("#ask:not(.hide)", { timeout: 20000 });
    const q = by[ids[i]], t = plan ? plan[i] : +Object.keys(q.a).sort((a, b) => a - b)[0];
    if (!t || !q.a[t]) { await p.click("#skip"); }
    else { const n = q.a[t].split(";")[0].split("|")[0]; await p.fill("#in", n); await p.press("#in", "Enter"); want += t; }
    await p.waitForSelector("#nq", { state: "visible", timeout: 20000 }); await p.click("#nq");
    await p.waitForFunction(() => document.getElementById("rev").classList.contains("hide"), null, { timeout: 5000 });
  }
  await p.waitForSelector("#res:not(.hide)", { timeout: 20000 });
  return want;
}

// A page whose player has already seen the first-visit welcome
export async function newPage(browser, dev, errs) {
  const c = await browser.newContext(dev || {});
  await c.addInitScript(() => { try { if (!localStorage.getItem("backpost-v1")) localStorage.setItem("backpost-v1", JSON.stringify({ stats: { best: 0, streak: 0, last: "", played: 0 }, intro: 1 })); } catch (e) {} });
  const p = await c.newPage(); if (errs) watch(p, errs); return p;
}
