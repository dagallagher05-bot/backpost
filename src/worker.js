// BACK POST server (Cloudflare Worker).
// Static files in /public are served automatically. Only /api/* reaches this code.
//
// The browser never receives answers. It asks for today's questions, sends each
// guess here to be checked, and the score is worked out from what was recorded.
//
// GET  /api/day      today's 7 questions (no answers) and time to the next reset
// POST /api/guess    check one guess; records the answer when it is right
// POST /api/lock     a miss or skip; records it and returns one answer that would have worked
// POST /api/finish   end of the day: score worked out here from the recorded answers
// POST /api/report   "I think my answer was right"
// POST /api/event    anonymous counters (shares, Home Screen prompt)
// GET  /api/health   quick check that the Worker and database are connected
// POST /api/league/create | join | board | leave   private leagues (see leagues.js)

import { match, suggest, buildUniverse } from "./match.js";
import { BANK, SCHEDULE, EMERGENCY, BUILT } from "./questions.gen.js";
import { leagueRoute, postLeagueScores } from "./leagues.js";

const MAX_BODY = 4096;
const TZ = "Europe/London";
const BY_ID = Object.fromEntries(BANK.map((q) => [q.id, q]));
const UNIVERSE = buildUniverse(BANK);
const EVENTS = ["share", "share_text", "share_image", "challenge", "a2hs_shown", "a2hs_done", "report_open", "league_create", "league_join", "league_invite"];

export { londonParts, londonDay, dayIsOpen, questionsFor };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/r/")) return shareLink(url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    try {
      if (url.pathname === "/api/day" && request.method === "GET") return json(dayPayload());
      if (url.pathname === "/api/health") return health(env);
      if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

      // Only accept posts from the game's own pages.
      const origin = request.headers.get("origin");
      if (origin && new URL(origin).host !== url.host) return json({ error: "forbidden" }, 403);

      const b = await body(request);
      if (!b) return json({ error: "bad request" }, 400);
      const country = (request.cf && request.cf.country) || null;

      switch (url.pathname) {
        case "/api/guess": return guess(env, b, country);
        case "/api/lock": return lock(env, b, country);
        case "/api/finish": return finish(env, b, country);
        case "/api/report": return report(env, b, country);
        case "/api/event": return event(env, b);
      }
      if (url.pathname.startsWith("/api/league/")) {
        const r = await leagueRoute(url.pathname.slice(12), env, b, londonDay());
        if (r) return json(r.body, r.status || 200);
      }
      return json({ error: "not found" }, 404);
    } catch (e) {
      console.error(e && e.stack || e);
      return json({ error: "server error" }, 500);
    }
  },

  // Runs once a day (wrangler.jsonc "triggers"): logs a warning when questions are running out.
  async scheduled(event, env) {
    const left = Object.keys(SCHEDULE).filter((d) => d >= londonDay()).length;
    if (left < 7) console.warn(`BACK POST: only ${left} scheduled days left (last ${BUILT.last}).`);
    await env.DB.batch(retention(londonDay()).map((q) => env.DB.prepare(q.sql).bind(...q.args)));
  },
};

// The retention periods promised on the privacy page, applied once a day.
function retention(today) {
  const ago = (n) => new Date(Date.parse(today + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
  const y1 = ago(365), y2 = ago(730);
  return [
    { sql: "DELETE FROM answers WHERE day < ?", args: [y2] },
    { sql: "DELETE FROM plays WHERE day < ?", args: [y2] },
    { sql: "DELETE FROM reports WHERE day < ?", args: [y1] },
    { sql: "DELETE FROM events WHERE day < ?", args: [y2] },
    // leagues nobody has played in for a year (and that are over a year old)
    { sql: "DELETE FROM league_scores WHERE league_id IN (SELECT id FROM leagues WHERE created < ? AND id NOT IN (SELECT league_id FROM league_scores WHERE day >= ?))", args: [y1, y1] },
    { sql: "DELETE FROM league_members WHERE league_id IN (SELECT id FROM leagues WHERE created < ? AND id NOT IN (SELECT league_id FROM league_scores WHERE day >= ?))", args: [y1, y1] },
    { sql: "DELETE FROM leagues WHERE created < ? AND id NOT IN (SELECT league_id FROM league_members)", args: [y1] },
  ];
}
export { retention };

// ---- days and questions ----------------------------------------------------
function londonParts(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, secs: +p.hour * 3600 + +p.minute * 60 + +p.second };
}
function londonDay(d) { return londonParts(d).day; }

// A day is playable while it is today in the UK/Ireland, and for 3 hours after
// midnight so a game started just before the reset can be finished.
function dayIsOpen(day, at = new Date()) {
  const now = londonParts(at);
  if (day === now.day) return true;
  const yesterday = londonDay(new Date(at.getTime() - 864e5));
  return day === yesterday && now.secs < 3 * 3600;
}

function rnd(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

// Questions for a date: the schedule, or a fixed fallback built from the
// emergency questions (then the whole bank) if nothing is scheduled.
const dayCache = new Map();
function questionsFor(day) {
  if (dayCache.has(day)) return dayCache.get(day);
  let ids = SCHEDULE[day];
  if (!ids) {
    const seed = Math.floor(Date.parse(day) / 864e5);
    const order = (list) => list.slice().sort((a, b) => rnd(seed * 31 + a.length + a.charCodeAt(0) * 7 + parseInt(a.slice(0, 6), 16) % 97) - rnd(seed * 31 + b.length + b.charCodeAt(0) * 7 + parseInt(b.slice(0, 6), 16) % 97));
    const pool = order(EMERGENCY).concat(order(BANK.map((q) => q.id).filter((id) => !EMERGENCY.includes(id))));
    const pick = [], sports = {}; let local = 0;
    for (const id of pool) {
      const q = BY_ID[id]; if (pick.length === 7) break;
      if (sports[q.s[1]] || (q.l && local)) continue;
      sports[q.s[1]] = 1; if (q.l) local++; pick.push(id);
    }
    for (const id of pool) if (pick.length < 7 && !pick.includes(id)) pick.push(id);
    ids = pick;
  }
  const qs = ids.map((id) => BY_ID[id]).filter(Boolean);
  dayCache.set(day, qs);
  return qs;
}

function dayPayload() {
  const now = londonParts();
  return {
    day: now.day,
    next: (86400 - now.secs) * 1000,
    qs: questionsFor(now.day).map((q) => ({ id: q.id, s: q.s, q: q.q, cut: q.cut, d: q.d, t: q.type })),
  };
}

function findQuestion(day, qid) {
  if (!dayIsOpen(day)) return null;
  return questionsFor(day).find((q) => q.id === qid) || null;
}

// ---- endpoints -----------------------------------------------------------------
async function guess(env, b, country) {
  const pid = str(b.pid, 64), day = dayStr(b.day), q = day && findQuestion(day, str(b.qid, 16));
  if (!pid || !q) return json({ error: "not playable" }, 400);
  const text = str(b.text, 80) || "";
  const r = match(q, text, UNIVERSE);
  if (!r) return json({ hit: null, sug: suggest(q, text, UNIVERSE) });
  if (r.vague) return json({ vague: true });
  if (r.amb) return json({ amb: true, opts: r.opts });
  const ms = int(b.ms, 0, 600000);
  if (!b.ns) await env.DB.prepare(
    "INSERT OR IGNORE INTO answers (day, pid, qid, entry, pts, wrong, ms, skip, country) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)"
  ).bind(day, pid, q.id, r.e.n, r.e.p, JSON.stringify(list(b.tries)), ms, country).run();
  return json({ hit: { n: r.e.n, p: r.e.p } });
}

async function lock(env, b, country) {
  const pid = str(b.pid, 64), day = dayStr(b.day), q = day && findQuestion(day, str(b.qid, 16));
  if (!pid || !q) return json({ error: "not playable" }, 400);
  if (!b.ns) await env.DB.prepare(
    "INSERT OR IGNORE INTO answers (day, pid, qid, entry, pts, wrong, ms, skip, country) VALUES (?, ?, ?, NULL, 0, ?, ?, ?, ?)"
  ).bind(day, pid, q.id, JSON.stringify(list(b.tries)), int(b.ms, 0, 600000), b.skip ? 1 : 0, country).run();
  return json({ ex: example(q, day) });
}

// One good answer to show after a miss: a 70 or 100 pointer, the same for everyone that day.
function example(q, day) {
  const pool = [];
  for (const t of ["70", "100", "45"]) if (q.a[t]) { q.a[t].split(";").forEach((x) => pool.push(x.split("|")[0])); if (pool.length) break; }
  return pool.length ? pool[Math.floor(rnd(Date.parse(day) / 864e5 + q.id.length) * pool.length)] : null;
}

async function finish(env, b, country) {
  const pid = str(b.pid, 64), day = dayStr(b.day);
  if (!pid || !day || !dayIsOpen(day)) return json({ error: "not playable" }, 400);
  const ids = questionsFor(day).map((q) => q.id);
  const rows = (await env.DB.prepare("SELECT qid, pts FROM answers WHERE day = ? AND pid = ?").bind(day, pid).all()).results || [];
  const mine = rows.filter((r) => ids.includes(r.qid));
  const score = mine.reduce((a, r) => a + (r.pts || 0), 0), correct = mine.filter((r) => r.pts > 0).length;
  if (b.ns) return json({ ok: true });
  const first = dayStr(b.first);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO plays (day, pid, score, correct, answered, first_day, country) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).bind(day, pid, score, correct, mine.length, first, country).run();
  // Only a complete game (all 7 locked here) goes on league tables.
  const leagues = mine.length === 7 ? await postLeagueScores(env, b.lt, day, score, correct) : 0;
  return json({ score, correct, answered: mine.length, leagues });
}

async function report(env, b, country) {
  const pid = str(b.pid, 64), day = dayStr(b.day), q = day && findQuestion(day, str(b.qid, 16));
  const answers = list(b.answers);
  if (!pid || !q || !answers.length) return json({ error: "nothing to report" }, 400);
  await env.DB.prepare("INSERT INTO reports (day, pid, qid, question, answers, country) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(day, pid, q.id, q.q, JSON.stringify(answers), country).run();
  return json({ ok: true });
}

async function event(env, b) {
  const name = EVENTS.includes(b.name) ? b.name : null, day = londonDay();
  if (!name) return json({ error: "unknown event" }, 400);
  const src = str(b.src, 12) || "";
  await env.DB.prepare("INSERT INTO events (day, name, src, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, name, src) DO UPDATE SET n = n + 1")
    .bind(day, name, src).run();
  return json({ ok: true });
}

async function health(env) {
  const left = Object.keys(SCHEDULE).filter((d) => d >= londonDay()).length;
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM answers").first();
    return json({ ok: true, answers: row ? row.n : 0, days_left: left, last_day: BUILT.last, built: BUILT.at });
  } catch (e) {
    return json({ ok: false, error: "database not ready", days_left: left }, 500);
  }
}

// ---- share links -------------------------------------------------------------
// /r/MMDD-TTTTTTT  (T = tier of each answer, 0 = miss ... 6 = 150 points).
// A small page whose link preview is the Gaffer's face as a small square icon (like an
// app's icon in a Revolut-style shared message) for WhatsApp, iMessage, X etc.
// that sends people on to the game with the sharer's score as a challenge.
// The score is worked out from the tiers, and nothing about the answers is in it.
const TIER_PTS = [0, 10, 25, 45, 70, 100, 150], TIER_SQ = ["⬛", "⬜", "🟩", "🟦", "🟧", "🟨", "🟪"];
const AREAS = ["The Pitch", "The Pool", "The Track", "The Courts", "The Course", "The Rink", "The Arena", "The Stadium", "The Summit"];
const AREA_AT = [0, 50, 100, 150, 200, 250, 300, 400, 600];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function shareInfo(code) {
  const m = /^(\d{2})(\d{2})-([0-6]{7})$/.exec(code || "");
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return null;
  const tiers = [...m[3]].map(Number), score = tiers.reduce((a, t) => a + TIER_PTS[t], 0);
  let area = 0; AREA_AT.forEach((t, i) => { if (score >= t) area = i; });
  return { dk: m[1] + m[2], date: `${+m[2]} ${MONTHS[+m[1] - 1]}`, score, squares: tiers.map((t) => TIER_SQ[t]).join(""), area: AREAS[area], right: tiers.filter(Boolean).length };
}
function shareLink(url) {
  const i = shareInfo(url.pathname.slice(3).replace(/\/$/, ""));
  const go = i ? `/?s=sh&c=BP${i.dk}-${i.score}` : "/?s=sh";
  const title = i ? `I scored ${i.score} on BACK POST (${i.date})` : "BACK POST: daily sports trivia";
  const desc = i ? `Can you beat it? Seven sports questions a day: the rarer your answer, the higher you climb.` : "Seven sports questions a day. The rarer your right answer, the higher you climb.";
  const e = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><meta name="robots" content="noindex">
<meta name="description" content="${e(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="BACK POST">
<meta property="og:url" content="https://backpost.io${e(url.pathname)}">
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}">
<meta property="og:image" content="https://backpost.io/og-icon.png"><meta property="og:image:width" content="600"><meta property="og:image:height" content="600">
<meta property="og:image:alt" content="The Gaffer, BACK POST's pixel-art football manager">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(desc)}"><meta name="twitter:image" content="https://backpost.io/og-icon.png">
<meta http-equiv="refresh" content="0;url=${e(go)}"><link rel="canonical" href="https://backpost.io/">
</head><body style="background:#0e1624;color:#fff;font:18px sans-serif;padding:24px"><p><a style="color:#ffd23f" href="${e(go)}">Play today's BACK POST</a></p></body></html>`;
  return new Response(html, { status: i ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
}

// ---- helpers -----------------------------------------------------------------
async function body(request) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) return null;
  try { const t = await request.text(); if (t.length > MAX_BODY) return null; return JSON.parse(t); } catch { return null; }
}
function str(v, max) { if (typeof v !== "string") return null; const s = v.trim().slice(0, max); return s || null; }
function int(v, min, max) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; }
function dayStr(v) { return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; }
function list(v) { return Array.isArray(v) ? v.slice(0, 15).map((x) => str(x, 60)).filter(Boolean) : []; }
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } });
}
