-- BACK POST analytics. Read-only queries against the live database.
-- Run one with:
--   npx wrangler d1 execute backpost-eu --remote --command "<paste one query>"
-- Nothing here identifies a person: IDs change every day and no IPs are stored.

-- 1. Players and finished games per day (last 14 days)
SELECT day, COUNT(DISTINCT pid) AS players FROM answers GROUP BY day ORDER BY day DESC LIMIT 14;
SELECT day, COUNT(*) AS finished, ROUND(AVG(score)) AS avg_score, ROUND(AVG(correct), 1) AS avg_correct FROM plays GROUP BY day ORDER BY day DESC LIMIT 14;

-- 2. Completion: players who answered at least one question vs finished all seven
SELECT a.day, COUNT(DISTINCT a.pid) AS started, (SELECT COUNT(*) FROM plays p WHERE p.day = a.day) AS finished
FROM answers a GROUP BY a.day ORDER BY a.day DESC LIMIT 14;

-- 3. Coming back: of the players whose first game was on a given day, how many played N days later
--    (uses only the first-game date each finished play carries, never an ID)
SELECT first_day, SUM(day = first_day) AS new_players,
       SUM(julianday(day) - julianday(first_day) = 1) AS back_day_1,
       SUM(julianday(day) - julianday(first_day) = 7) AS back_day_7
FROM plays WHERE first_day IS NOT NULL GROUP BY first_day ORDER BY first_day DESC LIMIT 30;

-- 4. Sharing and other counters per day ("src" = where a visit came from: sh share, ch challenge, lg league invite)
SELECT day, name, src, n FROM events ORDER BY day DESC, name LIMIT 100;

-- 5. Question health for a day: how many got it, skipped it, and the average points
SELECT qid, COUNT(*) AS answered, SUM(pts > 0) AS right, SUM(skip) AS skipped, ROUND(AVG(pts)) AS avg_pts, ROUND(AVG(ms) / 1000.0, 1) AS avg_secs
FROM answers WHERE day = date('now') GROUP BY qid;

-- 6. Wrong guesses people typed most often for a question (to spot missing answers). Replace QID.
SELECT value AS guess, COUNT(*) AS n FROM answers, json_each(answers.wrong) WHERE qid = 'QID' GROUP BY lower(value) ORDER BY n DESC LIMIT 30;

-- 7. "I think my answer was right" reports waiting for a decision
SELECT id, day, qid, question, answers FROM reports WHERE status = 'new' ORDER BY id DESC LIMIT 50;
-- after adding an answer to questions/bank.csv:  UPDATE reports SET status = 'added' WHERE id = ...;

-- 8. Leagues
SELECT COUNT(*) AS leagues, (SELECT COUNT(*) FROM league_members) AS members FROM leagues;
SELECT day, COUNT(*) AS league_scores FROM league_scores GROUP BY day ORDER BY day DESC LIMIT 14;

-- 9. Countries (two-letter codes) for finished games, last 7 days
SELECT country, COUNT(*) AS n FROM plays WHERE day >= date('now', '-7 days') GROUP BY country ORDER BY n DESC;

-- 10. Answer counts for the rarity script (scripts/rarity.mjs). Only finished games, guesses
--     that took at least 1.5 seconds, and at most one answer per player per question.
--     npx wrangler d1 execute backpost-eu --remote --json --command "<this query>" > rarity-input.json
SELECT a.qid, a.entry, COUNT(*) AS n FROM answers a JOIN plays p ON p.day = a.day AND p.pid = a.pid
WHERE a.entry IS NOT NULL AND (a.ms IS NULL OR a.ms >= 1500) GROUP BY a.qid, a.entry;
