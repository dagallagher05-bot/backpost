-- BACK POST database (Cloudflare D1, Western Europe).
-- No names, emails or IP addresses are stored. "pid" is a random ID that changes every day.

-- One locked answer (or miss) per player per question per day.
CREATE TABLE IF NOT EXISTS answers (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  day     TEXT NOT NULL,            -- YYYY-MM-DD (UK/Irish date)
  pid     TEXT NOT NULL,            -- today's random player ID
  qid     TEXT NOT NULL,            -- question id
  entry   TEXT,                     -- canonical answer accepted by the server (NULL = miss)
  pts     INTEGER NOT NULL DEFAULT 0,
  wrong   TEXT,                     -- JSON list of guesses that did not count
  ms      INTEGER,                  -- time taken
  skip    INTEGER NOT NULL DEFAULT 0,
  country TEXT,
  created TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (day, pid, qid)
);
CREATE INDEX IF NOT EXISTS answers_q ON answers (qid, entry);
CREATE INDEX IF NOT EXISTS answers_day ON answers (day);

-- One finished day per player. Score is worked out by the server.
CREATE TABLE IF NOT EXISTS plays (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  day       TEXT NOT NULL,
  pid       TEXT NOT NULL,
  score     INTEGER NOT NULL,
  correct   INTEGER NOT NULL,
  answered  INTEGER NOT NULL,
  first_day TEXT,                   -- date of this player's first ever game (for retention, no tracking)
  country   TEXT,
  created   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (day, pid)
);
CREATE INDEX IF NOT EXISTS plays_day ON plays (day);

-- "I think my answer was right"
CREATE TABLE IF NOT EXISTS reports (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  day      TEXT NOT NULL,
  pid      TEXT,
  qid      TEXT,
  question TEXT,
  answers  TEXT,
  country  TEXT,
  status   TEXT NOT NULL DEFAULT 'new',   -- new / added / dismissed
  created  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Anonymous daily counters: shares, Home Screen prompt etc.
CREATE TABLE IF NOT EXISTS events (
  day  TEXT NOT NULL,
  name TEXT NOT NULL,
  src  TEXT NOT NULL DEFAULT '',
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, name, src)
);
