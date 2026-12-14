# Review of the first 14 days (15-28 Dec 2026)

98 questions reviewed. The schedule is unchanged (same questions, same days, same order). Changes were made only in `questions/bank.csv`; a backup of the previous file was kept outside the repo.

## Checked against sources today (no change needed)
- 2026 World Cup semi-finalists: Spain, France, England, Argentina. All already accepted. Final: Spain 1-0 Argentina (a.e.t.), Ferran Torres the only scorer, already accepted.
- 2026 FA Cup and 2026 League Cup: both Manchester City (already accepted).
- 2025-26 Europa League: Aston Villa (already accepted).
- 2026 Champions Cup (rugby): Bordeaux Bègles (already accepted).
- 2025-26 Premier League relegations: West Ham, Burnley, Wolves (all already accepted).

## Fixed
- **Wrong answer removed:** Gaelic football "Hand Pass Point" (hand-passed scores are not allowed).
- **Made-up / duplicate entries removed:** boxing "Super Cruiserweight" (not a recognised weight class); "Junior Heavyweight" was listed as its own answer but is another name for cruiserweight, so it is now an alias of Cruiserweight. Athletics "Hop Step and Jump" was a separate answer but is the old name of the triple jump, now an alias.
- **Wrong sport:** "Scrum Cap" removed from footballer's kit.
- **Offensive term no longer shown:** the cricket answer is now displayed as "Left-Arm Wrist Spin" (the old term is still accepted if typed, but is never shown as an example answer).
- **Missing answers added** (people would have typed these and been told they were wrong):
  - Wimbledon men: Fred Perry, Roy Emerson, and the pre-1960 champions (Tilden, Budge, Kramer, Lacoste, Borotra, Cochet, Drobny, the Dohertys and others).
  - Masters: Raymond Floyd.
  - Women's Grand Slam winners: Hana Mandlíková, Tracy Austin, Ann Jones, Maria Bueno, Althea Gibson, Maureen Connolly, Suzanne Lenglen, Helen Wills Moody and other older champions.
  - Heavyweight champions: Frank Bruno, David Haye, Daniel Dubois, Joseph Parker, Jess Willard, John L. Sullivan and 30 other title holders.
  - Stanley Cup: Montreal Shamrocks, Montreal Hockey Club (AAA); "Ottawa Silver Seven" accepted.
  - Snooker world champions: Horace Lindrum.
  - Grand Slam cities: "Forest Hills", "Flushing Meadows", "Roland Garros", "Kooyong" now accepted.
- Every change passes the build (12,873 matching tests).

## Flagged, not changed (please decide or check)
- **F1 drivers with 5+ wins (fe1a6dde, 25 Dec):** Carlos Sainz is not listed. He had 4 wins at the end of 2025; check whether he reached 5 in 2026.
- **10+ Summer Olympic golds (12e0a3bc, 18 Dec):** Indonesia, India and Slovakia are on exactly 10, and Slovenia and Estonia are close to the line. These were checked in an earlier review but not again today.
- **Africa Cup of Nations (6dba119f, 22 Dec):** both Senegal (won the 2025 final on the pitch) and Morocco (awarded the title by CAF) are accepted. That is deliberate. If players report it, the wording could say "including titles awarded off the pitch".
- **Cricket fielding positions (18d71f1b, 24 Dec):** "Bowler" is accepted. That's debatable but harmless.
- **Grand Slam cities (3fe8eeb1, 25 Dec):** there's no 25-point tier (it goes from 10 straight to 45). This is consistent with the estimate, but it makes the question feel steep.
- **Stadiums (243a207d, 24 Dec):** "Estadio Chamartín" (150) was the Bernabéu's earlier name/predecessor. Someone typing it is effectively naming the Bernabéu for 150 points.
- **NBA teams (14e4b9ae, 15 Dec):** "Baltimore Bullets (original)" is the displayed name. It's accurate but looks odd if shown as an example.
