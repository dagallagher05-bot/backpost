// Daily reset: the day is the UK/Irish date, it changes at local midnight in both
// GMT and BST, and a game started before midnight can be finished until 03:00.
import { londonParts, dayIsOpen, questionsFor } from "../src/worker.js";
import { SCHEDULE } from "../src/questions.gen.js";
let pass = 0; const fails = [];
const ok = (c, m) => (c ? pass++ : fails.push(m));
const at = (iso) => new Date(iso);
ok(londonParts(at("2026-12-14T23:59:59Z")).day === "2026-12-14", "GMT: 23:59:59 is still the 14th");
ok(londonParts(at("2026-12-15T00:00:00Z")).day === "2026-12-15", "GMT: midnight is the 15th");
ok(londonParts(at("2026-06-30T22:59:59Z")).day === "2026-06-30", "BST: 23:59:59 local is still the 30th");
ok(londonParts(at("2026-06-30T23:00:00Z")).day === "2026-07-01", "BST: 23:00 UTC is midnight local, the 1st");
ok(londonParts(at("2027-03-28T00:59:00Z")).day === "2027-03-28" && londonParts(at("2027-03-28T01:00:00Z")).secs === 2 * 3600, "clocks go forward");
ok(londonParts(at("2026-10-25T00:30:00Z")).day === "2026-10-25", "clocks go back");
ok(dayIsOpen("2026-12-14", at("2026-12-15T02:59:00Z")), "yesterday still open at 02:59");
ok(!dayIsOpen("2026-12-14", at("2026-12-15T03:00:00Z")), "yesterday closed at 03:00");
ok(!dayIsOpen("2026-12-13", at("2026-12-15T01:00:00Z")), "two days ago closed");
ok(!dayIsOpen("2026-12-16", at("2026-12-15T12:00:00Z")), "tomorrow not open early");
// every scheduled day gives 7 questions; unscheduled days still give 7, the same each time
for (const d of Object.keys(SCHEDULE)) ok(questionsFor(d).length === 7, d + " has 7 questions");
const f1 = questionsFor("2030-01-01").map((q) => q.id).join(), f2 = questionsFor("2030-01-01").map((q) => q.id).join();
ok(f1.split(",").length === 7 && f1 === f2, "fallback day is complete and stable");
ok(questionsFor("2030-01-02").map((q) => q.id).join() !== f1, "fallback days differ");
console.log(`Day tests: ${pass} passed, ${fails.length} failed`); fails.forEach((f) => console.log("  FAIL " + f));
process.exit(fails.length ? 1 : 0);
