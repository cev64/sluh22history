#!/usr/bin/env bash
# Builds the weekly report set from the newest week posted on the site:
#
#   All-Time-Regular-Season-Rankings.pdf   every team-season, best and worst 10
#   All-Time-Manager-Rankings.pdf          the ten managers, career strength
#   League-Luck-Index.pdf                  schedule luck, seasons and careers
#   Injury-Impact.pdf                      wins lost to injuries
#   <year>-Title-Odds.pdf                  title odds after every week
#
#   tools/reports/weekly.sh [--out DIR] [--year YEAR] [--sims N]
#
# Defaults: --out tools/reports/out, --year 2026, --sims 20000.
# Needs node with playwright (and its Chromium), python3, curl, and network
# access to github.com for the nflverse NFL data the injury report uses.
# See tools/reports/README.md.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
OUT="$HERE/out"
YEAR=2026
SIMS=20000
while [ $# -gt 0 ]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    --year) YEAR="$2"; shift 2 ;;
    --sims) SIMS="$2"; shift 2 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"

# NFL weekly stats and roster status (nflverse). Finished seasons are fetched
# once and kept in the cache; the current season is refreshed every run.
NFL="$HERE/.cache/nflverse"
mkdir -p "$NFL"
BASE=https://github.com/nflverse/nflverse-data/releases/download
for y in $(seq 2021 "$YEAR"); do
  for pair in "w:stats_player/stats_player_week" "rw:weekly_rosters/roster_weekly"; do
    f="$NFL/${pair%%:*}_$y.csv"
    if [ "$y" = "$YEAR" ] || [ ! -s "$f" ]; then
      curl -sS -L --fail --max-time 120 -o "$f.tmp" "$BASE/${pair#*:}_$y.csv" && mv "$f.tmp" "$f"
    fi
  done
done

cd "$OUT"
node "$HERE/rankings-data.js" "$OUT/data.json"
node "$HERE/rankings-build.js" "$OUT"
node "$HERE/managers-build.js" "$OUT" > /dev/null
node "$HERE/luck-data.js" "$OUT/luck.json"
node "$HERE/luck-build.js" "$OUT"
python3 -I "$HERE/injuries.py" "$NFL" "$OUT/injuries.json"
python3 -I "$HERE/injury-impact.py" "$OUT"
node "$HERE/injury-build.js" "$OUT"
node "$HERE/title-odds.js" "$YEAR" "$SIMS" "$OUT/title-odds-$YEAR.json" > /dev/null
node "$HERE/title-build.js" "$OUT/title-odds-$YEAR.json" "$OUT/title$YEAR.html"

node "$HERE/print-pdfs.js" "$OUT" \
  rankings:All-Time-Regular-Season-Rankings \
  career:All-Time-Manager-Rankings \
  luck:League-Luck-Index \
  injury:Injury-Impact \
  "title$YEAR:$YEAR-Title-Odds"

WEEK=$(node -e 'console.log(Math.max(...require(process.argv[1])))' "$REPO/boxscores/$YEAR/index.json")
echo "Built through Week $WEEK of $YEAR in $OUT"
