# Weekly report

Builds a PDF report for a season week: the week's recap and the newsletter
sheet blended into one document. Standings, seeding and playoff odds are read
out of the season's own page (`2026.html`, `2025.html`, …) by `season.mjs`, so
the report can never disagree with the website — there is no second copy of
the rules here.

```bash
# real box scores, published to the site
node tools/newsletter/build.mjs --season 2026 --week 5 --out newsletters

# a playoff week
node tools/newsletter/build.mjs --season 2025 --week 16 --out newsletters

# sample with fabricated player lines, for layout review
node tools/newsletter/build.mjs --season 2025 --week 7 --fake
```

| Flag | Meaning |
|---|---|
| `--season` | Season page to read: 2021 or later. |
| `--week` | Week number, regular season or playoffs. Must already have results. |
| `--box` | JSON of real box scores (see shape below). Overrides the imported file. |
| `--fake` | Fabricate player lines instead. Stamps the PDF as a SAMPLE. |
| `--out` | Output directory. Defaults to the working directory. |

Box scores come from `boxscores/<season>/week-<n>.json` automatically when that
week has been imported (see `boxscores/README.md`). Where a week has not been
imported, one of `--box` or `--fake` is required, so a fabricated lineup can
never be mistaken for a real one. Explicit flags win over the imported file.
With `--box` or `--fake` the lineups carry no slots, so the recap's player and
lineup sections are left out.

### What is in a report

| Section | From | Notes |
|---|---|---|
| Headline and storylines | recap | |
| From the League's Write-Up | the page's `weeklySummaries` | 2021 to 2025, weeks 1 to 14; printed under the headline |
| The Games: score, story, each side's top starter | recap | replaces the sheet's score strip |
| By the Numbers: high, low, average, luck, lineup efficiency | recap | the sheet's closest game, biggest gap, streaks and odds swing are folded in |
| Players of the Week | recap | then the sheet's studs and duds the recap did not already name |
| Lineup Calls | both | the sheet's start/sit (one legal swap that flips a result) and the recap's costliest benching and games lost on the bench, each named once |
| Power Rankings | recap | regular season |
| Standings | sheet | by division from 2024; the page's one seeding order before that |
| The Playoff Race | both | the recap's seeds, clinches and bubble, with the sheet's title and playoff odds on the same rows |
| Biggest Movers, Toilet Bowl Watch | sheet | odds seasons only |
| Next Up | both | the recap's game of the week and slate, with the odds beside each side |
| The Panel | sheet | every bullet; needs an earlier season, regular season only |
| The Bracket So Far | the league record | playoff weeks |

A section prints only where the season's data supports it, and is otherwise
left out rather than approximated:

- **Odds** (title and playoff odds, Biggest Movers, Toilet Bowl Watch) need the
  page's odds engine: 2025 and 2026.
- **The Panel** compares against earlier seasons, so 2021 has none.
- **The bubble line** in the playoff race needs a single cut: 2024 seeded three
  teams from each division, so it has none.
- **Playoff weeks** (15 to 17) carry the games, numbers, players, lineup calls,
  the bracket so far and the final regular-season standings. A finished
  season's playoff games and their labels come from `league-data.js`
  (`postseasonGames`, `thirdPlaceGames`); placement games the host scheduled
  but the league never counted are not in the record and not in the report.

`recap.mjs` is the recap generator, moved out of `2026.html` when the page's
Recap view was retired. `createRecap(env)` takes a season's data and engine and
returns the week as data; `build.mjs` runs it against every season. It is the
only copy.

Nothing is trimmed to fit. The report runs to as many pages as the week needs
(two or three), a section may continue on the next page, and a row, card or
bullet is never split. The build measures the laid-out page and **fails** if
anything is wider than the box it sits in, so nothing prints clipped. Every
page carries a footer with the season, week and page number; there is no build
date, because a report describes its week, whenever it was built.

### Box score shape

```json
{
  "hawaii": {
    "starters": [{ "pos": "QB", "name": "P. Mahomes", "pts": 24.6 }],
    "bench":    [{ "pos": "RB", "name": "T. Pollard", "pts": 18.2 }]
  }
}
```

Starters should be the nine lineup slots (QB, RB, RB, WR, WR, TE, FLEX, FLEX,
D/ST) and ideally sum to the team's posted score. The bench drives the
start/sit section: a bench player is only called out when a **legal** swap
would have flipped the result. The two flex spots take a running back, receiver
or tight end, but a quarterback can only replace a quarterback and a defence
only a defence — so the section reports the best swing across every eligible
pairing, not the biggest gap on the roster. Comparing the best bench player
against the worst starter outright suggests things like starting a quarterback
over a defence, which was never a choice the manager had.

### The Panel

The bottom third of the sheet is a talk-show band: three columns of short
bullets — **Cold Open** (this week), **The Callback** (league history) and
**By the Numbers**.

`history.mjs` reads `teams`, `regularGames`, `postseason` and `finalOrder` out
of every archive season page and keys everything by **owner**. Team ids are
reassigned between seasons — `packers` and `metcalf` come and go, and Charlie
alone has been `oneen`, `olave`, `saint` and `game` — so an id means nothing
across years. It pulls the blocks out by scanning matched delimiters rather
than by a closing-brace regex, because the archive pages are hand-maintained
and not uniformly indented.

`panel.mjs` offers around two dozen candidate bullets and returns only the ones
the numbers support. Nothing is predicted and nothing is invented: a generator
that cannot compute its claim returns nothing rather than hedging, so a quiet
week simply gets a shorter panel. **"All-time" includes this season's earlier
weeks**, not just the archives — a record claim that ignored weeks 1–6 of the
season it is printed in would be wrong. No franchise gets more than two bullets
in the body; a third is demoted to a reserve that prints last and a fourth is
dropped. Redundant pairs are suppressed: a winless team does not also get its
losing streak as a separate bullet, and a week that broke the all-time record
does not also get "that is his career best".

Career win-loss lines are **regular season only**, matching every other record
this league quotes; best and worst single weeks do count playoff games, because
a playoff week is still a week someone scored in.

A season with no archive behind it gets no panel at all. The panel used to be
trimmed to keep the sheet on one page; the report prints every bullet.

### Output

Prints JSON with the PDF path, `pages`, `bytes`, `overflowing` (must be empty),
`omitted` (the sections this week's data could not support, and why) and
`published` — how many weeks the output folder now holds, per season.

### Publishing to the site

Every season page shows a **Download weekly report** link at the foot of a
week's Results (the Bracket, for a playoff week) when that week has a report.
Build into `newsletters/` and commit the PDF with the index:

```bash
node tools/newsletter/build.mjs --season 2026 --week 5 --out newsletters
git add newsletters && git commit -m "Week 5 report"
```

Alongside the PDF the script rewrites `<out>/index.json`, the list of weeks the
folder actually contains, which is what the pages read (`UI.weeklyReport` in
`ui.js`). It is rebuilt from the folder every run rather than appended to, so
deleting a PDF and rebuilding withdraws the link; editing that file by hand is
how it goes wrong. The pages ask for the index once and show nothing if it is
missing.

The service worker fetches `newsletters/` from the network first, so a new
week's link and a rebuilt PDF show on the next load.

Only commit reports whose `fake` comes back `false` — that is, built from
imported box scores or `--box`. `--fake` fabricates player lines and stamps the
report SAMPLE, which is fine for checking layout and not for the league to read.

The filename still says "Newsletter": the pages and this folder's history link
by it. The link on the page saves the file as `SLUH22-<season>-Week<n>-Report.pdf`.
