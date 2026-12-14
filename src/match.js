/*MATCH*/
// BACK POST answer matching. Shared by the server (src/worker.js), the tests
// (tests/match.test.mjs) and the offline preview copy inside public/index.html.
// Keep it dependency-free plain JavaScript.

// ---- cleaning ---------------------------------------------------------------
var LETTERS = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ı": "i" };
var LEAD = /^(the|fc|afc|cf|sc|ac|ss|as) /;
var TRAIL = / (fc|afc|cf)$/;

function norm(s) {
  s = String(s == null ? "" : s).toLowerCase();
  s = s.replace(/[øæœßłđðþı]/g, function (c) { return LETTERS[c]; });
  s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  s = s.replace(/&/g, " and ").replace(/['’‘`´]/g, "");
  s = s.replace(/[^a-z0-9]+/g, " ").trim();
  s = s.replace(/\bst\b/g, "saint").replace(/\bmt\b/g, "mount").replace(/\butd\b/g, "united");
  s = s.replace(LEAD, "").replace(TRAIL, "");
  return s;
}
function squash(s) { return s.replace(/ /g, ""); }

// ---- equivalent names -------------------------------------------------------
// Common other names for the same thing. If an answer (or one of its aliases)
// matches one of these, every other name in the group is accepted too.
// Only add names that can never mean something different in a sports quiz.
var EQUIV = [
  ["usa", "us", "united states", "united states of america", "america", "team usa"],
  ["great britain", "gb", "team gb", "britain", "uk", "united kingdom"],
  ["netherlands", "holland", "the netherlands"],
  ["ivory coast", "cote divoire"],
  ["south korea", "korea republic", "republic of korea"],
  ["north korea", "korea dpr", "dpr korea"],
  ["czech republic", "czechia"],
  ["turkey", "turkiye"],
  ["republic of ireland", "ireland", "roi", "eire"],
  ["dr congo", "drc", "democratic republic of the congo", "congo dr"],
  ["soviet union", "ussr"],
  ["west germany", "frg"],
  ["east germany", "gdr"],
  ["bosnia and herzegovina", "bosnia"],
  ["new zealand", "nz"],
  ["south africa", "rsa"],
  ["uae", "united arab emirates"],
  ["manchester united", "man united", "man u", "man utd", "manchester utd", "mufc"],
  ["manchester city", "man city", "mcfc"],
  ["tottenham hotspur", "tottenham", "spurs", "thfc"],
  ["wolverhampton wanderers", "wolves"],
  ["paris saint germain", "psg", "paris sg"],
  ["bayern munich", "bayern", "bayern munchen", "fc bayern"],
  ["inter milan", "inter", "internazionale"],
  ["ac milan", "milan"],
  ["borussia dortmund", "dortmund", "bvb"],
  ["borussia monchengladbach", "gladbach", "monchengladbach"],
  ["atletico madrid", "atletico", "atleti"],
  ["west ham united", "west ham"],
  ["newcastle united", "newcastle"],
  ["brighton and hove albion", "brighton"],
  ["queens park rangers", "qpr"],
  ["west bromwich albion", "west brom", "wba"]
];
var EQ = Object.create(null);
EQUIV.forEach(function (grp) { grp.forEach(function (nm) { EQ[norm(nm)] = grp; }); });

// Typos allowed for a guess of this length (letters only, spaces removed).
function tolerance(len) { return len < 5 ? 0 : len <= 8 ? 1 : 2; }

// ---- preparing a question ---------------------------------------------------
// q.a = { "10": "Name|alias|alias;Name2", "25": ..., ... }   q.near = "Wrong1;Wrong2"
function prepare(q) {
  if (q._p) return q._p;
  var entries = [], byKey = Object.create(null);
  Object.keys(q.a).forEach(function (tier) {
    String(q.a[tier]).split(";").forEach(function (raw) {
      raw = raw.trim(); if (!raw) return;
      var names = raw.split("|").map(function (x) { return x.trim(); }).filter(Boolean);
      var e = { n: names[0], p: +tier, keys: [], own: [] };
      names.forEach(function (nm) { var k = norm(nm); if (k) e.own.push(k, squash(k)); });
      names.slice().forEach(function (nm) { var grp = EQ[norm(nm)]; if (grp) grp.forEach(function (x) { if (names.indexOf(x) < 0) names.push(x); }); });
      names.forEach(function (nm) {
        var k = norm(nm); if (!k) return;
        [k, squash(k)].forEach(function (kk) {
          if (e.keys.indexOf(kk) < 0) e.keys.push(kk);
          (byKey[kk] = byKey[kk] || []).indexOf(e) < 0 && byKey[kk].push(e);
        });
      });
      var parts = norm(names[0]).split(" ");
      e.last = parts.length > 1 ? parts[parts.length - 1] : null;
      entries.push(e);
    });
  });
  // An equivalent name never overrides a name another answer lists itself
  // (e.g. "Ireland" when a question has both "Ireland" and "Northern Ireland").
  Object.keys(byKey).forEach(function (k) {
    var own = byKey[k].filter(function (e) { return e.own.indexOf(k) > -1; });
    if (own.length && own.length < byKey[k].length) byKey[k] = own;
  });
  var near = String(q.near || "").split(";").map(function (x) { return squash(norm(x)); }).filter(Boolean);
  q._p = { entries: entries, byKey: byKey, near: near };
  return q._p;
}

// A universe of every answer used anywhere, so that a real different answer
// ("Australia") is never accepted as a typo of a valid one ("Austria").
function buildUniverse(questions) {
  var u = Object.create(null);
  questions.forEach(function (q) {
    Object.keys(q.a).forEach(function (tier) {
      String(q.a[tier]).split(";").forEach(function (raw) {
        raw.split("|").forEach(function (nm) { var k = squash(norm(nm)); if (k.length >= 4) u[k] = 1; });
      });
    });
  });
  return u;
}

// ---- matching -------------------------------------------------------------
// Returns { e: entry }  when the guess is accepted,
//         { amb: true } when it fits more than one answer ("Keane"),
//         null          when it is wrong.
function match(q, raw, universe) {
  var P = prepare(q), n = norm(raw);
  if (!n) return null;
  var sq = squash(n);
  if (P.near.indexOf(sq) > -1) return null;

  // 1. exact name or alias (with or without spaces)
  var hits = uniq((P.byKey[n] || []).concat(P.byKey[sq] || []));
  if (hits.length === 1) return { e: hits[0] };
  if (hits.length > 1) return amb(hits);

  // 2. the end of a longer name, when exactly one answer ends that way
  //    ("Shearer", "Van Persie", "Patriots", "76ers"). Two or more = ambiguous.
  if (n.length >= 3) {
    var tail = P.entries.filter(function (e) {
      return e.keys.some(function (k) { return k.length > n.length && k.slice(-n.length - 1) === " " + n; });
    });
    if (tail.length === 1) return { e: tail[0] };
    if (tail.length > 1) return amb(tail);
  }

  // 3. small typos, never on numbers or short words
  if (/[0-9]/.test(sq)) return null;
  var tol = tolerance(sq.length);
  if (!tol) return null;
  if (universe && universe[sq]) return null;          // a real, different answer
  var best = null, bd = 99, tie = false;
  P.entries.forEach(function (e) {
    e.keys.forEach(function (k) {
      if (k.indexOf(" ") > -1 || k.length < 5) return;  // compare squashed forms only
      if (k[0] !== sq[0]) return;                        // first letter must agree
      var d = dl(k, sq);
      if (d < bd) { bd = d; best = e; tie = false; }
      else if (d === bd && e !== best) tie = true;
    });
    // surname typo ("Mesi")
    if (e.last && e.last.length >= 5 && e.last[0] === sq[0]) {
      var d2 = dl(e.last, sq);
      if (d2 < bd) { bd = d2; best = e; tie = false; } else if (d2 === bd && e !== best) tie = true;
    }
  });
  if (!best || bd > tol || tie) return null;
  for (var i = 0; i < P.near.length; i++) if (dl(P.near[i], sq) <= bd) return null;
  return { e: best };
}

// Damerau-Levenshtein (optimal string alignment): a swap of two letters = 1 typo
function dl(a, b) {
  if (a === b) return 0;
  var m = a.length, n = b.length, d = [], i, j;
  if (Math.abs(m - n) > 2) return 99;
  for (i = 0; i <= m; i++) { d[i] = [i]; }
  for (j = 0; j <= n; j++) d[0][j] = j;
  for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
    var c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
function amb(list) { return { amb: true, opts: list.slice(0, 4).map(function (e) { return e.n; }) }; }

// "Did you mean ...?" for a guess that is just too far from an answer to accept
// automatically: one typo more than allowed (or one typo on a 4-letter word).
// Never suggests when the guess is itself a real, different answer.
function suggest(q, raw, universe) {
  var P = prepare(q), n = norm(raw), sq = squash(n);
  if (sq.length < 4 || /[0-9]/.test(sq)) return null;
  if (universe && universe[sq]) return null;
  if (P.near.indexOf(sq) > -1) return null;
  var lim = tolerance(sq.length) + 1, best = null, bd = 99, tie = false;
  P.entries.forEach(function (e) {
    var cands = e.keys.filter(function (k) { return k.indexOf(" ") < 0 && k.length >= 4; });
    if (e.last && e.last.length >= 4) cands.push(e.last);
    cands.forEach(function (k) {
      if (k[0] !== sq[0]) return;
      var d = dl(k, sq);
      if (d < bd) { bd = d; best = e; tie = false; } else if (d === bd && e !== best) tie = true;
    });
  });
  if (!best || tie || bd > lim) return null;
  return best.n;
}

function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

/*/MATCH*/
export { norm, squash, dl, prepare, buildUniverse, match, suggest, tolerance };
