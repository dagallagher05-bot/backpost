# BACK POST: putting it live on backpost.io

This folder is the whole game, ready for Cloudflare:

| File | What it is |
|---|---|
| `public/index.html` | The game |
| `public/privacy.html` | Privacy page (fill in the [brackets] before launch) |
| `public/fonts/` | The two pixel fonts, hosted by you (no Google Fonts calls) |
| `src/worker.js` | The small server that logs answers, scores and reports |
| `schema.sql` | The database tables |
| `wrangler.jsonc` | Cloudflare settings |

Total time: about 30–45 minutes. You need a GitHub account and a Cloudflare account.
Cloudflare's menus move around occasionally; if a name below doesn't match exactly, look for the closest one.

---

## 1. Put the code on GitHub (5 min)

1. Go to github.com → **New repository** → name it `backpost` → Private is fine → **Create repository**.
2. On the new repo page click **uploading an existing file**.
3. Unzip `backpost.zip` on your computer, open the `backpost` folder, select **everything inside it** and drag it into the GitHub page.
   - Keep the folder structure (`public`, `src` and the files at the top level).
4. Click **Commit changes**.

## 2. Create the database (5 min)

1. In the Cloudflare dashboard open **Storage & databases → D1 SQL database → Create database**.
2. Name it exactly `backpost-db` → **Create**.
3. Open the database → **Console** tab.
4. Open `schema.sql`, copy all of it, paste it into the console and run it. You should see three tables: `answers`, `plays`, `reports`.
5. Copy the **Database ID** shown on the database's overview page (a long code like `a1b2c3d4-…`).

## 3. Tell the code which database to use (2 min)

1. In GitHub open `wrangler.jsonc` → click the pencil (edit).
2. Replace `PASTE-YOUR-DATABASE-ID-HERE` with your Database ID (keep the quote marks).
3. **Commit changes**.

## 4. Deploy the Worker (5 min)

1. In Cloudflare go to **Workers & Pages → Create → Import a repository**.
2. Connect GitHub when asked and choose the `backpost` repo.
3. Settings:
   - Project name: `backpost`
   - Build command: leave empty
   - Deploy command: `npx wrangler deploy`
4. **Deploy**. When it finishes you get a test address like `backpost.yourname.workers.dev`.
5. Check it works: open `https://backpost.yourname.workers.dev/api/health`. You should see `{"ok":true,"answers":0}`.
   - If you see `"database not ready"`, step 2 or 3 was missed.

From now on, every change you commit on GitHub deploys automatically.

## 5. Switch to the $5 plan (2 min)

**Workers & Pages → Plans** (or **Billing**) → choose **Workers Paid**.
This stops the game breaking on a busy day; the free plan cuts requests off once it hits its daily limit.

## 6. Connect backpost.io (5 min to set up, up to 24 h to take effect)

**If you bought backpost.io through Cloudflare:**
1. Open your `backpost` Worker → **Settings → Domains & Routes → Add → Custom domain**.
2. Enter `backpost.io` → add. Repeat for `www.backpost.io`.

**If you bought it somewhere else (Namecheap, GoDaddy and so on):**
1. In Cloudflare click **Add a domain**, enter `backpost.io`, choose the **Free** plan for the domain.
2. Cloudflare shows two nameservers (like `ada.ns.cloudflare.com`). Copy them.
3. At the company you bought from, find **Nameservers** for backpost.io, choose **Custom**, paste the two Cloudflare ones and save.
4. Wait until Cloudflare emails you that the domain is active (usually under an hour, sometimes up to 24 h).
5. Then do the two steps in the box above.

## 7. Check everything (2 min)

1. Open `https://backpost.io` and play a day.
2. In the D1 console run:
   ```sql
   SELECT COUNT(*) FROM answers;
   ```
   You should see 7 (one per question).

---

## Handy database queries (paste into the D1 console)

Most common answers for each question (this is real rarity):
```sql
SELECT qid, entry, COUNT(*) AS n
FROM answers WHERE entry IS NOT NULL
GROUP BY qid, entry ORDER BY qid, n DESC;
```

Rejected guesses players typed most (find missing answers and spellings):
```sql
SELECT qid, value AS guess, COUNT(*) AS n
FROM answers, json_each(answers.wrong)
GROUP BY qid, guess ORDER BY n DESC LIMIT 50;
```

New reports:
```sql
SELECT day, question, answers, country FROM reports WHERE status = 'new' ORDER BY id DESC;
```

Players and average score per day:
```sql
SELECT day, COUNT(*) AS players, ROUND(AVG(score)) AS avg_score
FROM plays GROUP BY day ORDER BY day DESC;
```

---

## Before you announce it

- [ ] Set challenge #001 to your launch date: in `public/index.html` search for `Date.parse("2026-12-14")` and change the date.
- [ ] Fill in the [brackets] in `public/privacy.html` (date, contact email, retention period). This draft is a starting point, not legal advice.
- [ ] Optional: turn on **Cloudflare Web Analytics** for backpost.io (cookie-free visitor counts).
- [ ] Play it on a few real phones (iPhone and Android) on mobile data.

## What gets collected

Each finished question sends: an anonymous random player ID, the date, the question ID, the accepted answer (or none), points, rejected guesses, time taken and whether it was skipped. Each finished day sends the score. Cloudflare adds the two-letter country code. No names, emails or IP addresses are stored.

The game still works if the server is down: logging fails silently and play continues.
