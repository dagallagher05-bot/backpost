# BACK POST

The daily sports trivia game at [backpost.io](https://backpost.io). Seven questions a day; the rarer your right answer, the higher you climb.

## How it fits together

| Folder / file | What it is |
| --- | --- |
| `public/` | Everything the browser loads: the game (`index.html`), How to play, privacy, terms, icons, fonts, link preview image |
| `src/worker.js` | The server. Sends today's questions, checks every guess, works out scores, records anonymous answer data |
| `src/match.js` | Answer matching: spelling, aliases, surnames, typos, "Did you mean…?" |
| `questions/bank.csv` | Every question and its answers. Edit in Excel, Numbers or Google Sheets |
| `questions/schedule.csv` | Which 7 questions run on which date |
| `scripts/build.mjs` | Checks the spreadsheets and runs the tests before every deploy |
| `tests/match.test.mjs` | Answer-matching tests (right, wrong and ambiguous answers) |
| `schema.sql` | Database tables (Cloudflare D1, `backpost-eu`, Western Europe) |
| `wrangler.jsonc` | Cloudflare settings |

The browser never receives answers. Questions change at midnight UK and Irish time for everyone.

## Cloudflare build settings (one-time)

In Cloudflare: Workers & Pages → backpost → Settings → Build:

- **Build command:** leave empty
- **Deploy command:** `npx wrangler deploy`

`wrangler deploy` runs `scripts/build.mjs` itself. If a spreadsheet has a problem, the deploy stops and the build log lists what to fix. The live site keeps running the previous version.

## Adding a month of questions

1. Open `questions/bank.csv` and add one row per new question.
   - `id`: any 8 letters/numbers not used before.
   - `sport`, `emoji`, `type` (history or general), `difficulty` (1 easy to 5 hard), `local` (yes = Ireland/UK only).
   - `question`, `correct_to` (for example "to 2026").
   - `a10` … `a150`: answers by points. Separate answers with `;` and other spellings with `|`, for example `Manchester United|Man Utd|Man United;Liverpool`.
   - `near`: wrong answers that look like right ones (`Australia` on an Austria question), separated by `;`.
   - `emergency`: `yes` for timeless questions kept back for days with nothing scheduled.
2. Open `questions/schedule.csv` and add one row per date: `date,q1,…,q7` using the ids.
3. Save as CSV and upload both files to GitHub (or ask Claude to). Cloudflare checks and deploys them.

Rules the checker enforces: 7 questions per date, no repeated dates, every id exists, no answer listed twice, every name and alias matches its own answer. It warns about very similar questions, a question reused within a year, more than 2 football or 1 of any other sport in a day, and fewer than 7 days left.

Run the checks yourself: `npm install`, then `npm run build`.

## Database changes for leagues (one-time, before this version goes live)
The leagues need three new tables. They are in `schema.sql` (safe to run again: it only adds what is missing):

    npx wrangler d1 execute backpost-eu --remote --file schema.sql

## Tests
- `npm test`: question spreadsheets, answer matching (about 12,900 checks) and the rarity script. Runs on every deploy.
- `node tests/days.test.mjs`: midnight reset in GMT and BST, the 3-hour grace period, every scheduled day has 7 questions.
- With `npx wrangler dev` running locally (after `npx wrangler d1 execute backpost-eu --local --file schema.sql`):
  - `node tests/api.test.mjs`: server and security checks (forged scores, wrong league secrets, foreign sites, oversized requests, closed days).
  - `node tests/e2e/game.mjs` and `node tests/e2e/leagues.mjs`: browser tests on phone, tablet and desktop sizes (need Playwright; set `AXE=path/to/axe.min.js` for accessibility checks).
- Never point the API or browser tests at the live site: they create test answers and leagues.

## Analytics and real rarity
- `scripts/stats.sql`: ready-made read-only queries (players per day, completion, return rate, shares, question health, common wrong guesses, reports, leagues).
- `scripts/rarity.mjs`: once a question has 200+ right answers, suggests new tiers from what players actually answered. It only writes a report; you move answers in `questions/bank.csv` yourself.

## Useful links

- Health check (days of questions left): `/api/health`
- Reports of rejected answers: Cloudflare → D1 → `backpost-eu` → `reports` table
