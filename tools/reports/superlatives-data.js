/* Everything the season superlatives report measures, worked out from the
   repo: league-data.js (2021-25), the live season page, boxscores/ and the
   draft file. No number in the report is typed in by hand.

     const D = require("./superlatives-data.js")(outDir)

   `outDir` is where weekly.sh leaves impact.json, the injury report's data. It
   is optional: without it the injury lines are left out.

   "History" is every regular season since 2021. Teams of the two managers who
   left after 2021 hold no marks here (their games still count for whoever
   played them), which is the rule the other reports follow. */
const fs = require("fs");
const path = require("path");

const YEAR = 2026;
const REPO = path.resolve(__dirname, "../..");

module.exports = function build(outDir) {
  global.window = {};
  eval(fs.readFileSync(`${REPO}/league-data.js`, "utf8").replace("const LEAGUE_DATA", "global.LEAGUE_DATA"));
  const LD = global.LEAGUE_DATA;
  const page = fs.readFileSync(`${REPO}/${YEAR}.html`, "utf8");
  const results = eval("(" + page.match(/const results = (\{[\s\S]*?\n    \});/)[1] + ")");
  const REGULAR = +page.match(/const REGULAR_WEEKS = (\d+)/)[1];
  const teamsNow = {};
  for (const m of page.matchAll(/^\s+(\w+):\s*\{ name: "([^"]+)"[^\n]*ownerId: "(\w+)", owner: "([^"]+)",\s*division: "(\w+)"/gm)) {
    teamsNow[m[1]] = { name: m[2], ownerId: m[3], owner: m[4], division: m[5] };
  }
  const bet = {};
  for (const m of page.matchAll(/(Xavier|Ignatius):\s*\{ bettor: "([^"]+)"/g)) bet[m[1]] = m[2];

  const clean = (s) => s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\s+/g, " ").trim();
  const current = (team) => !!LD.owners[team.ownerId];

  const gamesNow = [];
  for (const w in results) for (const [a, as, b, bs] of results[w]) gamesNow.push({ week: +w, a, aScore: as, b, bScore: bs });
  const seasons = [...LD.seasons, { year: YEAR, teams: teamsNow, regularGames: gamesNow, postseasonGames: [] }];
  const weeksPlayed = Math.max(...gamesNow.map((g) => g.week));

  /* ---------- team-games: one row per team per regular-season game ---------- */
  const TG = [];
  for (const s of seasons) {
    const byWeek = {};
    for (const g of s.regularGames) (byWeek[g.week] = byWeek[g.week] || []).push(g.aScore, g.bScore);
    for (const g of s.regularGames) {
      for (const [t, pf, o, pa] of [[g.a, g.aScore, g.b, g.bScore], [g.b, g.bScore, g.a, g.aScore]]) {
        const sc = byWeek[g.week];
        TG.push({
          y: s.year, week: g.week, t, opp: o, pf, pa, m: pf - pa, won: pf > pa,
          name: clean(s.teams[t].name), owner: s.teams[t].owner, ownerId: s.teams[t].ownerId,
          oppName: clean(s.teams[o].name), oppOwner: s.teams[o].owner,
          cur: current(s.teams[t]), oppCur: current(s.teams[o]),
          div: s.teams[t].division, oppDiv: s.teams[o].division,
          rank: sc.filter((x) => x > pf).length + 1, n: sc.length,
          apw: sc.filter((x) => x < pf).length, apl: sc.filter((x) => x > pf).length,
        });
      }
    }
  }
  const oppRow = (g) => TG.find((x) => x.y === g.y && x.week === g.week && x.t === g.opp);

  /* ---------- team-seasons ---------- */
  const byKey = {};
  for (const g of TG) {
    const k = g.y + "|" + g.t;
    (byKey[k] = byKey[k] || { y: g.y, t: g.t, name: g.name, owner: g.owner, ownerId: g.ownerId, cur: g.cur, g: [] }).g.push(g);
  }
  const run = (g, test) => { let c = 0, best = 0, at = 0; for (const x of g) { if (test(x)) { c++; if (c > best) { best = c; at = x.week - c + 1; } } else c = 0; } return { best, at }; };
  const lead = (g, test) => { let c = 0; for (const x of g) { if (test(x)) c++; else break; } return c; };
  const sum = (a, f) => a.reduce((x, v) => x + f(v), 0);
  const ALL = Object.values(byKey);
  for (const s of ALL) {
    s.g.sort((a, b) => a.week - b.week);
    s.G = s.g.length;
    s.w = s.g.filter((g) => g.won).length; s.l = s.G - s.w;
    s.pf = sum(s.g, (g) => g.pf); s.pa = sum(s.g, (g) => g.pa); s.diff = s.pf - s.pa;
    s.apw = sum(s.g, (g) => g.apw); s.apl = sum(s.g, (g) => g.apl); s.ap = s.apw / (s.apw + s.apl);
    s.wae = s.w - s.ap * s.G;
    s.sd = Math.sqrt(sum(s.g, (g) => (g.pf - s.pf / s.G) ** 2) / s.G);
    s.max = Math.max(...s.g.map((g) => g.pf)); s.min = Math.min(...s.g.map((g) => g.pf));
    s.highs = s.g.filter((g) => g.rank === 1).length; s.lows = s.g.filter((g) => g.rank === g.n).length;
    s.sub100 = s.g.filter((g) => g.pf < 100).length;
    s.over120 = s.g.filter((g) => g.pf >= 120).length; s.over170 = s.g.filter((g) => g.pf >= 170).length;
    s.winRun = run(s.g, (g) => g.won); s.lossRun = run(s.g, (g) => !g.won);
    s.startL = lead(s.g, (g) => !g.won); s.startW = lead(s.g, (g) => g.won);
    const close = s.g.filter((g) => Math.abs(g.m) < 5);
    s.closeW = close.filter((g) => g.won).length; s.closeL = close.length - s.closeW;
    s.avgWin = s.w ? sum(s.g.filter((g) => g.won), (g) => g.m) / s.w : 0;
    s.avgLoss = s.l ? sum(s.g.filter((g) => !g.won), (g) => -g.m) / s.l : 0;
    const dv = s.g.filter((g) => g.div && g.div === g.oppDiv), nd = s.g.filter((g) => g.div && g.div !== g.oppDiv);
    s.divW = dv.filter((g) => g.won).length; s.divL = dv.length - s.divW;
    s.outW = nd.filter((g) => g.won).length; s.outL = nd.length - s.outW;
    s.badBeats = s.g.filter((g) => !g.won && g.rank <= 3).length;
    s.seq = s.g.map((g) => (g.won ? "W" : "L")).join("");
  }
  const SS = ALL.filter((s) => s.cur);                // every team-season that can hold a mark
  const NOW = SS.filter((s) => s.y === YEAR), PAST = SS.filter((s) => s.y < YEAR);
  const now = (t) => NOW.find((s) => s.t === t);
  const lgAvg = {};
  for (const s of seasons) { const a = TG.filter((g) => g.y === s.year); lgAvg[s.year] = sum(a, (g) => g.pf) / a.length; }

  /* Where a value stands among a pool: rank 1 is the best. */
  const stand = (pool, get, val, high = true) => {
    const eps = 1e-9;
    return {
      rank: pool.filter((x) => (high ? get(x) > val + eps : get(x) < val - eps)).length + 1,
      same: pool.filter((x) => Math.abs(get(x) - val) < eps).length,
      tie: pool.filter((x) => Math.abs(get(x) - val) < eps).length > 1,
      n: pool.length,
    };
  };
  const best = (pool, get, high = true) => [...pool].sort((a, b) => (high ? get(b) - get(a) : get(a) - get(b)))[0];
  /* A season mark: this year's leader, where it stands, and the old record. */
  const mark = (get, high = true, pool = SS) => {
    const cur = pool.filter((s) => s.y === YEAR), old = pool.filter((s) => s.y < YEAR);
    const top = best(cur, get, high), was = best(old, get, high);
    return { s: top, v: get(top), st: stand(pool, get, get(top), high), was, wasV: get(was),
      co: cur.filter((s) => Math.abs(get(s) - get(top)) < 1e-9) };
  };

  /* ---------- playoff fields ---------- */
  const BRACKET = new Set(["Quarterfinal", "Semifinal", "Championship"]);
  const playoffTeams = [];
  for (const s of LD.seasons) {
    const inb = new Set();
    for (const g of s.postseasonGames) if (BRACKET.has(g.label)) { inb.add(g.a); inb.add(g.b); }
    for (const t of inb) { const x = byKey[s.year + "|" + t]; if (x && x.cur) playoffTeams.push(x); }
  }
  // This year: each division's top two, then the two best records left, points for breaking ties.
  const order = (a, b) => b.w - a.w || b.pf - a.pf;
  const fieldAfter = (week) => {
    const rows = NOW.map((s) => { const g = s.g.filter((x) => x.week <= week); return { s, w: g.filter((x) => x.won).length, pf: sum(g, (x) => x.pf) }; });
    const inn = [];
    for (const d of [...new Set(NOW.map((s) => teamsNow[s.t].division))]) {
      const inDiv = rows.filter((r) => teamsNow[r.s.t].division === d).sort(order);
      inn.push({ ...inDiv[0], seed: "division champion" }, { ...inDiv[1], seed: "division runner-up" });
    }
    const rest = rows.filter((r) => !inn.some((x) => x.s === r.s)).sort(order);
    inn.push({ ...rest[0], seed: "wild card" }, { ...rest[1], seed: "wild card" });
    return { inn, out: rest.slice(2) };
  };
  const final = fieldAfter(weeksPlayed);
  final.inn.forEach((r) => { r.s.seed = r.seed; r.s.in = true; });
  final.out.forEach((r, i) => { r.s.seed = i === 0 ? "first team out" : "missed the playoffs"; r.s.in = false; });
  const field = final.inn.map((r) => r.s);
  const fieldBefore = fieldAfter(weeksPlayed - 1).inn.map((r) => r.s);
  const PO = [...playoffTeams, ...field];
  const postBest = best(LD.seasons.flatMap((s) => s.postseasonGames.flatMap((g) => [
    { y: s.year, name: clean(s.teams[g.a].name), pf: g.aScore, cur: current(s.teams[g.a]) },
    { y: s.year, name: clean(s.teams[g.b].name), pf: g.bScore, cur: current(s.teams[g.b]) },
  ])).filter((g) => g.cur), (g) => g.pf);

  /* ---------- year over year ---------- */
  const yoy = [];
  for (const s of SS) {
    const p = SS.find((x) => x.owner === s.owner && x.y === s.y - 1);
    if (p) yoy.push({ y: s.y, owner: s.owner, name: s.name, dw: s.w - p.w, dpf: s.pf - p.pf, from: `${p.w}–${p.l}`, to: `${s.w}–${s.l}` });
  }

  /* ---------- careers and head to head (regular season) ---------- */
  const careers = Object.values(LD.owners).map((o) => o.name).map((owner) => {
    const g = TG.filter((x) => x.owner === owner).sort((a, b) => a.y - b.y || a.week - b.week);
    let w = 0, l = 0, pf = 0;
    const c = { owner, w: 0, l: 0, pf: 0, pfBefore: 0, wBefore: 0, lBefore: 0, firstAbove: null, wasAbove: false, win50: null, k10: null };
    for (const x of g) {
      if (x.y === YEAR && c.pfBefore === 0) { c.pfBefore = pf; c.wBefore = w; c.lBefore = l; c.wasAbove = !!c.firstAbove; }
      x.won ? w++ : l++; pf += x.pf;
      if (w > l && !c.firstAbove) c.firstAbove = { y: x.y, week: x.week };
      if (w === 50 && x.won && !c.win50) c.win50 = { y: x.y, week: x.week };
      if (pf >= 10000 && !c.k10) c.k10 = { y: x.y, week: x.week };
    }
    Object.assign(c, { w, l, pf });
    const before = g.filter((x) => x.y < YEAR), cur = g.filter((x) => x.y === YEAR);
    c.hiBefore = Math.max(...before.map((x) => x.pf)); c.hiNow = best(cur, (x) => x.pf);
    c.worstBefore = Math.min(...before.map((x) => x.m)); c.worstNow = best(cur, (x) => x.m, false);
    c.bigBefore = Math.max(...before.map((x) => x.m)); c.bigNow = best(cur, (x) => x.m);
    return c;
  });
  const h2h = [];
  const owners = careers.map((c) => c.owner);
  for (const a of owners) for (const b of owners) {
    if (a === b) continue;
    const g = TG.filter((x) => x.owner === a && x.oppOwner === b);
    const rec = (list) => ({ w: list.filter((x) => x.won).length, l: list.filter((x) => !x.won).length });
    h2h.push({ a, b, all: rec(g), before: rec(g.filter((x) => x.y < YEAR)), now: rec(g.filter((x) => x.y === YEAR)) });
  }

  /* ---------- box scores ---------- */
  const TW = [], P = [];
  for (const s of seasons) {
    for (let w = 1; w <= REGULAR; w++) {
      const file = `${REPO}/boxscores/${s.year}/week-${w}.json`;
      if (!fs.existsSync(file)) continue;
      for (const g of JSON.parse(fs.readFileSync(file, "utf8")).games) {
        for (const t of Object.keys(g.lineups)) {
          const team = s.teams[t]; if (!team || !current(team)) continue;
          const home = t === g.home, opp = home ? g.away : g.home;
          const row = { y: s.year, week: w, t, opp, name: clean(team.name), owner: team.owner, oppName: clean(s.teams[opp].name),
            score: home ? g.homeScore : g.awayScore, oppScore: home ? g.awayScore : g.homeScore, lu: g.lineups[t] };
          row.won = row.score > row.oppScore;
          TW.push(row);
          for (const p of row.lu) P.push({ ...p, y: s.year, week: w, t, team: row.name, owner: team.owner, won: row.won });
        }
      }
    }
  }
  /* Best lineup the roster allowed. The kicker went and a second flex came in
     for 2024, so the slots follow the season. */
  const slots = (y) => (y <= 2023 ? { QB: 1, RB: 2, WR: 2, TE: 1, K: 1, DST: 1, FLEX: 1 } : { QB: 1, RB: 2, WR: 2, TE: 1, DST: 1, FLEX: 2 });
  for (const r of TW) {
    const S = slots(r.y), used = new Set(); let tot = 0;
    const pick = (list, n) => list.filter((p) => !used.has(p)).sort((a, b) => b.pts - a.pts).slice(0, n).forEach((p) => { used.add(p); tot += p.pts; });
    for (const pos of ["QB", "RB", "WR", "TE", "K", "DST"]) if (S[pos]) pick(r.lu.filter((p) => p.pos === pos), S[pos]);
    pick(r.lu.filter((p) => ["RB", "WR", "TE"].includes(p.pos)), S.FLEX);
    r.opt = Math.max(tot, r.score); r.left = r.opt - r.score;
    r.proj = sum(r.lu.filter((p) => p.starter), (p) => p.proj || 0);
    r.projOk = !r.lu.some((p) => p.starter && !p.proj && p.pts !== 0);   // a missing projection would skew the total
    r.zeros = r.lu.filter((p) => p.starter && p.pts <= 0);
    r.benchBest = best(r.lu.filter((p) => !p.starter), (p) => p.pts);
  }
  const twOpp = (r) => TW.find((x) => x.y === r.y && x.week === r.week && x.t === r.opp);
  for (const s of SS) {
    const rows = TW.filter((r) => r.y === s.y && r.t === s.t);
    s.box = rows;
    s.opt = sum(rows, (r) => r.opt); s.left = sum(rows, (r) => r.left); s.eff = sum(rows, (r) => r.score) / s.opt;
    s.benchLosses = rows.filter((r) => !r.won && r.opt > r.oppScore).length;
    s.perfect = rows.filter((r) => r.left < 0.005).length;
    s.vsProj = sum(rows, (r) => r.score - r.proj); s.beatProj = rows.filter((r) => r.score > r.proj).length;
    s.zeros = sum(rows, (r) => r.zeros.length);
    s.starters = new Set(rows.flatMap((r) => r.lu.filter((p) => p.starter).map((p) => p.name))).size;
  }
  const starts = P.filter((p) => p.starter);
  const bench = P.filter((p) => !p.starter);
  const psKey = {};
  for (const p of starts) {
    const k = [p.y, p.t, p.name].join("|");
    const x = psKey[k] = psKey[k] || { y: p.y, t: p.t, team: p.team, owner: p.owner, name: p.name, pos: p.pos, pts: 0, n: 0 };
    x.pts += p.pts; x.n++;
  }
  const PS = Object.values(psKey);                    // a player's season as one team's starter
  const count = (list, key) => { const c = {}; for (const x of list) c[key(x)] = (c[key(x)] || 0) + 1; return c; };
  const big40 = count(starts.filter((p) => p.pts >= 40), (p) => p.y + "|" + p.team);
  const perYear = (min) => { const c = count(starts.filter((p) => p.pts >= min), (p) => p.y); return c; };

  /* ---------- draft ---------- */
  let draft = null;
  const draftFile = `${REPO}/drafts/${YEAR}.json`;
  if (fs.existsSync(draftFile)) {
    const d = JSON.parse(fs.readFileSync(draftFile, "utf8"));
    const week1 = TW.filter((r) => r.y === YEAR && r.week === 1);
    const teamOf = {};                                // draft team -> season id, by whose Week 1 roster holds its picks
    for (const id of Object.keys(d.teams)) {
      const mine = new Set(d.picks.filter((p) => String(p.team) === id).map((p) => p.player));
      teamOf[id] = best(week1, (r) => r.lu.filter((p) => mine.has(p.name)).length).t;
    }
    const drafted = new Set(d.picks.map((p) => p.player));
    const picks = d.picks.map((p) => {
      const t = teamOf[String(p.team)];
      const own = PS.find((x) => x.y === YEAR && x.t === t && x.name === p.player) || { pts: 0, n: 0 };
      const any = PS.filter((x) => x.y === YEAR && x.name === p.player);
      return { ...p, t, team: now(t).name, pts: own.pts, starts: own.n, ptsAny: sum(any, (x) => x.pts), startsAny: sum(any, (x) => x.n) };
    });
    const openRound = Math.min(...picks.filter((p) => !p.keeper).map((p) => p.round));
    const keepersBy = NOW.map((s) => ({ s, list: picks.filter((p) => p.keeper && p.t === s.t), pts: sum(picks.filter((p) => p.keeper && p.t === s.t), (p) => p.pts) }));
    const dayNames = {};
    for (const id of Object.keys(d.teams)) dayNames[teamOf[id]] = clean(d.teams[id]);
    draft = { picks, openRound, dayNames, rounds: Math.max(...picks.map((p) => p.round)), keepersBy,
      undrafted: PS.filter((x) => x.y === YEAR && !drafted.has(x.name) && x.pos !== "DST").sort((a, b) => b.pts - a.pts) };
  }

  /* ---------- optional: the injury report ---------- */
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(outDir || "", f), "utf8")); } catch (_) { return null; } };
  let injuries = null;
  const ij = read("impact.json");
  if (ij) {
    const rows = ij.rows.filter((r) => LD.owners[r.ownerId]);
    const missed = (ft) => Object.entries(count(ij.events.filter((e) => e.y === YEAR && e.ft === ft), (e) => e.player)).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n }));
    injuries = { rows, now: rows.filter((r) => r.y === YEAR), missed };
  }

  return { YEAR, REGULAR, weeksPlayed, LD, teamsNow, bet, clean, TG, oppRow, SS, NOW, PAST, now, lgAvg, stand, best, mark, sum,
    PO, field, fieldBefore, postBest, yoy, careers, h2h, TW, twOpp, P, starts, bench, PS, big40, perYear, draft, injuries };
};
