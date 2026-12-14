// Tests for scripts/rarity.mjs. The counts here are SYNTHETIC test fixtures, not player data.
import { suggestTiers, tierFor, MIN_RIGHT } from "../scripts/rarity.mjs";
let pass = 0; const fails = [];
const ok = (c, m) => (c ? pass++ : fails.push(m));
ok(tierFor(0.5) === 10 && tierFor(0.12) === 25 && tierFor(0.05) === 45 && tierFor(0.02) === 70 && tierFor(0.006) === 100 && tierFor(0.001) === 150, "bands");
const bank = [{ id: "t1", q: "Test", a: { 10: "Common", 45: "Middle", 150: "Never|N" } }];
const small = suggestTiers(bank, [{ qid: "t1", entry: "Common", n: 50 }]);
ok(small.every((r) => r.proposed === r.current && /not enough data/.test(r.note)), "below the minimum nothing moves");
const big = suggestTiers(bank, [{ qid: "t1", entry: "Common", n: 150 }, { qid: "t1", entry: "Middle", n: MIN_RIGHT - 150 }]);
const g = Object.fromEntries(big.map((r) => [r.answer, r]));
ok(g.Common.proposed === 10 && g.Middle.proposed === 10, "shares above 25% score 10");
ok(g.Never.proposed === 150 && /too small/.test(g.Never.note), "unseen answer keeps its estimate in a small sample");
const huge = suggestTiers(bank, [{ qid: "t1", entry: "Common", n: 1990 }, { qid: "t1", entry: "Middle", n: 10 }]);
const h = Object.fromEntries(huge.map((r) => [r.answer, r]));
ok(h.Middle.proposed === 100 && h.Middle.share === 0.005, "0.5% scores 100");
ok(h.Never.proposed === 150, "unseen in a large sample stays at least 100 (here its 150 estimate)");
console.log(`Rarity tests: ${pass} passed, ${fails.length} failed`); fails.forEach((f) => console.log("  FAIL " + f));
process.exit(fails.length ? 1 : 0);
