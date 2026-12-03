import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { loadSeason } from './season.mjs';
import { boxScore } from './fake-box-scores.mjs';
import { loadHistory } from './history.mjs';
import { talkShow, SEGMENTS } from './panel.mjs';
import { createRecap } from './recap.mjs';

/* The weekly report: one PDF per season week, the newsletter sheet and the
   week's recap blended into a single document.

   Usage:
     node tools/newsletter/build.mjs --season 2026 --week 5 --out newsletters
     node tools/newsletter/build.mjs --season 2025 --week 16 --out newsletters   (a playoff week)
     node tools/newsletter/build.mjs --season 2025 --week 7 --fake                (layout sample)
     node tools/newsletter/build.mjs --season 2026 --week 5 --box box.json

   What goes in, and where it comes from:
     - the recap (headline, each game's story, power rankings, all-play and
       luck, players of the week, lineup calls, playoff race, next week) from
       recap.mjs, run against the season page's own data and engine;
     - the sheet's own sections (standings, the odds, movers, Toilet Bowl
       watch, The Panel) as before;
     - the written weekly summary, for the seasons whose page shows one
       (2021 to 2025).
   Where the two said the same thing they print once. Nothing is trimmed to
   fit: the report runs to as many pages as the week needs.

   A section prints only where the season's data supports it. The odds
   sections need the page's odds engine (2025 on); The Panel needs earlier
   seasons to compare against (so not 2021) and is regular season only.

   --box expects { "<teamId>": { starters:[{pos,name,pts}], bench:[{pos,name,pts}] } }
   Without real box scores the script requires --fake and stamps the report as
   a sample, so a fabricated lineup can never be mistaken for a real one. */
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEASON = Number(arg('--season', 2026));
const WEEK = Number(arg('--week', 1));
const FAKE = process.argv.includes('--fake');
const BOX_FILE = arg('--box', null);
const OUT_DIR = arg('--out', '.');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IMPORTED_PATH = path.join(ROOT, 'boxscores', String(SEASON), `week-${WEEK}.json`);
const imported = (!BOX_FILE && !FAKE && fs.existsSync(IMPORTED_PATH))
  ? JSON.parse(fs.readFileSync(IMPORTED_PATH, 'utf8')) : null;

/* Playwright may be a local dev dependency or a global install; try both
   rather than assuming a layout. */
async function loadChromium() {
  const tries = ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright/index.mjs',
    '/opt/node-tools/node_modules/playwright/index.mjs'];
  for (const spec of tries) {
    try { return (await import(spec)).chromium; } catch { /* next */ }
  }
  throw new Error('playwright not found — run `npm i playwright` or run this where it is installed');
}

const E = await loadSeason(SEASON, ROOT);
const PLAYOFF = WEEK > E.REGULAR_WEEKS;
const HAS_ODDS = !!E.playoffOdds && !PLAYOFF;

/* league-data.js is a plain browser script; run it in a sandbox to read it. */
const LEAGUE_DATA = (() => {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'league-data.js'), 'utf8'), box);
  return box.window.LEAGUE_DATA;
})();

/* A finished season's playoff games come from the league record, labels and
   all: the page seeds a bracket but the record says what was actually played
   (2022's fifth-place game, 2023's two-leg last-place series). The live
   season has no record yet, so recap.mjs labels its playoff weeks from the
   page's own `playoffResults` and seeding. */
const recordSeason = E.playoffResults ? null : LEAGUE_DATA.seasons.find((s) => s.year === SEASON);
const recordPlayoffs = recordSeason ? [
  ...recordSeason.postseasonGames.map((g) => ({ week: g.week, a: g.a, as: g.aScore, b: g.b, bs: g.bScore, label: g.label })),
  ...(LEAGUE_DATA.thirdPlaceGames || []).filter((g) => g.year === SEASON)
    .map((g) => ({ week: g.week, a: g.winner, as: g.winScore, b: g.loser, bs: g.loseScore, label: 'Third-place game' })),
].filter((g) => E.teams[g.a] && E.teams[g.b]) : [];
const TEAM_COUNT = E.TEAM_IDS.length;
const recordGamesOfWeek = (w) => recordPlayoffs.filter((g) => g.week === w).map((g) => {
  const consolation = !['Quarterfinal', 'Semifinal', 'Championship', 'Third-place game'].includes(g.label);
  const loser = g.as >= g.bs ? g.b : g.a;
  return { a: g.a, as: g.as, b: g.b, bs: g.bs, label: g.label.replace('Losers Bracket', 'Toilet Bowl'), final: g.label === 'Championship',
    // The game that settles last place: a consolation game whose loser the
    // page's final order puts at the bottom, in that team's last game. Not a
    // leg of a two-leg series.
    lastPlace: consolation && !/Leg \d/.test(g.label) && E.teams[loser].finalRank === TEAM_COUNT
      && !recordPlayoffs.some((o) => o.week > g.week && (o.a === loser || o.b === loser)),
    consolation };
}).sort((x, y) => (x.consolation === y.consolation ? (y.final ? 1 : 0) - (x.final ? 1 : 0) : x.consolation ? 1 : -1));
const playoffResults = E.playoffResults || recordPlayoffs.reduce((m, g) => {
  (m[g.week] = m[g.week] || []).push([g.a, g.as, g.b, g.bs]);
  return m;
}, {});

const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const CLINCH = E.CLINCH_KEY || null;
const R = createRecap({
  SEASON, REGULAR_WEEKS: E.REGULAR_WEEKS, TEAM_IDS: E.TEAM_IDS, teams: E.teams,
  results: E.RESULTS, schedule: E.SCHEDULE, playoffResults, rivalryWeek: E.rivalryWeek,
  computeStats: E.computeStats, buildPicture: E.buildPicture, fmt: E.fmt, LEAGUE_DATA,
  clinchText: CLINCH ? { z: lower(CLINCH.z.title), x: lower(CLINCH.x.title), e: 'was eliminated from playoff contention' } : null,
  playoffGamesOfWeek: recordSeason ? recordGamesOfWeek : null,
});

const weekGames = R.gamesOfWeek(WEEK);
if (!weekGames.length) throw new Error(`no results posted for ${SEASON} week ${WEEK}`);
if (!BOX_FILE && !FAKE && !imported) throw new Error(`no box scores for ${SEASON} week ${WEEK}: import them with tools/boxscores/import.mjs, pass --box <file.json>, or pass --fake for a sample`);

/* The recap reads the week's box score file as the site does. A playoff week
   in a finished season is the exception: the file there is the host's full
   slate, placement games the league never counted included, so the recap is
   handed the record's games with each team's own lineup looked up by team.
   A team with no lineup on file would leave a hole, so that week is refused
   rather than built around it. */
let recapBox = imported;
if (imported && PLAYOFF && recordSeason) {
  const lineups = {};
  imported.games.forEach((g) => Object.entries(g.lineups).forEach(([id, list]) => { lineups[id] = list; }));
  const missing = weekGames.flatMap((g) => [g.a, g.b]).filter((id) => !lineups[id]);
  if (missing.length) throw new Error(`no lineup on file for ${missing.join(', ')} in ${SEASON} week ${WEEK}`);
  recapBox = { games: weekGames.map((g) => ({ home: g.a, homeScore: g.as, away: g.b, awayScore: g.bs,
    lineups: { [g.a]: lineups[g.a], [g.b]: lineups[g.b] } })) };
}
const recap = R.buildRecap(WEEK, recapBox);
const { esc, plain, nameOf, recordText, plural, posLabel } = R.helpers;

/* The sheet wants { teamId: { starters, bench } }. Injured reserve is
   deliberately left out of the bench: an IR player could not have been
   started, so counting him as a bench call would invent a manager's mistake
   that was never available. */
function boxFromImport(data) {
  const entry = (pl) => ({ pos: pl.pos === 'DST' ? 'D/ST' : pl.pos, slot: pl.slot,
                           name: pl.name, pts: pl.pts, nfl: pl.nfl, proj: pl.proj });
  const out = {};
  for (const g of data.games) {
    for (const id of [g.home, g.away]) {
      const lineup = g.lineups[id] || [];
      out[id] = {
        starters: lineup.filter((pl) => pl.starter).map(entry),
        bench: lineup.filter((pl) => !pl.starter && pl.slot === 'BE').map(entry),
      };
    }
  }
  return out;
}

const realBox = BOX_FILE ? JSON.parse(fs.readFileSync(BOX_FILE, 'utf8'))
  : recapBox ? boxFromImport(recapBox) : null;
const FABRICATED = !realBox;
const F2 = n => Number(n).toFixed(2);
const P1 = n => Number(n).toFixed(1);
const N = id => E.teams[id].name;
const short = id => N(id).replace(/ \(.*\)/, '').replace('Administration', 'Admin').replace(' McLovins VIII', ' McLovins');
const T = id => esc(short(id));

/* ---------- derive everything the report talks about ---------- */
const games = weekGames.map((g, i) => {
  const pick = (id, score, seed) => (realBox && realBox[id]) ? realBox[id] : boxScore(id, score, seed);
  const box = { [g.a]: pick(g.a, g.as, WEEK * 100 + i * 2), [g.b]: pick(g.b, g.bs, WEEK * 100 + i * 2 + 1) };
  return { a: g.a, as: g.as, b: g.b, bs: g.bs, box, margin: Math.abs(g.as - g.bs),
    win: g.as > g.bs ? g.a : g.b, lose: g.as > g.bs ? g.b : g.a };
});

const perf = [];
games.forEach(g => [g.a, g.b].forEach(id =>
  g.box[id].starters.forEach(p => perf.push({ ...p, team: id }))));
perf.sort((x, y) => y.pts - x.pts);

/* A bench player can only come in for a starter whose slot he is eligible for.
   The flex spots take a running back, receiver or tight end, but a
   quarterback can only replace a quarterback, a kicker a kicker and a defence
   a defence — comparing the best bench player against the worst starter
   outright will happily suggest starting a quarterback over a defence, which
   was never a choice the manager had. */
const SLOT_ELIGIBLE = {
  QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'],
  FLEX: ['RB', 'WR', 'TE'], 'D/ST': ['D/ST'],
};
// Imported lineups carry both; the fabricated ones name the slot in `pos`.
const slotOf = (pl) => pl.slot || pl.pos;
const canFill = (bench, starter) => (SLOT_ELIGIBLE[slotOf(starter)] || []).includes(bench.pos);

// A bench call only matters if a legal swap would have flipped the result, so
// this takes the best swing available across every eligible pairing rather
// than the biggest gap on the roster.
const blunders = [];
games.forEach(g => {
  [g.a, g.b].forEach(id => {
    if (id === g.win || g.as === g.bs) return;
    const deficit = Math.abs(g.as - g.bs);
    let best = null;
    for (const bench of g.box[id].bench) {
      for (const starter of g.box[id].starters) {
        if (!canFill(bench, starter)) continue;
        const swing = bench.pts - starter.pts;
        if (swing > 0 && (!best || swing > best.swing)) best = { bench, worst: starter, swing };
      }
    }
    if (best && best.swing > deficit) {
      blunders.push({ team: id, bench: best.bench, worst: best.worst, swing: best.swing, deficit, opp: g.win });
    }
  });
});
blunders.sort((x, y) => (y.swing - y.deficit) - (x.swing - x.deficit));

const BASIS = Math.min(WEEK, E.REGULAR_WEEKS);
const now = E.buildPicture(BASIS), prev = !PLAYOFF && WEEK > 1 ? E.buildPicture(WEEK - 1) : null;
const odds = HAS_ODDS ? E.playoffOdds(WEEK) : null;
const oddsPrev = HAS_ODDS && WEEK > 1 ? E.playoffOdds(WEEK - 1) : null;
const stats = now.stats;

/* The clinch test is a proof, not an estimate. Where it fires, the report must
   print a flat 100% or 0% rather than the simulation's ">99%" — by Week 14 the
   regular season is over and six teams have not "probably" made it, they have
   made it. This is the same deference the season page's odds card makes. */
const FLAGS = now.flags || {};
const settledPlayoff = (id) => (FLAGS[id] === 'z' || FLAGS[id] === 'x' ? 1
  : FLAGS[id] === 'e' ? 0 : null);
const playoffPct = (id) => {
  if (!odds) return '';
  const settled = settledPlayoff(id);
  return settled === null ? E.oddsText(odds[id].playoff) : `${settled * 100}%`;
};
/* Title odds come out of the same simulation. Only elimination settles them:
   a clinched berth still has a bracket to win. */
const titlePct = (id) => (FLAGS[id] === 'e' ? '0%' : E.oddsText(odds[id].title));
const playoffBar = (id) => {
  const settled = settledPlayoff(id);
  return ((settled === null ? odds[id].playoff : settled) * 100).toFixed(1);
};
/* Missing the playoffs and going to the Toilet Bowl are the same event, so a
   proof about one settles the other. */
const toiletPct = (id) => {
  const settled = settledPlayoff(id);
  return settled === null ? E.oddsText(odds[id].toilet) : `${(1 - settled) * 100}%`;
};

const movers = oddsPrev ? E.TEAM_IDS
  .map(id => ({ id, delta: odds[id].playoff - oddsPrev[id].playoff }))
  .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, 3) : [];

const streaks = PLAYOFF ? [] : E.TEAM_IDS
  .filter(id => stats[id].streak && stats[id].streak.count >= 3)
  .sort((x, y) => stats[y].streak.count - stats[x].streak.count);

/* The week after next, where the odds can weigh it: the two games that
   matter most to the race. Next week itself is the recap's to preview. */
const furtherOut = [];
if (odds && WEEK + 2 <= E.REGULAR_WEEKS) {
  (E.SCHEDULE[WEEK + 2] || []).forEach(([a, b]) => {
    const weight = Math.min(odds[a].playoff, odds[b].playoff) * (1 - Math.abs(odds[a].playoff - odds[b].playoff));
    furtherOut.push({ w: WEEK + 2, a, b, weight });
  });
  furtherOut.sort((x, y) => y.weight - x.weight);
}

/* ---------- render ---------- */
const chip = id => `<span class="chip" style="--c:${E.teams[id].color}">${E.teams[id].icon}</span>`;

/* The club palette comes from a season page, so the report and the site badge
   a player the same way. The archive pages keep theirs outside the engine
   region season.mjs reads, and it is the same palette, so they borrow the
   live page's. Positions are deliberately not colour-coded. */
const PALETTE = E.NFL_TEAMS ? E : await loadSeason(2026, ROOT).catch(() => ({}));
const nflPill = (pl) => {
  if (!pl.nfl || !PALETTE.NFL_TEAMS) return '';
  const c = PALETTE.NFL_TEAMS[pl.nfl] || PALETTE.NFL_TEAMS.FA;
  return `<span class="pill" style="background:${c};color:${PALETTE.readableInk(c)}">${esc(pl.nfl)}</span>`;
};

/* The Panel. History is every season before this one; "all-time" inside
   panel.mjs also folds in this season's earlier weeks, so a record claim
   cannot ignore the season it is printed in. A first season has no archive
   behind it, so it simply gets no panel; nor does a playoff week, which the
   panel's bullets were never written for. */
const H = PLAYOFF ? { empty: true } : await loadHistory(ROOT, SEASON);
const panelBullets = H.empty ? [] : talkShow({
  E, H, week: WEEK, season: SEASON, games, stats, odds, oddsPrev, now, prev,
  playoffPct, settledPlayoff, F2, P1, short,
  clinchZ: now.divisions || !CLINCH ? null : lower(CLINCH.z.title),
});

const omitted = [];   // sections this week's data could not support, for the build log

/* ----- the lead: the recap's headline and the stories behind it ----- */
const leadHtml = recap.headline ? `
<div class="lead">
  <h2 class="hl">${esc(recap.headline.title)}</h2>
  <p class="dek">${esc(recap.headline.dek)}</p>
  ${recap.also.length ? `<ul class="also">${recap.also.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
</div>` : '';

/* ----- the written summary (2021 to 2025: the page shows one) ----- */
const written = SEASON !== 2026 && E.weeklySummaries ? E.weeklySummaries[WEEK] : null;
const writtenHtml = written ? `
<section class="sec written">
  <h2>From the League's Write-Up</h2>
  <p class="wh">${written.headline}</p>
  <ul class="wl">${(written.bullets || []).map((t) => `<li>${t}</li>`).join('')}</ul>
</section>` : '';
if (!written && SEASON !== 2026) omitted.push('written summary (the page has none for this week)');

/* ----- the games: the score, the story, each side's top starter ----- */
const starLine = (p) => (p ? `${nflPill(p)}<b>${esc(p.name)}</b> <span class="sub">${esc(posLabel(p.pos || ''))}</span> ${P1(p.pts)}` : '');
const gameCard = (g) => {
  const margin = Math.abs(g.as - g.bs);
  const head = [g.label ? esc(g.label) : '', g.tie ? 'Tie' : margin < 10 ? `<b class="tag">Won by ${F2(margin)}</b>` : `Won by ${F2(margin)}`]
    .filter(Boolean).join(' · ');
  const side = (id, sc) => `<div class="gs ${!g.tie && id === g.w ? 'w' : ''}">${chip(id)}<span class="gn">${T(id)}</span><span class="gp">${F2(sc)}</span></div>`;
  const story = g.notes.length ? `<p class="gy">${g.notes.map(esc).join('. ')}.</p>` : '';
  const stars = g.stars.some(Boolean) ? `<div class="gb">${g.stars.filter(Boolean).map(starLine).join('<i>·</i>')}</div>` : '';
  return `<div class="g">
    <div class="gh">${head}</div>
    ${side(g.a, g.as)}${side(g.b, g.bs)}
    ${story}${stars}
  </div>`;
};
const gamesHtml = `
<section class="sec">
  <h2>${PLAYOFF ? 'The Playoff Games' : 'The Games'}</h2>
  <div class="scores">${recap.games.map(gameCard).join('')}</div>
</section>`;

/* ----- by the numbers: the recap's all-play and luck tiles, with the
   sheet's closest game, biggest gap, streaks and odds swing folded in ----- */
const tiles = [];
const tile = (label, strong, sub) => tiles.push(`<div class="tile"><small>${label}</small><strong>${strong}</strong><span>${sub}</span></div>`);
{
  const n = recap.numbers;
  if (n.high) tile('High score', nameOf(n.high.id), `${F2(n.high.pts)} · ${n.high.pts > n.high.oppPts ? 'won' : 'lost'}`);
  if (n.low) tile('Low score', nameOf(n.low.id), `${F2(n.low.pts)} · ${n.low.pts > n.low.oppPts ? 'and still won' : 'lost'}`);
  tile('League average', `${P1(n.avg)} per team`, `median ${P1(n.median)}`);
  const decided = games.filter((g) => g.as !== g.bs);
  if (decided.length > 1) {
    const close = decided.slice().sort((a, b) => a.margin - b.margin)[0];
    const wide = decided.slice().sort((a, b) => b.margin - a.margin)[0];
    tile('Closest game', `${T(close.win)} over ${T(close.lose)}`, `by ${F2(close.margin)}`);
    tile('Biggest gap', `${T(wide.win)} over ${T(wide.lose)}`, `by ${F2(wide.margin)}`);
  }
  if (n.luckyWin && n.luckyWin.apOf) tile('Luckiest win', nameOf(n.luckyWin.id), `${F2(n.luckyWin.pts)} would have beaten ${n.luckyWin.ap} of ${n.luckyWin.apOf}`);
  if (n.unluckyLoss && n.unluckyLoss.apOf) tile('Unluckiest loss', nameOf(n.unluckyLoss.id), `${F2(n.unluckyLoss.pts)} would have beaten ${n.unluckyLoss.ap} of ${n.unluckyLoss.apOf}`);
  if (n.toughest) tile('Toughest draw', nameOf(n.toughest.id), `faced ${F2(n.toughest.oppPts)}`);
  if (n.luckiest && n.luckiest.luck > 0.5) tile('Luckiest season', nameOf(n.luckiest.id), `${n.luckiest.luck.toFixed(1)} wins above all-play`);
  if (n.unluckiest && n.unluckiest.luck < -0.5) tile('Unluckiest season', nameOf(n.unluckiest.id), `${(-n.unluckiest.luck).toFixed(1)} wins below all-play`);
  if (recap.lineup) {
    const L = recap.lineup;
    tile('Best-set lineup', nameOf(L.best.teamId), `${(100 * L.eff(L.best)).toFixed(1)}% of the best possible`);
    if (L.worst.left > 0) tile('Most left on the bench', nameOf(L.worst.teamId), `${F2(L.worst.left)} points`);
    tile('Left on benches', `${P1(L.left)} points`, L.perfect.length ? plural(L.perfect.length, 'perfect lineup') : 'no perfect lineups');
  }
}
const weekNotes = [];
if (streaks.length) weekNotes.push(`${streaks.slice(0, 3).map(id =>
  `<b>${T(id)}</b> ${stats[id].streak.type === 'W' ? 'has won' : 'has lost'} ${stats[id].streak.count} straight`).join('; ')}.`);
if (movers.length) weekNotes.push(`<b>${T(movers[0].id)}</b> saw the week's biggest swing in playoff odds, ${movers[0].delta >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(movers[0].delta * 100))} points to ${playoffPct(movers[0].id)}.`);
const numbersHtml = `
<section class="sec">
  <h2>By the Numbers</h2>
  <div class="tiles">${tiles.join('')}</div>
  ${weekNotes.length ? `<ul class="notes">${weekNotes.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
</section>`;

/* ----- players of the week: the recap's picks, then the rest of the
   sheet's studs and duds that the picks did not already name ----- */
let playersHtml = '';
{
  const P = recap.players;
  const rows = [], named = new Set();
  const key = (p) => `${p.name}|${p.teamId || p.team}`;
  const row = (tag, cls, p, note) => {
    named.add(key(p));
    const team = p.teamId || p.team;
    rows.push(`<div><span class="tg ${cls}">${tag}</span><span class="nm">${nflPill(p)}<b>${esc(p.name)}</b> <span class="sub">${esc(posLabel(p.pos || ''))} · ${T(team)}${note ? ` · ${note}` : ''}</span></span><span class="vl${cls === 'bad' ? ' dn' : ''}">${P1(p.pts)}</span></div>`);
  };
  if (P.mvp) {
    row('Player of the week', 'top', P.mvp);
    P.byPos.filter((p) => p !== P.mvp).forEach((p) => row(`Top ${esc(posLabel(p.pos))}`, '', p));
    perf.slice(0, 5).filter((p) => !named.has(key(p))).forEach((p) => row('Stud', '', p));
    if (P.bench) row('Best on a bench', 'soft', P.bench);
    perf.filter((p) => ['QB', 'RB', 'WR', 'TE'].includes(p.pos)).slice(-2).reverse()
      .filter((p) => !named.has(key(p))).forEach((p) => row('Dud', 'bad', p, 'started'));
  } else if (perf.length) {
    // --box or --fake: no slots on file, so only the plain studs and duds.
    perf.slice(0, 5).forEach((p) => row('Stud', '', p));
    perf.filter((p) => p.pos !== 'D/ST').slice(-2).forEach((p) => row('Dud', 'bad', p, 'started'));
  }
  if (rows.length) playersHtml = `<section class="sec"><h2>Players of the Week</h2><div class="rows">${rows.join('')}</div></section>`;
}

/* ----- lineup calls: the recap's bench blunder and games lost on the
   bench, and the sheet's start/sit (a single legal swap that flips a
   result), each named once ----- */
let lineupHtml = '';
{
  const calls = [];
  const flipped = new Set();
  blunders.forEach((b) => {
    flipped.add(b.team);
    calls.push(`<li><b>${T(b.team)}</b> lost to ${T(b.opp)} by ${F2(b.deficit)} with <b>${esc(b.bench.name)}</b> (${P1(b.bench.pts)}) on the bench behind ${esc(b.worst.name)} (${P1(b.worst.pts)}). Starting him wins it.</li>`);
  });
  const L = recap.lineup;
  if (L && L.blunder) {
    const b = L.blunder.blunder, id = L.blunder.teamId;
    const sameCall = blunders.some((x) => x.team === id && x.bench.name === b.benched.name && x.worst.name === b.started.name);
    if (!sameCall) calls.push(`<li>The week's costliest benching: <b>${T(id)}</b> sat ${esc(b.benched.name)} (${P1(b.benched.pts)}) and started ${esc(b.started.name)} (${P1(b.started.pts)}), ${F2(b.cost)} points left behind${L.blunder.costGame && !flipped.has(id) ? '. With their best lineup they win' : ''}.</li>`);
    if (L.blunder.costGame) flipped.add(id);
  }
  if (L) {
    const costly = L.cost.filter((id) => !flipped.has(id));
    if (costly.length) calls.push(`<li>${costly.map((id) => `<b>${T(id)}</b>`).join(', ')} ${costly.length === 1 ? 'had' : 'each had'} a lineup on the bench that would have won, though no single swap does it.</li>`);
  }
  lineupHtml = `<section class="sec"><h2>Lineup Calls</h2>${calls.length ? `<ul class="notes">${calls.join('')}</ul>`
    : '<p class="sub">No bench call would have flipped a result this week.</p>'}</section>`;
}

/* ----- power rankings ----- */
let powerHtml = '';
if (recap.power) {
  const top = recap.power[0];
  const riser = recap.power.slice().sort((a, b) => b.move - a.move)[0];
  const faller = recap.power.slice().sort((a, b) => a.move - b.move)[0];
  const best = Math.max(...recap.power.map((x) => x.score), 1);
  const move = (n) => (n > 0 ? `<span class="mv up">▲${n}</span>` : n < 0 ? `<span class="mv dn">▼${-n}</span>` : '<span class="mv">–</span>');
  powerHtml = `<section class="sec">
    <h2>Power Rankings</h2>
    <table class="tbl">
      <tr><th>#</th><th></th><th class="l">Team</th><th>Record</th><th>All-play</th><th>PF/G</th></tr>
      ${recap.power.map((p) => `<tr><td class="rk">${p.rank}</td><td>${move(p.move)}</td>
        <td class="l"><div class="tm">${chip(p.id)}<span>${T(p.id)}</span></div><i class="bar"><i style="width:${(100 * p.score / best).toFixed(1)}%"></i></i></td>
        <td>${p.record}</td><td>${p.apRecord}</td><td>${P1(p.pfg)}</td></tr>`).join('')}
    </table>
    <p class="fn">${nameOf(top.id)} ${top.move > 0 ? 'climb to the top' : 'hold the top spot'}${riser && riser.move >= 2 ? `; ${nameOf(riser.id)} jump ${riser.move}` : ''}${faller && faller.move <= -2 ? `; ${nameOf(faller.id)} slide ${-faller.move}` : ''}. Ranked on all-play record (every team against every other team's score, every week), the actual record, the last three weeks and points per game.</p>
  </section>`;
}

/* ----- standings: by division where the page orders its divisions,
   otherwise the page's one seeding order ----- */
const seedOrder = now.order || [...now.playoffField, ...now.toiletSeeds];
const standingGroups = now.divisions && E.DIVISION_NAMES
  ? E.DIVISION_NAMES.map((d) => [d, now.divisions[d]])
  : [[PLAYOFF ? 'Final regular season' : 'League', seedOrder]];
const standingsHtml = `<section class="sec">
  <h2>${PLAYOFF ? 'Regular-Season Standings' : 'Standings'}</h2>
  <div class="${standingGroups.length > 1 ? 'divs' : ''}">
    ${standingGroups.map(([d, ids]) => `<table class="tbl">
      <tr><th class="l" colspan="2">${esc(d)}</th><th>Record</th><th>PF</th></tr>
      ${ids.map((id, i) => `<tr><td class="rk">${i + 1}</td><td class="l"><div class="tm">${chip(id)}<span>${T(id)}</span></div></td><td>${stats[id].record}</td><td>${F2(stats[id].pf)}</td></tr>`).join('')}
    </table>`).join('')}
  </div>
</section>`;

/* ----- the playoff race: the recap's seeding, clinches and bubble with
   the sheet's odds on the same rows, then movers and the Toilet Bowl ----- */
const flagTag = (f) => (f ? `<span class="fl ${f}">${f}</span>` : '');
let raceHtml = '';
if (recap.race) {
  const Rc = recap.race;
  const lastSpot = now.wildcards ? 'the last wild card' : 'the last playoff spot';
  const gap = Rc.bubble ? Rc.bubble.gap : 0;
  const bubble = Rc.bubble ? (gap > 0
    ? `${nameOf(Rc.bubble.lastIn)} hold ${lastSpot} by ${gap % 1 ? gap.toFixed(1) : gap} ${gap === 1 ? 'game' : 'games'} over ${nameOf(Rc.bubble.firstOut)}.`
    : `${nameOf(Rc.bubble.lastIn)} and ${nameOf(Rc.bubble.firstOut)} are level for ${lastSpot}; the tiebreakers decide it for now.`) : '';
  const changes = Rc.changes.filter((c) => c.what);
  const anyFlag = Rc.seeds.some((s) => s.flag);
  raceHtml = `<section class="sec">
    <h2>The Playoff Race <span class="h2s">${Rc.weeksLeft ? `${plural(Rc.weeksLeft, 'week')} left` : 'regular season over'}</span></h2>
    <table class="tbl race">
      <tr><th class="l" colspan="2">Seed</th><th>Record</th>${odds ? '<th>Title</th><th class="l bh">Playoff odds</th><th></th>' : ''}</tr>
      ${Rc.seeds.map((s) => `<tr class="${s.in ? '' : 'out'}${s.cut ? ' cut' : ''}">
        <td class="sd">${esc(s.chip)}</td>
        <td class="l"><div class="tm">${chip(s.id)}<span>${T(s.id)}</span>${flagTag(s.flag)}</div></td>
        <td>${s.record}</td>
        ${odds ? `<td>${titlePct(s.id)}</td><td class="l bh"><i class="bar big"><i style="width:${playoffBar(s.id)}%"></i></i></td><td class="pc">${playoffPct(s.id)}</td>` : ''}
      </tr>`).join('')}
    </table>
    <p class="fn">Above the line is the field as it stands.${bubble ? ` ${bubble}` : ''}${changes.length ? ` This week: ${changes.map((c) => `${nameOf(c.id)} ${c.what}`).join('; ')}.` : ''}${anyFlag && CLINCH ? ` <span class="key">${['z', 'x', 'e'].filter((f) => Rc.seeds.some((s) => s.flag === f)).map((f) => `${flagTag(f)} ${lower(CLINCH[f].title)}`).join(' · ')}</span>` : ''}</p>
  </section>`;
}
if (!PLAYOFF && !odds) omitted.push('playoff and title odds, Biggest Movers, Toilet Bowl Watch (this season\'s page has no odds engine)');

const moversHtml = movers.length ? `<section class="sec"><h2>Biggest Movers <span class="h2s">playoff odds, week on week</span></h2><div class="rows">
  ${movers.map(m => `<div>${chip(m.id)}<span class="nm">${T(m.id)}</span>
  <span class="vl ${m.delta >= 0 ? 'up' : 'dn'}">${m.delta >= 0 ? '+' : ''}${Math.round(m.delta * 100)} pts</span></div>`).join('')}
</div></section>` : '';

const toiletHtml = odds ? `<section class="sec"><h2>Toilet Bowl Watch <span class="h2s">chance of missing the playoffs</span></h2><div class="rows">
  ${E.TEAM_IDS.slice().sort((a, b) => odds[b].toilet - odds[a].toilet).slice(0, 4).map(id => `
    <div>${chip(id)}<span class="nm">${T(id)} <span class="sub">${stats[id].record}</span></span>
    <span class="vl" style="color:#637083">${toiletPct(id)}</span></div>`).join('')}
</div></section>` : '';

/* ----- next up: the recap's game of the week and the rest of the slate,
   with the odds beside each side where there are odds ----- */
let nextHtml = '';
if (recap.next && recap.next.games.length) {
  const X = recap.next, g = X.gotw;
  const rk = (n) => (n < 99 ? `#${n} · ` : '');
  const pct = (id) => (odds ? ` · ${playoffPct(id)}` : '');
  const sr = X.series;
  nextHtml = `<section class="sec">
    <h2>Next Up · Week ${X.week} ${X.rivalry ? '<span class="h2s">rivalry week</span>' : ''}</h2>
    ${g ? `<div class="gotw"><small>Game of the week</small>
      <div class="gw">${chip(g.a)}<b>${T(g.a)}</b> <span class="sub">${rk(g.ra)}${g.sa}${pct(g.a)}</span> <i>vs</i> ${chip(g.b)}<b>${T(g.b)}</b> <span class="sub">${rk(g.rb)}${g.sb}${pct(g.b)}</span></div>
      <p>${sr && sr.n ? (sr.a === sr.b ? `All square at ${recordText(sr.a, sr.b, sr.t)} all-time.`
        : `${nameOf(sr.a > sr.b ? g.a : g.b)} lead the all-time series ${recordText(Math.max(sr.a, sr.b), Math.min(sr.a, sr.b), sr.t)}.`) : 'Their first ever meeting.'}</p>
    </div>` : ''}
    <div class="rows">${X.games.filter((x) => x !== g).map((x) => `
      <div><span class="nm">${chip(x.a)} ${T(x.a)} <span class="sub">${x.sa}${pct(x.a)}</span> <i class="vs">vs</i> ${chip(x.b)} ${T(x.b)} <span class="sub">${x.sb}${pct(x.b)}</span></span></div>`).join('')}
    </div>
    ${odds ? '<p class="fn">Beside each side: power rank (game of the week), record and playoff odds.</p>' : ''}
    ${furtherOut.length ? `<p class="fn">Circle for Week ${furtherOut[0].w}: ${furtherOut.slice(0, 2).map((u) => `<b>${T(u.a)}</b> vs <b>${T(u.b)}</b> (${playoffPct(u.a)} / ${playoffPct(u.b)})`).join('; ')}.</p>` : ''}
  </section>`;
}

/* ----- the bracket so far (playoff weeks) ----- */
let bracketHtml = '';
if (PLAYOFF) {
  const weeks = [];
  for (let w = E.REGULAR_WEEKS + 1; w <= WEEK; w++) {
    const gs = R.gamesOfWeek(w);
    if (gs.length) weeks.push([w, gs]);
  }
  bracketHtml = `<section class="sec">
    <h2>The Bracket So Far</h2>
    <div class="brk">${weeks.map(([w, gs]) => `<div>
      <h3>Week ${w}</h3>
      <div class="rows">${gs.map((g) => {
        const [wi, ws, lo, ls] = g.as >= g.bs ? [g.a, g.as, g.b, g.bs] : [g.b, g.bs, g.a, g.as];
        return `<div><span class="nm"><span class="sub">${esc(g.label)}</span><br>${chip(wi)} <b>${T(wi)}</b> ${F2(ws)} <i class="vs">def.</i> ${chip(lo)} ${T(lo)} ${F2(ls)}</span></div>`;
      }).join('')}</div>
    </div>`).join('')}</div>
  </section>`;
  omitted.push('power rankings, season luck, playoff race, next week (regular-season sections)', 'The Panel (regular season only)');
}

/* ----- The Panel: every bullet it offers, nothing shed ----- */
const panelHtml = panelBullets.length ? `
<section class="panel">
  <div class="phead">
    <h2>The Panel</h2>
    <span>the week, argued out loud &mdash; every line computed from ${H.years[0]}&ndash;${SEASON} league data</span>
  </div>
  <div class="pcols">
    ${SEGMENTS.map(seg => {
      const rows = panelBullets.filter(x => x.seg === seg.id);
      if (!rows.length) return '';
      return `<div class="pcol"><h3>${seg.label}</h3><ul>${rows.map(r =>
        `<li>${r.html}</li>`).join('')}</ul></div>`;
    }).join('')}
  </div>
</section>` : '';
if (!PLAYOFF && H.empty) omitted.push('The Panel (no earlier season to compare against)');
if (!recap.hasBox) omitted.push('players of the week and lineup tiles (no slotted box score on file)');

const pair = (a, b) => (a && b ? `<div class="pair"><div>${a}</div><div>${b}</div></div>` : (a || b || ''));
const total = games.reduce((s, g) => s + g.as + g.bs, 0);

const html = `<!doctype html><meta charset="utf-8"><title>${SEASON} Week ${WEEK} Report</title>
<style>
  @page { size: letter; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: Inter, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
         color:#0b1726; font-size:8.7pt; line-height:1.36; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .mast { display:flex; align-items:flex-end; justify-content:space-between; gap:12px;
          border-bottom:2.5px solid #d71920; padding-bottom:5px; margin-bottom:9px; }
  .mast h1 { margin:0; font-size:18pt; letter-spacing:-.02em; }
  .mast .k { font-size:7pt; font-weight:900; letter-spacing:.16em; text-transform:uppercase; color:#637083; }
  .mast .r { text-align:right; font-size:7.6pt; color:#637083; }
  h2 { font-size:7.6pt; font-weight:900; letter-spacing:.13em; text-transform:uppercase;
       color:#1769e0; margin:0 0 5px; break-after:avoid; }
  h2 .h2s { font-weight:700; letter-spacing:.04em; text-transform:none; color:#8a95a2; margin-left:4px; }
  h3 { margin:0 0 3px; font-size:6.8pt; font-weight:900; letter-spacing:.13em; text-transform:uppercase; color:#d71920; break-after:avoid; }
  .sec { margin-top:11px; }
  /* Sections may run over a page; the pieces inside them (a row, a card, a
     bullet, a tile) may not, and a heading stays with what it heads. */
  .pair { display:grid; grid-template-columns:1fr 1fr; gap:16px; align-items:start; }
  .fn, .gotw, .lead { break-inside:avoid; break-before:avoid; }
  .lead { margin:2px 0 0; break-inside:avoid; }
  .lead .hl { font-size:15pt; line-height:1.15; letter-spacing:-.015em; text-transform:none; color:#0b1726; margin:0 0 3px; }
  .lead .dek { margin:0; font-size:9.6pt; color:#4a5768; }
  .lead .also { margin:5px 0 0; padding:0; list-style:none; display:flex; flex-wrap:wrap; gap:4px 6px; }
  .lead .also li { margin:0; padding:2px 7px; border:1px solid #dce3eb; border-radius:99px; font-size:7.6pt; font-weight:700; color:#33415a; }
  .written { break-inside:avoid; padding:8px 10px; border:1px solid #dce3eb; border-left:3px solid #1769e0; border-radius:6px; background:#f8fafc; }
  .written .wh { margin:0 0 4px; font-size:9.4pt; font-weight:800; }
  .written .wl { margin:0; padding-left:13px; columns:2; column-gap:18px; }
  .written .wl li { break-inside:avoid; margin-bottom:3px; }
  .scores { display:grid; grid-template-columns:repeat(3,1fr); gap:6px 8px; align-items:start; }
  .g { border:1px solid #dce3eb; border-radius:6px; overflow:hidden; break-inside:avoid; }
  .gh { font-size:6.4pt; font-weight:900; letter-spacing:.07em; text-transform:uppercase; color:#8a95a2;
        background:#f5f7fa; padding:3px 6px; border-bottom:1px solid #eef2f6; }
  .gh .tag { color:#d71920; }
  .pill { display:inline-block; padding:0 3px; border-radius:3px; font-size:5.6pt; font-weight:900;
          color:#fff; margin-right:3px; letter-spacing:.03em; vertical-align:1.2px; }
  .gs { display:flex; align-items:center; gap:5px; padding:3.5px 6px; }
  .gs.w { background:rgba(22,131,74,.07); }
  .gs.w .gn, .gs.w .gp { font-weight:900; color:#0b1726; }
  .gn { flex:1; min-width:0; font-size:8pt; color:#4a5768; }
  .gp { font-size:8.6pt; font-variant-numeric:tabular-nums; color:#637083; }
  .gy { margin:0; padding:3px 6px; font-size:7.6pt; color:#33415a; border-top:1px solid #eef2f6; }
  .gb { font-size:7pt; color:#637083; padding:3px 6px; border-top:1px solid #eef2f6; background:#fcfdfe; }
  .gb i { font-style:normal; margin:0 5px; color:#c3ccd6; }
  .chip { width:13px; height:13px; border-radius:3.5px; background:var(--c); display:inline-grid;
          place-items:center; font-size:7pt; flex:0 0 auto; vertical-align:-2px; }
  .tiles { display:grid; grid-template-columns:repeat(4,1fr); gap:5px; }
  .tile { border:1px solid #dce3eb; border-radius:6px; padding:4px 7px 5px; break-inside:avoid; }
  .tile small { display:block; font-size:6pt; font-weight:900; letter-spacing:.09em; text-transform:uppercase; color:#8a95a2; }
  .tile strong { display:block; font-size:8.2pt; font-weight:900; line-height:1.2; margin:1px 0; }
  .tile span { display:block; font-size:7.2pt; color:#637083; }
  ul { margin:0; padding-left:12px; }
  li { margin-bottom:3px; }
  b { color:#0b1726; }
  .notes { margin-top:6px; }
  .notes li { break-inside:avoid; }
  .rows > div { display:flex; align-items:baseline; gap:5px; padding:2.8px 0; border-bottom:1px solid #f0f3f7; break-inside:avoid; }
  .rows .nm { flex:1; min-width:0; }
  .rows .vl { font-variant-numeric:tabular-nums; font-weight:900; white-space:nowrap; }
  .rows .vs, .gw i { font-style:normal; color:#8a95a2; margin:0 3px; }
  .tg { flex:0 0 76px; font-size:5.8pt; font-weight:900; letter-spacing:.07em; text-transform:uppercase; color:#637083; }
  .tg.top { color:#1769e0; } .tg.bad { color:#d71920; } .tg.soft { color:#8a95a2; }
  .sub { color:#8a95a2; font-size:7.2pt; font-weight:400; }
  .tbl { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; }
  .tbl th { font-size:5.8pt; font-weight:900; letter-spacing:.08em; text-transform:uppercase; color:#8a95a2;
            text-align:right; padding:0 0 2px 6px; border-bottom:1px solid #dce3eb; white-space:nowrap; }
  .tbl td { text-align:right; padding:2.6px 0 2.6px 6px; border-bottom:1px solid #f0f3f7; white-space:nowrap; vertical-align:middle; }
  .tbl .l { text-align:left; white-space:normal; padding-left:0; }
  .tbl td.rk, .tbl td.sd { text-align:left; padding-left:0; padding-right:5px; font-weight:900; color:#637083; width:1%; }
  .tbl td.sd { font-size:6.6pt; }
  .tbl .tm { display:flex; align-items:center; gap:5px; }
  .tbl .tm span:nth-child(2) { font-weight:700; }
  .tbl tr { break-inside:avoid; }
  .mv { font-size:6.6pt; font-weight:900; color:#c3ccd6; } .mv.up { color:#16834a; } .mv.dn { color:#d71920; }
  .bar { display:block; height:3px; margin-top:2px; border-radius:99px; background:#e7ebf0; overflow:hidden; }
  .bar i { display:block; height:100%; background:#1769e0; border-radius:99px; }
  .bar.big { height:5px; margin:0; min-width:54px; }
  .tbl .bh { width:24%; padding-left:8px; }
  .tbl td.pc { font-weight:900; width:1%; }
  .race tr.cut td { border-bottom:1.5px solid #d71920; }
  .race tr.out td { color:#637083; }
  .fl { display:inline-grid; place-items:center; width:10px; height:10px; border-radius:3px; font-size:6pt; font-weight:900; color:#fff; background:#16834a; flex:0 0 auto; }
  .fl.x { background:#1769e0; } .fl.e { background:#8a95a2; }
  .fn { margin:5px 0 0; font-size:7.3pt; color:#637083; }
  .fn .key { white-space:normal; }
  .divs { display:grid; gap:8px; }
  .wide .divs { grid-template-columns:1fr 1fr; gap:16px; }
  .gotw { border:1px solid #dce3eb; border-radius:6px; padding:5px 8px; margin-bottom:4px; break-inside:avoid; }
  .gotw small { display:block; font-size:6pt; font-weight:900; letter-spacing:.09em; text-transform:uppercase; color:#d71920; }
  .gotw .gw { margin:2px 0; font-size:8.6pt; }
  .gotw .gw .chip, .rows .nm > .chip { margin-right:3px; }
  .gotw p { margin:0; font-size:7.4pt; color:#637083; }
  .brk { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; align-items:start; }
  .panel { margin-top:13px; padding-top:7px; border-top:2.5px solid #d71920; }
  .phead { display:flex; align-items:baseline; gap:8px; margin-bottom:5px; break-after:avoid; }
  .phead h2 { margin:0; font-size:8.4pt; color:#0b1726; }
  .phead span { font-size:6.8pt; color:#8a95a2; }
  .pcols { display:grid; grid-template-columns:repeat(3,1fr); gap:0 15px; align-items:start; }
  .pcol ul { margin:0; padding:0; list-style:none; }
  .pcol li { position:relative; margin:0 0 3.6px; padding-left:8px; font-size:7.6pt; line-height:1.34; break-inside:avoid; }
  .pcol li::before { content:"\\2023"; position:absolute; left:0; top:-.5px; color:#c3ccd6; }
  .pcol li b { font-weight:900; }
  .up { color:#16834a; } .dn { color:#d71920; }
</style>
<div class="mast">
  <div><div class="k">SLUH '22 Fantasy Football · ${SEASON} season</div><h1>Week ${WEEK} Report${PLAYOFF ? ' · Playoffs' : ''}</h1></div>
  <div class="r"><b>${plural(games.length, 'game')} · ${F2(total)} total points</b><br>the weekly recap and newsletter, in one</div>
</div>
${leadHtml}
${writtenHtml}
${gamesHtml}
${numbersHtml}
${pair(playersHtml, lineupHtml)}
${PLAYOFF ? bracketHtml + `<div class="wide">${standingsHtml}</div>` : pair(powerHtml, standingsHtml)}
${odds ? pair(raceHtml, moversHtml + toiletHtml) + nextHtml : pair(raceHtml, nextHtml)}
${panelHtml}`;

/* The source line prints in the bottom margin of every page, with the page
   number, rather than trailing the last section onto a sheet of its own. */
const footHtml = `<div style="width:100%;padding:0 0.48in;font:6.6pt Helvetica,Arial,sans-serif;color:#8a95a2;display:flex;justify-content:space-between;gap:12px">
  <span>League History · standings, seeding${odds ? ' and odds' : ''} computed by the ${SEASON} page's own rules, as of Week ${WEEK} · ${FABRICATED ? '<b>SAMPLE: player lines are fabricated for layout review, team scores are real</b>' : 'box scores as recorded'}</span>
  <span>${SEASON} Week ${WEEK} · page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
</div>`;

/* The season pages read this index to decide which weeks offer a download.
   It is rebuilt from the folder's own contents rather than appended to, so
   deleting a PDF and rebuilding is enough to withdraw the link, and a build
   that lands somewhere else can never claim a week it did not write. */
function writeNewsletterIndex(dir) {
  const index = {};
  for (const name of fs.readdirSync(dir)) {
    const m = /^SLUH22-(\d{4})-Week(\d{1,2})-Newsletter\.pdf$/.exec(name);
    if (!m) continue;
    (index[m[1]] = index[m[1]] || []).push(Number(m[2]));
  }
  for (const year of Object.keys(index)) index[year].sort((a, b) => a - b);
  fs.writeFileSync(path.join(dir, 'index.json'),
    `{\n${Object.keys(index).sort().map((y) => `  "${y}": [${index[y].join(', ')}]`).join(',\n')}\n}\n`);
  return index;
}

const pdfPath = path.join(OUT_DIR, `SLUH22-${SEASON}-Week${WEEK}-Newsletter.pdf`);
const chromium = await loadChromium();
const b = await chromium.launch();
/* Lay the page out at the width it prints at, so the overflow check below
   measures the same wrapping the PDF gets. */
const PRINT_W = Math.round(8.5 * 96 - 2 * 0.48 * 96);
const p = await b.newPage({ viewport: { width: PRINT_W, height: 1000 } });
await p.setContent(html, { waitUntil: 'networkidle' });
await p.emulateMedia({ media: 'print' });

/* Nothing may be cut off: every line wraps, and nothing is shed to fit. This
   names anything wider than the box it sits in, so a long team name or a
   table that outgrows its column fails the build rather than printing
   clipped. */
const overflowing = await p.evaluate(() => {
  const out = [];
  const limit = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.right > limit + 0.5 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible' && !el.matches('.bar, .bar i, .g')) {
      out.push(`${el.tagName.toLowerCase()}.${el.className}: ${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 50)}`);
    }
  }
  return out;
});

await p.pdf({ path: pdfPath, format: 'Letter', printBackground: true,
  margin: { top: '0.45in', bottom: '0.55in', left: '0.48in', right: '0.48in' },
  displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: footHtml });
await b.close();

const pages = (fs.readFileSync(pdfPath, 'latin1').match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
const published = writeNewsletterIndex(OUT_DIR);
console.log(JSON.stringify({ pdf: pdfPath, week: WEEK, season: SEASON, playoff: PLAYOFF, fake: FABRICATED,
  boxSource: BOX_FILE ? 'flag' : FABRICATED ? 'fabricated' : 'imported',
  pages, bytes: fs.statSync(pdfPath).size, overflowing,
  headline: recap.headline ? recap.headline.title : null,
  benchBlunders: blunders.length, panelBullets: panelBullets.length, odds: !!odds,
  omitted, published: Object.fromEntries(Object.entries(published).map(([y, w]) => [y, w.length])) }, null, 2));
if (overflowing.length) {
  console.error(`ERROR: ${overflowing.length} element(s) overflow their box — see "overflowing" above.`);
  process.exit(1);
}
