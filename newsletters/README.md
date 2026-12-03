# Weekly reports

Built PDFs live here, one per played week: the week's recap and the newsletter
blended into a single report. The filename is the contract the season pages
link by (it predates the blend, hence "Newsletter"):

```
newsletters/SLUH22-<season>-Week<week>-Newsletter.pdf
```

which is exactly what `tools/newsletter/build.mjs` writes. To publish a week,
build it into this folder and commit the PDF together with `index.json`:

```bash
node tools/newsletter/build.mjs --season 2026 --week 13 --out newsletters
```

`index.json` lists the weeks this folder holds, per season. The build rewrites
it from the folder's contents on every run, so never edit it by hand. Every
season page reads it once and shows a **Download weekly report** link at the
foot of a week's Results (the Bracket, for a playoff week) only for the weeks
it lists. A week with no PDF shows nothing; removing a PDF and rebuilding any
week takes its link away again.

For the live season the weekly task builds the new week's report (Step 5b of
`tools/boxscores/WEEKLY-TASK.md`).

Only commit a report built from real box scores (`fake: false` in the build's
output). `--fake` fabricates player lines and stamps the report SAMPLE; that is
for layout review, not for the league to read.

What a report holds, and which sections each season can support, is in
`tools/newsletter/README.md`.
