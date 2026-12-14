// Stage 2 rarity: suggest points from what players really answered.
//
//   1. Export the counts (query 10 in scripts/stats.sql) to rarity-input.json
//   2. node scripts/rarity.mjs rarity-input.json > rarity-report.csv
//   3. Read the report and move answers between tiers in questions/bank.csv yourself.
//
// Nothing changes automatically, and no numbers are ever made up: a question is
// only scored once it has MIN_RIGHT real right answers. Until then it keeps the
// estimated tiers, and the report says so.
import { readFileSync } from "node:fs";
import { BANK } from "../src/questions.gen.js";

export const MIN_RIGHT = 200;          // right answers needed before a question is re-scored
export const MIN_FOR_UNSEEN = 1000;    // answers nobody gave only move up with a big sample
// share of right answers -> points
export const BANDS = [[0.25, 10], [0.10, 25], [0.04, 45], [0.015, 70], [0.005, 100], [0, 150]];
export function tierFor(share) { for (const [min, p] of BANDS) if (share >= min) return p; return 150; }

// rows: [{qid, entry, n}]  ->  [{qid, answer, current, count, share, proposed, note}]
export function suggestTiers(bank, rows) {
  const out = [], byQ = {};
  for (const r of rows) (byQ[r.qid] = byQ[r.qid] || {})[r.entry] = (byQ[r.qid][r.entry] || 0) + Number(r.n);
  for (const q of bank) {
    const counts = byQ[q.id] || {}, total = Object.values(counts).reduce((a, b) => a + b, 0);
    for (const t of Object.keys(q.a)) for (const raw of q.a[t].split(";")) {
      const name = raw.split("|")[0].trim(); if (!name) continue;
      const n = counts[name] || 0, cur = +t;
      if (total < MIN_RIGHT) { out.push({ qid: q.id, answer: name, current: cur, count: n, share: null, proposed: cur, note: `not enough data (${total} of ${MIN_RIGHT})` }); continue; }
      const share = n / total;
      let proposed = tierFor(share), note = "";
      if (n === 0 && total < MIN_FOR_UNSEEN) { proposed = cur; note = "nobody gave it yet; sample too small to move"; }
      else if (n === 0) { proposed = Math.max(cur, 100); note = "nobody gave it in a large sample"; }
      out.push({ qid: q.id, answer: name, current: cur, count: n, share, proposed, note });
    }
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith("rarity.mjs")) {
  const file = process.argv[2];
  if (!file) { console.error("usage: node scripts/rarity.mjs rarity-input.json"); process.exit(1); }
  const j = JSON.parse(readFileSync(file, "utf8"));
  const rows = Array.isArray(j) ? (j[0] && j[0].results ? j[0].results : j) : j.results;
  const res = suggestTiers(BANK, rows || []);
  const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v);
  console.log("qid,question,answer,current,count,share,proposed,change,note");
  const qtext = Object.fromEntries(BANK.map((q) => [q.id, q.q]));
  for (const r of res) console.log([r.qid, qtext[r.qid], r.answer, r.current, r.count, r.share == null ? "" : (r.share * 100).toFixed(2) + "%", r.proposed, r.proposed === r.current ? "" : r.proposed > r.current ? "UP" : "DOWN", r.note].map(cell).join(","));
}
