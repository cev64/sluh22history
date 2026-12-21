# The look of the record book

The identity is the trophy. The real cup is a black lacquer base, cobalt
columns, a silver bowl and a brass plate, and the crest is a cut diamond with
rays fanning out behind the fleur-de-lis. The site is made of those same
things, so the record book and the 3D trophy room read as one building.

Every value lives in `theme.css`, which all pages link, the trophy room
included. Nothing else should define a colour, radius, shadow or typeface.

## Materials

Each has one job.

| Material | Tokens | Used for |
| --- | --- | --- |
| Lacquer | `--lacquer*`, `--on-lacquer*` | The frame: header, sidebar, menus, dark buttons, icon chips, the hall |
| Silver | `--page`, `--surface*`, `--line*`, `--ink*` | The page, cards, hairlines and text |
| Cobalt | `--cobalt*` | Anything you can press, the selected thing, the side that won, a division berth |
| Brass | `--brass*` | A championship. Titles, the champion, the title game, gold medals |
| Cellar | `--cellar*` | Last place, a loss, an error |

Green (`--win*`) is only for a win or a positive number, amber (`--caution*`)
only for a warning or a "not quite". Team colours belong to teams: their card
headers, badges and chart marks, never the site's own chrome.

In a team locker, brass also marks a division title and the scoring star.

If something is brass and nobody won anything, it is wrong. The same goes for
red and losing.

## Type

One family (Archivo, renamed and served from `fonts/`) cut at three widths.
`tools/build-fonts.py` makes them.

| Token | Width | Used for |
| --- | --- | --- |
| `--font-display` | Wide | Names a page, a card or a sheet. Sentence case, weight 750, tracking -.015em |
| `--font-score` | Condensed | Scores, big numbers, years, and team names set large |
| `--font-body` | Normal | Everything else. Tabular figures in tables |

`--font-icon` draws the emoji the pages print as decoration (cups, medals and so
on) as one set of line icons, so the text itself never changes.
`tools/build-icon-font.py` makes it. Emoji in team names stay emoji.

Small labels (table heads, stat names) are `--font-body` 600, uppercase, about
10.5 to 11px, tracking .05em, `--ink-3`. That is the only uppercase on the site.

## Shape and depth

Radii: `--r-s` 6, `--r-m` 10, `--r-l` 14, `--r-pill`. Nothing in between, and a
box inside a card uses the next size down. Cards sit on a hairline with
`--shadow-1`. `--shadow-2` is for things that float (menus, the pinned capsule,
the Ask button), `--shadow-3` for sheets.

## The signature

The cup stands at the foot of the lacquer sidebar with the crest's rays behind
it (`art/cup.webp`, rendered from the 3D room itself). It is the one piece of
decoration on the record book. Leave everything around it quiet.
