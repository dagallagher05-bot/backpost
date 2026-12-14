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

-- Private leagues. A league is reached only with its invite code; its table
-- only with a member token (kept on the player's device, stored here hashed).
-- Members choose a nickname for that league. Nothing else about them is stored.
CREATE TABLE IF NOT EXISTS leagues (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  code    TEXT NOT NULL UNIQUE,         -- invite code, 8 characters
  created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS league_members (
  id        TEXT PRIMARY KEY,
  league_id TEXT NOT NULL,
  name      TEXT NOT NULL,              -- nickname shown in this league
  name_key  TEXT NOT NULL,              -- lower-case nickname, for uniqueness
  secret    TEXT NOT NULL,              -- SHA-256 of the member's secret
  created   TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (league_id, name_key)
);
CREATE INDEX IF NOT EXISTS league_members_l ON league_members (league_id);
-- A member's score for a day, worked out by the server. First one counts.
CREATE TABLE IF NOT EXISTS league_scores (
  league_id TEXT NOT NULL,
  member_id TEXT NOT NULL,
  day       TEXT NOT NULL,
  score     INTEGER NOT NULL,
  correct   INTEGER NOT NULL,
  created   TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (league_id, member_id, day)
);
CREATE INDEX IF NOT EXISTS league_scores_d ON league_scores (league_id, day);
