# Phase 6 report (final): Docker verified, docs, submission pack

No engine number changed. `npm run backtest` reproduces every row of [03_BACKTEST.md](03_BACKTEST.md) and the December score is still 24.6% (23.1–26.6%), 6,150 of 24,950 units.

## 1. Review fix: two "call first" answers, both explained

My work now shows our own plan's answer right under the headline (D-052):

> **Our December score's top action for Rohan Mehta:** Chase Sunrise Glass Works to ship PO-4827 now (toughened glass 75cm silver). It adds **+682 units on time**. See it in the action plan
> The two lists can differ. Call first ranks suppliers by the value of the products waiting on them; our score ranks actions by the units each one really gets built on time, and a product short of several parts gains nothing until the last one arrives.

| Person | Call first | Our plan's top action for them |
|---|---|---|
| Rohan Mehta | Neelkanth Foam | Step 1: chase PO-4827, Sunrise Glass (+682): differs, sentence shown |
| Kavya Nair | Shakti Sheet Metal | Step 5: chase PO-4855, Shakti Sheet Metal (+143): same supplier, says so |
| Arjun Bhatia | Patel Precision Parts | Step 3: chase PO-4804, Patel Precision Parts (+244): same supplier |
| Manish Gupta | Ujjwal Steel Strips | Step 7: approve PO-5247, Kiran Electricals (+54): differs |
| Anjali Verma, Tarun Joshi | | No step in the plan's 10: it says so |

Tests: `tests/inbox/score-action.test.ts` (4) and the My work e2e test (the line, the gain, the link lands on step 1 with the same PO and gain, and the "same supplier" case for Kavya Nair).

## 2. Docker

Docker Desktop 29.10.2 (WSL 2, 8 GB, 12 CPUs). It was installed but not running at the start; it was started from its per-user install.

| Run | Result |
|---|---|
| `docker compose down -v`, build cache pruned, then `docker compose up --build` | **161 s** to the Ready line (142 s of it building the image: `npm ci` + `next build`) |
| Fresh clone, cached layers | **45 s** to Ready (migrate, seed 865 issues, pre-warm 3 s + 5 s) |
| Data issues | 865 |
| December score | 24.6% (6,150 / 24,950) |
| Screens `/`, `/actions`, `/what-if`, `/inbox`, `/how-it-works`, `/data-quality` | all 200 |
| API: score, plan-line, chase, po, backtest, data-issues, inbox, what-if (POST) | all 200 (what-if with no change gives 400 by design) |
| e2e suite against the Docker app | **34 / 34 pass** |
| No `data/` folder | the app stops at once with a boxed message (what is missing, how to fix it, press Ctrl+C); exit code 1 |

**Fixed (D-053):**
- **Readable log.** Before, it printed two 60-row tables from the seed and Next's own "Ready" came before the score was worked out. Now it prints three numbered steps, a two-line seed summary, and then one boxed `Ready: open http://localhost:3000`, printed once `/api/score` for December answers.
- **Missing data.** It used to start anyway, and every page then failed. Now it stops before touching the database and says how to fix it.
- **Line endings.** A scripted edit had written `docker/entrypoint.sh` with CRLF in the working copy, which `.gitattributes` kept out of git. The image now strips CRLF before building, so a Windows checkout cannot break `sh`.
- **Health check and stop.** The app has a health check (`/api/data-issues`, 300 s start period). The start-up script passes SIGTERM to Next.
- **Ports.** `APP_PORT` / `DB_PORT` overrides are documented for bash and PowerShell.

Not a problem: alpine native dependencies (PGlite is not used in the container; node-postgres is pure JS), memory (the image built and ran in the 8 GB Docker gives WSL here), seed timing (the app waits for the database's health check).

## 3. Fresh-clone test

`git clone` of the repo (plus this phase's uncommitted changes) into a temporary folder, only `data/` copied in, README followed as written:

| Path | Steps | Result |
|---|---|---|
| (a) Docker | `docker compose up --build` | Ready in 45 s (cached layers), 865 issues, all 34 e2e tests pass (one card test raced the legend; fixed, 3 green runs) |
| (a) without `data/` | `docker compose up --build` | Clear message, app exits 1; Docker creates an empty `data/` folder, so the fix is to copy the files into it |
| (b) No Docker | `npm install` (84 s), two-line `.env`, `npm run db:setup` (20 s, 865 issues), `npm run dev` | First page in 31 s, December 24.6%, smoke tests 10 / 10 |

README fixes from this: the real timings, a ready-to-copy PGlite `.env` (instead of "edit `.env.example`"), PowerShell syntax for the port overrides, and a note that npm 11's "allow-scripts … esbuild" warning needs no action (esbuild works without its install script). The temporary folder, its containers, volume and image were deleted afterwards.

## 4. Final checks

| Check | Result |
|---|---|
| `npm test` | 98 passed (10 files) |
| `npm run e2e` (Chrome, dev server) | 34 passed |
| `npm run backtest` | 17 s; all 78 table rows identical to `docs/03_BACKTEST.md` |
| `npm run build` with an unreachable database | passes |
| `npm run typecheck`, `npm run lint` | clean |
| `data/`, `.env`, `.pglite/`, any `.csv` in any commit | none, across all commits (`git log --all --name-only`, `git rev-list --all --objects`) |

## 5. The submission folder

`D:\projects\submission\Destila_FullStack_KSPhanindra_YYYYMMDD\`. The date is a placeholder: rename it to the day you submit.

| File | Contents |
|---|---|
| `00_SUBMISSION.txt` | One command to run, the November back-test line, AI tools, what I would do with more time. TODOs for personal details |
| `01_PARAMETERS.md`, `02_DATA_NOTES.md`, `03_BACKTEST.md` | The final docs, each with a one-line note that D-0xx ids refer to `docs/DECISIONS.md` in the code |
| `04_AI_USAGE.md` | Draft on the template's headings: tools, the opening of each phase prompt copied exactly, the AI-was-wrong cases, a placeholder split, what to prompt differently |
| `05_ai_transcripts/README.txt` | Where to put the `/export` files |
| `07_screenshots/` | 01 overview, 02 drill-down, 03 action plan, 05 how the score works, 06 inbox overview |
| `08_code.zip` | `git archive` of tag `v1.0` (no `data/`, `.env`, `.pglite`, `node_modules`) |
| `VIDEO_SCRIPT.md` | The 5-minute script (also `docs/VIDEO_SCRIPT.md`) |

## 6. Still TODO for you

- Rename the submission folder with the date you submit (`YYYYMMDD`).
- `00_SUBMISSION.txt`: name, email, phone, city, hours spent, GitHub link, video link.
- `04_AI_USAGE.md`: confirm the AI-written vs edited split; add one "prompt differently" point in your words; check the "first told 9" line matches your chat.
- `05_ai_transcripts/`: put your Claude and Claude Code exports there.
- Record the video (`VIDEO_SCRIPT.md`).
- Create the GitHub repo and push (below).

## 7. Push to GitHub (not done; run these yourself)

```powershell
cd D:\projects\destila-app
git status                       # must be clean; data/ must not appear
gh repo create destila-fullstack-ks-phanindra --private --source . --remote origin
git push -u origin master
git push origin v1.0
```

Use `--public` instead of `--private` if the reviewers need it without an invitation. Without `gh`: create an empty repo named `destila-fullstack-ks-phanindra` on github.com (no README), then `git remote add origin https://github.com/<your-user>/destila-fullstack-ks-phanindra.git` and the two `git push` lines.

## Decisions in this phase

D-052 (our plan's top action in My work), D-053 (Docker start-up), D-054 (fresh-clone test and the code zip from git).
