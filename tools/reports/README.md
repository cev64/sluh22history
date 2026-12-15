# Weekly reports

One-page-style PDF reports on the league, rebuilt from whatever week is posted
on the site. Every number comes from the repo itself (`league-data.js`, the
season pages and `boxscores/`), plus public NFL data for the injury report.

```bash
tools/reports/weekly.sh
```

That writes these to `tools/reports/out/` (git-ignored), in about a minute:

| PDF | What it shows |
|---|---|
| `All-Time-Regular-Season-Rankings.pdf` | Best and worst 10 regular seasons since 2021, with the current season's teams placed where they would land today |
| `All-Time-Manager-Rankings.pdf` | The ten managers ranked on their whole careers |
| `League-Luck-Index.pdf` | Luckiest and unluckiest seasons, the current season, career luck, luckiest wins and cruelest losses |
| `Injury-Impact.pdf` | Wins lost to injuries: by manager, year by year, best and worst seasons, costliest injuries, the current season |
| `<year>-Title-Odds.pdf` | Each team's title odds after every week of the season |

| Option | Meaning |
|---|---|
| `--out DIR` | Where to write. Default `tools/reports/out`. |
| `--year YEAR` | The live season. Default `2026`. |
| `--sims N` | Simulated seasons per week for title odds. Default `20000`. |

Run it after a week is posted (`git pull` first). It needs node with
[Playwright](https://playwright.dev) and its Chromium, `python3`, `curl`, and
network access to github.com.

## Season superlatives

A one-off look back at the 2026 regular season: records that fell, season
awards (honor roll and detention), games of the year, luck and lineups,
players, the draft in hindsight, oddities, every manager's record by year,
milestones, and a yearbook superlative for every team. It is not part of
`weekly.sh`; build it once the regular season is posted:

```bash
tools/reports/weekly.sh
```

```bash
node tools/reports/superlatives-build.js tools/reports/out
```

```bash
node tools/reports/print-pdfs.js tools/reports/out superlatives:2026-Superlatives
```

The first command is only needed for the injury marks (it leaves
`impact.json` in the output folder; without it those marks are skipped). Every
number is computed, and each mark is ranked against the 60 team-seasons of the
ten current managers since 2021. It is dressed like the site: the crest, the
team logos from `logos/`, club logos from `nfl-logos/`, and Barlow Condensed
for titles and numbers. The yearbook titles and the rest of the wording were
written for 2026, so read the prose again before reusing it for another year.
Each page holds whole sections (the page breaks are set in the template), so
if a rebuild runs to a seventh page, a section has outgrown its page.

## How each report is scored

**Season rankings.** All-play winning percentage (60%) and points for compared
with that season's league average (40%), each scaled across every 2021–25
team-season and combined. 0 is an average team. Record and playoffs are shown
but don't count, since both depend on the schedule.

**Manager rankings.** The same two measures across a manager's whole career.
Each season counts by its real games, so 2021's twelve-team weeks (eleven
all-play games a week) get no extra weight.

**Luck index.** Wins above expected (50%), opponent dip (30%: how far
opponents scored below their own season average against you) and close games
(20%: record in games decided by under 5 points, against an even split). Each
is per game and scaled across 2021–25; 0 is neutral.

**Injury impact.** A player who started at least twice for a team missing an
NFL game while listed as injured, ill or inactive (from nflverse weekly roster
status). Suspensions, holdouts and benchings don't count. A player dropped
while hurt keeps counting against the team that dropped him until he plays
again or is picked up. Net points lost is his season average minus what the
starter who took his spot actually scored. Wins lost reruns all-play with the
healthy score.

**Title odds.** Each weekly column is the season page's own number: the page's
`playoffOdds(week).title`, the figure its Playoff Odds card shows in the Title
column, run with more simulated seasons. The rest of the regular season is
simulated with the site's score model (each team's own posted scores blended
with the league pool, by `ownFormWeight`, which tops out at 95% own, plus 12
points of random noise on every drawn score), the field is seeded by the
rulebook's tie procedure, and the bracket is played out. Weeks 1-8 are pulled
toward an even one-in-ten the way the page's other early odds are. A finished
season gets playoff columns from the real results of each round, played with
the page's own score draw.

## Files

| File | Job |
|---|---|
| `weekly.sh` | Runs everything below in order and prints the PDFs |
| `rankings-data.js`, `rankings-build.js` | Season rankings |
| `managers-build.js` | Manager rankings (reads the season-rankings data) |
| `luck-data.js`, `luck-build.js` | Luck index |
| `injuries.py` | Finds every injury game, including dropped players |
| `injury-impact.py` | Net points, losses caused and all-play wins lost |
| `injury-build.js` | Injury report |
| `title-odds.js`, `title-build.js` | Title odds, read from the season page's own `playoffOdds`; `title-odds.js <year> <sims> <out.json>` works for any season page from 2025 on |
| `superlatives-data.js`, `superlatives-build.js` | Season superlatives (run by hand, see above) |
| `print-pdfs.js` | Prints the report pages to PDF |

NFL data is cached in `tools/reports/.cache/nflverse/` (git-ignored). Finished
seasons download once; the current season refreshes every run.

## Next season

`--year` only steers the title odds and the NFL download. The other reports
have the live season written in as `2026`: they read `2026.html` and
`boxscores/2026/`, label the current season, and list the years
`2021`–`2026`. Once the new season's page is up, search this folder for
`2026` and move each to the new year (in the year lists, add it). The finished
season joins the all-time pools on its own through `league-data.js`.

Stephen Deves and Jack Figge, who are no longer in the league, are left out of
every list and manager table but still count in the league averages.
