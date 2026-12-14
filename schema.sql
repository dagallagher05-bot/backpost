-- BACK POST database (Cloudflare D1)
-- Paste this whole file into the D1 console once, or run:
--   npx wrangler d1 execute backpost-db --remote --file=./schema.sql

-- One row per player per question per day. This is where real rarity comes from.
CREATE TABLE IF NOT EXISTS answers (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  day      TEXT NOT NULL,              -- player's local date, YYYY-MM-DD
  pid      TEXT NOT NULL,              -- anonymous player ID (random, stored in their browser)
  qid      TEXT NOT NULL,              -- question ID
  entry    TEXT,                       -- the answer that was accepted, or NULL for a miss
  pts      INTEGER,                    -- points awarded
  wrong    TEXT,                       -- JSON list of rejected guesses (useful for missing aliases)
  ms       INTEGER,                    -- time taken in milliseconds
  skip     INTEGER DEFAULT 0,          -- 1 if the player pressed Skip
  country  TEXT,                       -- two-letter country code from Cloudflare, no IP stored
  created  TEXT DEFAULT (datetime('now')),
  UNIQUE (day, pid, qid)
);
CREATE INDEX IF NOT EXISTS answers_day_q ON answers (day, qid);
CREATE INDEX IF NOT EXISTS answers_q_entry ON answers (qid, entry);

-- One row per player per finished day. Powers "better than X% of players" later.
CREATE TABLE IF NOT EXISTS plays (
  day      TEXT NOT NULL,
  pid      TEXT NOT NULL,
  score    INTEGER,
  correct  INTEGER,
  country  TEXT,
  created  TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (day, pid)
);
CREATE INDEX IF NOT EXISTS plays_day_score ON plays (day, score);

-- Correct answers the game rejected, for you to review.
CREATE TABLE IF NOT EXISTS reports (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  day      TEXT,
  pid      TEXT,
  qid      TEXT,
  question TEXT,
  answers  TEXT,                       -- JSON list of what they typed
  country  TEXT,
  status   TEXT DEFAULT 'new',         -- new, accepted, rejected
  created  TEXT DEFAULT (datetime('now'))
);
