# Box scores

Player-level lineups, one file per week:

```
boxscores/<season>/week-<n>.json
boxscores/<season>/index.json      the weeks that exist, rebuilt on every import
```

Two things read these files and nothing else does:

- the season page, which fetches a week only when someone opens a matchup, on
  the weekly Results tab or in the playoff bracket — the files are larger than
  the page itself, so they are never loaded up front
- `tools/newsletter/build.mjs`, which builds the weekly report PDF from it (and
  refuses to build without it unless told to fabricate a SAMPLE)

Because both read the same file, a weekly report can never disagree with the
box score a reader can open on the site.

One file is derived from all of them: `boxscores/starters.json`, each manager's
ten most-started players with their starts per season, which the profile panel
on the all-time page reads. The same pass writes `boxscores/<season>/roster.json`,
every player each team started that season with his points week by week, which
the team drawer on the season page lists under the schedule.
`tools/boxscores/starters.mjs` builds both, and `import.mjs` reruns it after
every import, so they cannot fall behind.

The same pass also writes `boxscores/players.json`: every player's full
history, week by week, which `player-card.js` reads for the player card and
the all-time page's player search. Photos come from Sleeper's CDN through
`boxscores/headshots.json` (name → Sleeper id), made by
`tools/boxscores/headshots.mjs`; rerun it now and then so players new to the
league get a photo. Until then the card shows their club's logo. Run it on
its own after editing a week by hand.

## The weekly export

The league export is one ESPN-shaped file for the whole season, and it is the
only source the site needs: for every completed week it carries the five
matchups, both scores, both starting lineups and the team names as they stood. `week.mjs`
posts the scores from it and `import.mjs` turns the same file into the box
scores, so the score on the page and the box score behind it cannot come from
different places.

Files reach the repo as plain JSON, as base64 (which is what Google Drive's
download returns), or inside Drive's `{ content, ... }` envelope. `raw.mjs`
reads all three, so nothing has to be decoded first.

`tools/boxscores/fetch-season.py` pulls the season straight from ESPN into one
file. It is self-contained: download it, fill in the settings block at the top —
`YEAR`, `LEAGUE_ID`, and the `SWID` / `ESPN_S2` cookies from a logged-in ESPN
session — and run it with no arguments. There is no week to set: it walks
forward and stops at the first week that has not finished, so a half-played week
never reaches the site.

It writes `season_<year>.json`, `{ year, weeks: [...] }`, which replaces the
copy in Drive each week. Because the whole season is refetched every time, an
ESPN stat correction to an old week travels along with it.

The copy in this repository keeps placeholders for the two cookies and must stay
that way: the repository is public, and an `espn_s2` cookie is a live login to an
ESPN account. Fill in your own copy, on your own machine.

`tools/boxscores/WEEKLY-TASK.md` is the scheduled job that drives both tools.

## Posting a week

```bash
node tools/boxscores/week.mjs --season 2026 --in season_2026.json
node tools/boxscores/week.mjs --season 2026 --in season_2026.json --write
node tools/boxscores/week.mjs --season 2026 --in season_2026.json --write --apply-renames
```

The export is the authority. Every week it carries is written to `results`
whether or not that week was already posted, so a stat ESPN restated in
September fixes itself on the next run with nobody having to notice. A week on
the page that the export does not carry is left alone — a short export is a bad
download, not an instruction to delete a month of the season.

`--in` takes the export file itself or a directory holding one or more.

Without `--write` it reports and touches nothing: the `results` line it would
post, the game detail for any week new to the page, and any team whose name in
the export no longer matches. With `--write` it rewrites `results` and re-reads
the page to report the standings either side of the newest week, the playoff
field, who moved in and out of it, and the Toilet Bowl order.

Nothing is written unless the week's ten teams and five pairings match
`schedule[week]` and every team's starters sum to its posted score. A pairing
that disagrees with the schedule is either a bad export or a real schedule
change, and guessing between them corrupts every standing computed from it.

Team names are reported but only changed with `--apply-renames`, which edits all
three places a current name lives: `teams` on the season page,
`owners.<ownerId>.currentTeam` in `league-data.js`, and `CACHE_VERSION` in
`sw.js` — league-data.js is served cache-first, so without the bump a returning
visitor keeps the old name on the trophy room's locker flag.

## Importing

Point the importer at the same folder:

```bash
node tools/boxscores/import.mjs --season 2026 --in season_2026.json
node tools/boxscores/import.mjs --season 2026 --in season_2026.json --week 5
```

Nothing is written unless every week validates against the season page: the
same pairings, the same scores, and every team's starters summing to its posted
score. A box score that disagrees with the standings is a bad import, not a new
fact, so the run fails whole rather than writing part of it. Run after
`week.mjs --write` and that check doubles as an audit of what it posted.

Regular-season weeks are checked against `results`, playoff weeks against
`postseason` — the block the bracket is drawn from. The page does not record
every playoff game: it carries the nine the bracket shows, while the export
also has the consolation games nobody displays. Those extra games are still
imported, but nothing on the page can vouch for them, so the run reports
`gamesCheckedAgainstPage` and `gamesCheckedOnlyBySum` separately rather than
implying they were all verified the same way.

## Two things about the raw data

**`position` is shifted by one.** Every player in a TE lineup slot reports
position `WR`, every WR reports `RB/WR`, every QB reports `TQB`. Colouring
anything by the raw field labels every tight end a receiver. The importer
translates it and then checks the translation against the slot each starter
actually started in, so if the export ever changes shape the import fails
instead of quietly mislabelling a thousand players.

**Teams are keyed by ESPN id, not name.** Team names change mid-season; the
`ESPN_TEAM` table in the importer maps id to this repo's permanent team id, and
nothing anywhere keys off a name.

## Shape

```json
{ "season": 2025, "week": 1,
  "games": [
    { "home": "game", "away": "first", "homeScore": 124.78, "awayScore": 89.72,
      "lineups": {
        "game": [
          { "name": "Jalen Hurts", "pos": "QB", "nfl": "PHI", "slot": "QB",
            "pts": 24.28, "proj": 23.43, "starter": true, "injury": null }
        ]
      } } ] }
```

`slot` is where the player actually lined up (`QB`, `RB`, `WR`, `TE`, `FLEX`,
`D/ST`, `BE`, `IR`); `pos` is what he is. Injured reserve is kept distinct from
the bench on purpose — an IR player could not have been started, so counting him
as a bench call would invent a manager's mistake that was never available.

## 2022 came from Sleeper

The league played 2022 on Sleeper, not ESPN, so that season was brought in
once by `tools/boxscores/sleeper.mjs` from Sleeper's public API, in the same
shape and under the same checks: every game matches the page's pairing and
both scores, and every lineup's starters sum to its score. Two things it could
not carry: Sleeper keeps no weekly injury designation (so `injury` is always
null) and no injured-reserve slot in a matchup (so 2022 has no IR group).
Projections are Sleeper's projected stats priced with the league's own
scoring settings. The third-place game, which the page does not draw, is
there too, and its score is now in `league-data.js`.

## NFL clubs

`nfl` is the club the player was on **that week**, not the one ESPN reports.
ESPN carries one club per player per season — wherever he was when the season
was pulled — so an archived season comes back with the next spring's rosters:
2023 had Saquon Barkley an Eagle, 2024 had Davante Adams a Ram all year.
`tools/boxscores/clubs.mjs` rewrites the field from nflverse's weekly rosters,
which follow every trade week by week; its header has the download link and
the matching rules. Every season, 2021–2025, has been through it.

Once a week is on disk, `import.mjs` keeps each player's club when it rewrites
that week, so a stat-correction re-import cannot put ESPN's club back. A
week's first import carries ESPN's club as of the pull, which a few days after
the games is the right one.

## One known gap

2023 week 14 carries two lineups whose starters do not add up to the score
above them: The Saint Show is 2.00 short of 109.04, How I Metcalf Your Mother
3.30 short of 95.44. The page and the league export agree on both team totals,
so the standings are right and it is the export's own player rows that fall
short — ESPN restating a total without restating the rows behind it.

The importer fails a run over exactly this, so that week was brought in with
`--allow-sum-gap`, which downgrades that one check to a warning and leaves
every other check blocking. Anyone adding up that column will find the gap;
this is where it is written down.
