// Answer-matching tests. Run by scripts/build.mjs before every deploy.
// CASES: [question id, what the player types, expected answer | null (rejected) | "AMB" (asks to be more specific)]
import { match, suggest, norm } from "../src/match.js";

export const CASES = [
  // Equivalent names (src/match.js EQUIV), accents, punctuation and spacing
  ["98bfb153", "Man U", "Manchester United"], ["98bfb153", "Atleti", null], ["98bfb153", "Bayern München", "Bayern Munich"],
  ["98bfb153", "AC milan", "AC Milan"], ["98bfb153", "Paris-Saint-Germain", "Paris Saint-Germain"],
  ["6e743581", "Man U", "Manchester United"], ["6e743581", "manchester utd", "Manchester United"], ["6e743581", "MUFC", "Manchester United"],
  ["c0883b89", "Team GB", "Great Britain"], ["c0883b89", "united states of america", "United States"],
  ["bffd563d", "Holland", "Netherlands"], ["bffd563d", "Côte d'Ivoire", "Ivory Coast"], ["bffd563d", "Czechia", "Czech Republic"],
  ["12e0a3bc", "GDR", "East Germany"], ["12e0a3bc", "Team USA", "United States"],
  // Champions League winners
  ["98bfb153", "man utd", "Manchester United"], ["98bfb153", "Man United", "Manchester United"], ["98bfb153", "Barca", "Barcelona"],
  ["98bfb153", "bayern munchen", "Bayern Munich"], ["98bfb153", "Inter", "Inter Milan"], ["98bfb153", "Arsenal", null],
  ["98bfb153", "Tottenham", null], ["98bfb153", "Liverpol", "Liverpool"], ["98bfb153", "PSG", "Paris Saint-Germain"],
  ["98bfb153", "Paris St Germain", "Paris Saint-Germain"], ["98bfb153", "Steaua Bucuresti", "Steaua Bucharest"],
  // World Cup semi-finalists
  ["719dc8ba", "Australia", null], ["719dc8ba", "Austria", "Austria"], ["719dc8ba", "Turkiye", "Turkey"],
  ["719dc8ba", "Soviet Union", "Russia"], ["719dc8ba", "Scotland", null], ["719dc8ba", "Germeny", "Germany"],
  // World Cup finals teams
  ["bffd563d", "Zaire", "DR Congo"], ["bffd563d", "Dutch East Indies", "Indonesia"], ["bffd563d", "Iraq", "Iraq"],
  ["bffd563d", "Iran", "Iran"], ["bffd563d", "Slovenia", "Slovenia"], ["bffd563d", "Slovakia", "Slovakia"],
  ["bffd563d", "Niger", null], ["bffd563d", "Nigeria", "Nigeria"], ["bffd563d", "Luxembourg", null],
  // World Cup final scorers
  ["bb0c7b2c", "Hurst", "Geoff Hurst"], ["bb0c7b2c", "messi", "Lionel Messi"], ["bb0c7b2c", "Mbape", "Kylian Mbappe"],
  ["bb0c7b2c", "Di Maria", "Angel Di Maria"], ["bb0c7b2c", "Cristiano Ronaldo", null], ["bb0c7b2c", "Harry Kane", null],
  // Premier League Golden Boot
  ["f072565b", "Ryan Giggs", null], ["f072565b", "Shearer", "Alan Shearer"], ["f072565b", "van persie", "Robin van Persie"],
  ["f072565b", "Salah", "Mohamed Salah"], ["f072565b", "Mo Salah", "Mohamed Salah"],
  // F1 champions
  ["e076d8e5", "Hamilton", "Lewis Hamilton"], ["e076d8e5", "Hill", "AMB"], ["e076d8e5", "Rosberg", "AMB"],
  ["e076d8e5", "Damon Hill", "Damon Hill"], ["e076d8e5", "Schumacher", "Michael Schumacher"], ["e076d8e5", "Coulthard", null],
  // Gaelic football
  ["8303015a", "Kerry", "Kerry"], ["8303015a", "Mayo", "Mayo"], ["8303015a", "Antrim", null], ["8303015a", "Fermanagh", null],
  // Boxing weights: spaces and hyphens
  ["d319e5a6", "heavy weight", "Heavyweight"], ["d319e5a6", "Light-heavyweight", "Light Heavyweight"], ["d319e5a6", "middle weight", "Middleweight"],
  // US teams by nickname
  ["30d90d43", "Patriots", "New England Patriots"], ["30d90d43", "Jets", "New York Jets"], ["30d90d43", "Lions", null],
  ["ff3016d4", "Lakers", "Los Angeles Lakers"], ["ff3016d4", "76ers", "Philadelphia 76ers"], ["ff3016d4", "Knicks", "New York Knicks"],
  // Tennis
  ["0c770f67", "Djokovich", "Novak Djokovic"], ["0c770f67", "Federer", "Roger Federer"], ["0c770f67", "Henman", null],
  // Numbers are never fuzzy
  ["be03e35e", "100m", "100m"], ["be03e35e", "1000m", null],
  // Nonsense
  ["98bfb153", "", null], ["98bfb153", "asdfgh", null], ["98bfb153", "the", null],
];

// [question id, guess, expected suggestion | null]
export const SUGGEST = [
  ["bb0c7b2c", "Mbapy", "Kylian Mbappe"], ["0c770f67", "Federr", "Roger Federer"], ["0c770f67", "Fdrer", "Roger Federer"], ["0c770f67", "Henmen", null],
  ["0c770f67", "Djokvc", "Novak Djokovic"], ["719dc8ba", "Australia", null], ["8303015a", "Kery", "Kerry"],
  ["98bfb153", "Arsenal", null], ["98bfb153", "Ajx", null], ["e076d8e5", "Hamiltn", "Lewis Hamilton"], ["e076d8e5", "Hamltn", "Lewis Hamilton"],
];

export function runTests(bank, universe) {
  const byId = Object.fromEntries(bank.map((q) => [q.id, q]));
  const failures = [], notes = []; let passed = 0;
  for (const [id, guess, want] of CASES) {
    const q = byId[id]; if (!q) { notes.push(`Test question ${id} is no longer in the bank`); continue; }
    const r = match(q, guess, universe), got = r ? (r.amb ? "AMB" : r.e.n) : null;
    if (got === want) passed++; else failures.push(`${id} "${guess}" gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  }
  for (const [id, guess, want] of SUGGEST) {
    const q = byId[id]; if (!q) continue;
    const r = match(q, guess, universe);
    const got = r && r.e ? "ACCEPTED:" + r.e.n : suggest(q, guess, universe);
    if (got === want || (want && got === "ACCEPTED:" + want)) passed++; else failures.push(`suggest ${id} "${guess}" gave ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  }
  // every name and alias must find its own answer
  for (const q of bank) for (const t of Object.keys(q.a)) for (const raw of q.a[t].split(";")) {
    const names = raw.split("|").map((x) => x.trim()).filter(Boolean);
    for (const nm of names) {
      const r = match(q, nm, universe);
      if (r && r.e && r.e.n === names[0]) { passed++; continue; }
      const msg = `${q.id}: "${nm}" ${r ? (r.amb ? "fits more than one answer" : `matches "${r.e.n}"`) : "is not recognised"} (should be "${names[0]}")`;
      if (nm === names[0]) failures.push(msg); else notes.push("alias " + msg);
    }
  }
  return { passed, failures, notes };
}
