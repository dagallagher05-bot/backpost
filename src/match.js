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
  ["tottenham hotspur", "tottenham", "thfc"],
  ["wolverhampton wanderers", "wolverhampton"],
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
      e.words = parts.length > 1 ? parts.filter(function (w) { return w.length >= 6 && !GENERIC[w]; }) : [];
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
  // Part-of-a-name matching only makes sense for names of people, teams and
  // places, not for questions asking for a sport, term or position.
  var loose = !TERMS.test(q.q || "");
  q._p = { entries: entries, byKey: byKey, near: near, loose: loose };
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
// Returns { e: entry }    when the guess is accepted,
//         { amb: true }   when it fits two to four answers ("Keane"),
//         { vague: true } when it fits more than four ("United" for Premier League clubs),
//         null            when it is wrong.
function match(q, raw, universe) {
  var P = prepare(q), n = norm(raw);
  if (!n) return null;
  var sq = squash(n);
  if (P.near.indexOf(sq) > -1) return null;

  // 1. exact name or alias (with or without spaces)
  var hits = uniq((P.byKey[n] || []).concat(P.byKey[sq] || []));
  if (hits.length === 1) return { e: hits[0] };
  if (hits.length > 1) return amb(hits);

  // 2. part of a longer name: the end ("Shearer", "Van Persie", "76ers"), or
  //    any whole word or words of it ("United", "Aston", "Saint Germain").
  //    One answer = accepted, two to four = "which one?", more = too vague.
  if (P.loose && n.length >= 3 && gwOk(n)) {
    var tail = P.entries.filter(function (e) {
      return e.keys.some(function (k) { return k.length > n.length && k.slice(-n.length - 1) === " " + n; });
    });
    if (tail.length === 1) return { e: tail[0] };
    if (tail.length > 1) return tail.length > 4 ? { vague: true } : amb(tail);
  }
  var gw = n.split(" ");
  if (P.loose && sq.length >= 4 && gwOk(n)) {
    var part = P.entries.filter(function (e) {
      return e.keys.some(function (k) { return k.indexOf(" ") > -1 && k !== n && hasWords(k.split(" "), gw); });
    });
    if (part.length === 1) return { e: part[0] };
    if (part.length > 1) return part.length > 4 ? { vague: true } : amb(part);
  }

  // 3. small typos, never on numbers or short words
  if (/[0-9]/.test(sq)) return null;
  var tol = tolerance(sq.length);
  if (!tol) return null;
  if (universe && universe[sq]) return null;          // a real, different answer
  // Whole names first ("Tenis" is Tennis, not Table Tennis), then single words.
  var best = null, bd = 99, tie = false;
  function consider(e, k) {
    if (k[0] !== sq[0]) return;                          // first letter must agree
    var d = dl(k, sq);
    if (d < bd) { bd = d; best = e; tie = false; }
    else if (d === bd && e !== best) tie = true;
  }
  P.entries.forEach(function (e) {
    e.keys.forEach(function (k) {
      if (k.indexOf(" ") > -1 || k.length < 5) return;  // compare squashed forms only
      consider(e, k);
    });
  });
  if (!best || bd > tol || tie) {
    best = null; bd = 99; tie = false;
    P.entries.forEach(function (e) {
      if (e.last && e.last.length >= 5) consider(e, e.last);  // surname typo ("Mesi")
      if (P.loose) e.words.forEach(function (w) { if (w !== e.last) consider(e, w); });  // "Untied", "Hotspurs"
    });
  }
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

// Words too general to pick out one answer on their own.
var GENERIC = Object.create(null);
("the and of a an de da do dos das del della di du des la le les el los las van von der den ter saint san santa " +
 "cup trophy stadium park arena field ground grounds open race stakes world grand national international " +
 "championship championships games game club team sport sports board council committee federation union association " +
 "football soccer rugby hockey snooker golf tennis cricket basketball baseball racing boxing centre center challenge plate").split(" ").forEach(function (w) { GENERIC[w] = 1; });
function gwOk(n) { return n.split(" ").some(function (w) { return !GENERIC[w]; }); }
var TERMS = /\b(an? (ball |water |racket |combat |\w+ )?sport|sport (or|at|with|played|where|that|added)|sports (film|video|documentary)|terms?|positions?|events?|disciplines?|piece of|type of|way a|something|colour|number on|strokes?|weight class|equipment|kit|apparatus|jersey|classification|film|documentary|video game|game series|promotion|governing body|series or championship|feature|score on a hole|nickname)\b/i;
// Does the list of words w contain the words g, next to each other and in order?
function hasWords(w, g) {
  for (var i = 0; i + g.length <= w.length; i++) {
    var ok = true;
    for (var j = 0; j < g.length; j++) if (w[i + j] !== g[j]) { ok = false; break; }
    if (ok) return true;
  }
  return false;
}

function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

/*/MATCH*/
export { norm, squash, dl, prepare, buildUniverse, match, suggest, tolerance };
