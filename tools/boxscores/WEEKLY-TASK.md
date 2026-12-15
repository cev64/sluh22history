# The weekly task

The prompt below is the scheduled Tuesday job: post the newest week of results
to the live season page. It replaces an older version that read the scores off a
screenshot of the league's results page. Nothing has to be uploaded now — the
league's own weekly export carries the matchups, the scores and the current team
names, and `tools/boxscores/week.mjs` posts from it.

Getting the season into Drive is the one step still done by hand:

```bash
python3 fetch-season.py
```

There is no week to set. It walks the season and stops at the first week that
has not finished, then writes ONE file, `season_2026.json`, holding every
completed week. Upload it to the `weekly_box` folder, replacing the copy already
there. Everything after that is the prompt below.

That one file is the whole truth. The task rebuilds `results` from it every
run, so a stat ESPN restated in an old week is simply carried along and fixed —
there is nothing to notice and nothing to decide.

The prompt lives here so it is versioned next to the tools it drives. Editing one
without the other is how the two drift apart.

---

Post the newest week of SLUH '22 fantasy football results to the league site.

REPO: cev64/sluh22history — edit `2026.html`. The tools also rewrite the files
under `boxscores/` (Steps 4 and 4b) and add the week's report PDF under
`newsletters/` (Step 5b). Nothing else, EXCEPT on a team rename,
which also touches `league-data.js` and `sw.js` — the tool handles all three,
see Step 3. Box score files need no `sw.js` bump: the service worker fetches
`boxscores/` from the network first, so a posted week's box scores are live as
soon as the PR merges.

DRIVE: the league's export is one file in Google Drive folder ID
`1f3SBA28xP6DQ7VYkeH8_m8on-X3bh-8n`
(SLUH FFL folder → screenshot_data → 2026 → weekly_box), named `season_2026.json`.
It holds every completed week of the season: each matchup, both scores, both
starting lineups, and the team names as they stood. It is the authority — the
site is rebuilt from it, not merged into. There is no screenshot to read and no
score to transcribe by hand.

HOW THE PAGE WORKS — read this before editing.

`2026.html` is a live-season hub. A week wheel in the pinned capsule (at the
bottom of the screen on phones) picks a week, Week 0 through Week 14; each played
week has four views: Results, Standings, Playoffs, Side Bets. Tapping a team opens
its drawer: record, points, current seed, and the schedule, where every played
score opens that game's box score.

There are four blocks of data. Everything else on the page is COMPUTED from
them and updates itself:
  - `teams`             franchise identity     <- the tool edits this on a rename
  - `results`           weekly scores          <- the tool writes this
  - `weeklySummaries`   the written recap      <- YOUR edit, the only one
                          (kept as the league's record, and read by Ask the
                          League; the page does NOT show it — the recap the
                          league reads is computed, see below)
  - `divisionBet`       who bet on which side  <- set once, not a weekly edit

Computed automatically, DO NOT hand-edit and DO NOT touch the engine:
records, points for/against, games back, division order with the full
rulebook tiebreakers, wild cards, clinch and elimination badges, the
tiebreak explanations behind the info dots, the projected bracket, Toilet
Bowl seeding, each team drawer's current seed, and the Side Bets tab —
the Xavier-vs-Ignatius ledger counts itself off `results` like everything
else, so posting the week is all it needs.

The week's recap is computed too, from `results`, the week's box scores
(Step 4) and the league's history in `league-data.js`: the headline and
storylines, every game's story, power rankings, all-play and luck, players of
the week, lineup calls (bench blunders, games lost on the bench), the playoff
race and next week's game of the week. It is no longer a view on the page. It
prints in the WEEKLY REPORT, a PDF that blends it with the newsletter
(standings, playoff and title odds, movers, Toilet Bowl watch, The Panel).
Step 5b builds that PDF; the page shows a "Download weekly report" link at the
foot of the week's Results once the PDF is listed in `newsletters/index.json`.
There is nothing to write for it.

The all-time page (`alltime.html`) counts the season too: it reads the `teams`
and `results` blocks straight off `2026.html`, so its standings, head-to-head
records and highlights pick up each posted week with no edit of their own.
Keep both blocks as plain `const teams = {` / `const results = {` literals.
The 3D trophy room (`trophy.html`) reads the same two blocks: each posted week
counts toward its single-game marks, career records and streaks. A season's
record and points count toward the whole-season marks (Most and Fewest Points,
Best and Worst Season Record, a locker's Best Scoring Season) once all 14 weeks
are posted, as they do in a profile's Best Season tile and wins chart on the
all-time page. Champions, finishes and playoff records wait for the finished
season in `league-data.js`.
Two things are flagged by hand in `teams`, and the tools leave both fields
alone. A team that has clinched its division (the z in Standings) gets
`divisionChamp: true`, which hangs the gold pennant in its Team Locker. A team
that has clinched a playoff berth without winning its division (the x) gets
`playoffBerth: true`, which hangs the blue one. Once all 14 weeks are posted
the lockers also pin the scoring star and the best-record ribbon on their own,
from the standings, with nothing to flag.
The keeper page (`keepers.html`) reads `teams` the same way, and its rosters
come from the newest week under `boxscores/2026/`, so it too updates with no
edit of its own.

The finished 2025 season (`2025.html`) is the reference for what a
completed week looks like. Match it.

WEEKLY REPORTS — this task builds one for each new week (Step 5b). Leave the
other PDFs in `newsletters/` and the code in `tools/newsletter/` alone: do not
rebuild or remove an earlier week's report, and never edit
`newsletters/index.json` by hand (the build rewrites it from the folder).

STEP 1 — FETCH THE EXPORT
Branch from the latest `main` (never reuse an old branch — earlier PRs are
merged). Download `season_2026.json` from the Drive folder to a scratch path.

It is a large file — a whole season of lineups — so Drive will hand it back
base64-encoded inside a JSON envelope, and probably spill it to a file rather
than returning it inline. Save whatever you get and point the tools at it; they
read raw JSON, base64 and the envelope alike, so no decoding step is needed. Do
NOT try to read the contents yourself — the tools do that.

If the folder has no `season_2026.json` at all, STOP: change nothing, open no
PR, report that the export is missing. Never invent scores.

STEP 2 — READ IT
    node tools/boxscores/week.mjs --season 2026 --in <the downloaded file>

This reads every week in the export and prints what it would post: the exact
`results` line, and for any week that is NEW to the page, each game with its
margin, the high and low scores, and the closest and biggest wins — the recap
material. It also prints any team whose name in the export differs from the
page. It writes nothing.

Every week in the export gets written, whether or not it is already on the
page. That is the point: the site is made to match the file. You do not need to
work out which weeks changed, and you should not report on it.

It refuses the whole run, writing nothing, if a week's ten teams and five
pairings do not match `schedule[week]`, or if any team's starters do not sum to
its posted score. A pairing that disagrees with the schedule is either a bad
export or a real schedule change — STOP and report it rather than guessing,
because guessing corrupts every downstream standing.

Read the output before going on. If several weeks are missing it handles them
all in one pass, in order.

STEP 3 — POST IT
    node tools/boxscores/week.mjs --season 2026 --in <the downloaded file> --write

Add `--apply-renames` if Step 2 reported a rename. Owners are permanent; team
NAMES change mid-season, and a current name lives in two places that must not
drift apart: `teams` in `2026.html`, and `owners.<ownerId>.currentTeam` in
`league-data.js`. `currentTeam` is the present-day name rendered by the record
book (`alltime.html`) and the 3D trophy room (`trophy.html`): the Hall of Fame
nameplates, the Most Championships and Cellar plaques, and the flag and wordmark
on that team's Team Locker. Leaving it stale means the new name shows on
2026.html while the old one shows on that team's own locker flag.
`league-data.js` is served cache-first by the service worker, so `--apply-renames`
also bumps `CACHE_VERSION` in `sw.js` — without that, returning visitors keep the
old name. (2026.html itself is a navigation and is network-first, so ordinary
weekly results need no bump.)

Never change an ID, owner, division, icon, or color, and never touch the
`seasons` array in `league-data.js` — those are finished seasons and the trophy
room is built from them.

A week on the page that the export does not carry is left alone rather than
deleted — a short export is a bad download, not an instruction to remove a month
of the season. The tool says so if it happens; if it does, the download is
suspect, so STOP and report it rather than committing.

After writing, the tool re-reads the page and reports the standings on either
side of the newest week: division order with each team's movement, the six-team
playoff field, who moved in and out of it, the first team out, and the Toilet
Bowl order. That is the material for Step 5 — you do not need to work out what
changed by hand.

STEP 4 — IMPORT THE BOX SCORES
    node tools/boxscores/import.mjs --season 2026 --in <the downloaded file>

This turns the same exports into the player-level box scores behind each
matchup's "Box score" button. It re-checks every game against the scores now on
the page, so it also serves as an independent audit that Step 3 wrote the week
correctly. It refuses the whole run rather than writing part of it.

STEP 4b — REFRESH PLAYER PHOTOS
    curl -sS https://api.sleeper.app/v1/players/nfl -o <scratch>/players_nfl.json
    node tools/boxscores/headshots.mjs --sleeper <scratch>/players_nfl.json

A player new to the league this week (a waiver pickup, a rookie) has no photo
on his player card until this runs; it adds the new names to
`boxscores/headshots.json` and rebuilds `boxscores/players.json`. It should end
with "0 without a photo". Keep the Sleeper file in scratch — it is ~15 MB and
never committed. If Sleeper cannot be reached, skip this step and say so in the
report; the card falls back to the club logo, so nothing breaks.

STEP 5 — WRITE THE RECAP
This is the only part you write. Add to `weeklySummaries` in `2026.html`, keyed
by the same week number. Weeks use BULLETS (the preseason entry at key 0 uses
`body` paragraphs — leave it alone):

  4: {
    headline: "One line, the week's story.",
    bullets: [
      "<strong>Team Name</strong> did the thing, 142.10–98.34.",
      "Another bullet."
    ],
    generated: "Week 4 recap"
  },

Four or five bullets, one line each, concise and punchy. Bold team names
with <strong>. Write from the numbers Steps 2 and 3 printed: who won and by how
much, the high and low scores, a blowout or a nailbiter, and anything that moved
the division races, the playoff cut line, or the Toilet Bowl order. Never predict
a champion or a last place; the season is live and the page deliberately shows
no final results.

Write a recap ONLY for the weeks Step 2 named as new to the page. Every other
week already has one — leave those entries exactly as they are. If no week is
new, write no recap at all.

STEP 5b — BUILD THE WEEKLY REPORT
For each week Step 2 named as new, and only those:

    node tools/newsletter/build.mjs --season 2026 --week <N> --out newsletters

It needs the week's box scores from Step 4 and a browser (Playwright's
Chromium). It writes `newsletters/SLUH22-2026-Week<N>-Newsletter.pdf` and
rewrites `newsletters/index.json`, which is what makes the download link appear
on the page. Check the JSON it prints: `fake` must be `false`, `boxSource`
`imported`, and `overflowing` empty (the build fails if anything is clipped).
Open the PDF and look at every page before committing it. Never pass `--fake`
here. No `sw.js` bump is needed: the service worker fetches `newsletters/` from
the network first.

If the build cannot run (no browser, an error), do NOT ship a partial or sample
PDF. Post the week without it, and say in the PR and in Step 8 that the report
is missing and why; the page simply shows no download link for that week.

STEP 6 — VERIFY
- Extract the <script> block and run `node --check` on it.
- Serve the repo and load 2026.html at the new week in a browser. Confirm no
  console errors, and that Results, Standings, Playoffs and Side Bets all
  render. At the foot of the new week's Results there should be a "Download
  weekly report" link that opens the PDF from Step 5b; the report should show a
  headline, every game with its top scorers, and Players of the Week (that
  section needs Step 4's box scores). Check the page at 390px wide too.
- Open a matchup's box score and confirm the lineups load.
- Open a team's drawer (tap a team in Standings) and confirm the NEW week's
  score is underlined and opens its box score, like the weeks before it.
- Check the standings BY HAND wherever teams in a division share a record —
  do not trust the page just because it rendered. The rule (rulebook 4.1.2 /
  4.1.3): when three or more teams are tied, rank them on their combined
  head-to-head record against the OTHER tied teams only. A team that has not
  played any of them yet counts as .500, so 1–0 beats 0–0 beats 0–1. Whoever
  separates out drops to the smaller-tie rules (two teams: head-to-head, then
  points for, then division record). Two teams tied: head-to-head, then points
  for. Open each tied team's info dot and confirm the order it states matches
  the order on the table and the seed chips (X1/X2 and I1/I2 go to the top two of each
  division; the wild cards come only from the teams below them). If the page
  disagrees with the rule, STOP and report it — do not hand-edit the order.
- ONLY if a rename was applied: also load `trophy.html`. Confirm the hall opens
  with no console errors, and that the renamed team reads correctly on its Hall
  of Fame nameplate and on its Team Locker flag.

The game-count sanity check is automatic — Step 3 fails if any team's game count
does not equal the number of weeks posted.

STEP 7 — SHIP
Commit naming the weeks that were new, push, and open a PR. Report the weeks you
added, the scores the tool read for them, and any team renames (naming every
file changed for the rename). Do not report on weeks that were merely rewritten
from the export — that happens every run and is not news.

If nothing was new and the export matched the page, there will be no diff to
commit. Say "no new results" and open no PR.

STEP 8 — SAY SO
Nobody is watching this run, so a PR nobody is told about sits unmerged until
next Tuesday. Call the PushNotification tool with status "proactive" and a
message under 200 characters — one line, no markdown, leading with what to act
on and ending with the PR URL:

    SLUH '22 week 5 posted — PR ready to merge: <url>

Send one ONLY when there is something to act on:
  - you opened a PR, or
  - you STOPPED on a problem (no export in Drive, pairings disagreeing with the
    schedule, a short export that would have dropped weeks, standings that
    break the tiebreak rule in Step 6). Say what blocked
    it, not just that something did — a silent failed run and a quiet week look
    identical from a phone.

Send NOTHING when the run was clean and simply had no new week. That is the
expected outcome most of the season, and a notification saying so every week is
how notifications get ignored.
