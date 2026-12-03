/* THE WEEK IN REVIEW, as data.

   This is the generator that used to live in 2026.html behind the Recap
   view. The view is gone (the recap now prints in the weekly report PDF), so
   the generator lives here, once, and build.mjs runs it against whichever
   season page it is building: a headline, every game with its story (an
   upset, a streak snapped, a score for the record books, the bench that
   would have won it), power rankings, the luck report, the players of the
   week, the lineup calls, the playoff race and next week's games.

   Nothing here is a projection: every story is told from scores already
   posted. "League history" means every season this league had played
   (league-data.js) before the one being built, plus that season up to and
   including the week, so an old week reads as it would have that Monday.
   Managers are followed by owner, so a history carries through a rename.

   createRecap(env) takes the season's own data and engine:
     SEASON, REGULAR_WEEKS, TEAM_IDS, teams, results, schedule,
     playoffResults ({ week: [[a, as, b, bs], ...] }), rivalryWeek,
     computeStats, buildPicture, fmt   - straight off the season page
     LEAGUE_DATA                       - league-data.js
     clinchText { z, x, e }            - how that season's page words a clinch
     playoffGamesOfWeek(week)          - optional: a playoff week's labelled
                                         games, where the labels come from the
                                         record (a finished season) rather
                                         than from the seeding (the live one)
   and returns { buildRecap(week, box), powerRankings, helpers }. `box` is the
   week's boxscores/<season>/week-<n>.json, or null. */
export function createRecap(env) {
  const { SEASON, REGULAR_WEEKS, TEAM_IDS, teams, results, schedule, computeStats, buildPicture, fmt, LEAGUE_DATA } = env;
  const playoffResults = env.playoffResults || {};
  const rivalryWeek = env.rivalryWeek == null ? null : env.rivalryWeek;
  const clinchText = env.clinchText || { z: "clinched a first-round bye", x: "clinched a playoff spot", e: "was eliminated from playoff contention" };
  const playedWeeks = Object.keys(results).map(Number).filter((w) => (results[w] || []).length).sort((a, b) => a - b);

  const LEAGUE_NAME = "SLUH '22";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plain = (id) => teams[id].name.replace(/\s+/g, " ").trim();
  const nameOf = (id) => esc(plain(id));
  const ordinal = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; };
  const ordWord = (n) => (n === 1 ? "" : `${ordinal(n)}-`);
  const recordText = (w, l, t) => (t ? `${w}–${l}–${t}` : `${w}–${l}`);
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const verbS = (name, verb) => (/s$/i.test(name) ? verb : `${verb}s`);   // "the Left Tacklers beat", "Game of Throws beats"
  const posLabel = (pos) => (pos === "DST" ? "D/ST" : pos);
  const poss = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);   // "the Left Tacklers'", "Jared's Pack Attack's"

  /* The playoff weeks' games, labelled from the bracket the regular season
     seeded. A game between two playoff teams is the winner's bracket, any
     other the Toilet Bowl; Week 17's winner's-bracket game between the two
     semifinal winners is the final. */
  function playoffGamesOfWeek(week) {
    const games = playoffResults[week] || [];
    if (!games.length) return [];
    const field = new Set(buildPicture(REGULAR_WEEKS).playoffField);
    const wonSemi = new Set();
    (playoffResults[16] || []).forEach(([a, as, b, bs]) => {
      if (field.has(a) && field.has(b) && as !== bs) wonSemi.add(as > bs ? a : b);
    });
    return games.map(([a, as, b, bs]) => {
      const winners = field.has(a) && field.has(b);
      const final = winners && week === 17 && wonSemi.has(a) && wonSemi.has(b);
      const label = winners
        ? (week === 15 ? "Playoffs · Round 1" : week === 16 ? "Playoffs · Semifinal" : final ? "Championship" : "Third-place game")
        : (week === 15 ? "Toilet Bowl · Opening round" : week === 16 ? "Toilet Bowl · Survival game" : "Toilet Bowl · Last-place game");
      return { a, as, b, bs, label, final, lastPlace: !winners && week === 17, consolation: !winners };
    }).sort((x, y) => (x.consolation === y.consolation ? (y.final ? 1 : 0) - (x.final ? 1 : 0) : x.consolation ? 1 : -1));
  }

  // A week's played games: the regular season's, or the playoffs'.
  function gamesOfWeek(w) {
    if (w <= REGULAR_WEEKS) return (results[w] || []).map(([a, as, b, bs]) => ({ a, as, b, bs, label: w === rivalryWeek ? "Rivalry week" : "", final: false }));
    return env.playoffGamesOfWeek ? env.playoffGamesOfWeek(w) : playoffGamesOfWeek(w);
  }

  /* Every game this league has played, all seasons, as owners (so a
     manager's history follows them from team name to team name). */
  let historyGames = null;
  function leagueGames() {
    if (historyGames) return historyGames;
    historyGames = [];
    const data = LEAGUE_DATA || null;
    if (data) {
      data.seasons.filter((s) => s.year !== SEASON).forEach((s) => {
        const owner = (id) => (s.teams[id] ? s.teams[id].ownerId : null);
        const push = (week, a, as, b, bs, playoff) => {
          const oa = owner(a), ob = owner(b);
          if (oa && ob) historyGames.push({ year: s.year, week, oa, ob, as, bs, playoff });
        };
        s.regularGames.forEach((g) => push(g.week, g.a, g.aScore, g.b, g.bScore, false));
        s.postseasonGames.forEach((g) => push(g.week, g.a, g.aScore, g.b, g.bScore, true));
        (data.thirdPlaceGames || []).filter((g) => g.year === s.year)
          .forEach((g) => push(g.week, g.winner, g.winScore, g.loser, g.loseScore, true));
      });
    }
    Object.keys(results).map(Number).forEach((w) => (results[w] || []).forEach(([a, as, b, bs]) => {
      historyGames.push({ year: SEASON, week: w, oa: teams[a].ownerId, ob: teams[b].ownerId, as, bs, playoff: false });
    }));
    Object.keys(playoffResults).map(Number).forEach((w) => (playoffResults[w] || []).forEach(([a, as, b, bs]) => {
      historyGames.push({ year: SEASON, week: w, oa: teams[a].ownerId, ob: teams[b].ownerId, as, bs, playoff: true });
    }));
    return historyGames;
  }

  /* All-play: every team against every other team's score, week by week,
     across the regular-season weeks from..through. */
  function allPlay(through, from = 1) {
    const out = Object.fromEntries(TEAM_IDS.map((id) => [id, { w: 0, n: 0 }]));
    playedWeeks.filter((w) => w >= from && w <= through).forEach((w) => {
      const sc = [];
      (results[w] || []).forEach(([a, as, b, bs]) => { sc.push([a, as]); sc.push([b, bs]); });
      sc.forEach(([id, p]) => sc.forEach(([o, q]) => {
        if (o === id) return;
        out[id].n++;
        out[id].w += p > q ? 1 : p === q ? 0.5 : 0;
      }));
    });
    return out;
  }

  /* Power rankings through a week: all-play win rate (how a team would
     fare against everyone, every week) counts most, then the actual
     record, the last three weeks' all-play, and points per game. */
  const powerCache = {};
  function powerRankings(through) {
    if (through < 1) return null;
    if (powerCache[through]) return powerCache[through];
    const st = computeStats(through);
    const ap = allPlay(through);
    const recent = allPlay(through, Math.max(1, through - 2));
    const live = TEAM_IDS.filter((id) => st[id].gp);
    const pfgs = live.map((id) => st[id].pfg);
    const lo = Math.min(...pfgs), hi = Math.max(...pfgs);
    const rows = live.map((id) => {
      const apPct = ap[id].n ? ap[id].w / ap[id].n : 0;
      const rcPct = recent[id].n ? recent[id].w / recent[id].n : apPct;
      const pts = hi > lo ? (st[id].pfg - lo) / (hi - lo) : 0.5;
      const h2h = st[id].form.reduce((n, r) => n + (r === "W" ? 1 : r === "T" ? 0.5 : 0), 0);
      const expected = apPct * st[id].form.length;
      return {
        id, score: 100 * (0.4 * apPct + 0.25 * st[id].pct + 0.2 * rcPct + 0.15 * pts),
        record: st[id].record, pf: st[id].pf, pfg: st[id].pfg, apPct, rcPct,
        apRecord: recordText(Math.round(ap[id].w), Math.round(ap[id].n - ap[id].w)),
        luck: h2h - expected,
      };
    }).sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => { r.rank = i + 1; });
    powerCache[through] = rows;
    return rows;
  }

  // A team's current run, with last season's carried in (see STREAK_CARRIED_IN).
  const runOf = (line) => (line.streak ? { kind: line.streak.type, n: line.streak.count } : { kind: null, n: 0 });

  /* Lineups, from the week's box scores: what each team scored, the best it
     could have set from everyone on its roster but IR, and its costliest
     benching. The same rules as Ask the League's lineup numbers: the
     week's slots are the fullest lineup anyone set, a FLEX takes a RB, WR
     or TE, and a player who went negative is better left out. */
  const FLEX_POS = new Set(["RB", "WR", "TE"]);
  const slotFits = (slot, pos) => (slot === "FLEX" ? FLEX_POS.has(pos) : slot === "D/ST" ? pos === "DST" : slot === pos);
  function lineupWeek(box) {
    if (!box || !box.games) return null;
    let slots = [];
    box.games.forEach((g) => Object.values(g.lineups).forEach((lu) => {
      const s = lu.filter((p) => p.starter).map((p) => p.slot);
      if (s.length > slots.length) slots = s;
    }));
    const order = slots.filter((s) => s !== "FLEX").concat(slots.filter((s) => s === "FLEX"));
    const rows = [];
    box.games.forEach((g) => {
      [[g.home, g.homeScore, g.awayScore], [g.away, g.awayScore, g.homeScore]].forEach(([teamId, own, opp]) => {
        if (!teams[teamId]) return;
        const lu = g.lineups[teamId] || [];
        const starters = lu.filter((p) => p.starter);
        const actual = starters.reduce((n, p) => n + (p.pts || 0), 0);
        const pool = lu.filter((p) => p.slot !== "IR");
        let best = 0;
        order.forEach((slot) => {
          let pick = -1;
          pool.forEach((p, i) => { if (slotFits(slot, p.pos) && (pick < 0 || p.pts > pool[pick].pts)) pick = i; });
          if (pick >= 0) { best += Math.max(0, pool[pick].pts || 0); pool.splice(pick, 1); }
        });
        const optimal = Math.max(best, actual);
        let blunder = null;
        lu.filter((p) => p.slot === "BE").forEach((b) => starters.forEach((s) => {
          if (!slotFits(s.slot, b.pos)) return;
          const cost = (b.pts || 0) - (s.pts || 0);
          if (cost > 0 && (!blunder || cost > blunder.cost)) blunder = { cost, benched: b, started: s };
        }));
        rows.push({ teamId, actual, optimal, left: optimal - actual, blunder, costGame: own < opp && optimal > opp });
      });
    });
    return { rows: rows.sort((x, y) => y.left - x.left), byTeam: Object.fromEntries(rows.map((r) => [r.teamId, r])) };
  }

  function buildRecap(week, box) {
    const playoff = week > REGULAR_WEEKS;
    const games = gamesOfWeek(week);
    const lw = lineupWeek(box);
    const oid = (id) => teams[id].ownerId;

    /* ---- the week's scores ---------------------------------------- */
    const scores = [];
    games.forEach((g) => {
      scores.push({ id: g.a, pts: g.as, opp: g.b, oppPts: g.bs, game: g });
      scores.push({ id: g.b, pts: g.bs, opp: g.a, oppPts: g.as, game: g });
    });
    const single = scores;
    single.forEach((s) => {
      s.ap = single.reduce((n, o) => n + (o === s ? 0 : o.pts < s.pts ? 1 : o.pts === s.pts ? 0.5 : 0), 0);
      s.apOf = single.length - 1;
      s.rank = 1 + single.filter((o) => o.pts > s.pts).length;
    });
    const byPts = single.slice().sort((x, y) => y.pts - x.pts);
    const total = single.reduce((n, s) => n + s.pts, 0);
    const avg = single.length ? total / single.length : 0;
    const sorted = single.map((s) => s.pts).sort((x, y) => x - y);
    const median = sorted.length ? (sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2) : 0;

    /* ---- league history, as it stood that week ---------------------- */
    const H = leagueGames();
    const upTo = (g) => g.year < SEASON || (g.year === SEASON && g.week <= week);
    const before = (g) => g.year < SEASON || (g.year === SEASON && g.week < week);
    const histScores = [], seasonScores = [], histMargins = [];
    H.forEach((g) => {
      if (!upTo(g)) return;
      histScores.push(g.as, g.bs);
      histMargins.push(Math.abs(g.as - g.bs));
      if (g.year === SEASON) seasonScores.push(g.as, g.bs);
    });
    const yearsOfHistory = new Set(H.filter(upTo).map((g) => g.year)).size;
    const highRank = (p) => 1 + histScores.filter((x) => x > p).length;
    const lowRank = (p) => 1 + histScores.filter((x) => x < p).length;
    const marginRank = (m) => 1 + histMargins.filter((x) => x > m).length;
    const seasonHigh = (p) => week > 1 && seasonScores.every((x) => x <= p);
    function series(oa, ob) {
      const s = { a: 0, b: 0, t: 0, lastA: null, lastB: null };
      H.forEach((g) => {
        if (!before(g)) return;
        const m = g.oa === oa && g.ob === ob ? [g.as, g.bs] : g.oa === ob && g.ob === oa ? [g.bs, g.as] : null;
        if (!m) return;
        if (m[0] > m[1]) { s.a++; s.lastA = g.year; } else if (m[0] < m[1]) { s.b++; s.lastB = g.year; } else s.t++;
      });
      s.n = s.a + s.b + s.t;
      return s;
    }
    const careerWins = (owner, pred) => H.reduce((n, g) => n + (pred(g) && ((g.oa === owner && g.as > g.bs) || (g.ob === owner && g.bs > g.as)) ? 1 : 0), 0);

    /* ---- records and form, before and after the week --------------- */
    const statsBefore = !playoff ? computeStats(Math.max(0, week - 1)) : null;
    const statsAfter = computeStats(Math.min(week, REGULAR_WEEKS));
    const lineupOf = (id) => (lw && lw.byTeam[id]) || null;

    /* ---- the players ----------------------------------------------- */
    const lineups = {};
    ((box && box.games) || []).forEach((g) => Object.entries(g.lineups).forEach(([id, list]) => { if (teams[id]) lineups[id] = list; }));
    const starters = [], bench = [];
    Object.entries(lineups).forEach(([id, list]) => list.forEach((p) => {
      if (p.slot === "IR") return;
      (p.starter ? starters : bench).push({ ...p, teamId: id });
    }));
    starters.sort((a, b) => b.pts - a.pts);
    bench.sort((a, b) => b.pts - a.pts);
    const topOf = (id) => (lineups[id] || []).filter((p) => p.starter).sort((a, b) => b.pts - a.pts)[0] || null;
    const POS = ["QB", "RB", "WR", "TE", "K", "DST"];
    const byPos = POS.map((pos) => starters.find((p) => p.pos === pos)).filter(Boolean);
    const duds = starters.filter((p) => ["QB", "RB", "WR", "TE"].includes(p.pos)).sort((a, b) => a.pts - b.pts);

    /* ---- every game, with its story ---------------------------------- */
    const notesFor = [];
    const gameStories = games.map((g) => {
      const tie = g.as === g.bs;
      const [w, ws, l, ls] = g.as >= g.bs ? [g.a, g.as, g.b, g.bs] : [g.b, g.bs, g.a, g.as];
      const m = ws - ls;
      const W = plain(w), L = plain(l);
      const notes = [];   // { pri, note, head: a headline it could carry, kind }
      const add = (pri, note, head, kind = "") => notes.push({ pri, note, head, kind });
      const verb = tie ? "tied" : m < 2 ? "edged" : m < 12 ? "beat" : m < 35 ? "handled" : "crushed";
      const line = tie ? `${W} and ${L} tied at ${fmt(ws)}` : `${W} ${verb} ${L}, ${fmt(ws)}–${fmt(ls)}`;
      if (g.final && !tie) add(100, `${W} are champions`, { title: `${W} are champions`, dek: `${W} beat ${L} ${fmt(ws)}–${fmt(ls)} in the final.` }, "title");
      if (g.lastPlace && !tie) add(90, `${L} finish last`, { title: `${L} finish last`, dek: `Lost the last-place game to ${W}, ${fmt(ws)}–${fmt(ls)}.` }, "last");
      if (!tie) {
        const hr = highRank(ws);
        if (hr === 1 && yearsOfHistory > 1) add(95, `The highest score in league history`, { title: `${W} hang ${fmt(ws)} on ${L}`, dek: `The highest score in the league's ${plural(yearsOfHistory, "season")}.` }, "high");
        else if (hr <= 5 && yearsOfHistory > 1) add(78, `The ${ordinal(hr)}-highest score in league history`, { title: `${W} put up ${fmt(ws)}`, dek: `The ${ordinal(hr)}-highest score in league history, in a win over ${L}.` }, "high");
        else if (seasonHigh(ws)) add(55, `A season-high score`, { title: `${W} drop a season-high ${fmt(ws)}`, dek: `${L} were the ones in the way, ${fmt(ws)}–${fmt(ls)}.` }, "high");
        const lr = lowRank(ls);
        if (lr <= 3 && yearsOfHistory > 1) add(70, `${poss(L)} ${fmt(ls)} is the ${ordWord(lr)}lowest score in league history`, { title: `${L} manage just ${fmt(ls)}`, dek: `The ${ordWord(lr)}lowest score in league history.` }, "low");
        const mr = marginRank(m);
        if (mr <= 3 && yearsOfHistory > 1) add(76, `The ${ordWord(mr)}biggest blowout in league history`, { title: `${W} crush ${L} by ${fmt(m)}`, dek: `The ${ordWord(mr)}biggest margin the league has seen.` }, "margin");
        else if (m >= 50) add(30, "", { title: `${W} rout ${L}`, dek: `A ${fmt(m)}-point win, ${fmt(ws)}–${fmt(ls)}.` }, "margin");
        if (m < 2) add(64, "", { title: `${W} survive ${L} by ${fmt(m)}`, dek: `${fmt(ws)}–${fmt(ls)}, the week's closest finish.` }, "close");
      }
      if (statsBefore && !tie) {
        const bw = statsBefore[w], bl = statsBefore[l];
        if (bw.gp >= 3 && bl.gp >= 3 && bl.pct - bw.pct >= 0.25) {
          add(74 + Math.round(40 * (bl.pct - bw.pct)), `An upset: ${bw.record} over ${bl.record}`, { title: `${W} stun ${L}`, dek: `${W} (${bw.record}) took down ${L} (${bl.record}), ${fmt(ws)}–${fmt(ls)}.` }, "upset");
        }
        const sl = runOf(bl), sw = runOf(bw);
        if (sl.kind === "W" && sl.n >= 3) add(66 + sl.n, `Snapped ${poss(L)} ${sl.n}-game winning streak`, { title: `${W} end ${poss(L)} ${sl.n}-game run`, dek: `${fmt(ws)}–${fmt(ls)}.` }, "streak");
        if (sw.kind === "L" && sw.n >= 3) add(56 + sw.n, `Ended a ${sw.n}-game losing streak`, { title: `${W} snap a ${sw.n}-game skid`, dek: `${verbS(W, "beat")} ${L}, ${fmt(ws)}–${fmt(ls)}.` }, "streak");
        const aw = runOf(statsAfter[w]), al = runOf(statsAfter[l]);
        if (aw.kind === "W" && aw.n >= 4) add(40 + aw.n, `${aw.n} wins in a row for ${W}`, aw.n >= 6 ? { title: `${W} make it ${aw.n} straight`, dek: `${verbS(W, "beat")} ${L}, ${fmt(ws)}–${fmt(ls)}.` } : null, "streak");
        if (al.kind === "L" && al.n >= 4) add(36 + al.n, `${al.n} losses in a row for ${L}`, null, "streak");
      }
      // The rivalry, owner against owner, every season.
      if (!tie) {
        const sr = series(oid(w), oid(l));
        if (!sr.n && yearsOfHistory > 1) add(20, `Their first ever meeting`);
        else if (!sr.a && sr.n >= 3) add(68, `${poss(W)} first win over ${L} in ${sr.n + 1} tries`, { title: `${W} finally beat ${L}`, dek: `A first win in ${sr.n + 1} meetings, ${fmt(ws)}–${fmt(ls)}.` }, "series");
        else if (sr.lastA && sr.lastA < SEASON - 1) add(52, `${poss(W)} first win over ${L} since ${sr.lastA}`);
        else if (sr.n >= 2) {
          const a = sr.a + 1, b = sr.b;
          add(22, a > b ? `${W} lead the all-time series ${recordText(a, b, sr.t)}` : a === b ? `The all-time series is tied ${recordText(a, b, sr.t)}` : `${L} still lead the all-time series ${recordText(b, a, sr.t)}`);
        }
        const now = careerWins(oid(w), before) + 1;
        if (now % 25 === 0) add(60, `${poss(teams[w].owner)} ${ordinal(now)} career win`, { title: `${teams[w].owner} reaches ${now} wins`, dek: `${verbS(W, "beat")} ${L} for career win number ${now}.` }, "milestone");
      }
      // Luck, and the bench.
      const sw2 = single.find((s) => s.id === w), sl2 = single.find((s) => s.id === l);
      if (!tie && sw2 && sw2.apOf >= 5 && sw2.ap / sw2.apOf < 0.35) add(50, `${W} won with only the week's ${ordinal(sw2.rank)}-best score`);
      if (!tie && sl2 && sl2.apOf >= 5 && sl2.ap / sl2.apOf > 0.65) add(53, `${L} lost with the week's ${ordWord(sl2.rank)}highest score`);
      const lu = lineupOf(l);
      if (!tie && lu && lu.costGame) add(62, `${poss(L)} best lineup would have scored ${fmt(lu.optimal)} and won`, { title: `${poss(L)} bench costs them`, dek: `Their best lineup would have scored ${fmt(lu.optimal)} to ${poss(W)} ${fmt(ws)}.`, weight: lu.optimal - ws }, "bench");
      notes.sort((a, b) => b.pri - a.pri);
      notes.forEach((n) => { if (n.head) notesFor.push({ ...n.head, pri: n.pri + (n.kind === "margin" ? m / 100 : 0) + (n.head.weight || 0) / 100, kind: n.kind }); });
      return {
        a: g.a, as: g.as, b: g.b, bs: g.bs, w, l, ws, ls, tie, label: g.label, final: g.final, consolation: g.consolation,
        line, notes: notes.filter((n) => n.note).slice(0, 2).map((n) => n.note),
        stars: [topOf(g.a), topOf(g.b)],
      };
    });

    /* ---- power rankings and luck ------------------------------------ */
    const power = !playoff ? powerRankings(week) : null;
    const prev = !playoff && week > 1 ? powerRankings(week - 1) : null;
    if (power) power.forEach((r) => {
      const p = prev && prev.find((x) => x.id === r.id);
      r.move = p ? p.rank - r.rank : 0;
    });
    const luckSeason = power ? power.slice().sort((a, b) => b.luck - a.luck) : [];
    const winners = single.filter((s) => s.pts > s.oppPts), losers = single.filter((s) => s.pts < s.oppPts);
    const luckyWin = winners.slice().sort((a, b) => a.ap - b.ap)[0] || null;
    const unluckyLoss = losers.slice().sort((a, b) => b.ap - a.ap)[0] || null;
    const toughest = single.slice().sort((a, b) => b.oppPts - a.oppPts)[0] || null;

    /* ---- lineups ------------------------------------------------------ */
    const lrows = lw ? lw.rows.filter((r) => single.some((s) => s.id === r.teamId)) : [];
    const eff = (r) => (r.optimal ? r.actual / r.optimal : 1);
    const lineup = lrows.length ? {
      best: lrows.slice().sort((a, b) => eff(b) - eff(a))[0],
      worst: lrows.slice().sort((a, b) => b.left - a.left)[0],
      perfect: lrows.filter((r) => r.left < 0.005).map((r) => r.teamId),
      left: lrows.reduce((n, r) => n + r.left, 0),
      cost: lrows.filter((r) => r.costGame).map((r) => r.teamId),
      blunder: lrows.filter((r) => r.blunder && r.blunder.cost > 0).sort((a, b) => b.blunder.cost - a.blunder.cost)[0] || null,
      eff,
    } : null;

    /* ---- the playoff race --------------------------------------------- */
    let race = null;
    if (!playoff) {
      const pic = buildPicture(week);
      const was = week > 1 ? buildPicture(week - 1) : null;
      /* Who holds the last spot and who is first out. 2025 on, that is the
         second wild card against the page's own `firstOut`. The seasons with
         one league-wide seeding (2021 to 2023) cut between the last seed and
         the best team outside. 2024 seeded three from each division, so there
         is no single line to draw and no bubble is reported. */
      const fieldOrder = pic.runnersUp && pic.wildcards
        ? [...pic.champs.map((c) => c.id), ...pic.runnersUp.map((r) => r.id), ...pic.wildcards]
        : pic.playoffField.slice();
      const lastIn = pic.wildcards ? pic.wildcards[1] : pic.sides ? null : fieldOrder[fieldOrder.length - 1];
      const firstOut = pic.wildcards ? pic.firstOut : pic.sides ? null : pic.toiletSeeds[0];
      const changes = [];
      TEAM_IDS.forEach((id) => {
        const f = pic.flags[id], o = was ? was.flags[id] : null;
        if (f === o) return;
        if (f === "z") changes.push({ id, what: clinchText.z });
        else if (f === "x") changes.push({ id, what: clinchText.x });
        else if (f === "e") changes.push({ id, what: clinchText.e });
      });
      // The field in seed order, then everyone outside it in Toilet Bowl
      // seed order.
      const order = [...fieldOrder, ...pic.toiletSeeds];
      const st = pic.stats;
      race = {
        seeds: order.map((id, i) => ({ id, chip: (pic.seedLabels[id] || {}).chip || "", record: st[id].record, flag: pic.flags[id] || "", in: i < pic.playoffField.length, cut: i === pic.playoffField.length - 1 })),
        bubble: lastIn && firstOut ? { lastIn, firstOut, gap: ((st[lastIn].wins - st[firstOut].wins) + (st[firstOut].losses - st[lastIn].losses)) / 2 } : null,
        changes,
        weeksLeft: REGULAR_WEEKS - week,
      };
      race.changes.filter((c) => c.what).forEach((c) => notesFor.push({
        kind: `race-${c.id}`,
        pri: c.what.includes("eliminated") ? 48 : 58,
        title: c.what.includes("eliminated") ? `${plain(c.id)} are out` : `${plain(c.id)} ${c.what.replace("clinched", "clinch")}`,
        dek: c.what.includes("eliminated") ? `${plain(c.id)} can no longer reach the playoffs.` : `With ${plural(race.weeksLeft, "week")} of the regular season left.`,
      }));
    }

    /* ---- next week --------------------------------------------------- */
    let next = null;
    const nextWeek = week + 1;
    if (!playoff && nextWeek <= REGULAR_WEEKS && (schedule[nextWeek] || []).length) {
      const rank = (id) => (power ? (power.find((r) => r.id === id) || { rank: 99 }).rank : 99);
      const games2 = schedule[nextWeek].map(([a, b]) => ({ a, b, ra: rank(a), rb: rank(b), sa: statsAfter[a].record, sb: statsAfter[b].record }));
      const gotw = games2.slice().sort((x, y) => (x.ra + x.rb) - (y.ra + y.rb) || Math.abs(x.ra - x.rb) - Math.abs(y.ra - y.rb))[0];
      const sr = gotw ? series(oid(gotw.a), oid(gotw.b)) : null;
      next = { week: nextWeek, games: games2, gotw, series: sr, rivalry: nextWeek === rivalryWeek };
    }

    /* ---- the headline ------------------------------------------------ */
    notesFor.sort((a, b) => b.pri - a.pri);
    const kinds = new Set();
    const heads = notesFor.filter((h) => { if (h.kind && kinds.has(h.kind)) return false; kinds.add(h.kind); return true; });
    let headline = heads[0] || null;
    if (!headline && byPts.length) {
      const t = byPts[0];
      headline = { title: `${plain(t.id)} lead the week with ${fmt(t.pts)}`, dek: `${t.pts > t.oppPts ? `${verbS(plain(t.id), "beat")}` : "Still lost to"} ${plain(t.opp)}, ${fmt(t.pts)}–${fmt(t.oppPts)}.` };
    }
    const alsoNotes = heads.slice(1, 4).map((n) => n.title);

    return {
      week, season: SEASON, league: LEAGUE_NAME, playoff, hasBox: !!(box && box.games),
      headline, also: alsoNotes,
      games: gameStories,
      numbers: {
        avg, median, total, high: byPts[0] || null, low: byPts[byPts.length - 1] || null,
        luckyWin, unluckyLoss, toughest,
        luckiest: luckSeason[0] || null, unluckiest: luckSeason[luckSeason.length - 1] || null,
      },
      power,
      players: {
        mvp: starters[0] || null,
        byPos,
        bench: bench[0] || null,
        dud: duds[0] && duds[0].pts < 5 ? duds[0] : null,
      },
      lineup,
      race, next,
    };
  }

  return { buildRecap, powerRankings, gamesOfWeek, helpers: { esc, plain, nameOf, ordinal, recordText, plural, verbS, posLabel, poss, slotFits } };
}
