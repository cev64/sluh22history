/* Season superlatives: the records, oddities, highs and lows of the regular
   season, each one placed against league history.

     node tools/reports/superlatives-build.js <dir>

   Writes <dir>/superlatives.html, which print-pdfs.js turns into the PDF.
   Every number comes from superlatives-data.js; the wording here is the 2026
   season's own, so a line prints only while the data still bears it out. */
const fs = require("fs");
const D = require("./superlatives-data.js")(process.argv[2]);
const { YEAR, SS, NOW, PAST, TG, TW, PS, now, stand, best, mark, sum } = D;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const f2 = (x) => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f1 = (x) => x.toFixed(1);
const sg = (x, f = f2) => (x > 0 ? "+" : x < 0 ? "−" : "") + f(Math.abs(x));
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen"];
const num = (n) => words[n] || String(n);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const rec = (s) => `${s.w}–${s.l}`;
const first = (owner) => owner.split(" ")[0];
const was = (s) => `${s.y} ${esc(s.name)}`;

/* Where a mark stands, as a chip: only the top ten of anything is worth one. */
const chip = (st, tone = "") => {
  if (!st || st.rank > 10 || st.same > 4) return "";
  const text = st.rank === 1 ? (st.tie ? "Ties record" : "Record") : `${st.tie ? "T-" : ""}${ord(st.rank)} ever`;
  return `<span class="chip ${st.rank === 1 ? "rec " + tone : ""}">${text}</span>`;
};
const card = (tone, k, big, who, ctx) => `<div class="card ${tone}"><div class="k">${k}</div><div class="big">${big}</div><div class="who">${who}</div><div class="ctx">${ctx}</div></div>`;
const row = (award, who, note, val, tag = "") => `<div class="aw"><div class="a">${award}</div><div class="w"><b>${who}</b>${note ? `<span>${note}</span>` : ""}</div><div class="val">${val}</div><div class="tag">${tag}</div></div>`;
const bullet = (head, body) => `<div class="bl"><b>${head}</b>${body}</div>`;

const cur = TG.filter((g) => g.cur), curNow = cur.filter((g) => g.y === YEAR), curOld = cur.filter((g) => g.y < YEAR);
const wins = cur.filter((g) => g.won), winsNow = wins.filter((g) => g.y === YEAR);
const pairs = wins.filter((g) => g.oppCur);          // one row per game, both teams still in the league
const boxNow = TW.filter((r) => r.y === YEAR);
const startsNow = D.starts.filter((p) => p.y === YEAR);

/* =====================================================================
   1. Records that fell
   ===================================================================== */
const cards = [], also = [];

const hi = best(curNow, (g) => g.pf), hiOld = best(curOld, (g) => g.pf), hiSt = stand(cur, (g) => g.pf, hi.pf);
if (hiSt.rank === 1) {
  cards.push(card("good", "Highest score ever", f2(hi.pf), `${esc(hi.name)} · Week ${hi.week}`,
    `${hi.pf >= 200 && hiOld.pf < 200 ? "The league's first 200-point game" : "A new high"}, ${f2(hi.pf - hiOld.pf)} clear of the old mark of ${f2(hiOld.pf)} (${was(hiOld)}). No playoff game has topped ${f2(D.postBest.pf)} either.`));
}

const pf = mark((s) => s.pf);
if (pf.st.rank === 1) cards.push(card("good", "Most points in a season", f2(pf.v), esc(pf.s.name),
  `${f2(pf.v / pf.s.G)} a week. The old record was ${f2(pf.wasV)} (${was(pf.was)}).`));

const yNow = D.yoy.filter((x) => x.y === YEAR), yOld = D.yoy.filter((x) => x.y < YEAR);
const up = best(yNow, (x) => x.dw), upOld = best(yOld, (x) => x.dw);
if (up.dw > upOld.dw) {
  const pts = stand(D.yoy, (x) => x.dpf, up.dpf);
  cards.push(card("good", "Biggest one-year turnaround", `${sg(up.dw, String)} wins`, `${esc(up.owner)} · ${up.from} to ${up.to}`,
    `No manager had ever improved by more than ${num(upOld.dw)} wins in a year. ${pts.rank === 1 ? `The ${f2(up.dpf)} extra points are a record jump too.` : ""}`));
}
const down = best(yNow, (x) => x.dw, false), downOld = best(yOld, (x) => x.dw, false);
if (down.dw < downOld.dw) cards.push(card("bad", "Biggest one-year drop", `${sg(down.dw, String)} wins`, `${esc(down.owner)} · ${down.from} to ${down.to}`,
  `The steepest fall before this was ${num(-downOld.dw)} wins. ${yNow.filter((x) => x.dw === downOld.dw).map((x) => `${esc(x.owner)}'s ${x.from} to ${x.to} this year matches that old mark.`).join(" ")}`));

const mvp = best(PS.filter((x) => x.y === YEAR), (x) => x.pts), mvpOld = best(PS.filter((x) => x.y < YEAR), (x) => x.pts);
const mvpSt = stand(PS, (x) => x.pts, mvp.pts);
const overOld = PS.filter((x) => x.y === YEAR && x.pts > mvpOld.pts && x !== mvp);
if (mvpSt.rank === 1) cards.push(card("good", "Best season by a player", f2(mvp.pts), `${esc(mvp.name)} · ${esc(mvp.team)}`,
  `${f2(mvp.pts / mvp.n)} a start over ${mvp.n} starts. The old record was ${esc(mvpOld.name)}'s ${f2(mvpOld.pts)} in ${mvpOld.y}${overOld.length ? `, which ${list(overOld.map((x) => `${esc(x.name)} (${f2(x.pts)}, ${esc(x.team)})`))} also beat` : ""}.`));

const poNow = best(D.field, (s) => s.diff, false), poOld = best(D.PO.filter((s) => s.y < YEAR), (s) => s.diff, false);
const poSt = stand(D.PO, (s) => s.diff, poNow.diff, false);
if (poSt.rank === 1) cards.push(card("bad", "Worst point differential by a playoff team", sg(poNow.diff), `${esc(poNow.name)} · ${rec(poNow)}`,
  `More than double the old low of ${sg(poOld.diff)} (${was(poOld)}). They won by ${f2(poNow.avgWin)} a game and lost by ${f2(poNow.avgLoss)}.`));

const steady = mark((s) => s.sd, false), wild = mark((s) => s.sd, true);
if (steady.st.rank === 1) cards.push(card("odd", "Most consistent team ever", `±${f2(steady.v)}`, esc(steady.s.name),
  `The standard deviation of its weekly scores, the smallest on record (old mark ±${f2(steady.wasV)}, ${was(steady.was)}). Never the week's high scorer, never its low.`));
if (wild.st.rank === 1) cards.push(card("odd", "Most volatile team ever", `±${f2(wild.v)}`, esc(wild.s.name),
  `From ${f2(wild.s.min)} to ${f2(wild.s.max)} in the same season. The old mark was ±${f2(wild.wasV)} (${was(wild.was)}).`));

const floor = mark((s) => s.min, true);
if (floor.st.rank === 1) cards.push(card("odd", "Highest floor", f2(floor.v), `${esc(floor.s.name)} · worst week of the year`,
  `No team's worst week has ever been this good (old mark ${f2(floor.wasV)}, ${was(floor.was)}). They went ${rec(floor.s)} anyway.`));

const eff = mark((s) => s.eff, true);
if (eff.st.rank === 1) cards.push(card("good", "Best lineup setting", `${f1(eff.v * 100)}%`, esc(eff.s.name),
  `Share of the best possible lineup actually started, a new high (old mark ${f1(eff.wasV * 100)}%, ${was(eff.was)}). Only ${f2(eff.s.left)} points sat on the bench all year.`));

const projPool = TW.filter((r) => r.projOk);
const boom = best(projPool.filter((r) => r.y === YEAR), (r) => r.score - r.proj), boomOld = best(projPool.filter((r) => r.y < YEAR), (r) => r.score - r.proj);
if (boom.score - boom.proj > boomOld.score - boomOld.proj) cards.push(card("good", "Biggest beat of the projection", sg(boom.score - boom.proj), `${esc(boom.name)} · Week ${boom.week}`,
  `Projected for ${f2(boom.proj)}, scored ${f2(boom.score)}. The old mark was ${sg(boomOld.score - boomOld.proj)} (${was(boomOld)}).`));

if (D.injuries) {
  const inj = best(D.injuries.now, (r) => r.games), injOld = best(D.injuries.rows.filter((r) => r.y < YEAR), (r) => r.games);
  if (inj.games > injOld.games) cards.push(card("bad", "Most starts lost to injury", String(inj.games), esc(D.clean(inj.name)),
    `Games missed by regular starters while hurt. The old high was ${injOld.games} (${injOld.y} ${esc(D.clean(injOld.name))}). ${list(D.injuries.missed(inj.ft).slice(0, 3).map((p) => `${esc(p.name)} (${p.n})`))} missed the most.`));
}

const o120 = mark((s) => s.over120);
if (o120.st.rank === 1 && !o120.st.tie) also.push(`<b>${esc(o120.s.name)}</b> scored 120 or more in ${o120.v} of ${o120.s.G} weeks, one more than any team before.`);
const win = mark((s) => s.avgWin, false, SS.filter((s) => s.w >= 4));
if (win.st.rank === 1) also.push(`<b>${esc(win.s.name)}</b> won by an average of ${f2(win.v)}, the thinnest margin of any team with four or more wins.`);
const f40 = Object.entries(D.big40).map(([k, n]) => ({ y: +k.split("|")[0], team: k.split("|")[1], n }));
const f40Now = best(f40.filter((x) => x.y === YEAR), (x) => x.n), f40Old = best(f40.filter((x) => x.y < YEAR), (x) => x.n);
if (f40Now.n > f40Old.n) also.push(`<b>${esc(f40Now.team)}</b> got ${num(f40Now.n)} 40-point games from its starters; no team had more than ${num(f40Old.n)}.`);
const y40 = D.perYear(40), y30 = D.perYear(30);
const oldMax = (c) => Math.max(...Object.keys(c).filter((y) => +y < YEAR).map((y) => c[y]));
if (y40[YEAR] > oldMax(y40) && y30[YEAR] > oldMax(y30)) also.push(`League-wide, starters produced <b>${y40[YEAR]} games of 40 or more</b> and ${y30[YEAR]} of 30 or more, both the most in a season (old highs ${oldMax(y40)} and ${oldMax(y30)}).`);
const optM = mark((s) => s.opt);
if (optM.st.rank === 1) also.push(`<b>${esc(optM.s.name)}</b> had ${f2(optM.v)} points available with perfect lineups, the most any roster has offered.`);
const few = SS.filter((s) => s.w <= 5), fewNow = best(few.filter((s) => s.y === YEAR), (s) => s.pf), fewOld = best(few.filter((s) => s.y < YEAR), (s) => s.pf);
if (fewNow.pf > fewOld.pf) also.push(`<b>${esc(fewNow.name)}</b> scored ${f2(fewNow.pf)}, the most ever by a team with five wins or fewer (old high ${f2(fewOld.pf)}, ${was(fewOld)}).`);
const ties = [];
const highs = mark((s) => s.highs);
if (highs.st.rank === 1 && highs.st.tie) ties.push(`${num(highs.v)} weekly high scores (${list(highs.co.map((s) => esc(s.name)))})`);
const o170 = mark((s) => s.over170);
if (o170.st.rank === 1 && o170.st.tie) ties.push(`${num(o170.v)} games of 170 or more (${esc(o170.s.name)})`);
const bl = mark((s) => s.benchLosses);
if (bl.st.rank === 1 && bl.st.tie) ties.push(`${num(bl.v)} losses a better lineup would have won (${esc(bl.s.name)})`);
if (ties.length) also.push(`<b>Records tied:</b> ${list(ties)}.`);

/* =====================================================================
   2. Season awards
   ===================================================================== */
const names = (m) => list(m.co.map((s) => esc(s.name)));
const goodRows = [], badRows = [];
{
  const w = mark((s) => s.w), ap = mark((s) => s.ap), df = mark((s) => s.diff), pa = mark((s) => s.pa, false);
  const ws = mark((s) => s.winRun.best), st = mark((s) => s.startW), pj = mark((s) => s.vsProj), dv = mark((s) => s.divW / (s.divW + s.divL), true, SS.filter((s) => s.divW + s.divL));
  goodRows.push(row("Best record", names(w), `The record is ${rec(w.was)} (${was(w.was)})`, rec(w.s), chip(w.st)));
  goodRows.push(row("Most points", esc(pf.s.name), `${Math.round((pf.v / pf.s.G / D.lgAvg[YEAR] - 1) * 100)}% above the league average`, f2(pf.v), chip(pf.st)));
  goodRows.push(row("Best all-play record", esc(ap.s.name), "Its record if every team played every other team each week", `${ap.s.apw}–${ap.s.apl}`, chip(ap.st)));
  goodRows.push(row("Best point differential", esc(df.s.name), `Record is ${sg(df.wasV)} (${was(df.was)})`, sg(df.v), chip(df.st)));
  goodRows.push(row("Most weekly high scores", names(highs), "", String(highs.v), chip(highs.st)));
  goodRows.push(row("Longest win streak", names(ws), `Weeks ${ws.s.winRun.at}–${ws.s.winRun.at + ws.v - 1}; never lost two in a row`, `${ws.v} wins`, chip(ws.st)));
  goodRows.push(row("Best start", names(st), "", `${st.v}–0`, chip(st.st)));
  goodRows.push(row("Fewest points against", esc(pa.s.name), "", f2(pa.v), chip(pa.st)));
  goodRows.push(row("Best division record", names(dv), "", `${dv.s.divW}–${dv.s.divL}`, chip(dv.st)));
  goodRows.push(row("Most over projection", esc(pj.s.name), `Beat the projection in ${pj.s.beatProj} of ${pj.s.G} weeks`, sg(pj.v), chip(pj.st)));

  const lw = mark((s) => s.w, false), lpf = mark((s) => s.pf, false), lap = mark((s) => s.ap, false), ldf = mark((s) => s.diff, false), mpa = mark((s) => s.pa);
  const lows = mark((s) => s.lows), ls = mark((s) => s.lossRun.best), sb = mark((s) => s.sub100), lpj = mark((s) => s.vsProj, false), ldv = mark((s) => s.divW / (s.divW + s.divL), false, SS.filter((s) => s.divW + s.divL));
  badRows.push(row("Worst record", names(lw), "", rec(lw.s), chip(lw.st)));
  badRows.push(row("Fewest points", esc(lpf.s.name), `Only ${was(lpf.st.rank === 2 ? best(PAST, (s) => s.pf, false) : lpf.was)} scored fewer`, f2(lpf.v), chip(lpf.st)));
  badRows.push(row("Worst all-play record", esc(lap.s.name), `Would have won ${lap.s.apw} of ${lap.s.apw + lap.s.apl} games against the whole league`, `${lap.s.apw}–${lap.s.apl}`, chip(lap.st)));
  badRows.push(row("Worst point differential", esc(ldf.s.name), "", sg(ldf.v), chip(ldf.st)));
  badRows.push(row("Most weekly low scores", names(lows), "", String(lows.v), chip(lows.st)));
  badRows.push(row("Longest losing streak", names(ls), ls.s.startL === ls.v ? `Opened 0–${ls.v}, the ${ord(stand(SS, (s) => s.startL, ls.v).rank)}-worst start ever` : "", `${ls.v} losses`, chip(ls.st)));
  badRows.push(row("Most games under 100", names(sb), "", String(sb.v), chip(sb.st)));
  badRows.push(row("Most points against", esc(mpa.s.name), "", f2(mpa.v), chip(mpa.st)));
  badRows.push(row("Worst division record", names(ldv), "", `${ldv.s.divW}–${ldv.s.divL}`, chip(ldv.st)));
  badRows.push(row("Most under projection", esc(lpj.s.name), `Beat the projection in ${lpj.s.beatProj} of ${lpj.s.G} weeks`, sg(lpj.v), chip(lpj.st)));
}

/* =====================================================================
   3. Games of the year
   ===================================================================== */
const gameRows = [];
{
  const line = (g) => `${esc(g.name)} ${f2(g.pf)}, ${esc(g.oppName)} ${f2(g.pa)}`;
  const wk = (g) => `Week ${g.week}`;
  const blow = best(winsNow, (g) => g.m), tight = best(winsNow, (g) => g.m, false);
  const combo = best(winsNow, (g) => g.pf + g.pa), dull = best(winsNow, (g) => g.pf + g.pa, false);
  const lowScore = best(curNow, (g) => g.pf, false), lowWin = best(winsNow, (g) => g.pf, false), highLoss = best(curNow.filter((g) => !g.won), (g) => g.pf);
  const both = (g) => g.rank === 1 && D.oppRow(g).rank === g.n;
  const bothBy = {}; for (const g of wins.filter(both)) bothBy[g.y] = (bothBy[g.y] || 0) + 1;
  const bothOld = Math.max(...Object.keys(bothBy).filter((y) => +y < YEAR).map((y) => bothBy[y]));
  gameRows.push(row("Highest score", line(hi), `${wk(hi)}. ${esc(hi.owner)}'s teams had never topped ${f2(D.careers.find((c) => c.owner === hi.owner).hiBefore)}`, f2(hi.pf), chip(hiSt)));
  gameRows.push(row("Biggest blowout", line(blow), `${wk(blow)}${both(blow) ? ". The week's highest and lowest scores met in one game" : ""}`, f2(blow.m), chip(stand(wins, (g) => g.m, blow.m))));
  gameRows.push(row("Closest game", line(tight), `${wk(tight)}${tight.pf < 100 ? ", and the lowest winning score of the year" : ""}`, f2(tight.m), chip(stand(pairs, (g) => g.m, tight.m, false))));
  gameRows.push(row("Most points, both teams", line(combo), wk(combo), f2(combo.pf + combo.pa), chip(stand(pairs, (g) => g.pf + g.pa, combo.pf + combo.pa))));
  gameRows.push(row("Fewest points, both teams", line(dull), wk(dull), f2(dull.pf + dull.pa), ""));
  gameRows.push(row("Lowest score", `${esc(lowScore.name)} ${f2(lowScore.pf)}`, `${wk(lowScore)}, a loss to ${esc(lowScore.oppName)}`, f2(lowScore.pf), ""));
  if (lowWin !== tight) gameRows.push(row("Lowest winning score", line(lowWin), wk(lowWin), f2(lowWin.pf), ""));
  gameRows.push(row("Highest score in a loss", `${esc(highLoss.name)} ${f2(highLoss.pf)}`, `${wk(highLoss)}, ${ord(highLoss.rank)} in the league that week and beaten by ${esc(highLoss.oppName)}'s ${f2(highLoss.pa)}`, f2(highLoss.pf), ""));
  const dog = best(boxNow.filter((r) => r.won && r.projOk && D.twOpp(r).projOk), (r) => D.twOpp(r).proj - r.proj);
  gameRows.push(row("Biggest upset", `${esc(dog.name)} ${f2(dog.score)}, ${esc(dog.oppName)} ${f2(dog.oppScore)}`, `Week ${dog.week}. Projected to lose ${f2(D.twOpp(dog).proj)}–${f2(dog.proj)}`, `${f2(D.twOpp(dog).proj - dog.proj)} dog`, ""));
  if (bothBy[YEAR] > bothOld) gameRows.push(row("High meets low", `${bothBy[YEAR]} games paired the week's best score with its worst`, `Weeks ${list(winsNow.filter(both).map((g) => g.week).sort((a, b) => a - b))}. No season had more than ${num(bothOld)}`, String(bothBy[YEAR]), `<span class="chip rec">Record</span>`));
}

/* =====================================================================
   4. Luck and lineups
   ===================================================================== */
const luckRows = [];
{
  const un = mark((s) => s.wae, false), lu = mark((s) => s.wae, true);
  const pfRank = (s) => stand(NOW, (x) => x.pf, s.pf).rank;
  luckRows.push(row("Unluckiest team", esc(un.s.name), `${cap(ord(pfRank(un.s)))} in points, ${rec(un.s)} in the standings. Its all-play record earned ${f1(un.s.ap * un.s.G)} wins`, `${sg(un.v, f1)} wins`, chip(un.st)));
  luckRows.push(row("Luckiest team", esc(lu.s.name), `Earned ${f1(lu.s.ap * lu.s.G)} wins by all-play and banked ${lu.s.w}; even the best team got some help`, `${sg(lu.v, f1)} wins`, chip(lu.st)));
  const cl = mark((s) => s.closeW - s.closeL), hard = mark((s) => s.closeW - s.closeL, false);
  luckRows.push(row("Best in close games", names(cl), `Games decided by under 5. ${esc(poNow.name)}'s ${num(poNow.w)} wins came by an average of ${f2(poNow.avgWin)}`, `${cl.s.closeW}–${cl.s.closeL}`, ""));
  luckRows.push(row("Worst in close games", names(hard), hard.s.seed === "first team out" ? "Missed the playoffs by one game" : "", `${hard.s.closeW}–${hard.s.closeL}`, ""));
  const beats = mark((s) => s.badBeats);
  luckRows.push(row("Most bad beats", names(beats), "Losses while posting one of the week's three best scores", String(beats.v), chip(beats.st)));
  luckRows.push(row("Best lineup setter", esc(eff.s.name), `Left ${f2(eff.s.left)} on the bench in ${eff.s.G} weeks`, `${f1(eff.v * 100)}%`, chip(eff.st)));
  const sloppy = mark((s) => s.eff, false), left = mark((s) => s.left);
  luckRows.push(row("Worst lineup setter", esc(sloppy.s.name), `${f2(left.s === sloppy.s ? left.v : sloppy.s.left)} points left on the bench, and ${num(sloppy.s.benchLosses)} losses the best lineup would have won`, `${f1(sloppy.v * 100)}%`, chip(left.s === sloppy.s ? left.st : sloppy.st)));
  const wasted = best(boxNow, (r) => r.left), wst = stand(TW, (r) => r.left, wasted.left);
  luckRows.push(row("Most points left on a bench", `${esc(wasted.name)}, Week ${wasted.week}`, `Started ${f2(wasted.score)} of a possible ${f2(wasted.opt)}, with ${esc(wasted.benchBest.name)} (${f1(wasted.benchBest.pts)}) sitting. ${wasted.won ? "Won anyway" : "Lost"}`, f2(wasted.left), chip(wst)));
  const costly = best(boxNow.filter((r) => !r.won && r.opt > r.oppScore), (r) => r.left);
  luckRows.push(row("Costliest bench", `${esc(costly.name)}, Week ${costly.week}`, `Lost ${f2(costly.oppScore)}–${f2(costly.score)} to ${esc(costly.oppName)} with ${f2(costly.opt)} on the roster`, f2(costly.left), ""));
  const perf = mark((s) => s.perfect), low = best(boxNow, (r) => r.score, false);
  luckRows.push(row("Most perfect lineups", names(perf), low.left < 0.005 && low.t === perf.s.t ? `One of them scored ${f2(low.score)}, the lowest score of the season` : "", String(perf.v), ""));
  if (D.injuries) {
    const fl = best(D.injuries.now, (r) => r.flips), fst = stand(D.injuries.rows, (r) => r.flips, fl.flips);
    luckRows.push(row("Most losses to injury", esc(D.clean(fl.name)), "Games a healthy lineup would have won", String(fl.flips), chip(fst)));
  }
}

/* =====================================================================
   5. Players
   ===================================================================== */
const playerRows = [], draftRows = [];
{
  const game = (p) => `${esc(p.name)}, ${esc(p.team)}`;
  const top = [...startsNow].sort((a, b) => b.pts - a.pts);
  playerRows.push(row("Most valuable player", `${esc(mvp.name)}, ${esc(mvp.team)}`, `${f2(mvp.pts / mvp.n)} a start, ${f2(mvp.pts - PS.filter((x) => x.y === YEAR).sort((a, b) => b.pts - a.pts)[1].pts)} clear of the next player`, f2(mvp.pts), chip(mvpSt)));
  for (const pos of ["WR", "QB", "TE"]) {
    const p = best(PS.filter((x) => x.y === YEAR && x.pos === pos), (x) => x.pts), st = stand(PS.filter((x) => x.pos === pos), (x) => x.pts, p.pts);
    playerRows.push(row(`Best ${pos}`, `${esc(p.name)}, ${esc(p.team)}`, st.rank === 1 ? `Best season by a ${pos === "WR" ? "receiver" : pos === "QB" ? "quarterback" : "tight end"} in league history, ${f2(p.pts / p.n)} a start` : `${f2(p.pts / p.n)} a start`, f2(p.pts), chip(st)));
  }
  playerRows.push(row("Best single game", game(top[0]), `Week ${top[0].week}, in the ${f2(boxNow.find((r) => r.t === top[0].t && r.week === top[0].week).score)}-point game. Next: ${list(top.slice(1, 4).map((p) => `${esc(p.name)} ${f1(p.pts)}`))}`, f1(top[0].pts), chip(stand(D.starts, (p) => p.pts, top[0].pts))));
  const worst = best(startsNow, (p) => p.pts, false), dst = best(startsNow.filter((p) => p.pos === "DST"), (p) => p.pts);
  playerRows.push(row("Worst start", game(worst), `Week ${worst.week}${dst.name === worst.name && dst.t === worst.t ? `. The same unit scored ${f1(dst.pts)} for them in Week ${dst.week}, the best defensive game of the year` : ""}`, sg(worst.pts, f1), ""));
  const pj = D.starts.filter((p) => p.proj), bust = best(pj.filter((p) => p.y === YEAR), (p) => p.pts - p.proj, false), bst = stand(pj, (p) => p.pts - p.proj, bust.pts - bust.proj, false);
  playerRows.push(row("Biggest bust", game(bust), `Week ${bust.week}: ${f1(bust.pts)} points against a projection of ${f2(bust.proj)}`, sg(bust.pts - bust.proj), chip(bst)));
  const pop = best(pj.filter((p) => p.y === YEAR), (p) => p.pts - p.proj);
  playerRows.push(row("Biggest surprise", game(pop), `Week ${pop.week}: ${f1(pop.pts)} points against a projection of ${f2(pop.proj)}`, sg(pop.pts - pop.proj), ""));
  const sat = best(D.bench.filter((p) => p.y === YEAR), (p) => p.pts), sst = stand(D.bench, (p) => p.pts, sat.pts);
  playerRows.push(row("Best game left on a bench", game(sat), `Week ${sat.week}${sst.rank <= 3 ? `. Only ${esc(best(D.bench.filter((p) => p.y < YEAR), (p) => p.pts).name)}'s ${f1(best(D.bench.filter((p) => p.y < YEAR), (p) => p.pts).pts)} in ${best(D.bench.filter((p) => p.y < YEAR), (p) => p.pts).y} was a bigger regular-season benching` : ""}`, f1(sat.pts), chip(sst)));
  const many = mark((s) => s.starters), few = mark((s) => s.starters, false);
  playerRows.push(row("Roster churn", `${esc(many.s.name)} started ${many.v} different players`, `${esc(few.s.name)} used ${few.v}${few.st.rank <= 3 ? `, the ${few.st.rank === 1 ? "fewest" : ord(few.st.rank) + "-fewest"} ever` : ""}`, `${many.v} / ${few.v}`, ""));

  if (D.draft) {
    const open = D.draft.picks.filter((p) => !p.keeper);
    const late = [...open].filter((p) => p.round >= D.draft.openRound + 4).sort((a, b) => b.pts - a.pts);
    const pk = (p) => `${esc(p.player)}, round ${p.round}`;
    draftRows.push(row("Best pick", `${esc(mvp.name)}, round ${open.find((p) => p.player === mvp.name) ? open.find((p) => p.player === mvp.name).round : "?"}`, `${esc(mvp.team)} took him at No. ${(open.find((p) => p.player === mvp.name) || {}).overall}${(open.find((p) => p.player === mvp.name) || {}).overall === Math.min(...open.map((p) => p.overall)) ? ", the first pick after the keepers" : ""}`, f2(mvp.pts), ""));
    draftRows.push(row("Steal of the draft", pk(late[0]), `${esc(late[0].team)}, pick ${late[0].overall} of ${D.draft.picks.length}. Next: ${list(late.slice(1, 3).map((p) => `${esc(p.player)} (round ${p.round}, ${esc(p.team)}, ${f1(p.pts)})`))}`, f2(late[0].pts), ""));
    const early = open.filter((p) => p.round <= D.draft.openRound + 2).sort((a, b) => a.ptsAny - b.ptsAny);
    draftRows.push(row("Bust of the draft", pk(early[0]), `${esc(early[0].team)}, pick ${early[0].overall}: ${early[0].startsAny ? `${num(early[0].startsAny)} starts all season` : "never started a game for anyone"}. Next: ${list(early.slice(1, 3).map((p) => `${esc(p.player)} (round ${p.round}, ${esc(p.team)}, ${f1(p.ptsAny)})`))}`, f2(early[0].ptsAny), ""));
    const keep = D.draft.picks.filter((p) => p.keeper).sort((a, b) => b.pts - a.pts);
    draftRows.push(row("Best keeper", `${esc(keep[0].player)}, ${esc(keep[0].team)}`, `Then ${list(keep.slice(1, 3).map((p) => `${esc(p.player)} (${esc(p.team)}, ${f1(p.pts)})`))}`, f2(keep[0].pts), ""));
    const kb = [...D.draft.keepersBy].sort((a, b) => a.pts - b.pts);
    draftRows.push(row("Least from its keepers", esc(kb[0].s.name), `${list(kb[0].list.map((p) => `${esc(p.player)} ${f1(p.pts)}`))}. ${esc(kb[kb.length - 1].s.name)} got the most, ${f2(kb[kb.length - 1].pts)}`, f2(kb[0].pts), ""));
    const fa = D.draft.undrafted[0];
    draftRows.push(row("Best pickup", `${esc(fa.name)}, ${esc(fa.team)}`, `Undrafted; ${fa.n} starts`, f2(fa.pts), ""));
  }
}

/* =====================================================================
   6. Oddities
   ===================================================================== */
const odd = [];
{
  const alt = NOW.filter((s) => s.w >= 6 && s.winRun.best === 1);
  if (alt.length && !PAST.some((s) => s.w >= 6 && s.winRun.best === 1)) for (const s of alt) odd.push(bullet(`${esc(s.name)} never won two in a row.`, ` ${s.seq.split("").join(" ")}. No team with six or more wins had ever gone a full season without back-to-back wins.`));
  const lastYear = PAST.find((s) => s.y === YEAR - 1 && s.owner === mvp.owner);
  if (mvp.team.toLowerCase().includes(mvp.name.split(" ").pop().toLowerCase())) odd.push(bullet(`${esc(mvp.team)} named the team after the right player.`, ` ${lastYear && lastYear.name !== mvp.team ? `${esc(mvp.owner)}'s team was ${esc(lastYear.name)} a year ago. ` : ""}${esc(mvp.name)} answered with the best season any player has had in this league.`));
  const low = best(boxNow, (r) => r.score, false);
  if (low.left < 0.005) odd.push(bullet("A perfect lineup, and the worst score of the year.", ` ${esc(low.name)} started the best lineup its roster allowed in Week ${low.week} and scored ${f2(low.score)}, the lowest total anyone posted all season.`));
  const z = best(boxNow, (r) => r.zeros.length);
  const zs = now(z.t);
  const born = D.draft && D.draft.dayNames[z.t];
  if (z.zeros.length >= 3) odd.push(bullet(`${esc(z.name)} lived up to the name.`, ` ${born && born !== z.name ? `${esc(born)} on draft day, renamed during the season. ` : ""}${cap(num(z.zeros.length))} of its starters scored nothing in Week ${z.week} (${list(z.zeros.map((p) => esc(p.name)))}), and its starters put up a zero or worse ${num(zs.zeros)} times in all, the most in the league.`));
  const dv = {}; for (const x of curNow.filter((x) => x.won && x.div !== x.oppDiv)) dv[x.div] = (dv[x.div] || 0) + 1;
  const [da, db] = Object.entries(dv).sort((a, b) => b[1] - a[1]);
  if (da && db && da[1] !== db[1]) odd.push(bullet(`${da[0]} took the Division War ${da[1]}–${db[1]}.`, ` ${D.bet[da[0]] ? `That is ${esc(D.bet[da[0]])}'s side of the bet with ${esc(D.bet[db[0]])}. ` : ""}${esc(poNow.name)} went ${poNow.divW}–${poNow.divL} inside ${db[0]} and ${poNow.outW}–${poNow.outL} against ${da[0]}.`));
  const never = NOW.filter((s) => s.min >= 100);
  if (never.length) odd.push(bullet(`${list(never.map((s) => esc(s.name)))} never scored under 100.`, ` Between them they went ${sum(never, (s) => s.w)}–${sum(never, (s) => s.l)}. ${esc(best(NOW.filter((s) => s.in), (s) => s.sub100).name)} scored under 100 ${num(best(NOW.filter((s) => s.in), (s) => s.sub100).sub100)} times and made the playoffs.`));
  const noHigh = NOW.filter((s) => s.in && s.highs === 0);
  if (noHigh.length) odd.push(bullet(`${list(noHigh.map((s) => esc(s.name)))} made the playoffs without once being the week's top scorer.`, ` ${noHigh.map((s) => `It also started only ${s.starters} different players all year${stand(SS, (x) => x.starters, s.starters, false).rank <= 3 ? `, the ${ord(stand(SS, (x) => x.starters, s.starters, false).rank)}-fewest ever` : ""}.`).join(" ")}`));
  const w11 = winsNow.filter((x) => x.m < 2), wk = {}; for (const x of w11) (wk[x.week] = wk[x.week] || []).push(x);
  for (const [w, a] of Object.entries(wk)) if (a.length >= 2) odd.push(bullet(`Week ${w} had two games decided by under two points.`, ` ${a.map((x) => `${esc(x.name)} ${f2(x.pf)}, ${esc(x.oppName)} ${f2(x.pa)}`).join("; ")}.`));
  const last = Math.max(...curNow.map((x) => x.week));
  const thief = D.field.find((s) => !D.fieldBefore.includes(s));
  if (thief) { const x = thief.g.find((y) => y.week === last); odd.push(bullet(`The last playoff spot changed hands on the final day.`, ` ${esc(thief.name)} started Week ${last} outside the field, beat ${esc(x.oppName)} by ${f2(x.m)} while ${list(D.fieldBefore.filter((s) => !D.field.includes(s)).map((s) => esc(s.name)))} lost, and got in at ${rec(thief)} with ${f2(thief.pf)} points, ${ord(stand(NOW, (s) => s.pf, thief.pf).rank)} in the league.`)); }
}

/* =====================================================================
   7. Milestones and rivalries
   ===================================================================== */
const miles = [];
{
  const c50 = D.careers.filter((c) => c.win50 && c.win50.y === YEAR);
  const had50 = D.careers.some((c) => c.win50 && c.win50.y < YEAR);
  for (const c of c50) miles.push(bullet(`${esc(c.owner)} won his 50th regular-season game.`, ` It came in Week ${c.win50.week}${had50 ? "" : ", and no other manager has got there yet"}. He stands ${c.w}–${c.l}.`));
  const k = D.careers.filter((c) => c.k10 && c.k10.y === YEAR).sort((a, b) => a.k10.week - b.k10.week), short = D.careers.filter((c) => !c.k10);
  if (k.length) miles.push(bullet(`${cap(num(k.length))} managers passed 10,000 career points.`, ` ${esc(k[0].owner)} was first, in Week ${k[0].k10.week}; ${list(k.slice(1).map((c) => first(c.owner)))} followed. ${short.length ? `${list(short.map((c) => `${esc(c.owner)} (${f2(c.pf)})`))} ${short.length > 1 ? "are" : "is"} still short.` : ""}`));
  for (const c of D.careers.filter((c) => !c.wasAbove && c.firstAbove && c.firstAbove.y === YEAR)) miles.push(bullet(`${esc(c.owner)} has a winning career record for the first time.`, ` He started the year ${c.wBefore}–${c.lBefore}, crossed .500 in Week ${c.firstAbove.week} and finished ${c.w}–${c.l}.`));
  for (const c of D.careers.filter((c) => c.w === c.l && c.wBefore < c.lBefore)) miles.push(bullet(`${esc(c.owner)} is back to .500 for his career.`, ` He was ${c.wBefore}–${c.lBefore} when the season started and is ${c.w}–${c.l} now.`));
  const pb = D.careers.filter((c) => c.hiNow.pf > c.hiBefore);
  if (pb.length) miles.push(bullet("Personal bests.", ` ${pb.map((c) => `${esc(c.owner)} ${f2(c.hiNow.pf)} (was ${f2(c.hiBefore)})`).join("; ")}.`));
  const pw = D.careers.filter((c) => c.worstNow.m < c.worstBefore);
  if (pw.length) miles.push(bullet("Personal worsts.", ` ${pw.map((c) => `${esc(c.owner)} lost by ${f2(-c.worstNow.m)} to ${esc(c.worstNow.oppName)} in Week ${c.worstNow.week}, his heaviest defeat`).join("; ")}.`));
  const clean = D.h2h.filter((x) => x.all.l === 0 && x.all.w >= 6).sort((a, b) => b.all.w - a.all.w);
  if (clean.length) miles.push(bullet("Still unbeaten.", ` ${clean.map((x) => `${esc(x.a)} is ${x.all.w}–0 against ${esc(x.b)}`).join("; ")}.`));
  const brk = D.h2h.filter((x) => x.before.w === 0 && x.before.l >= 5 && x.now.w > 0);
  for (const x of brk) miles.push(bullet(`${esc(x.a)} finally beat ${esc(x.b)}.`, ` He was 0–${x.before.l} against him before this season.`));
  const lop = D.h2h.filter((x) => x.all.l > 0 && x.all.w >= 9 && x.all.w - x.all.l >= 6).sort((a, b) => b.all.w - a.all.w);
  if (lop.length) miles.push(bullet("Lopsided.", ` ${lop.map((x) => `${esc(x.a)} is ${x.all.w}–${x.all.l} against ${esc(x.b)}`).join("; ")}.`));
}

/* =====================================================================
   8. One for every team
   ===================================================================== */
const pfRank = (s) => stand(NOW, (x) => x.pf, s.pf).rank;
const hiGame = (s) => best(s.g, (g) => g.pf), worstLoss = (s) => best(s.g, (g) => g.m, false);
const topPlayer = (s) => best(PS.filter((x) => x.y === YEAR && x.t === s.t), (x) => x.pts);
const drop = (s) => yNow.find((x) => x.owner === s.owner);
const inj = (s) => D.injuries && D.injuries.now.find((r) => r.ft === s.t);
const car = (s) => D.careers.find((c) => c.owner === s.owner);
const vs = (a, b) => D.h2h.find((x) => x.a === a && x.b === b);
const say = {
  jared: (s) => [`A record ${f2(s.pf)} points and a record ${sg(drop(s).dw, String)}-win turnaround, from ${drop(s).from} to ${drop(s).to}.`,
    `On the wrong end of the ${f2(worstLoss(s).pa)} game: the ${f2(-worstLoss(s).m)}-point loss is the heaviest of ${first(s.owner)}'s career.`],
  game: (s) => [`${cap(num(s.highs))} weekly high scores, tying the record, a ${s.startW}–0 start, and ${first(s.owner)}'s first winning career record.`,
    `Lost by ${f2(-worstLoss(s).m)} in Week ${worstLoss(s).week}, and started ${s.starters} different players, the most in the league.`],
  roll: (s) => [`Never scored under ${f2(s.min)}; ${esc(topPlayer(s).name)}'s ${f2(topPlayer(s).pts)} is the best season by a receiver in league history.`,
    `${s.divW}–${s.divL} inside the division and ${s.outW}–${s.outL} outside it, with ${num(s.badBeats)} losses as a top-three scorer.`],
  kareem: (s) => [`Found ${esc(D.draft ? [...D.draft.picks].filter((p) => p.t === s.t && !p.keeper).sort((a, b) => b.pts - a.pts)[0].player : topPlayer(s).name)} in round ${D.draft ? [...D.draft.picks].filter((p) => p.t === s.t && !p.keeper).sort((a, b) => b.pts - a.pts)[0].round : "?"}, and ${first(s.owner)} beat ${first("Ted Williams")} for the first time.`,
    `Never the week's top scorer; the low point was ${f2(s.min)} in Week ${best(s.g, (g) => g.pf, false).week}.`],
  laporta: (s) => [`The league's first 200-point game (${f2(s.max)}) and its best player season (${esc(topPlayer(s).name)}, ${f2(topPlayer(s).pts)}).`,
    `The most volatile team on record, and ${f2(s.left)} points left on the bench.`],
  hamilton: (s) => [`${s.closeW}–${s.closeL} in games decided by under 5, and took the last playoff spot in the final week.`,
    `A ${sg(s.diff)} point differential, the worst by a playoff team, with ${num(s.sub100)} games under 100.`],
  left: (s) => [`The best lineup setting on record (${f1(s.eff * 100)}%), and ${first(s.owner)}'s 50th career win.`,
    `Never won two in a row, went ${s.closeW}–${s.closeL} in close games, and fell from ${drop(s).from} to ${drop(s).to}.`],
  first: (s) => [`${cap(ord(pfRank(s)))} in points, and the highest floor ever: no week under ${f2(s.min)}.`,
    `Opened 0–${s.startL}, and lost ${num(s.benchLosses)} games the best lineup would have won.`],
  hawaii: (s) => [`Swept First and Ted to go ${vs(s.owner, "Ted Williams").all.w}–${vs(s.owner, "Ted Williams").all.l} lifetime against ${first("Ted Williams")}, and put up ${f2(s.max)} in Week ${hiGame(s).week}.`,
    `From ${drop(s).from} to ${drop(s).to}, the biggest one-year drop in league history; lost the last ${num(s.seq.length - s.seq.lastIndexOf("W") - 1)}.`],
  infinity: (s) => [`${cap(num(s.perfect))} perfect lineups, the most in the league, and a Week ${s.g.find((g) => g.won && g.opp === best(NOW, (x) => x.w).t).week} win over the team that finished with the best record.`,
    `${f2(s.pf)} points, the second-fewest ever${inj(s) ? `, with a record ${inj(s).games} starts lost to injury` : ""}; ${vs(s.owner, "JP Torack").all.w}–${vs(s.owner, "JP Torack").all.l} lifetime against ${first("JP Torack")}.`],
};
const teamRows = [...NOW].sort((a, b) => (b.in - a.in) || b.w - a.w || b.pf - a.pf).map((s) => {
  const lines = say[s.t] ? say[s.t](s) : ["", ""];
  return `<div class="tr"><div class="tn"><b>${esc(s.name)}</b><span>${esc(s.owner)} · ${rec(s)} · ${s.seed}</span></div><div class="tg">${lines[0]}</div><div class="tb">${lines[1]}</div></div>`;
}).join("");

/* =====================================================================
   Page
   ===================================================================== */
const byes = D.field.filter((s) => s.seed === "division champion"), others = D.field.filter((s) => s.seed !== "division champion");
const html = `<!doctype html><html><head><meta charset="utf-8"><title>${YEAR} Superlatives</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b0b0b;--ink2:#52514e;--mute:#8a8984;--line:#e4e3df;--soft:#f0efec;--good:#2a78d6;--bad:#e34948;--odd:#c9971c}
@page{size:letter;margin:0.5in 0.45in}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink);font-size:9pt;line-height:1.4;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.kick{font-size:7.8pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
h1{font-size:24pt;font-weight:700;margin:2px 0 4px;letter-spacing:-.02em}
.lede{font-size:9.6pt;color:var(--ink2);margin:0 0 14px;max-width:6.4in}
h2{font-size:12pt;font-weight:700;margin:0 0 2px;letter-spacing:-.005em;break-after:avoid}
.sub{font-size:8.2pt;color:var(--mute);margin:0 0 8px;break-after:avoid}
section{margin-top:20px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
.card{border:1px solid var(--line);border-top:3px solid var(--mute);border-radius:8px;padding:9px 11px 10px;break-inside:avoid}
.card.good{border-top-color:var(--good)}.card.bad{border-top-color:var(--bad)}.card.odd{border-top-color:var(--odd)}
.card .k{font-size:7.2pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--ink2)}
.card .big{font-size:19pt;font-weight:700;letter-spacing:-.02em;line-height:1.15;margin:4px 0 1px;font-variant-numeric:tabular-nums}
.card .who{font-size:8.6pt;font-weight:600}
.card .ctx{font-size:7.8pt;color:var(--ink2);line-height:1.42;margin-top:5px}
.also{margin-top:10px;columns:2;column-gap:18px;font-size:8.2pt;color:var(--ink2)}
.also p{margin:0 0 5px;break-inside:avoid}.also b{color:var(--ink);font-weight:600}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px;break-inside:avoid}
.lab{display:flex;align-items:center;gap:7px;font-weight:700;font-size:9pt;margin:0 0 3px}.lab i{width:9px;height:9px;border-radius:2px;display:inline-block}
.aw{display:grid;grid-template-columns:118px 1fr auto 70px;gap:8px;align-items:baseline;padding:5px 0;border-bottom:1px solid var(--soft);break-inside:avoid}
.two .aw{grid-template-columns:1fr auto 70px}.two .aw .a{grid-column:1/-1;margin-bottom:-4px}
.aw .a{font-size:7.4pt;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mute)}
.aw .w b{font-weight:600;font-size:8.8pt}.aw .w span{display:block;font-size:7.8pt;color:var(--ink2);line-height:1.38}
.aw .val{font-weight:700;font-size:9.4pt;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.aw .tag{text-align:right}
.chip{display:inline-block;font-size:6.8pt;font-weight:700;letter-spacing:.03em;text-transform:uppercase;white-space:nowrap;color:var(--ink2);background:var(--soft);border-radius:4px;padding:1px 5px}
.chip.rec{color:#fff;background:var(--ink)}
.bl{font-size:8.6pt;color:var(--ink2);padding:5px 0;border-bottom:1px solid var(--soft);break-inside:avoid}.bl b{color:var(--ink);font-weight:600}
.cols{columns:2;column-gap:18px}
.tr{display:grid;grid-template-columns:190px 1fr 1fr;gap:12px;padding:6px 0;border-bottom:1px solid var(--soft);break-inside:avoid;font-size:8.2pt;color:var(--ink2)}
.tr.hd{font-size:7.4pt;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mute);border-bottom:1px solid var(--line);padding:3px 0}
.tn b{display:block;color:var(--ink);font-weight:600;font-size:8.8pt}.tn span{font-size:7.4pt;color:var(--mute)}
.tg{border-left:2px solid var(--good);padding-left:8px}.tb{border-left:2px solid var(--bad);padding-left:8px}
.hd .tg,.hd .tb{border-color:transparent}
.foot{margin-top:16px;padding-top:8px;border-top:1px solid var(--line);font-size:7.6pt;color:var(--mute);line-height:1.5}
</style></head><body>
<div class="kick">League History · ${YEAR} regular season</div>
<h1>${YEAR} Superlatives</h1>
<p class="lede">The records, oddities, highs and lows of Weeks 1–${D.weeksPlayed}, each measured against every regular season since 2021. ${byes.length === 2 ? `${list(byes.map((s) => esc(s.name)))} have the byes; ${list(others.map((s) => esc(s.name)))} play in.` : ""}</p>

<h2>Records that fell</h2>
<p class="sub">Each of these is the best or worst mark in the league's ${SS.length} team-seasons.</p>
<div class="cards">${cards.join("")}</div>
<div class="also">${also.map((t) => `<p>${t}</p>`).join("")}</div>

<section><h2>Season awards</h2>
<p class="sub">This year's leader in each category. A tag shows where the mark stands all-time when it is in the top ten.</p>
<div class="two"><div><div class="lab"><i style="background:var(--good)"></i>The good</div>${goodRows.join("")}</div><div><div class="lab"><i style="background:var(--bad)"></i>The not so good</div>${badRows.join("")}</div></div></section>

<section><h2>Games of the year</h2><p class="sub">All ${curNow.length / 2} regular-season games.</p>${gameRows.join("")}</section>

<section><h2>Luck and lineups</h2><p class="sub">Expected wins come from all-play record. Lineup marks compare what was started with the best lineup the roster allowed that week.</p>${luckRows.join("")}</section>

<section><h2>Players</h2><p class="sub">Points count only in weeks a player was in a starting lineup, for the team that started him.</p>${playerRows.join("")}</section>

${draftRows.length ? `<section><h2>The draft, in hindsight</h2><p class="sub">Points as a starter for the team that drafted him. Rounds 1–${D.draft.openRound - 1} were keepers.</p>${draftRows.join("")}</section>` : ""}

<section><h2>Oddities</h2><div class="cols">${odd.join("")}</div></section>

<section><h2>Milestones and rivalries</h2><p class="sub">Career marks are regular season only.</p><div class="cols">${miles.join("")}</div></section>

<section style="break-before:page"><h2>One for every team</h2><p class="sub">Something to brag about, and something to live down.</p>
<div class="tr hd"><div>Team</div><div class="tg">Wore it well</div><div class="tb">Would rather forget</div></div>${teamRows}</section>

<div class="foot">Regular season only, Weeks 1–${D.weeksPlayed}; the playoffs are still to come. All-time marks cover the ${SS.length} team-seasons of the ten current managers since 2021. Starting lineups had a kicker and one flex through 2023, and two flex spots with no kicker since, so team totals from before 2024 are not on quite the same footing. Projections are ESPN's, as recorded in each week's box score.</div>
</body></html>`;
fs.writeFileSync(`${process.argv[2]}/superlatives.html`, html);
console.log(`cards ${cards.length}, awards ${goodRows.length + badRows.length}, games ${gameRows.length}, luck ${luckRows.length}, players ${playerRows.length}, draft ${draftRows.length}, oddities ${odd.length}, milestones ${miles.length}`);
