// API and security tests. Needs the Worker running locally:
//   npx wrangler d1 execute backpost-eu --local --file schema.sql
//   npx wrangler dev            (in another terminal)
//   node tests/api.test.mjs     (or BASE=https://... node tests/api.test.mjs for a staging copy)
// Never point this at the live site: it creates test leagues and answers.
import { BANK } from "../src/questions.gen.js";
const BASE = process.env.BASE || "http://localhost:8787";
const by = Object.fromEntries(BANK.map((q) => [q.id, q]));
let pass = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else fails.push(m); };
const post = async (p, body, headers = {}) => {
  const r = await fetch(BASE + p, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
};
const pid = () => "test-" + Math.random().toString(36).slice(2);
const firstAnswer = (q, tier) => { const t = tier || Object.keys(q.a).sort((a, b) => a - b)[0]; return { n: q.a[t].split(";")[0].split("|")[0], p: +t }; };

// ---- day ----
const day = await (await fetch(BASE + "/api/day")).json();
ok(day.qs && day.qs.length === 7, "day has 7 questions");
ok(!JSON.stringify(day).includes('"a"') && !JSON.stringify(day).includes("near"), "day payload carries no answers");
const D = day.day;

// ---- input checks ----
ok((await post("/api/guess", { pid: pid(), day: D, qid: day.qs[0].id, text: "x" }, { origin: "https://evil.example" })).s === 403, "foreign origin refused");
ok((await post("/api/guess", "not json")).s === 400, "bad JSON refused");
ok((await post("/api/guess", { pid: pid(), day: D, qid: day.qs[0].id, text: "x".repeat(5000) })).s === 400, "oversized body refused");
ok((await post("/api/guess", { pid: pid(), day: "2020-01-01", qid: day.qs[0].id, text: "x" })).s === 400, "closed day refused");
ok((await post("/api/guess", { pid: pid(), day: D, qid: "deadbeef", text: "x" })).s === 400, "question not in today's set refused");
ok((await post("/api/finish", { pid: pid(), day: "2020-01-01" })).s === 400, "finish for a closed day refused");
ok((await post("/api/nope", {})).s === 404, "unknown route 404");
ok((await fetch(BASE + "/api/day", { method: "DELETE" })).status === 405, "wrong method 405");

// ---- a full game, score worked out by the server ----
async function play(P, tokens, tiers) {
  let want = 0, correct = 0;
  for (let i = 0; i < 7; i++) {
    const q = by[day.qs[i].id];
    if (tiers && tiers[i] === 0) { const r = await post("/api/lock", { pid: P, day: D, qid: q.id, tries: ["zzzz"] }); ok(r.s === 200, "lock ok"); continue; }
    const a = firstAnswer(q, tiers && tiers[i] && q.a[tiers[i]] ? String(tiers[i]) : null);
    const r = await post("/api/guess", { pid: P, day: D, qid: q.id, text: a.n, tries: [] });
    ok(r.j && r.j.hit && r.j.hit.p === a.p, `guess "${a.n}" accepted for ${a.p}`);
    want += a.p; correct++;
  }
  const f = await post("/api/finish", { pid: P, day: D, first: D, lt: tokens || [], score: 99999 });
  return { f: f.j, want, correct };
}
const g1 = await play(pid());
ok(g1.f && g1.f.score === g1.want && g1.f.correct === 7, `server score ${g1.f && g1.f.score} = ${g1.want}`);
// a second guess after locking does not change the stored answer
{ const P = pid(), q = by[day.qs[0].id], a = firstAnswer(q);
  await post("/api/guess", { pid: P, day: D, qid: q.id, text: a.n });
  const best = Object.keys(q.a).sort((x, y) => y - x)[0], b2 = firstAnswer(q, best);
  await post("/api/guess", { pid: P, day: D, qid: q.id, text: b2.n });
  const f = await post("/api/finish", { pid: P, day: D });
  ok(f.j.score === a.p, "first locked answer counts, later ones ignored"); }

// ---- leagues ----
const c = await post("/api/league/create", { name: "QA League", player: "Alice" });
ok(c.s === 200 && c.j.token && /^[A-Z2-9]{8}$/.test(c.j.league.code), "create league");
const code = c.j.league.code, tA = c.j.token;
ok((await post("/api/league/create", { name: "x", player: "Alice" })).s === 400, "league name too short refused");
ok((await post("/api/league/create", { name: "Good", player: "<script>" })).s === 400, "markup in name refused");
ok((await post("/api/league/create", { name: "Good", player: "shithead" })).s === 400, "rude name refused");
const j = await post("/api/league/join", { code: code.toLowerCase().slice(0, 4) + "-" + code.slice(4), player: "Bob" });
ok(j.s === 200 && j.j.league.name === "QA League", "join with code (any case, with dash)");
const tB = j.j.token;
ok((await post("/api/league/join", { code, player: "bob" })).s === 409, "nickname taken (case-insensitive)");
ok((await post("/api/league/join", { code: "AAAAAAAA", player: "Eve" })).s === 404, "wrong code 404");
ok((await post("/api/league/join", { code: "'; DROP TABLE leagues;--", player: "Eve" })).s === 400, "injection-shaped code refused");
ok((await post("/api/league/join", { code, player: "O'Brien-Ní" })).s === 200, "apostrophes, hyphens and accents allowed");
// access control
ok((await post("/api/league/board", { token: "nope" })).s === 403, "board without token refused");
ok((await post("/api/league/board", { token: tA.split(".")[0] + "." + "0".repeat(32) })).s === 403, "board with wrong secret refused");
ok((await post("/api/league/board", { lid: c.j.league.id })).s === 403, "board by league id alone refused");
// scores come from the server, first one counts
const gA = await play(pid(), [tA, "junk", tA]);
ok(gA.f.leagues === 1, "finish posted to 1 league (junk and duplicate tokens ignored)");
const gA2 = await play(pid(), [tA], [0, 0, 0, 0, 0, 0, 0]);
ok(gA2.f.leagues === 0, "replay on a new device id does not replace the league score");
const gB = await play(pid(), [tB], [0, 10, 10, 10, 10, 10, 10]);
const bd = await post("/api/league/board", { token: tB });
const rowA = bd.j.rows.find((r) => r.name === "Alice"), rowB = bd.j.rows.find((r) => r.name === "Bob");
ok(bd.s === 200 && rowA.today === gA.want && rowA.today !== 99999, `board shows Alice's server score ${rowA && rowA.today}`);
ok(rowB.today === gB.want && bd.j.me === j.j.member.id, "board shows Bob and marks me");
ok(!JSON.stringify(bd.j).includes("secret") && !JSON.stringify(bd.j).includes(tA.split(".")[1]), "board leaks no secrets");
ok(bd.j.rows.length === 3 && bd.j.rows.some((r) => r.today === null), "member who has not played shows as null");
// sharing turned off: nothing stored, nothing posted
{ const P = pid(), q = by[day.qs[0].id];
  await post("/api/guess", { pid: P, day: D, qid: q.id, text: firstAnswer(q).n, ns: 1 });
  const f = await post("/api/finish", { pid: P, day: D, ns: 1, lt: [tB] }); ok(f.j.ok && f.j.score === undefined, "answer sharing off stores nothing"); }
// leave
ok((await post("/api/league/leave", { token: tB })).s === 200, "leave");
ok((await post("/api/league/board", { token: tB })).s === 403, "left member can no longer see the board");
const bd2 = await post("/api/league/board", { token: tA });
ok(bd2.j.rows.length === 2 && !bd2.j.rows.some((r) => r.name === "Bob"), "left member removed from board");

// ---- share links ----
{ const r = await fetch(BASE + "/r/1215-1234560", { redirect: "manual" }); const t = await r.text();
  ok(r.status === 200 && t.includes("og-icon.png") && t.includes('content="summary"'), "share link preview is the Gaffer's face as a square icon");
  ok(t.includes("I scored 400 on BACK POST (15 Dec)") && t.includes("Can you beat it?") && !t.includes("🟩"), "score worked out from the tiers, no coloured squares");
  ok(t.includes("c=BP1215-400"), "share link passes the score on as a challenge");
  const bad = await fetch(BASE + "/r/%3Cscript%3Ealert(1)%3C%2Fscript%3E"); const bt = await bad.text();
  ok(bad.status === 404 && !bt.includes("<script>alert"), "bad share link: 404 and nothing echoed back");
  ok((await fetch(BASE + "/r/1399-1111111")).status === 404, "impossible date refused");
  ok((await fetch(BASE + "/og-icon.png")).status === 200, "preview icon served"); }

console.log(`API tests: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log("  FAIL " + f);
process.exit(fails.length ? 1 : 0);
