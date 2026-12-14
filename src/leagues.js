// BACK POST private leagues.
//
// Access control
// - Joining needs the league's invite code (8 characters from 31, about 850 billion
//   combinations, so codes cannot be guessed).
// - Everything else needs a member token "memberId.secret". The secret is made
//   here, given to the player once, and only its SHA-256 is stored.
// - League scores are never sent by the browser: /api/finish works the score out
//   from the answers it recorded and posts it to each league the token belongs to.
//   The first score for a day counts, so replaying on a cleared browser changes nothing.

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const MAX_MEMBERS = 50, MAX_TOKENS = 10;
const BLOCK = /(fuck|shit|cunt|nigg|fag|wank|twat|bitch|whore|slut|rape|nazi|hitler|paki|retard|spastic|dick|cock|pussy|bastard)/i;

function rand(n, chars) {
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  if (!chars) return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  let s = ""; for (const x of b) s += chars[x % chars.length]; return s;  // 256 % 31 bias is negligible here
}
async function sha256(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("");
}

// Names: letters (any language), digits, spaces and . - _ ' ; 2 to 16 characters.
function cleanName(v, max) {
  if (typeof v !== "string") return null;
  const s = v.normalize("NFC").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > max) return null;
  if (!/^[\p{L}\p{N} .'_-]+$/u.test(s)) return null;
  if (BLOCK.test(s.replace(/[^\p{L}]/gu, ""))) return null;
  return s;
}
function cleanCode(v) {
  if (typeof v !== "string") return null;
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z0-9]{8}$/.test(s) ? s : null;
}
function splitToken(t) {
  if (typeof t !== "string" || t.length > 80) return null;
  const m = /^([a-f0-9]{16})\.([a-f0-9]{32})$/.exec(t);
  return m ? { id: m[1], secret: m[2] } : null;
}

// The member (and league) a token belongs to, or null.
async function member(env, token) {
  const t = splitToken(token); if (!t) return null;
  const row = await env.DB.prepare(
    "SELECT m.id, m.name, m.secret, l.id AS lid, l.name AS lname, l.code FROM league_members m JOIN leagues l ON l.id = m.league_id WHERE m.id = ?"
  ).bind(t.id).first();
  if (!row || row.secret !== await sha256(t.secret)) return null;
  return row;
}

async function addMember(env, lid, name) {
  const id = rand(8), secret = rand(16);
  try {
    await env.DB.prepare("INSERT INTO league_members (id, league_id, name, name_key, secret) VALUES (?, ?, ?, ?, ?)")
      .bind(id, lid, name, name.toLowerCase(), await sha256(secret)).run();
  } catch (e) {
    if (String(e && e.message).includes("UNIQUE")) return null;
    throw e;
  }
  return { id, token: id + "." + secret };
}

function shiftDay(day, n) { return new Date(Date.parse(day + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10); }

// Returns { status, body } or null for an unknown route.
export async function leagueRoute(action, env, b, today) {
  if (action === "create") {
    const name = cleanName(b.name, 24), player = cleanName(b.player, 16);
    if (!name) return { status: 400, body: { error: "league_name" } };
    if (!player) return { status: 400, body: { error: "player_name" } };
    let lid, code;
    for (let i = 0; i < 5; i++) {
      lid = rand(8); code = rand(8, CODE_CHARS);
      try { await env.DB.prepare("INSERT INTO leagues (id, name, code) VALUES (?, ?, ?)").bind(lid, name, code).run(); break; }
      catch (e) { if (i === 4 || !String(e && e.message).includes("UNIQUE")) throw e; }
    }
    const m = await addMember(env, lid, player);
    return { body: { league: { id: lid, name, code }, member: { id: m.id, name: player }, token: m.token } };
  }

  if (action === "join") {
    const code = cleanCode(b.code), player = cleanName(b.player, 16);
    if (!code) return { status: 400, body: { error: "code" } };
    if (!player) return { status: 400, body: { error: "player_name" } };
    const l = await env.DB.prepare("SELECT id, name, code FROM leagues WHERE code = ?").bind(code).first();
    if (!l) return { status: 404, body: { error: "no_league" } };
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM league_members WHERE league_id = ?").bind(l.id).first();
    if (n && n.n >= MAX_MEMBERS) return { status: 409, body: { error: "full" } };
    const m = await addMember(env, l.id, player);
    if (!m) return { status: 409, body: { error: "name_taken" } };
    return { body: { league: l, member: { id: m.id, name: player }, token: m.token } };
  }

  if (action === "board") {
    const me = await member(env, b.token);
    if (!me) return { status: 403, body: { error: "not_member" } };
    const from = shiftDay(today, -6);
    const rows = (await env.DB.prepare(
      `SELECT m.id, m.name,
         (SELECT score FROM league_scores s WHERE s.league_id = m.league_id AND s.member_id = m.id AND s.day = ?) AS today,
         (SELECT correct FROM league_scores s WHERE s.league_id = m.league_id AND s.member_id = m.id AND s.day = ?) AS correct,
         (SELECT COALESCE(SUM(score), 0) FROM league_scores s WHERE s.league_id = m.league_id AND s.member_id = m.id AND s.day BETWEEN ? AND ?) AS week,
         (SELECT COUNT(*) FROM league_scores s WHERE s.league_id = m.league_id AND s.member_id = m.id AND s.day BETWEEN ? AND ?) AS played
       FROM league_members m WHERE m.league_id = ? ORDER BY m.created`
    ).bind(today, today, from, today, from, today, me.lid).all()).results || [];
    return { body: {
      league: { id: me.lid, name: me.lname, code: me.code }, me: me.id, day: today, from,
      rows: rows.map((r) => ({ id: r.id, name: r.name, today: r.today, correct: r.correct, week: r.week, played: r.played })),
    } };
  }

  if (action === "leave") {
    const me = await member(env, b.token);
    if (!me) return { status: 403, body: { error: "not_member" } };
    await env.DB.batch([
      env.DB.prepare("DELETE FROM league_scores WHERE league_id = ? AND member_id = ?").bind(me.lid, me.id),
      env.DB.prepare("DELETE FROM league_members WHERE id = ?").bind(me.id),
    ]);
    // An empty league is deleted with its code.
    await env.DB.prepare("DELETE FROM leagues WHERE id = ? AND NOT EXISTS (SELECT 1 FROM league_members WHERE league_id = ?)").bind(me.lid, me.lid).run();
    return { body: { ok: true } };
  }
  return null;
}

// Called by /api/finish with the server-worked-out score.
export async function postLeagueScores(env, tokens, day, score, correct) {
  if (!Array.isArray(tokens) || !tokens.length) return 0;
  let n = 0;
  for (const t of tokens.slice(0, MAX_TOKENS)) {
    const me = await member(env, t); if (!me) continue;
    const r = await env.DB.prepare("INSERT OR IGNORE INTO league_scores (league_id, member_id, day, score, correct) VALUES (?, ?, ?, ?, ?)")
      .bind(me.lid, me.id, day, score, correct).run();
    if (r && r.meta && r.meta.changes) n++;
  }
  return n;
}

export { cleanName, cleanCode, splitToken };
