// BACK POST build: reads the question spreadsheets, checks them, runs the
// answer-matching tests and writes src/questions.gen.js for the server.
// Runs automatically on every Cloudflare deploy (wrangler.jsonc "build").
// Run it yourself with:  node scripts/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { norm, squash, prepare, buildUniverse } from "../src/match.js";
import { runTests } from "../tests/match.test.mjs";

const TIERS = ["10", "25", "45", "70", "100", "150"];
const errors = [], warnings = [];
const err = (m) => errors.push(m), warn = (m) => warnings.push(m);

// ---- tiny CSV reader (handles quotes, commas and line breaks in cells) ----
function readCsv(path) {
  const text = readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/^﻿/, "");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift().map((h) => h.trim().toLowerCase());
  return rows.filter((r) => r.some((c) => c.trim())).map((r, n) => {
    const o = { _line: n + 2 }; head.forEach((h, i) => (o[h] = (r[i] || "").trim())); return o;
  });
}

// ---- questions -------------------------------------------------------------
const bank = [], byId = {};
for (const r of readCsv("questions/bank.csv")) {
  const where = `bank.csv line ${r._line}`;
  if (!r.id) { err(`${where}: missing id`); continue; }
  if (byId[r.id]) { err(`${where}: id ${r.id} is used twice`); continue; }
  if (!r.question) err(`${where}: missing question text`);
  if (!r.sport) err(`${where}: missing sport`);
  const a = {};
  for (const t of TIERS) if (r["a" + t]) a[t] = r["a" + t];
  if (!Object.keys(a).length) { err(`${where}: no answers`); continue; }
  const q = {
    id: r.id, s: [r.emoji || "🏅", r.sport.toUpperCase()], q: r.question, cut: r.correct_to || "",
    type: r.type || "general", d: +r.difficulty || 3, l: /^y/i.test(r.local) ? 1 : 0,
    a, near: r.near || "", em: /^y/i.test(r.emergency) ? 1 : 0,
  };
  // same answer written twice, or in two tiers
  const seen = {};
  for (const t of Object.keys(a)) for (const raw of a[t].split(";")) {
    const k = squash(norm(raw.split("|")[0])); if (!k) continue;
    if (seen[k]) err(`${where} (${r.id}): "${raw.split("|")[0]}" is listed twice (${seen[k]} and ${t} points)`);
    seen[k] = t;
  }
  bank.push(q); byId[q.id] = q;
}

// similar questions (shared words)
const words = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 2 && !["name", "has", "have", "that", "who", "the", "and", "been"].includes(w)));
for (let i = 0; i < bank.length; i++) for (let j = i + 1; j < bank.length; j++) {
  const A = words(bank[i].q), B = words(bank[j].q); let both = 0; A.forEach((w) => B.has(w) && both++);
  const sim = both / (A.size + B.size - both || 1);
  if (A.size >= 4 && B.size >= 4 && sim >= 0.75) warn(`Very similar questions: ${bank[i].id} "${bank[i].q}" and ${bank[j].id} "${bank[j].q}"`);
}

// ---- schedule --------------------------------------------------------------
const schedule = {};
for (const r of readCsv("questions/schedule.csv")) {
  const where = `schedule.csv line ${r._line}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) { err(`${where}: date must look like 2027-01-31`); continue; }
  if (schedule[r.date]) { err(`${where}: ${r.date} is scheduled twice`); continue; }
  const ids = ["q1", "q2", "q3", "q4", "q5", "q6", "q7"].map((k) => r[k]).filter(Boolean);
  if (ids.length !== 7) err(`${where}: ${r.date} has ${ids.length} questions, needs 7`);
  ids.forEach((id) => { if (!byId[id]) err(`${where}: question ${id} is not in bank.csv`); });
  if (new Set(ids).size !== ids.length) err(`${where}: ${r.date} uses a question twice`);
  const qs = ids.map((id) => byId[id]).filter(Boolean);
  const count = {}; qs.forEach((q) => (count[q.s[1]] = (count[q.s[1]] || 0) + 1));
  for (const [sport, n] of Object.entries(count)) if (n > (sport === "FOOTBALL" ? 2 : 1)) warn(`${r.date}: ${n} ${sport} questions`);
  if (qs.filter((q) => q.l).length > 1) warn(`${r.date}: more than one Ireland/UK-only question`);
  schedule[r.date] = ids;
}
// the same question used twice within a year
const lastUsed = {};
for (const d of Object.keys(schedule).sort()) for (const id of schedule[d]) {
  if (lastUsed[id] && (Date.parse(d) - Date.parse(lastUsed[id])) / 864e5 < 365) warn(`${id} is used on ${lastUsed[id]} and again on ${d}`);
  lastUsed[id] = d;
}
// days left
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const left = Object.keys(schedule).filter((d) => d >= today).length;
const lastDay = Object.keys(schedule).sort().pop();
if (left < 7) warn(`Only ${left} scheduled day(s) left (last: ${lastDay}). Add the next batch soon. Until then the emergency questions are used.`);
const emergency = bank.filter((q) => q.em).map((q) => q.id);
if (emergency.length < 14) warn(`Only ${emergency.length} emergency questions (aim for 30). Without them, unscheduled days reuse the bank.`);

// ---- matching tests ----------------------------------------------------------
const universe = buildUniverse(bank);
const t = runTests(bank, universe);
t.failures.forEach((f) => err("Matching test failed: " + f));
t.notes.forEach((n) => warn(n));

// ---- output --------------------------------------------------------------------
console.log(`BACK POST questions: ${bank.length} in the bank, ${Object.keys(schedule).length} days scheduled (to ${lastDay}), ${left} from today, ${emergency.length} emergency. Tests: ${t.passed} passed.`);
warnings.forEach((w) => console.log("  warning: " + w));
if (errors.length) {
  errors.forEach((e) => console.error("  ERROR: " + e));
  console.error(`\n${errors.length} problem(s) must be fixed before this can go live.`);
  process.exit(1);
}
const clean = bank.map(({ _p, ...q }) => q);
writeFileSync(new URL("../src/questions.gen.js", import.meta.url),
  "// Generated by scripts/build.mjs from questions/*.csv. Do not edit by hand.\n" +
  "export const BANK = " + JSON.stringify(clean) + ";\n" +
  "export const SCHEDULE = " + JSON.stringify(schedule) + ";\n" +
  "export const EMERGENCY = " + JSON.stringify(emergency) + ";\n" +
  "export const BUILT = " + JSON.stringify({ at: new Date().toISOString(), days: Object.keys(schedule).length, last: lastDay }) + ";\n");
console.log("Wrote src/questions.gen.js");
