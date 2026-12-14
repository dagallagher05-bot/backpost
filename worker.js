// BACK POST API (Cloudflare Worker)
// Static files in /public are served automatically. Only /api/* reaches this code.
//
// POST /api/answer  one locked answer (or a miss) for one question
// POST /api/play    one finished day (score)
// POST /api/report  a correct answer the game rejected
// GET  /api/health  quick check that the Worker and database are connected

const MAX_BODY = 4096;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    if (url.pathname === "/api/health") {
      try {
        const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM answers").first();
        return json({ ok: true, answers: row ? row.n : 0 });
      } catch (e) {
        return json({ ok: false, error: "database not ready" }, 500);
      }
    }

    if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

    const len = Number(request.headers.get("content-length") || 0);
    if (len > MAX_BODY) return json({ error: "too large" }, 413);

    let b;
    try {
      const text = await request.text();
      if (text.length > MAX_BODY) return json({ error: "too large" }, 413);
      b = JSON.parse(text);
    } catch {
      return json({ error: "bad json" }, 400);
    }

    const pid = str(b.pid, 64);
    const day = typeof b.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.day) ? b.day : null;
    if (!pid || !day) return json({ error: "missing pid or day" }, 400);
    if (!dayIsLive(day)) return json({ error: "day not live" }, 400);

    const country = (request.cf && request.cf.country) || null;

    try {
      if (url.pathname === "/api/answer") {
        const qid = str(b.qid, 16);
        if (!qid) return json({ error: "missing qid" }, 400);
        const wrong = Array.isArray(b.wrong) ? b.wrong.slice(0, 15).map((x) => str(x, 60)).filter(Boolean) : [];
        await env.DB.prepare(
          "INSERT OR IGNORE INTO answers (day, pid, qid, entry, pts, wrong, ms, skip, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
          .bind(day, pid, qid, str(b.entry, 120), int(b.pts, 0, 150), JSON.stringify(wrong), int(b.ms, 0, 60000), b.skip ? 1 : 0, country)
          .run();
      } else if (url.pathname === "/api/play") {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO plays (day, pid, score, correct, country) VALUES (?, ?, ?, ?, ?)"
        )
          .bind(day, pid, int(b.score, 0, 1050), int(b.correct, 0, 7), country)
          .run();
      } else if (url.pathname === "/api/report") {
        const answers = Array.isArray(b.answers) ? b.answers.slice(0, 15).map((x) => str(x, 60)).filter(Boolean) : [];
        if (!answers.length) return json({ error: "nothing to report" }, 400);
        await env.DB.prepare(
          "INSERT INTO reports (day, pid, qid, question, answers, country) VALUES (?, ?, ?, ?, ?, ?)"
        )
          .bind(day, pid, str(b.qid, 16), str(b.q, 200), JSON.stringify(answers), country)
          .run();
      } else {
        return json({ error: "not found" }, 404);
      }
    } catch (e) {
      return json({ error: "database error" }, 500);
    }

    return json({ ok: true });
  },
};

// A date is "live" while it is the current date somewhere on Earth (UTC-12 to UTC+14).
// This stops people logging answers for days that have not started anywhere yet.
function dayIsLive(day) {
  const now = Date.now();
  const earliest = new Date(now - 12 * 3600e3).toISOString().slice(0, 10);
  const latest = new Date(now + 14 * 3600e3).toISOString().slice(0, 10);
  return day >= earliest && day <= latest;
}

function str(v, max) {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, max);
  return s || null;
}

function int(v, min, max) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
