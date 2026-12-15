# BACK POST launch-prep progress log

Branch: `launch-prep` (local only, not pushed). Started 14 Dec 2026, 23:10.

## P1 Core game
- Baseline end-to-end run against `wrangler dev` (local D1): 7 questions, typo -> "Did you mean", ambiguous -> "Which one?", skip shows an example, client and server score agree, no console errors. PASS.

## P2 The Gaffer branding
- BLOCKED: no Gaffer artwork or lettering files were supplied (uploads folder only holds the earlier spec text). Nothing invented. When the files arrive: home screen and results only, never on the question screen.

## P3 Results, sharing, answer recognition
- Share picture showed the rarest answer by name (a spoiler for friends who have not played). Now shows the tier and points instead ("RAREST: BACK POST · 150 PTS"). Share text was already spoiler-free.
- New equivalent-names table in `src/match.js` (USA/US/America, Holland/Netherlands, Man U/Man Utd, Spurs, PSG, Team GB ...). An equivalent never overrides a name another answer owns (e.g. "Ireland" vs "Northern Ireland"). 15 new regression tests.
- The page's copy of the matcher is now injected from `src/match.js` between `/*MATCH*/` markers so the two cannot drift.
- First game no longer says "NEW PERSONAL BEST" (there was nothing to beat).

## P4 Your Sporting Scout
- Added accuracy, average rarity of right answers, points per question, best game and a "form" line (last 7 games vs earlier). Each sport row now shows percent right and points per question. Still device-only.

## P5 Private leagues
- Server `src/leagues.js`, tables in `schema.sql` (leagues, league_members, league_scores).
- Create / join by 8-character invite code (link `?join=CODE`), nickname per league, Today and Last 7 days tables, share invite, "use on another device" link (`#lt=` token in the URL fragment, never sent to the server in logs), leave league (deletes your scores; empty leagues are deleted).
- Access control: board/leave need a member token; only its SHA-256 is stored. Scores are worked out by the server in /api/finish from recorded answers and only for complete games; first score per day counts, so replays on a cleared browser change nothing. Nicknames checked (letters/digits, 2-16 chars, small rude-word filter). Max 50 members.
- Privacy page updated (what leagues store, who sees what, retention).
- Daily cron now applies the retention periods from the privacy page (answers/plays 24 months, reports 12 months, idle leagues 12 months).
- Tests: `tests/api.test.mjs` (62 checks incl. forged scores, wrong secrets, foreign origin, oversized bodies, closed days, injection-shaped input) and `tests/e2e/leagues.mjs` (13 browser checks, two devices). All pass.
- Bug found and fixed during testing: "Create league" fell back to the league list (a `false > -1` check).

## P6 Analytics and real rarity
- `scripts/stats.sql`: read-only queries for players, completion, return rates (from first-game date only), shares, question health, most common wrong guesses, reports, leagues, countries. All checked against the local database.
- `scripts/rarity.mjs` + `tests/rarity.test.mjs`: suggests tiers from real answer shares (finished games only, guesses over 1.5 s, one per player). Needs 200 right answers per question before it suggests anything; answers nobody gave only move with 1,000+. Report only, never changes the bank. Test fixtures are labelled synthetic.

## P7 Question review (first 14 days)
- Full write-up: `docs/QUESTION_REVIEW.md`. Schedule untouched. 1 wrong answer removed, 3 bad/duplicate entries fixed, 1 off-sport entry removed, about 100 missing answers added, 7 items flagged for a decision. Recent results (World Cup 2026, FA Cup, League Cup, Europa League, Champions Cup, relegations) re-checked against news sources today.

## P8-P9 Testing and fixes
- New automated tests (all passing at the end of the session):
  - `tests/days.test.mjs` (56): midnight in GMT and BST, clock changes, 03:00 grace period, every scheduled day has 7 questions, fallback days stable.
  - `tests/api.test.mjs` (62): see P5, plus server-worked-out scores and first-answer-counts.
  - `tests/e2e/game.mjs` (39): 6 screen sizes (iPhone SE, iPhone 13, Pixel 7, iPad, desktop, phone landscape), first-visit welcome, full game score, streak carry-on and reset, reload keeps progress, resume mid-game, share text has no answers, score picture, axe-core accessibility (WCAG A/AA, colour contrast excluded) on home, question, leagues, create form, and performance on a 4x slower CPU.
  - `tests/e2e/leagues.mjs` (13).
- Performance (local server, 4x slower CPU): page loads in about 0.4 s, 145 KB on first visit, home screen animates at 60 fps.
- Fixed:
  - Phone in landscape: the Leagues/Scout buttons and the Skip button were off the bottom of the screen. Short screens now get a compact layout that scrolls.
  - A phone clock a few minutes out could make the page reload itself every 30 seconds around midnight. The page now uses the server's reset time, and so does the countdown.
  - Saved data without stats (old or damaged) crashed the home screen. It now repairs itself.
  - Question progress dots had an aria-label that screen readers ignore. Now "Question 3 of 7".
  - League tables: today's score is re-sent automatically if it did not arrive the first time.
- First-time player review: added a one-time welcome card (three rules, Kick off / Full rules). How to play (in game and on /how-to-play) now covers leagues. Leagues button on the home screen and on the results screen.
- Cross-device: streaks, stats and Scout stay on the device (stated in the game and the privacy page). League membership can move to another device with the "Use on another device" link (tested).

## P10 Production readiness
- Security headers for every page (`public/_headers`): Content-Security-Policy (only this site plus Cloudflare Web Analytics), no framing, nosniff, referrer policy, permissions policy. API responses get nosniff and no-referrer. Checked on the local server; `_headers` itself is not served.
- Long cache for fonts and icons.
- Terms: leagues section (nicknames, removing abuse). Privacy: leagues section and retention. Meta descriptions and canonical links on terms/privacy, noindex on the 404 page.
- README: one-time database step for leagues, how to run each test, analytics and rarity scripts.

## Final run (15 Dec 2026, just after midnight, on the first real scheduled day)
npm test 12,873 + rarity 6 · days 56 · API 62 · leagues browser 13 · game browser 39: all passed. Committed on local branch `launch-prep`; nothing pushed or deployed.

## P2 The Gaffer (assets arrived 15 Dec, 00:11)
- Images: `public/gaffer/head.webp` and `notebook.webp` (256 px, about 22 KB each, cropped and scaled from the supplied files; originals and 1024 px copies kept in `brand/`, not served).
- Home: the Gaffer's head next to the tagline, now his speech bubble. Welcome card: "I'm the Gaffer". Results: the Gaffer with his notebook gives a verdict that depends on your score (never mentions an answer). Scout: "The Gaffer's notes on you".
- Never on the question or answer screens (now an automated check on all 6 screen sizes). Hidden on very short landscape screens to keep the buttons visible.

## Share links with a Gaffer preview (15 Dec, 00:30)
- Share and Challenge now send `https://backpost.io/r/MMDD-TTTTTTT` (date plus the tier of each answer; no answers). The Worker answers that link with a small page whose preview is a large Gaffer image (`public/og-share.png`, 1200x630, dressing-room background), a title like "I scored 400 on BACK POST (15 Dec). Can you beat it?" and the coloured squares, then forwards to the game.
- Opening the link sets the sharer's score as today's challenge, so the results screen says whether you beat them.
- Score is worked out from the tiers, bad links give a 404 and echo nothing back. Tests: 6 more API checks, 2 more browser checks (all passing).

## Decluttering (15 Dec, 00:45)
- "Yesterday's answers" tried and removed at the owner's request (nothing kept).
- Home now: Kick off, then two buttons (Leagues, Stats). "Got a friend's challenge code?" removed (share links set the challenge automatically). How to play stays as the small link at the bottom and in the welcome card.
- Stats and Scout merged into one Stats screen: played/best/streak/7-day average and last 7 days, then the Gaffer's scout report, then the answer sharing switch.
- Tests: game browser 51/51, leagues 13/13.

## Overnight polish (15 Dec, 01:00-01:30)
- Questions:
  - Found 4 near-identical questions within the new month (NBA 30,000 points twice, Europe Ryder Cup captains twice, English Test grounds twice, Wimbledon women twice). Replaced the later copy with new questions: men's Cricket World Cup winners (9 Jan), international sports governing bodies (18 Jan), international cricket grounds outside England (26 Jan), Masters winners more than once (27 Jan). Day mix rules still hold.
  - Three questions asked about "current" 2025-26 league members although they run in January 2027; reworded to "played in ... 2025-26".
  - Backup bank: 16 new evergreen questions (cricket kit, baseball pitches, gymnastics apparatus, punches, cycling events, racing terms, ice hockey terms, snooker nicknames, golf events, skateboarding, surfing, rowing, rugby league positions, ways to score in American football, tennis surfaces, court sports). Now 29 backups.
- Game: the small print each question already had ("Up to 2026", "Men's", "2025-26 season") was never shown to players; it now appears under the question in a small line, so it's clear what counts.
- Welcome card: the extra Close button is now a quiet "Not now" so Kick off is the one obvious choice.
- Tests: answer checks 13,453, days 56, rarity 6, API 68, game browser 51, leagues 13. All passing.

## Revolut-style share (15 Dec, 10:30)
- Share, Challenge and league invites now send a short message plus the link as a separate item, so WhatsApp/iMessage build a compact card with the Gaffer's face as the icon (`public/og-icon.png`, 600x600, yellow background). Share links (/r/...) and the main site use this icon; the large dressing-room image (`og-share.png`) and the old trophy image stay in the repo, unused, in case they're wanted again.
- Message: "I scored 395 on today's BACK POST (15 Dec)", the coloured squares, streak, "Think you can beat me?", link.
- Tests updated: API 68/68, game browser 47/47 (accessibility not run this time), leagues 13/13.

## 15 Dec, 10:40: trophies, home layout, clearer questions, share tweaks
- Summit trophy is now one of five famous trophies, picked at random each visit, with its name above it: the Claret Jug, the Sam Maguire Cup, the Stanley Cup, the Wimbledon Trophy, the FA Cup. All five designs date from before 1929 (out of copyright), which is why the FIFA World Cup trophy is not one of them.
- Home: the summit climber is hidden until Kick off; the title stays at the top, the trophy is visible in the middle, and the Gaffer, date and buttons sit lower down. Checked on all 6 screen sizes.
- 40 questions reworded to name the exact competition (e.g. "the Open Championship (golf's British Open)", "men's FIFA World Cup", "the Masters (golf, at Augusta)", "the US Open tennis singles title", "England's men's football team", "the Grand National at Aintree"). Answers unchanged.
- Share message and link card no longer include the coloured squares. The Gaffer icon background is now pitch green instead of yellow.
- Tests: answers 13,453, API 68, game browser 48, leagues 13. All passing.

## 15 Dec, 11:00: share menu, trophy of the day, trophy cabinet
- Share / Challenge / league invites open the phone's own share sheet (pick any app). Where there isn't one (computers, the Claude preview), a BACK POST share menu appears instead: message preview with the Gaffer's face, WhatsApp, Messages, X, Facebook, Email, Copy link. The "Share" button is now just "Share".
- The share picture now has the Gaffer at the bottom: "Think you can beat that?"
- Trophy is now the trophy of the day (same for everyone, rotating through the five), sitting lower so it no longer crowds the title (checked on iPhone 13 and SE).
- Reach the summit (500+) to win the day's trophy: results say "You won the Claret Jug!", and Stats has a trophy cabinet showing all five (greyed until won, with "x2" etc.).
- Tests: game browser 51/51 (new: share menu links, cabinet), leagues 13/13 earlier in this session, answer checks 13,453.
- 11:05: seven trophies, one per day, same for everyone, cycling weekly from launch day: Claret Jug, Sam Maguire Cup, Stanley Cup, Wimbledon Trophy, FA Cup, Liam MacCarthy Cup, the Ashes. Cabinet shows all seven. Tests: game 51, leagues 13, API 68.
- 11:10: trophy placement now worked out from the actual gap on each screen (phones, tablets, laptops, desktops); trophy name moved to a small line under the title so it can never run into it. Game browser tests 51/51.
- 11:15: trophies renamed to BACK POST's own names (The Jug, The Chalice, The Barrel, The Gilded Cup, The Old Pot, The Hurler's Bowl, The Urn) to avoid using other organisations' trade marks; name now shown small on the front of the podium. Game browser tests 51/51.

## 15 Dec, 11:30: launch moved to 16 Dec
- Schedule shifted by one day: 16 Dec 2026 to 28 Jan 2027 (same order). Day numbering and the trophy rotation start on 16 Dec (The Jug).
- Share and Challenge merged into one "Share and challenge a friend" button (the link already sets the challenge).
- How to play (in game and /how-to-play) explains the daily trophy and cabinet, and the sharing text no longer mentions codes or coloured squares.
- Flagged questions: reviewed by the owner, no changes.
- Tests: API 68, game 55 (with accessibility), leagues 13, days 56. All passing.
