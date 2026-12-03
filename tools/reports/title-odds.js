const REPO = require("path").resolve(__dirname, "../..");
// Title odds after every week of a season, using that season page's own
// engine (seeding, tiebreakers, ownFormWeight score blend).
//   node titleodds.js <year> <iterations> <out.json>
// For basis week B the posted scores for weeks > B are swapped for simulated
// ones inside the page (then restored), the field is seeded by the page's
// buildPicture, and the bracket is played: Week 15 runner-up vs wild card,
// Week 16 semis vs the byes, Week 17 final. For a finished season it adds the
// playoff rounds: after Week 15 (round-1 winners known), after Week 16
// (finalists known) and the champion.
const { chromium } = (() => { for (const id of ["playwright", "playwright-core"]) { try { return require(id); } catch (_) {} } throw new Error("playwright not found: run `npm i playwright`"); })();
const fs = require("fs");
(async () => {
  const [year, nArg, out] = process.argv.slice(2);
  const N = Number(nArg || 20000);
  global.window = {};
  eval(fs.readFileSync(REPO + "/league-data.js", "utf8").replace("const LEAGUE_DATA", "global.LEAGUE_DATA"));
  const season = LEAGUE_DATA.seasons.find((s) => s.year === Number(year));
  const post = season ? season.postseasonGames : [];
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(`file://${REPO}/${year}.html`, { waitUntil: "load" });
  await p.waitForTimeout(800);
  const res = await p.evaluate(({ N, post }) => {
    const R = typeof results !== "undefined" ? results : weekResults;
    const S = typeof schedule !== "undefined" ? schedule : weekSchedule;
    const ids = Object.keys(teams);
    const last = lastPlayedWeek;
    const origWeeks = playedWeeks.slice();
    const orig = {};
    for (let w = 1; w <= REGULAR_WEEKS; w++) orig[w] = R[w];
    const restore = () => {
      for (let w = 1; w <= REGULAR_WEEKS; w++) { if (orig[w] === undefined) delete R[w]; else R[w] = orig[w]; }
      playedWeeks.length = 0; origWeeks.forEach((w) => playedWeeks.push(w));
    };
    const rng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const model = (B, rand) => {
      const share = ownFormWeight(B);
      const pool = [], own = {};
      ids.forEach((id) => { own[id] = []; });
      for (let w = 1; w <= B; w++) orig[w].forEach(([a, as, x, xs]) => { pool.push(as, xs); own[a].push(as); own[x].push(xs); });
      const league = () => (pool.length >= 10 ? pool[Math.floor(rand() * pool.length)] : 100 + rand() * 40);
      // The page's noise on every drawn score (see SCORE_NOISE_SD there).
      const noise = gaussianFrom(rand);
      return { share, draw: (id) => (share > 0 && own[id].length && rand() < share ? own[id][Math.floor(rand() * own[id].length)] : league()) + noise() * SCORE_NOISE_SD };
    };
    const zero = () => Object.fromEntries(ids.map((id) => [id, 0]));
    const pct = (o) => Object.fromEntries(ids.map((id) => [id, +(100 * o[id] / N).toFixed(1)]));
    const cols = [];
    try {
      for (let B = 0; B <= last; B++) {
        const rand = rng(7000 + B);
        const { share, draw } = model(B, rand);
        const play = (a, c) => (draw(a) > draw(c) ? a : c);
        playedWeeks.length = 0;
        for (let w = 1; w <= REGULAR_WEEKS; w++) playedWeeks.push(w);
        const champ = zero(), fin = zero();
        for (let i = 0; i < N; i++) {
          for (let w = B + 1; w <= REGULAR_WEEKS; w++) R[w] = (S[w] || []).map(([a, c]) => [a, draw(a), c, draw(c)]);
          const pic = buildPicture(REGULAR_WEEKS);
          const f = pic.sides.map((s) => play(s.one, play(s.two, s.three)));
          f.forEach((id) => fin[id]++);
          champ[play(f[0], f[1])]++;
        }
        restore();
        cols.push({ label: B === 0 ? "Pre" : String(B), share, title: pct(champ), final: pct(fin) });
      }
      // Playoff rounds, for a season whose bracket has been played.
      const won = (g) => (g.aScore > g.bScore ? g.a : g.b);
      const qf = post.filter((g) => g.week === 15 && /quarter/i.test(g.label || ""));
      const sf = post.filter((g) => g.week === 16 && /semi/i.test(g.label || ""));
      const fg = post.find((g) => g.week === 17 && /champ/i.test(g.label || ""));
      if (last >= REGULAR_WEEKS && qf.length === 2) {
        const pic = buildPicture(REGULAR_WEEKS);
        const rand = rng(9000);
        const { draw } = model(REGULAR_WEEKS, rand);
        const play = (a, c) => (draw(a) > draw(c) ? a : c);
        const qfWinners = qf.map(won);
        const champ = zero(), fin = zero();
        for (let i = 0; i < N; i++) {
          const f = pic.sides.map((s) => play(s.one, qfWinners.find((x) => x === s.two || x === s.three)));
          f.forEach((id) => fin[id]++);
          champ[play(f[0], f[1])]++;
        }
        cols.push({ label: "R1", title: pct(champ), final: pct(fin) });
        if (sf.length === 2) {
          const finals = sf.map(won);
          const c2 = zero();
          for (let i = 0; i < N; i++) c2[play(finals[0], finals[1])]++;
          const f2 = zero(); finals.forEach((id) => { f2[id] = N; });
          cols.push({ label: "SF", title: pct(c2), final: pct(f2) });
        }
        if (fg) {
          const c3 = zero(); c3[won(fg)] = N;
          cols.push({ label: "Champ", title: pct(c3), final: pct(c3) });
        }
      }
    } finally { restore(); }
    return { N, last, regular: REGULAR_WEEKS, cols, names: Object.fromEntries(ids.map((id) => [id, { name: teams[id].name, owner: teams[id].owner }])) };
  }, { N, post });
  res.year = Number(year);
  fs.writeFileSync(out, JSON.stringify(res));
  res.cols.forEach((c) => console.log(c.label.padEnd(5), JSON.stringify(c.title)));
  await b.close();
})();
