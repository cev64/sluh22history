const REPO = require("path").resolve(__dirname, "../..");
// Title odds after every week of a season, straight from that season page's
// own engine: the number in each weekly column is the page's
// playoffOdds(week).title, the same figure its Playoff Odds card prints, run
// here with more simulated seasons. There is no second copy of the model.
//   node title-odds.js <year> <iterations> <out.json>
// For a finished season it adds the playoff rounds, played with the page's
// own score draw (scoreDraws): after Week 15 (round-1 winners known), after
// Week 16 (finalists known) and the champion.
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
    const ids = Object.keys(teams);
    const last = lastPlayedWeek;
    const zero = () => Object.fromEntries(ids.map((id) => [id, 0]));
    const pct = (o) => Object.fromEntries(ids.map((id) => [id, +(100 * o[id] / N).toFixed(1)]));
    const cols = [];
    for (let B = 0; B <= last; B++) {
      const odds = playoffOdds(B, { iterations: N });
      cols.push({ label: B === 0 ? "Pre" : String(B), share: ownFormWeight(B),
        title: Object.fromEntries(ids.map((id) => [id, +(100 * odds[id].title).toFixed(1)])) });
    }
    // Playoff rounds, for a season whose bracket has been played.
    const won = (g) => (g.aScore > g.bScore ? g.a : g.b);
    const qf = post.filter((g) => g.week === 15 && /quarter/i.test(g.label || ""));
    const sf = post.filter((g) => g.week === 16 && /semi/i.test(g.label || ""));
    const fg = post.find((g) => g.week === 17 && /champ/i.test(g.label || ""));
    if (last >= REGULAR_WEEKS && qf.length === 2) {
      const pic = buildPicture(REGULAR_WEEKS);
      const draw = scoreDraws(gamesThrough(REGULAR_WEEKS), REGULAR_WEEKS)(mulberry32(9000));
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
    return { N, last, regular: REGULAR_WEEKS, cols, names: Object.fromEntries(ids.map((id) => [id, { name: teams[id].name, owner: teams[id].owner }])) };
  }, { N, post });
  res.year = Number(year);
  fs.writeFileSync(out, JSON.stringify(res));
  res.cols.forEach((c) => console.log(c.label.padEnd(5), JSON.stringify(c.title)));
  await b.close();
})();
