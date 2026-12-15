/* Season superlatives: the records, oddities, highs and lows of the regular
   season, each one placed against league history.

     node tools/reports/superlatives-build.js <dir>

   Writes <dir>/superlatives.html, which print-pdfs.js turns into the PDF.
   Every number comes from superlatives-data.js; the wording here is the 2026
   season's own, so a line prints only while the data still bears it out. */
const fs = require("fs"), path = require("path");
const D = require("./superlatives-data.js")(process.argv[2]);
const { YEAR, SS, NOW, PAST, TG, TW, PS, now, stand, best, mark, sum } = D;
const REPO = path.resolve(__dirname, "../..");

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

/* Pictures: the site's own. A manager keeps one logo through every team name,
   so a logo is looked up by owner; a player wears his NFL club's. */
const file = (p) => "file://" + encodeURI(path.join(REPO, p));
const OID = {}; for (const s of SS) OID[s.owner] = s.ownerId;
const LOGO = {}; for (const f of fs.readdirSync(path.join(REPO, "logos"))) LOGO[f.replace(/\.\w+$/, "")] = file("logos/" + f);
const NFL = new Set(fs.readdirSync(path.join(REPO, "nfl-logos")).map((f) => f.replace(/\.png$/, "")));
const logo = (owner, cls = "lg") => (LOGO[OID[owner]] ? `<img class="${cls}" src="${LOGO[OID[owner]]}" alt="">` : "");
const T = (name, owner) => `<span class="t">${logo(owner)}${esc(name)}</span>`;
const tS = (s) => T(s.name, s.owner);
const club = {}; for (const p of [...D.starts, ...D.bench]) if (p.y === YEAR && p.nfl) club[p.name] = p.nfl;
const P = (name) => `<span class="t">${NFL.has(club[name]) ? `<img class="nf" src="${file(`nfl-logos/${club[name]}.png`)}" alt="">` : ""}${esc(name)}</span>`;
const trophy = '<svg class="ic" viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V17h3v2.5H8V17h3v-2.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1.2 1.8A6 6 0 0 1 7 8.5V7zm10 0v1.5a6 6 0 0 1-.2 1.3A2 2 0 0 0 18 8V7h-1z" fill="#c9971c"/><rect x="6" y="20" width="12" height="2" rx="1" fill="#c9971c"/></svg>';
const toilet = '<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="2" width="6" height="10" rx="1.2" fill="#7a5c3e"/><rect x="3" y="11" width="18" height="2.4" rx="1.2" fill="#7a5c3e"/><path d="M4.5 14h15a7.5 4.5 0 0 1-6 4.4V20H16v2H8v-2h2.5v-1.6A7.5 4.5 0 0 1 4.5 14z" fill="#7a5c3e"/></svg>';

/* Where a mark stands all-time: only the top ten of anything is worth saying. */
const chip = (st, tone = "") => {
  if (!st || st.rank > 10 || st.same > 4) return "";
  return st.rank === 1 ? `<span class="rk top ${tone}">★ ${st.tie ? "Ties record" : "Record"}</span>` : `<span class="rk">${st.tie ? "T-" : ""}${ord(st.rank)} ever</span>`;
};
const entry = (tone, g, k, big, who, old, note) => `<div class="rec ${tone}"><div class="med">${g}</div><div><div class="k">${k}</div><div class="ln"><span class="big">${big}</span><span class="who">${who}</span></div><p>${note}</p>${old ? `<div class="was">Old mark <s>${old[0]}</s> ${old[1]}</div>` : ""}</div></div>`;
const row = (g, award, who, note, val, tag = "") => `<div class="aw"><div class="g">${g}</div><div class="a">${award}</div><div class="w"><b>${who}</b>${note ? `<span>${note}</span>` : ""}</div><div class="val">${val}</div><div class="tag">${tag}</div></div>`;
const bullet = (g, head, body) => `<div class="bl"><div class="g">${g}</div><div><b>${head}</b>${body}</div></div>`;

const cur = TG.filter((g) => g.cur), curNow = cur.filter((g) => g.y === YEAR), curOld = cur.filter((g) => g.y < YEAR);
const wins = cur.filter((g) => g.won), winsNow = wins.filter((g) => g.y === YEAR);
const pairs = wins.filter((g) => g.oppCur);          // one row per game, both teams still in the league
const boxNow = TW.filter((r) => r.y === YEAR);
const startsNow = D.starts.filter((p) => p.y === YEAR);

/* =====================================================================
   1. Records that fell
   ===================================================================== */
const recs = [], also = [];

const hi = best(curNow, (g) => g.pf), hiOld = best(curOld, (g) => g.pf), hiSt = stand(cur, (g) => g.pf, hi.pf);

const pf = mark((s) => s.pf);
if (pf.st.rank === 1) recs.push(entry("good", "🔥", "Most points in a season", f2(pf.v), tS(pf.s), [f2(pf.wasV), was(pf.was)],
  `${f2(pf.v / pf.s.G)} a week, ${Math.round((pf.v / pf.s.G / D.lgAvg[YEAR] - 1) * 100)}% above the league average.`));

const yNow = D.yoy.filter((x) => x.y === YEAR), yOld = D.yoy.filter((x) => x.y < YEAR);
const up = best(yNow, (x) => x.dw), upOld = best(yOld, (x) => x.dw);
if (up.dw > upOld.dw) {
  const pts = stand(D.yoy, (x) => x.dpf, up.dpf), lastYr = PAST.filter((s) => s.y === YEAR - 1), before = lastYr.find((s) => s.owner === up.owner);
  const fromWorst = before && before.w === Math.min(...lastYr.map((s) => s.w)) && (NOW.find((s) => s.owner === up.owner) || {}).seed === "division champion";
  recs.push(entry("good", "📈", "Biggest one-year turnaround", `${sg(up.dw, String)} wins`, `${T(up.owner, up.owner)} · ${up.from} to ${up.to}`,
    [`${sg(upOld.dw, String)} wins`, `${esc(upOld.owner)}, ${upOld.from} to ${upOld.to} in ${upOld.y}`],
    `${fromWorst ? "From the league's worst record to a division title. " : ""}${pts.rank === 1 ? `The ${f2(up.dpf)} extra points are the biggest jump on record too.` : ""}`));
}
const down = best(yNow, (x) => x.dw, false), downOld = best(yOld, (x) => x.dw, false);
if (down.dw < downOld.dw) recs.push(entry("bad", "📉", "Biggest one-year drop", `${sg(down.dw, String)} wins`, `${T(down.owner, down.owner)} · ${down.from} to ${down.to}`,
  [`${sg(downOld.dw, String)} wins`, `${esc(downOld.owner)}, ${downOld.from} to ${downOld.to} in ${downOld.y}`],
  `${yNow.filter((x) => x.dw === downOld.dw).map((x) => `${esc(x.owner)}'s ${x.from} to ${x.to} this year matches the old mark, and still isn't the worst fall of the season.`).join(" ") || "Nobody had ever fallen this far in a year."}`));

const mvp = best(PS.filter((x) => x.y === YEAR), (x) => x.pts), mvpOld = best(PS.filter((x) => x.y < YEAR), (x) => x.pts);
const mvpSt = stand(PS, (x) => x.pts, mvp.pts);
const overOld = PS.filter((x) => x.y === YEAR && x.pts > mvpOld.pts && x !== mvp);
if (mvpSt.rank === 1) recs.push(entry("good", "⭐", "Best season by a player", f2(mvp.pts), `${P(mvp.name)} · ${esc(mvp.team)}`, [f2(mvpOld.pts), `${esc(mvpOld.name)}, ${mvpOld.y}`],
  `${f2(mvp.pts / mvp.n)} a start over ${mvp.n} starts.${overOld.length ? ` ${list(overOld.map((x) => `${esc(x.name)} (${f2(x.pts)}, ${esc(x.team)})`))} beat the old record as well.` : ""}`));

const poNow = best(D.field, (s) => s.diff, false), poOld = best(D.PO.filter((s) => s.y < YEAR), (s) => s.diff, false);
const poSt = stand(D.PO, (s) => s.diff, poNow.diff, false);
if (poSt.rank === 1) recs.push(entry("bad", "🚪", "Worst point differential by a playoff team", sg(poNow.diff), `${tS(poNow)} · ${rec(poNow)}`, [sg(poOld.diff), was(poOld)],
  `Won by ${f2(poNow.avgWin)} a game, lost by ${f2(poNow.avgLoss)}, and got in anyway.`));

const steady = mark((s) => s.sd, false), wild = mark((s) => s.sd, true);
if (steady.st.rank === 1) recs.push(entry("odd", "📏", "Most consistent team ever", `±${f2(steady.v)}`, tS(steady.s), [`±${f2(steady.wasV)}`, was(steady.was)],
  `The spread (standard deviation) of its weekly scores.${steady.s.highs === 0 && steady.s.lows === 0 ? " Never the week's high scorer, never its low." : ""}`));
if (wild.st.rank === 1) recs.push(entry("odd", "🎢", "Most volatile team ever", `±${f2(wild.v)}`, tS(wild.s), [`±${f2(wild.wasV)}`, was(wild.was)],
  `From ${f2(wild.s.min)} to ${f2(wild.s.max)} in the same season.`));

const floor = mark((s) => s.min, true);
if (floor.st.rank === 1) recs.push(entry("odd", "🧱", "Highest floor", f2(floor.v), `${tS(floor.s)} · its worst week`, [f2(floor.wasV), was(floor.was)],
  `No team's worst week has ever been this good. They went ${rec(floor.s)} anyway.`));

const eff = mark((s) => s.eff, true);
if (eff.st.rank === 1) recs.push(entry("good", "🧠", "Best lineup setting", `${f1(eff.v * 100)}%`, tS(eff.s), [`${f1(eff.wasV * 100)}%`, was(eff.was)],
  `Share of the best possible lineup actually started. Only ${f2(eff.s.left)} points sat on the bench all year.`));

const projPool = TW.filter((r) => r.projOk);
const boom = best(projPool.filter((r) => r.y === YEAR), (r) => r.score - r.proj), boomOld = best(projPool.filter((r) => r.y < YEAR), (r) => r.score - r.proj);
const boomRec = boom.score - boom.proj > boomOld.score - boomOld.proj, boomIsHi = boom.t === hi.t && boom.week === hi.week;
if (boomRec && !boomIsHi) recs.push(entry("good", "💥", "Biggest beat of the projection", sg(boom.score - boom.proj), `${T(boom.name, boom.owner)} · Week ${boom.week}`, [sg(boomOld.score - boomOld.proj), was(boomOld)],
  `Projected for ${f2(boom.proj)}, scored ${f2(boom.score)}.`));

if (D.injuries) {
  const inj = best(D.injuries.now, (r) => r.games), injOld = best(D.injuries.rows.filter((r) => r.y < YEAR), (r) => r.games);
  if (inj.games > injOld.games) recs.push(entry("bad", "🚑", "Most starts lost to injury", String(inj.games), T(D.clean(inj.name), inj.owner), [String(injOld.games), `${injOld.y} ${esc(D.clean(injOld.name))}`],
    `Games regular starters missed while hurt. ${list(D.injuries.missed(inj.ft).slice(0, 3).map((p) => `${esc(p.name)} (${p.n})`))} missed the most.`));
}

const o120 = mark((s) => s.over120);
if (o120.st.rank === 1 && !o120.st.tie) also.push(`${tS(o120.s)} scored 120 or more in ${o120.v} of ${o120.s.G} weeks, one more than any team before.`);
const win = mark((s) => s.avgWin, false, SS.filter((s) => s.w >= 4));
if (win.st.rank === 1) also.push(`${tS(win.s)} won by an average of ${f2(win.v)}, the thinnest margin of any team with four or more wins.`);
const f40 = Object.entries(D.big40).map(([k, n]) => ({ y: +k.split("|")[0], team: k.split("|")[1], n }));
const f40Now = best(f40.filter((x) => x.y === YEAR), (x) => x.n), f40Old = best(f40.filter((x) => x.y < YEAR), (x) => x.n);
if (f40Now.n > f40Old.n) also.push(`${T(f40Now.team, (NOW.find((s) => s.name === f40Now.team) || {}).owner)} got ${num(f40Now.n)} 40-point games from its starters; no team had more than ${num(f40Old.n)}.`);
const y40 = D.perYear(40), y30 = D.perYear(30);
const oldMax = (c) => Math.max(...Object.keys(c).filter((y) => +y < YEAR).map((y) => c[y]));
if (y40[YEAR] > oldMax(y40) && y30[YEAR] > oldMax(y30)) also.push(`<b>League-wide,</b> starters produced ${y40[YEAR]} games of 40 or more and ${y30[YEAR]} of 30 or more, both the most in a season (old highs ${oldMax(y40)} and ${oldMax(y30)}).`);
const optM = mark((s) => s.opt);
if (optM.st.rank === 1) also.push(`${tS(optM.s)} had ${f2(optM.v)} points available with perfect lineups, the most any roster has offered.`);
const few = SS.filter((s) => s.w <= 5), fewNow = best(few.filter((s) => s.y === YEAR), (s) => s.pf), fewOld = best(few.filter((s) => s.y < YEAR), (s) => s.pf);
if (fewNow.pf > fewOld.pf) also.push(`${tS(fewNow)} scored ${f2(fewNow.pf)}, the most ever by a team with five wins or fewer (old high ${f2(fewOld.pf)}, ${was(fewOld)}).`);
const ties = [];
const highs = mark((s) => s.highs);
if (highs.st.rank === 1 && highs.st.tie) ties.push(`${num(highs.v)} weekly high scores (${list(highs.co.map((s) => esc(s.name)))})`);
const o170 = mark((s) => s.over170);
if (o170.st.rank === 1 && o170.st.tie) ties.push(`${num(o170.v)} games of 170 or more (${esc(o170.s.name)})`);
const bl = mark((s) => s.benchLosses);
if (bl.st.rank === 1 && bl.st.tie) ties.push(`${num(bl.v)} losses a better lineup would have won (${esc(bl.s.name)})`);
if (ties.length) also.push(`<b>Records tied:</b> ${list(ties)}.`);

/* Every score in league history as one dot, stacked in two-point bins, so the
   record sits where it belongs: alone, far off the end. */
function dotPlot(W) {
  const lo = 56, bin = 2, nb = Math.ceil((Math.max(hi.pf, 216) + 4 - lo) / bin), pitch = W / nb, r = pitch * 0.4;
  const order = [...cur].sort((a, b) => (a.y === YEAR) - (b.y === YEAR) || a.y - b.y || a.week - b.week);
  const h = new Array(nb).fill(0), at = order.map((g) => { const b = Math.max(0, Math.min(nb - 1, Math.floor((g.pf - lo) / bin))); return { g, b, k: h[b]++ }; });
  const top = 16, H = Math.max(...h) * pitch + top, x = (v) => ((v - lo) / bin) * pitch;
  const pos = (d) => [(d.b + 0.5) * pitch, H - (d.k + 0.5) * pitch];
  let out = "";
  for (const d of at) {
    if (d.g === hi || d.g === hiOld) continue;
    const [cx, cy] = pos(d);
    out += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(2)}" fill="${d.g.y === YEAR ? "#fff" : "rgba(255,255,255,.26)"}"/>`;
  }
  const [ox, oy] = pos(at.find((d) => d.g === hiOld)), [nx, ny] = pos(at.find((d) => d.g === hi));
  out += `<circle cx="${ox}" cy="${oy}" r="${r + 0.6}" fill="none" stroke="#fff" stroke-width="1.2"/><line x1="${ox}" y1="${oy - r - 3}" x2="${ox}" y2="${oy - 26}" stroke="rgba(255,255,255,.5)"/><text x="${ox}" y="${oy - 30}" text-anchor="middle" class="dl">old record ${f2(hiOld.pf)}</text>`;
  out += `<circle cx="${nx}" cy="${ny}" r="${r + 2}" fill="#f2c230"/><line x1="${nx}" y1="${ny - r - 5}" x2="${nx}" y2="${ny - 44}" stroke="#f2c230"/><text x="${nx + 3}" y="${ny - 48}" text-anchor="end" class="dl gold">${f2(hi.pf)}</text>`;
  let ax = `<line x1="0" y1="${H + 2}" x2="${W}" y2="${H + 2}" stroke="rgba(255,255,255,.35)"/>`;
  for (let v = 75; v <= hi.pf; v += 25) ax += `<line x1="${x(v)}" y1="${H + 2}" x2="${x(v)}" y2="${H + 5}" stroke="rgba(255,255,255,.35)"/><text x="${x(v)}" y="${H + 14}" text-anchor="middle" class="dt">${v}</text>`;
  return `<svg width="${W}" height="${H + 18}" viewBox="0 0 ${W} ${H + 18}">${out}${ax}</svg>`;
}
const hero = hiSt.rank === 1 ? `<div class="hero"><div class="hl"><div class="hk">🚀 Highest score in league history</div><div class="hn">${f2(hi.pf)}</div>
<div class="hw">${T(hi.name, hi.owner)} · Week ${hi.week}</div>
<p>${hi.pf >= 200 && hiOld.pf < 200 ? "The league's first 200-point game" : "A new high"}, ${f2(hi.pf - hiOld.pf)} clear of the old record (${was(hiOld)}). ${esc(hi.oppName)} scored ${f2(hi.pa)} and lost by ${f2(hi.m)}. No playoff game has topped ${f2(D.postBest.pf)} either.${boomRec && boomIsHi ? ` ESPN projected ${f2(boom.proj)}; beating that by ${f2(boom.score - boom.proj)} is a record as well (old mark ${sg(boomOld.score - boomOld.proj)}).` : ""}</p></div>
<div class="hr">${dotPlot(418)}<div class="cap"><i class="d1"></i>${YEAR} <i class="d2"></i>${Math.min(...cur.map((g) => g.y))}–${String(YEAR - 1).slice(2)} · every regular-season score, one dot per team per week (${cur.length} of them)</div></div></div>` : "";

/* =====================================================================
   2. Season awards
   ===================================================================== */
const names = (m) => list(m.co.map(tS));
const goodRows = [], badRows = [];
{
  const w = mark((s) => s.w), ap = mark((s) => s.ap), df = mark((s) => s.diff), pa = mark((s) => s.pa, false);
  const ws = mark((s) => s.winRun.best), st = mark((s) => s.startW), pj = mark((s) => s.vsProj), dv = mark((s) => s.divW / (s.divW + s.divL), true, SS.filter((s) => s.divW + s.divL));
  goodRows.push(row("👑", "Best record", names(w), `The record is ${rec(w.was)} (${was(w.was)})`, rec(w.s), chip(w.st)));
  goodRows.push(row("🔥", "Most points", tS(pf.s), `${f2(pf.v / pf.s.G)} a week`, f2(pf.v), chip(pf.st)));
  goodRows.push(row("🌐", "Best all-play record", tS(ap.s), "Its record if every team played every other team each week", `${ap.s.apw}–${ap.s.apl}`, chip(ap.st)));
  goodRows.push(row("🧮", "Best point differential", tS(df.s), `The record is ${sg(df.wasV)} (${was(df.was)})`, sg(df.v), chip(df.st)));
  goodRows.push(row("🥇", "Most weekly high scores", names(highs), "", String(highs.v), chip(highs.st)));
  goodRows.push(row("⚡", "Longest win streak", names(ws), `Weeks ${ws.s.winRun.at}–${ws.s.winRun.at + ws.v - 1}${ws.s.lossRun.best < 2 ? "; never lost two in a row" : ""}`, `${ws.v} wins`, chip(ws.st)));
  goodRows.push(row("🏁", "Best start", names(st), "", `${st.v}–0`, chip(st.st)));
  goodRows.push(row("🛡️", "Fewest points against", tS(pa.s), "", f2(pa.v), chip(pa.st)));
  goodRows.push(row("🏠", "Best division record", names(dv), "", `${dv.s.divW}–${dv.s.divL}`, chip(dv.st)));
  goodRows.push(row("🔮", "Most over projection", tS(pj.s), `Beat the projection in ${pj.s.beatProj} of ${pj.s.G} weeks`, sg(pj.v), chip(pj.st)));

  const lw = mark((s) => s.w, false), lpf = mark((s) => s.pf, false), lap = mark((s) => s.ap, false), ldf = mark((s) => s.diff, false), mpa = mark((s) => s.pa);
  const lows = mark((s) => s.lows), ls = mark((s) => s.lossRun.best), sb = mark((s) => s.sub100), lpj = mark((s) => s.vsProj, false), ldv = mark((s) => s.divW / (s.divW + s.divL), false, SS.filter((s) => s.divW + s.divL));
  badRows.push(row("🪦", "Worst record", names(lw), "", rec(lw.s), chip(lw.st, "bad")));
  badRows.push(row("🏜️", "Fewest points", tS(lpf.s), `Only ${was(lpf.st.rank === 2 ? best(PAST, (s) => s.pf, false) : lpf.was)} scored fewer`, f2(lpf.v), chip(lpf.st, "bad")));
  badRows.push(row("🥊", "Worst all-play record", tS(lap.s), `Would have won ${lap.s.apw} of ${lap.s.apw + lap.s.apl} games against the whole league`, `${lap.s.apw}–${lap.s.apl}`, chip(lap.st, "bad")));
  badRows.push(row("🕳️", "Worst point differential", tS(ldf.s), "", sg(ldf.v), chip(ldf.st, "bad")));
  badRows.push(row("🥄", "Most weekly low scores", names(lows), "", String(lows.v), chip(lows.st, "bad")));
  badRows.push(row("🌧️", "Longest losing streak", names(ls), ls.s.startL === ls.v ? `Opened 0–${ls.v}, the ${ord(stand(SS, (s) => s.startL, ls.v).rank)}-worst start ever` : "", `${ls.v} losses`, chip(ls.st, "bad")));
  badRows.push(row("🚧", "Most games under 100", names(sb), "", String(sb.v), chip(sb.st, "bad")));
  badRows.push(row("🧲", "Most points against", tS(mpa.s), "", f2(mpa.v), chip(mpa.st, "bad")));
  badRows.push(row("🏚️", "Worst division record", names(ldv), "", `${ldv.s.divW}–${ldv.s.divL}`, chip(ldv.st, "bad")));
  badRows.push(row("💤", "Most under projection", tS(lpj.s), `Beat the projection in ${lpj.s.beatProj} of ${lpj.s.G} weeks`, sg(lpj.v), chip(lpj.st, "bad")));
}

/* =====================================================================
   3. Games of the year
   ===================================================================== */
const gameRows = [];
{
  const line = (g) => `${T(g.name, g.owner)} ${f2(g.pf)} <i>over</i> <span class="lo">${T(g.oppName, g.oppOwner)} ${f2(g.pa)}</span>`;
  const wk = (g) => `Week ${g.week}`;
  const blow = best(winsNow, (g) => g.m), tight = best(winsNow, (g) => g.m, false);
  const combo = best(winsNow, (g) => g.pf + g.pa), dull = best(winsNow, (g) => g.pf + g.pa, false);
  const lowScore = best(curNow, (g) => g.pf, false), lowWin = best(winsNow, (g) => g.pf, false), highLoss = best(curNow.filter((g) => !g.won), (g) => g.pf);
  const both = (g) => g.rank === 1 && D.oppRow(g).rank === g.n;
  const bothBy = {}; for (const g of wins.filter(both)) bothBy[g.y] = (bothBy[g.y] || 0) + 1;
  const bothOld = Math.max(...Object.keys(bothBy).filter((y) => +y < YEAR).map((y) => bothBy[y]));
  gameRows.push(row("🚀", "Highest score", line(hi), `${wk(hi)}. ${esc(hi.owner)}'s teams had never topped ${f2(D.careers.find((c) => c.owner === hi.owner).hiBefore)}`, f2(hi.pf), chip(hiSt)));
  gameRows.push(row("🚜", "Biggest blowout", line(blow), `${wk(blow)}${both(blow) ? ". The week's highest and lowest scores met in one game" : ""}`, f2(blow.m), chip(stand(wins, (g) => g.m, blow.m))));
  gameRows.push(row("📸", "Closest game", line(tight), `${wk(tight)}${lowWin === tight ? ", and the lowest winning score of the year" : ""}`, f2(tight.m), chip(stand(pairs, (g) => g.m, tight.m, false))));
  gameRows.push(row("🎆", "Most points, both teams", line(combo), wk(combo), f2(combo.pf + combo.pa), chip(stand(pairs, (g) => g.pf + g.pa, combo.pf + combo.pa))));
  gameRows.push(row("🥱", "Fewest points, both teams", line(dull), wk(dull), f2(dull.pf + dull.pa), ""));
  gameRows.push(row("🧊", "Lowest score", `${T(lowScore.name, lowScore.owner)} ${f2(lowScore.pf)}`, `${wk(lowScore)}, a loss to ${esc(lowScore.oppName)}`, f2(lowScore.pf), ""));
  if (lowWin !== tight) gameRows.push(row("🫣", "Lowest winning score", line(lowWin), wk(lowWin), f2(lowWin.pf), ""));
  gameRows.push(row("💔", "Highest score in a loss", `${T(highLoss.name, highLoss.owner)} ${f2(highLoss.pf)}`, `${wk(highLoss)}: ${ord(highLoss.rank)} in the league that week, and it ran into ${esc(highLoss.oppName)}'s ${f2(highLoss.pa)}`, f2(highLoss.pf), ""));
  const dog = best(boxNow.filter((r) => r.won && r.projOk && D.twOpp(r).projOk), (r) => D.twOpp(r).proj - r.proj);
  gameRows.push(row("🐶", "Biggest upset", `${T(dog.name, dog.owner)} ${f2(dog.score)} <i>over</i> <span class="lo">${T(dog.oppName, D.twOpp(dog).owner)} ${f2(dog.oppScore)}</span>`, `Week ${dog.week}. Projected to lose ${f2(D.twOpp(dog).proj)}–${f2(dog.proj)}`, `+${f2(D.twOpp(dog).proj - dog.proj)}`, ""));
  if (bothBy[YEAR] > bothOld) gameRows.push(row("🍽️", "Feast meets famine", `${bothBy[YEAR]} games paired the week's best score with its worst`, `Weeks ${list(winsNow.filter(both).map((g) => g.week).sort((a, b) => a - b))}. No season had more than ${num(bothOld)}`, String(bothBy[YEAR]), `<span class="rk top">★ Record</span>`));
}

/* =====================================================================
   4. Luck and lineups
   ===================================================================== */
const luckRows = [];
{
  const un = mark((s) => s.wae, false), lu = mark((s) => s.wae, true);
  const pfRank = (s) => stand(NOW, (x) => x.pf, s.pf).rank;
  luckRows.push(row("☔", "Unluckiest team", tS(un.s), `${cap(ord(pfRank(un.s)))} in points, ${rec(un.s)} in the standings. Its all-play record earned ${f1(un.s.ap * un.s.G)} wins`, `${sg(un.v, f1)} wins`, chip(un.st, "bad")));
  luckRows.push(row("🍀", "Luckiest team", tS(lu.s), `Earned ${f1(lu.s.ap * lu.s.G)} wins by all-play and banked ${lu.s.w}${lu.s === best(NOW, (s) => s.w) ? "; even the best team got some help" : ""}`, `${sg(lu.v, f1)} wins`, chip(lu.st)));
  const cl = mark((s) => s.closeW - s.closeL), hard = mark((s) => s.closeW - s.closeL, false);
  luckRows.push(row("😅", "Best in close games", names(cl), `Games decided by under 5. ${esc(poNow.name)}'s ${num(poNow.w)} wins came by an average of ${f2(poNow.avgWin)}`, `${cl.s.closeW}–${cl.s.closeL}`, ""));
  luckRows.push(row("😬", "Worst in close games", names(hard), hard.s.seed === "first team out" ? "Missed the playoffs by one game" : "", `${hard.s.closeW}–${hard.s.closeL}`, ""));
  const beats = mark((s) => s.badBeats);
  luckRows.push(row("🤕", "Most bad beats", names(beats), "Losses while posting one of the week's three best scores", String(beats.v), chip(beats.st, "bad")));
  luckRows.push(row("🧠", "Best lineup setter", tS(eff.s), `Left ${f2(eff.s.left)} on the bench in ${eff.s.G} weeks`, `${f1(eff.v * 100)}%`, chip(eff.st)));
  const sloppy = mark((s) => s.eff, false), left = mark((s) => s.left);
  luckRows.push(row("🙈", "Worst lineup setter", tS(sloppy.s), `${f2(left.s === sloppy.s ? left.v : sloppy.s.left)} points left on the bench, and ${num(sloppy.s.benchLosses)} losses the best lineup would have won`, `${f1(sloppy.v * 100)}%`, chip(left.s === sloppy.s ? left.st : sloppy.st, "bad")));
  const wasted = best(boxNow, (r) => r.left), wst = stand(TW, (r) => r.left, wasted.left);
  luckRows.push(row("🪑", "Most points left on a bench", `${T(wasted.name, wasted.owner)}, Week ${wasted.week}`, `Started ${f2(wasted.score)} of a possible ${f2(wasted.opt)}, with ${esc(wasted.benchBest.name)} (${f1(wasted.benchBest.pts)}) sitting. ${wasted.won ? "Won anyway" : "Lost"}`, f2(wasted.left), chip(wst, "bad")));
  const costly = best(boxNow.filter((r) => !r.won && r.opt > r.oppScore), (r) => r.left);
  luckRows.push(row("💸", "Costliest bench", `${T(costly.name, costly.owner)}, Week ${costly.week}`, `Lost ${f2(costly.oppScore)}–${f2(costly.score)} to ${esc(costly.oppName)} with ${f2(costly.opt)} on the roster`, f2(costly.left), ""));
  const perf = mark((s) => s.perfect), low = best(boxNow, (r) => r.score, false);
  luckRows.push(row("✅", "Most perfect lineups", names(perf), low.left < 0.005 && low.t === perf.s.t ? `One of them scored ${f2(low.score)}, the lowest score of the season` : "", String(perf.v), ""));
  if (D.injuries) {
    const fl = best(D.injuries.now, (r) => r.flips), fst = stand(D.injuries.rows, (r) => r.flips, fl.flips);
    luckRows.push(row("🩹", "Most losses to injury", T(D.clean(fl.name), fl.owner), "Games a healthy lineup would have won", String(fl.flips), chip(fst, "bad")));
  }
}

/* =====================================================================
   5. Players and the draft
   ===================================================================== */
const playerRows = [], draftRows = [];
{
  const game = (p) => `${P(p.name)} <span class="lo">${esc(p.team)}</span>`;
  const top = [...startsNow].sort((a, b) => b.pts - a.pts);
  playerRows.push(row("🏆", "Most valuable player", game(mvp), `${f2(mvp.pts / mvp.n)} a start, ${f2(mvp.pts - PS.filter((x) => x.y === YEAR).sort((a, b) => b.pts - a.pts)[1].pts)} clear of the next player`, f2(mvp.pts), chip(mvpSt)));
  for (const [pos, g] of [["WR", "🧤"], ["QB", "🎯"], ["TE", "🦾"]]) {
    const p = best(PS.filter((x) => x.y === YEAR && x.pos === pos), (x) => x.pts), st = stand(PS.filter((x) => x.pos === pos), (x) => x.pts, p.pts);
    playerRows.push(row(g, `Best ${pos}`, game(p), st.rank === 1 ? `Best season by a ${pos === "WR" ? "receiver" : pos === "QB" ? "quarterback" : "tight end"} in league history, ${f2(p.pts / p.n)} a start` : `${f2(p.pts / p.n)} a start`, f2(p.pts), chip(st)));
  }
  playerRows.push(row("🌋", "Best single game", game(top[0]), `Week ${top[0].week}, in the ${f2(boxNow.find((r) => r.t === top[0].t && r.week === top[0].week).score)}-point game. Next: ${list(top.slice(1, 4).map((p) => `${esc(p.name)} ${f1(p.pts)}`))}`, f1(top[0].pts), chip(stand(D.starts, (p) => p.pts, top[0].pts))));
  const worst = best(startsNow, (p) => p.pts, false), dst = best(startsNow.filter((p) => p.pos === "DST"), (p) => p.pts);
  playerRows.push(row("🤢", "Worst start", game(worst), `Week ${worst.week}${dst.name === worst.name && dst.t === worst.t ? `. The same unit scored ${f1(dst.pts)} for them in Week ${dst.week}, the best defensive game of the year` : ""}`, sg(worst.pts, f1), ""));
  const pj = D.starts.filter((p) => p.proj), bust = best(pj.filter((p) => p.y === YEAR), (p) => p.pts - p.proj, false), bst = stand(pj, (p) => p.pts - p.proj, bust.pts - bust.proj, false);
  playerRows.push(row("💀", "Biggest bust", game(bust), `Week ${bust.week}: ${f1(bust.pts)} points against a projection of ${f2(bust.proj)}`, sg(bust.pts - bust.proj), chip(bst, "bad")));
  const pop = best(pj.filter((p) => p.y === YEAR), (p) => p.pts - p.proj);
  playerRows.push(row("🎁", "Biggest surprise", game(pop), `Week ${pop.week}: ${f1(pop.pts)} points against a projection of ${f2(pop.proj)}`, sg(pop.pts - pop.proj), ""));
  const sat = best(D.bench.filter((p) => p.y === YEAR), (p) => p.pts), sst = stand(D.bench, (p) => p.pts, sat.pts), satOld = best(D.bench.filter((p) => p.y < YEAR), (p) => p.pts);
  playerRows.push(row("🛋️", "Best game left on a bench", game(sat), `Week ${sat.week}${sst.rank === 2 ? `. Only ${esc(satOld.name)}'s ${f1(satOld.pts)} in ${satOld.y} was a bigger regular-season benching` : ""}`, f1(sat.pts), chip(sst, "bad")));
  const many = mark((s) => s.starters), few = mark((s) => s.starters, false);
  playerRows.push(row("🎠", "Roster churn", `${tS(many.s)} started ${many.v} different players`, `${esc(few.s.name)} used ${few.v}${few.st.rank <= 3 ? `, the ${few.st.rank === 1 ? "fewest" : ord(few.st.rank) + "-fewest"} ever` : ""}`, `${many.v} / ${few.v}`, ""));

  if (D.draft) {
    const open = D.draft.picks.filter((p) => !p.keeper);
    const late = [...open].filter((p) => p.round >= D.draft.openRound + 4).sort((a, b) => b.pts - a.pts);
    const pk = (p) => `${P(p.player)} <span class="lo">round ${p.round}, ${esc(p.team)}</span>`;
    const mp = open.find((p) => p.player === mvp.name);
    if (mp) draftRows.push(row("🏅", "Best pick", pk(mp), `No. ${mp.overall} overall${mp.overall === Math.min(...open.map((p) => p.overall)) ? ", the first pick after the keepers" : ""}`, f2(mvp.pts), ""));
    draftRows.push(row("💎", "Steal of the draft", pk(late[0]), `Pick ${late[0].overall} of ${D.draft.picks.length}. Next: ${list(late.slice(1, 3).map((p) => `${esc(p.player)} (round ${p.round}, ${esc(p.team)}, ${f1(p.pts)})`))}`, f2(late[0].pts), ""));
    const early = open.filter((p) => p.round <= D.draft.openRound + 2).sort((a, b) => a.ptsAny - b.ptsAny);
    draftRows.push(row("🗑️", "Bust of the draft", pk(early[0]), `Pick ${early[0].overall}: ${early[0].startsAny ? `${num(early[0].startsAny)} starts all season` : "never started a game for anyone"}. Next: ${list(early.slice(1, 3).map((p) => `${esc(p.player)} (round ${p.round}, ${esc(p.team)}, ${f1(p.ptsAny)})`))}`, f2(early[0].ptsAny), ""));
    const keep = D.draft.picks.filter((p) => p.keeper).sort((a, b) => b.pts - a.pts);
    draftRows.push(row("🔒", "Best keeper", `${P(keep[0].player)} <span class="lo">${esc(keep[0].team)}</span>`, `Then ${list(keep.slice(1, 3).map((p) => `${esc(p.player)} (${esc(p.team)}, ${f1(p.pts)})`))}`, f2(keep[0].pts), ""));
    const kb = [...D.draft.keepersBy].sort((a, b) => a.pts - b.pts);
    draftRows.push(row("🥀", "Least from its keepers", tS(kb[0].s), `${list(kb[0].list.map((p) => `${esc(p.player)} ${f1(p.pts)}`))}. ${esc(kb[kb.length - 1].s.name)} got the most, ${f2(kb[kb.length - 1].pts)}`, f2(kb[0].pts), ""));
    const fa = D.draft.undrafted[0];
    draftRows.push(row("🛒", "Best pickup", `${P(fa.name)} <span class="lo">${esc(fa.team)}</span>`, `Undrafted; ${fa.n} starts`, f2(fa.pts), ""));
  }
}

/* =====================================================================
   6. Oddities
   ===================================================================== */
const odd = [];
{
  const alt = NOW.filter((s) => s.w >= 6 && s.winRun.best === 1);
  if (alt.length && !PAST.some((s) => s.w >= 6 && s.winRun.best === 1)) for (const s of alt) odd.push(bullet("🏓", `${esc(s.name)} never won two in a row.`, ` <span class="seq">${s.seq.split("").map((c) => `<i class="${c}">${c}</i>`).join("")}</span> No team with six or more wins had ever gone a full season without back-to-back wins.`));
  const lastYear = PAST.find((s) => s.y === YEAR - 1 && s.owner === mvp.owner);
  if (mvp.team.toLowerCase().includes(mvp.name.split(" ").pop().toLowerCase())) odd.push(bullet("🏷️", `${esc(mvp.team)} named the team after the right player.`, ` ${lastYear && lastYear.name !== mvp.team ? `${esc(mvp.owner)}'s team was ${esc(lastYear.name)} a year ago. ` : ""}${esc(mvp.name)} answered with the best season any player has had in this league.`));
  const low = best(boxNow, (r) => r.score, false);
  if (low.left < 0.005) odd.push(bullet("🤷", "A perfect lineup, and the worst score of the year.", ` ${esc(low.name)} started the best lineup its roster allowed in Week ${low.week} and scored ${f2(low.score)}, the lowest total anyone posted all season.`));
  const z = best(boxNow, (r) => r.zeros.length);
  const zs = now(z.t);
  const born = D.draft && D.draft.dayNames[z.t];
  if (z.zeros.length >= 3) odd.push(bullet("😴", `${esc(z.name)} lived up to the name.`, ` ${born && born !== z.name ? `${esc(born)} on draft day, renamed during the season. ` : ""}${cap(num(z.zeros.length))} of its starters scored nothing in Week ${z.week} (${list(z.zeros.map((p) => esc(p.name)))}), and its starters put up a zero or worse ${num(zs.zeros)} times in all, the most in the league.`));
  const dv = {}; for (const x of curNow.filter((x) => x.won && x.div !== x.oppDiv)) dv[x.div] = (dv[x.div] || 0) + 1;
  const [da, db] = Object.entries(dv).sort((a, b) => b[1] - a[1]);
  if (da && db && da[1] !== db[1]) odd.push(bullet("⚔️", `${da[0]} took the Division War ${da[1]}–${db[1]}.`, ` ${D.bet[da[0]] ? `That is ${esc(D.bet[da[0]])}'s side of the bet with ${esc(D.bet[db[0]])}. ` : ""}${esc(poNow.name)} went ${poNow.divW}–${poNow.divL} inside ${db[0]} and ${poNow.outW}–${poNow.outL} against ${da[0]}.`));
  const never = NOW.filter((s) => s.min >= 100);
  if (never.length) odd.push(bullet("💯", `${list(never.map((s) => esc(s.name)))} never scored under 100.`, ` Between them they went ${sum(never, (s) => s.w)}–${sum(never, (s) => s.l)}. ${esc(best(NOW.filter((s) => s.in), (s) => s.sub100).name)} scored under 100 ${num(best(NOW.filter((s) => s.in), (s) => s.sub100).sub100)} times and made the playoffs.`));
  const noHigh = NOW.filter((s) => s.in && s.highs === 0);
  if (noHigh.length) odd.push(bullet("🤫", `${list(noHigh.map((s) => esc(s.name)))} made the playoffs without once being the week's top scorer.`, ` ${noHigh.map((s) => `It also started only ${s.starters} different players all year${stand(SS, (x) => x.starters, s.starters, false).rank <= 3 ? `, the ${ord(stand(SS, (x) => x.starters, s.starters, false).rank)}-fewest ever` : ""}.`).join(" ")}`));
  const w11 = winsNow.filter((x) => x.m < 2), wk = {}; for (const x of w11) (wk[x.week] = wk[x.week] || []).push(x);
  for (const [w, a] of Object.entries(wk)) if (a.length >= 2) odd.push(bullet("🤏", `Week ${w} had two games decided by under two points.`, ` ${a.map((x) => `${esc(x.name)} ${f2(x.pf)}, ${esc(x.oppName)} ${f2(x.pa)}`).join("; ")}.`));
  const last = Math.max(...curNow.map((x) => x.week));
  const thief = D.field.find((s) => !D.fieldBefore.includes(s));
  if (thief) { const x = thief.g.find((y) => y.week === last); odd.push(bullet("🎟️", "The last playoff spot changed hands on the final day.", ` ${esc(thief.name)} started Week ${last} outside the field, beat ${esc(x.oppName)} by ${f2(x.m)} while ${list(D.fieldBefore.filter((s) => !D.field.includes(s)).map((s) => esc(s.name)))} lost, and got in at ${rec(thief)} with ${f2(thief.pf)} points, ${ord(stand(NOW, (s) => s.pf, thief.pf).rank)} in the league.`)); }
}

/* =====================================================================
   7. Report cards, milestones and rivalries
   ===================================================================== */
/* Every manager's regular-season record, year by year. The live season has no
   final standing yet, so it carries no trophy or toilet. */
const years = [...new Set(SS.map((s) => s.y))].sort();
const finish = (s) => { const se = D.LD.seasons.find((x) => x.year === s.y), t = se && se.teams[s.t]; return t && t.finalRank ? (t.finalRank === 1 ? trophy : t.finalRank === Object.keys(se.teams).length ? toilet : "") : ""; };
const cardsBy = [...new Set(NOW.map((s) => s.owner))].map((o) => {
  const ys = SS.filter((s) => s.owner === o).sort((a, b) => a.y - b.y);
  return { o, ys, ok: ys.filter((s) => s.w >= s.l).length, okBefore: ys.filter((s) => s.y < YEAR && s.w >= s.l).length, w: sum(ys, (s) => s.w), l: sum(ys, (s) => s.l) };
}).sort((a, b) => b.ok - a.ok || b.w / (b.w + b.l) - a.w / (a.w + a.l));
const always = cardsBy.filter((c) => c.ok === c.ys.length);                                   // never a losing season
const fell = cardsBy.filter((c) => c.okBefore === c.ys.length - 1 && c.ok === c.okBefore);     // had never had one until now
const cell = (s) => `<td class="${s.w > s.l ? "up" : s.w < s.l ? "dn" : "ev"}">${rec(s)}${finish(s)}</td>`;
const grid = `<table class="grid"><thead><tr><th class="l">Manager</th>${years.map((y) => `<th>${y}${y === YEAR ? "*" : ""}</th>`).join("")}<th>Career</th><th>.500 or better</th></tr></thead><tbody>${cardsBy.map((c) =>
  `<tr><td class="l">${T(c.o, c.o)}</td>${years.map((y) => { const s = c.ys.find((x) => x.y === y); return s ? cell(s) : "<td></td>"; }).join("")}<td class="car">${c.w}–${c.l}</td><td class="ok${c.ok === c.ys.length ? " all" : ""}">${c.ok} of ${c.ys.length}${c.ok === c.ys.length ? " ★" : ""}</td></tr>`).join("")}</tbody></table>`;
const evens = (c) => c.ys.filter((s) => s.w === s.l).length;
const gridNote = always.length === 1 && fell.length
  ? `<b>${esc(always[0].o)} is the only manager who has finished .500 or better every season.</b> ${cap(num(always[0].ys.length))} for ${num(always[0].ys.length)}${evens(always[0]) >= 3 ? `, ${num(evens(always[0]))} of them at exactly ${rec(always[0].ys.find((s) => s.w === s.l))}` : ""}. ${list(fell.map((c) => esc(c.o)))} could say the same until ${list(fell.map((c) => `${esc(c.ys[c.ys.length - 1].name)} went ${rec(c.ys[c.ys.length - 1])}`))} this year, ${first(fell[0].o)}'s first losing season.`
  : always.length ? `<b>${list(always.map((c) => esc(c.o)))} ${always.length > 1 ? "have" : "has"} finished .500 or better every season.</b>` : "";

const miles = [];
{
  const c50 = D.careers.filter((c) => c.win50 && c.win50.y === YEAR);
  const had50 = D.careers.some((c) => c.win50 && c.win50.y < YEAR);
  for (const c of c50) miles.push(bullet("🎂", `${esc(c.owner)} won his 50th regular-season game.`, ` It came in Week ${c.win50.week}${had50 ? "" : ", and no other manager has got there yet"}. He stands ${c.w}–${c.l}.`));
  const k = D.careers.filter((c) => c.k10 && c.k10.y === YEAR).sort((a, b) => a.k10.week - b.k10.week), short = D.careers.filter((c) => !c.k10);
  if (k.length) miles.push(bullet("🏦", `${cap(num(k.length))} managers passed 10,000 career points.`, ` ${esc(k[0].owner)} was first, in Week ${k[0].k10.week}; ${list(k.slice(1).map((c) => first(c.owner)))} followed. ${short.length ? `${list(short.map((c) => `${esc(c.owner)} (${f2(c.pf)})`))} ${short.length > 1 ? "are" : "is"} still short.` : ""}`));
  for (const c of D.careers.filter((c) => !c.wasAbove && c.firstAbove && c.firstAbove.y === YEAR)) miles.push(bullet("🎓", `${esc(c.owner)} has a winning career record for the first time.`, ` He started the year ${c.wBefore}–${c.lBefore}, crossed .500 in Week ${c.firstAbove.week} and finished ${c.w}–${c.l}.`));
  for (const c of D.careers.filter((c) => c.w === c.l && c.wBefore < c.lBefore)) miles.push(bullet("⚖️", `${esc(c.owner)} is back to .500 for his career.`, ` He was ${c.wBefore}–${c.lBefore} when the season started and is ${c.w}–${c.l} now.`));
  const pb = D.careers.filter((c) => c.hiNow.pf > c.hiBefore);
  if (pb.length) miles.push(bullet("🙌", "Personal bests.", ` ${pb.map((c) => `${esc(c.owner)} ${f2(c.hiNow.pf)} (was ${f2(c.hiBefore)})`).join("; ")}.`));
  const pw = D.careers.filter((c) => c.worstNow.m < c.worstBefore);
  if (pw.length) miles.push(bullet("😵", "Personal worsts.", ` ${pw.map((c) => `${esc(c.owner)} lost by ${f2(-c.worstNow.m)} to ${esc(c.worstNow.oppName)} in Week ${c.worstNow.week}, his heaviest defeat`).join("; ")}.`));
  const clean = D.h2h.filter((x) => x.all.l === 0 && x.all.w >= 6).sort((a, b) => b.all.w - a.all.w);
  if (clean.length) miles.push(bullet("🧹", "Still unbeaten.", ` ${clean.map((x) => `${esc(x.a)} is ${x.all.w}–0 against ${esc(x.b)}`).join("; ")}.`));
  const brk = D.h2h.filter((x) => x.before.w === 0 && x.before.l >= 5 && x.now.w > 0);
  for (const x of brk) miles.push(bullet("🔓", `${esc(x.a)} finally beat ${esc(x.b)}.`, ` He was 0–${x.before.l} against him before this season.`));
  const lop = D.h2h.filter((x) => x.all.l > 0 && x.all.w >= 9 && x.all.w - x.all.l >= 6).sort((a, b) => b.all.w - a.all.w);
  if (lop.length) miles.push(bullet("🪓", "Lopsided.", ` ${lop.map((x) => `${esc(x.a)} is ${x.all.w}–${x.all.l} against ${esc(x.b)}`).join("; ")}.`));
}

/* =====================================================================
   8. Class superlatives: one for every team
   ===================================================================== */
const pfRank = (s) => stand(NOW, (x) => x.pf, s.pf).rank;
const hiGame = (s) => best(s.g, (g) => g.pf), worstLoss = (s) => best(s.g, (g) => g.m, false);
const topPlayer = (s) => best(PS.filter((x) => x.y === YEAR && x.t === s.t), (x) => x.pts);
const drop = (s) => yNow.find((x) => x.owner === s.owner);
const inj = (s) => D.injuries && D.injuries.now.find((r) => r.ft === s.t);
const vs = (a, b) => D.h2h.find((x) => x.a === a && x.b === b);
const report = (s) => cardsBy.find((c) => c.o === s.owner);
/* The yearbook line, then something to brag about and something to live down. */
const say = {
  jared: (s) => ["Most Improved", `A record ${f2(s.pf)} points and a record ${sg(drop(s).dw, String)}-win turnaround, from ${drop(s).from} to ${drop(s).to}.`,
    `On the wrong end of the ${f2(worstLoss(s).pa)} game: the ${f2(-worstLoss(s).m)}-point loss is the heaviest of ${first(s.owner)}'s career.`],
  game: (s) => ["Most Likely to Change the Lineup Again", `${cap(num(s.highs))} weekly high scores, tying the record, a ${s.startW}–0 start, and ${first(s.owner)}'s first winning career record.`,
    `Lost by ${f2(-worstLoss(s).m)} in Week ${worstLoss(s).week}, and started ${s.starters} different players, the most in the league.`],
  roll: (s) => [report(s).ok === report(s).ys.length ? "Perfect Attendance" : "Most Dependable", `${always.length === 1 && always[0].o === s.owner ? `${cap(num(report(s).ys.length))} seasons, never a losing one, and now the only manager who can say it. ` : ""}${esc(topPlayer(s).name)}'s ${f2(topPlayer(s).pts)} is the best season by a receiver in league history.`,
    `${s.divW}–${s.divL} inside the division and ${s.outW}–${s.outL} outside it, with ${num(s.badBeats)} losses as a top-three scorer.`],
  kareem: (s) => { const p = D.draft ? [...D.draft.picks].filter((x) => x.t === s.t && !x.keeper).sort((a, b) => b.pts - a.pts)[0] : null; return ["Quietest Kid in the Playoffs", `${p ? `Found ${esc(p.player)} in round ${p.round}, and ` : ""}${first(s.owner)} beat ${first("Ted Williams")} for the first time.`,
    `Never the week's top scorer; the low point was ${f2(s.min)} in Week ${best(s.g, (g) => g.pf, false).week}.`]; },
  laporta: (s) => ["Most Dramatic", `The league's first 200-point game (${f2(s.max)}) and its best player season (${esc(topPlayer(s).name)}, ${f2(topPlayer(s).pts)}).`,
    `The most volatile team on record, and ${f2(s.left)} points left on the bench.`],
  hamilton: (s) => ["Most Likely to Get Away With It", `${s.closeW}–${s.closeL} in games decided by under 5, and took the last playoff spot in the final week.`,
    `A ${sg(s.diff)} point differential, the worst by a playoff team, with ${num(s.sub100)} games under 100.`],
  left: (s) => ["Most Indecisive", `The best lineup setting on record (${f1(s.eff * 100)}%), and ${first(s.owner)}'s 50th career win.`,
    `Never won two in a row, went ${s.closeW}–${s.closeL} in close games, and fell from ${drop(s).from} to ${drop(s).to}${fell.some((c) => c.o === s.owner) ? `, ${first(s.owner)}'s first losing season` : ""}.`],
  first: (s) => ["Most Robbed", `${cap(ord(pfRank(s)))} in points, and the highest floor ever: no week under ${f2(s.min)}.`,
    `Opened 0–${s.startL}, and lost ${num(s.benchLosses)} games the best lineup would have won.`],
  hawaii: (s) => ["Most Changed Since Last Year", `Swept First and Ted to go ${vs(s.owner, "Ted Williams").all.w}–${vs(s.owner, "Ted Williams").all.l} lifetime against ${first("Ted Williams")}, and put up ${f2(s.max)} in Week ${hiGame(s).week}.`,
    `From ${drop(s).from} to ${drop(s).to}, the biggest one-year drop in league history; lost the last ${num(s.seq.length - s.seq.lastIndexOf("W") - 1)}.`],
  infinity: (s) => ["Most Time in the Nurse's Office", `${cap(num(s.perfect))} perfect lineups, the most in the league, and a Week ${s.g.find((g) => g.won && g.opp === best(NOW, (x) => x.w).t).week} win over the team that finished with the best record.`,
    `${f2(s.pf)} points, the second-fewest ever${inj(s) ? `, with a record ${inj(s).games} starts lost to injury` : ""}; ${vs(s.owner, "JP Torack").all.w}–${vs(s.owner, "JP Torack").all.l} lifetime against ${first("JP Torack")}.`],
};
/* A team's fourteen weeks at a glance: a bar per game, dark for a win. */
const lgWeek = sum(NOW, (s) => s.pf) / sum(NOW, (s) => s.G);
function spark(s) {
  const bw = 5.5, gap = 1.8, H = 30, lo = 50, top = Math.max(...curNow.map((g) => g.pf)), y = (v) => H - ((v - lo) / (top - lo)) * H;
  const g = [...s.g].sort((a, b) => a.week - b.week), W = g.length * (bw + gap) - gap;
  return `<svg class="sp" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g.map((x, i) => `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${y(x.pf).toFixed(1)}" width="${bw}" height="${(H - y(x.pf)).toFixed(1)}" rx="1" fill="${x.won ? "#0b1f3f" : "#c3cbd8"}"/>`).join("")}<line x1="0" x2="${W}" y1="${y(lgWeek).toFixed(1)}" y2="${y(lgWeek).toFixed(1)}" stroke="#d71920" stroke-width=".7" stroke-dasharray="2 1.5"/></svg>`;
}
const teamRows = [...NOW].sort((a, b) => (b.in - a.in) || b.w - a.w || b.pf - a.pf).map((s) => {
  const [title, brag, regret] = say[s.t] ? say[s.t](s) : ["", "", ""];
  return `<div class="st">${logo(s.owner, "pic")}<div><div class="yt">${title}</div><div class="nm"><b>${esc(s.name)}</b>${spark(s)}</div><div class="meta">${esc(s.owner)} · ${rec(s)} · ${s.seed}</div>
<p><i class="up">▲</i>${brag}</p><p><i class="dn">▼</i>${regret}</p></div></div>`;
}).join("");

/* =====================================================================
   Page
   ===================================================================== */
const byes = D.field.filter((s) => s.seed === "division champion"), others = D.field.filter((s) => s.seed !== "division champion");
const h2 = (title, sub = "") => `<h2><span>${title}</span>${sub ? `<i>${sub}</i>` : ""}</h2>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><title>${YEAR} Superlatives</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b1f3f;--ink2:#475467;--mute:#8a94a6;--line:#e4e7ec;--soft:#f3f5f8;--red:#d71920;--blue:#1769e0;--gold:#a87b0c;--goldbg:#fbf3d9;--redbg:#fde9e9;--bluebg:#e6effd}
@page{size:letter;margin:.5in .5in .6in;@bottom-left{content:"SLUH '22 · ${YEAR} Superlatives";font:600 6.6pt Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#8a94a6}@bottom-right{content:counter(page) " / " counter(pages);font:600 6.6pt Inter,sans-serif;color:#8a94a6}}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink2);font-size:8.5pt;line-height:1.4;background:#fff;font-variant-numeric:tabular-nums;-webkit-print-color-adjust:exact;print-color-adjust:exact}
b{color:var(--ink);font-weight:600}
.dsp,h1,h2 span,.hn,.big,.val,.yt,.lab{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-weight:700;text-transform:uppercase}
.lg{width:13px;height:13px;object-fit:contain;vertical-align:-2.6px;margin-right:4px}
.nf{width:15px;height:11px;object-fit:contain;vertical-align:-1.6px;margin-right:4px}
.ic{width:11px;height:11px;vertical-align:-1.6px;margin-left:3px}
.t{white-space:nowrap}

.mast{display:flex;align-items:center;gap:12px;border-bottom:2.5px solid var(--red);padding-bottom:8px}
.mast .crest{width:52px;height:52px}
.mast .k{font-size:6.8pt;font-weight:800;letter-spacing:.17em;text-transform:uppercase;color:var(--mute)}
h1{margin:1px 0 0;font-size:35pt;line-height:.9;letter-spacing:.01em;color:var(--ink)}
.mast .r{margin-left:auto;text-align:right;font-size:7.6pt;color:var(--mute);line-height:1.5}.mast .r b{font-weight:700}
.lede{font-size:9.4pt;line-height:1.45;margin:8px 0 10px}

h2{display:flex;align-items:baseline;gap:12px;margin:0 0 3px;padding-bottom:2px;border-bottom:1.5px solid var(--ink);break-after:avoid}
h2 span{font-size:15.5pt;letter-spacing:.03em;color:var(--ink);line-height:1.1;white-space:nowrap}
h2>i{font-style:normal;font-size:7.4pt;color:var(--mute);margin-left:auto;text-align:right}
section{margin-top:14px}section.pb{break-before:page;margin-top:0}

.hero{display:grid;grid-template-columns:1fr auto;gap:18px;align-items:end;background:var(--ink);color:#c9d3e3;border-radius:5px;padding:13px 16px 11px;margin-bottom:14px;break-inside:avoid}
.hk{font-size:6.8pt;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:#f2c230}
.hn{font-size:50pt;line-height:.95;color:#fff;letter-spacing:.005em;margin-top:2px}
.hw{font-size:9.6pt;font-weight:600;color:#fff;margin:3px 0 5px}
.hero p{margin:0;font-size:8pt;line-height:1.45}
.hero .cap{font-size:6.8pt;color:#9fb0c9;margin-top:3px;text-align:right}
.cap i{display:inline-block;width:6px;height:6px;border-radius:50%;margin:0 3px 0 6px}.cap .d1{background:#fff}.cap .d2{background:rgba(255,255,255,.3)}
.dl{font:600 7.4px Inter,sans-serif;fill:#c9d3e3}.dl.gold{font:700 13px "Barlow Condensed",sans-serif;fill:#f2c230}.dt{font:500 6.6px Inter,sans-serif;fill:#9fb0c9}

.recs{columns:2;column-gap:24px;column-rule:1px solid var(--line)}
.rec{display:grid;grid-template-columns:28px 1fr;gap:9px;padding:6px 0 7px;border-bottom:1px solid var(--line);break-inside:avoid}
.med{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font-size:12.5pt;line-height:1;background:var(--goldbg)}
.rec.bad .med{background:var(--redbg)}.rec.odd .med{background:var(--soft)}
.rec .k{font-size:6.6pt;font-weight:800;letter-spacing:.11em;text-transform:uppercase;color:var(--gold)}
.rec.bad .k{color:var(--red)}.rec.odd .k{color:var(--ink2)}
.ln{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap}
.big{font-size:21pt;line-height:1.05;color:var(--ink);letter-spacing:.005em;white-space:nowrap}
.who{font-size:8.5pt;font-weight:600;color:var(--ink)}
.rec p{margin:1px 0 0;font-size:7.8pt;line-height:1.4}
.was{font-size:7.1pt;color:var(--mute);margin-top:2px}.was s{color:var(--ink2);font-weight:600;text-decoration-color:var(--red)}
.alsoh{font-size:6.6pt;font-weight:800;letter-spacing:.11em;text-transform:uppercase;color:var(--gold);margin:9px 0 3px;break-after:avoid}
.also{margin-top:6px;columns:2;column-gap:24px;font-size:7.9pt}
.also p{margin:0 0 4px;padding-left:11px;text-indent:-11px;break-inside:avoid}.also p::before{content:"★";color:var(--gold);font-size:6.4pt;margin-right:4px}
.also .t{font-weight:600;color:var(--ink)}

.two{display:grid;grid-template-columns:1fr 1fr;gap:24px}
.lab{font-size:11pt;letter-spacing:.06em;margin:5px 0 0;color:var(--blue)}.lab.bad{color:var(--red)}
.aw{display:grid;grid-template-columns:15px 124px 1fr auto 68px;gap:0 7px;align-items:baseline;padding:3.7px 0;border-bottom:1px solid var(--line);break-inside:avoid}
.two .aw{grid-template-columns:15px 1fr auto 68px}.two .aw .a{grid-column:2/-1;margin-bottom:1px}.two .aw .w{grid-column:2}.two .aw .g{grid-row:span 2;align-self:start;padding-top:1.5px}.two .aw{padding:5px 0}
.aw .g{font-size:8.6pt;line-height:1}
.aw .a{font-size:6.6pt;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mute)}
.aw .w b{font-size:8.6pt}.aw .w span{display:block;font-size:7.6pt;line-height:1.38}
.aw .w b i{font-style:normal;font-weight:400;color:var(--mute);margin:0 2px}
.aw .w b .lo{font-weight:400;color:var(--ink2)}.aw .w .lo,.aw .w span.t{display:inline}
.val{font-size:12.5pt;line-height:1;color:var(--ink);text-align:right;white-space:nowrap;letter-spacing:.01em}
.tag{text-align:right;line-height:1.1}
.rk{font-size:6.3pt;font-weight:700;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;color:var(--mute)}
.rk.top{color:var(--gold)}.rk.top.bad{color:var(--red)}

.cols{columns:2;column-gap:24px}
.bl{display:grid;grid-template-columns:15px 1fr;gap:7px;font-size:8.1pt;padding:3.8px 0;border-bottom:1px solid var(--line);break-inside:avoid}
.bl .g{font-size:8.6pt;line-height:1.3}
.seq{display:inline-flex;gap:1.5px;vertical-align:-1.5px;margin-right:3px}
.seq i{font-style:normal;display:inline-grid;place-items:center;width:10px;height:10px;border-radius:2px;font-size:5.6pt;font-weight:800;color:#fff;background:var(--ink)}.seq i.L{background:#c3cbd8;color:var(--ink)}

.grid{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:2px;margin:6px 0 0 -2px;font-size:8.2pt}
.grid th{font-size:6.6pt;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--mute);padding:0 0 2px;text-align:center}
.grid td{text-align:center;padding:2.8px 0;border-radius:3px;font-weight:600;color:var(--ink)}
.grid .l{text-align:left;width:138px;white-space:nowrap;font-weight:600;background:none;padding-left:0}
.grid td.up{background:var(--bluebg)}.grid td.ev{background:var(--soft)}.grid td.dn{background:var(--redbg)}
.grid td.car{font-weight:700}.grid td.ok{color:var(--ink2);font-weight:500}.grid td.ok.all{color:var(--gold);font-weight:800}
.note{font-size:8.6pt;line-height:1.45;margin:7px 0 0;padding:7px 10px;background:var(--goldbg);border-left:3px solid #d9a514;border-radius:0 4px 4px 0}
.sw{display:inline-block;width:9px;height:9px;border-radius:2px;vertical-align:-1.5px;margin:0 3px 0 7px;box-shadow:inset 0 0 0 .5px rgba(11,31,63,.25)}h2 .ic{margin-left:0}

.cls{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
.st{display:grid;grid-template-columns:52px 1fr;gap:12px;padding:10.5px 0;border-bottom:1px solid var(--line);break-inside:avoid}
.pic{width:52px;height:52px;object-fit:contain}
.yt{font-size:12.5pt;line-height:1.05;letter-spacing:.04em;color:var(--red)}
.nm{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:2px}.nm b{font-size:9.6pt;font-weight:700}
.meta{font-size:7.2pt;color:var(--mute);margin-top:-1px}
.st p{margin:4px 0 0;font-size:8.2pt;line-height:1.4;padding-left:12px;text-indent:-12px}
.st p i{font-style:normal;font-size:6pt;display:inline-block;width:12px;text-indent:0;vertical-align:1px}.st .up{color:var(--blue)}.st .dn{color:var(--red)}
.foot{margin-top:14px;padding-top:7px;border-top:1px solid var(--line);font-size:7.2pt;color:var(--mute);line-height:1.5}
</style></head><body>
<header class="mast"><img class="crest" src="${file("icons/crest.png")}" alt=""><div><div class="k">SLUH '22 Fantasy Football · The Record Book</div><h1>${YEAR} Superlatives</h1></div>
<div class="r"><b>${curNow.length / 2} games · ${f2(sum(curNow, (g) => g.pf))} points</b><br>regular season, Weeks 1–${D.weeksPlayed}</div></header>
<p class="lede">Who set records, who set the wrong ones, and what was just plain strange, with every mark checked against each regular season since ${Math.min(...years)}. ${byes.length === 2 ? `${list(byes.map((s) => esc(s.name)))} have the byes; ${list(others.map((s) => esc(s.name)))} play in.` : ""}</p>

${hero}
${h2("Records that fell", `best or worst of the league's ${SS.length} team-seasons`)}
<div class="recs">${recs.join("")}</div>
<section class="pb">${h2("Also new in the book", "more marks set or tied this year")}<div class="also">${also.map((t) => `<p>${t}</p>`).join("")}</div></section>

<section>${h2("Season awards", `this year's leader in each category, and where the mark stands all-time`)}
<div class="two"><div><div class="lab">Honor roll</div>${goodRows.join("")}</div><div><div class="lab bad">Detention</div>${badRows.join("")}</div></div></section>

<section class="pb">${h2("Games of the year", `all ${curNow.length / 2} regular-season games`)}${gameRows.join("")}</section>

<section>${h2("Luck and lineups", "expected wins come from all-play record; lineups are judged against the best one the roster allowed")}${luckRows.join("")}</section>

<section class="pb">${h2("Players", "points count only in weeks a player started, for the team that started him")}${playerRows.join("")}</section>

${draftRows.length ? `<section>${h2("The draft, in hindsight", `points as a starter for the team that drafted him; rounds 1–${D.draft.openRound - 1} were keepers`)}${draftRows.join("")}</section>` : ""}

<section class="pb">${h2("Oddities")}<div class="cols">${odd.join("")}</div></section>

<section style="break-inside:avoid">${h2("Report cards", `regular-season records <em class="sw" style="background:var(--bluebg)"></em>winning <em class="sw" style="background:var(--soft)"></em>.500 <em class="sw" style="background:var(--redbg)"></em>losing &nbsp;${trophy} champion &nbsp;${toilet} last place &nbsp;*playoffs still to come`)}
${grid}
${gridNote ? `<p class="note">${gridNote}</p>` : ""}</section>

<section>${h2("Milestones and rivalries", "career marks are regular season only")}<div class="cols">${miles.join("")}</div></section>

<section class="pb">${h2("Class superlatives", "one for every team: something to brag about ▲ and something to live down ▼")}
<div class="cls">${teamRows}</div></section>

<div class="foot">Regular season only, Weeks 1–${D.weeksPlayed}; the playoffs are still to come. All-time marks cover the ${SS.length} team-seasons of the ten current managers since ${Math.min(...years)}. Starting lineups had a kicker and one flex through 2023, and two flex spots with no kicker since, so team totals from before 2024 are not on quite the same footing. Projections are ESPN's, as recorded in each week's box score. In the weekly bars beside each team, a dark bar is a win and the dashed line is the league's average score.</div>
</body></html>`;
fs.writeFileSync(`${process.argv[2]}/superlatives.html`, html);
console.log(`records ${recs.length + (hero ? 1 : 0)}, awards ${goodRows.length + badRows.length}, games ${gameRows.length}, luck ${luckRows.length}, players ${playerRows.length}, draft ${draftRows.length}, oddities ${odd.length}, milestones ${miles.length}`);
