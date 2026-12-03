// One-page landscape PDF page of a season's title odds after every week.
//   node title_build.js <in.json from titleodds.js> <out.html>
// A team-by-week grid (single-hue blue, darker = likelier) sorted by the
// latest column, then a line chart of the two leads against the field: the
// two finalists for a finished season, the two favourites for a live one.
const fs = require("fs");
const [inPath, outPath] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(inPath, "utf8"));
const clean = (s) => s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").replace(/\s+/g, " ").trim();
const C = d.cols;
const lastC = C[C.length - 1];
const done = lastC.label === "Champ";
const regIdx = C.findIndex((c) => c.label === String(d.regular));
const lastReg = regIdx >= 0 ? regIdx : C.length - 1;
// Order by the latest regular-season odds, champion first when known.
const ids = Object.keys(d.names).sort((a, b) =>
  (lastC.title[b] - lastC.title[a]) || (C[lastReg].title[b] - C[lastReg].title[a]));
const peakIdx = (id) => C.reduce((m, c, i) => (c.label !== "Champ" && c.title[id] > C[m].title[id] ? i : m), 0);
const isPlayoff = (c) => ["R1", "SF", "Champ"].includes(c.label);
const colLabel = (c) => ({ R1: "Rd 1", SF: "Semis", Champ: "Final" }[c.label] || c.label);

const c0 = [238, 244, 252], c1 = [21, 76, 158];
const MAX = 45;
const cell = (v, cls) => {
  const t = Math.min(1, v / MAX);
  const c = c0.map((x, i) => Math.round(x + (c1[i] - x) * Math.pow(t, 0.8)));
  const lum = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  const txt = v >= 99.95 ? "✓" : v < 0.05 ? "0" : v < 1 ? v.toFixed(1) : Math.round(v);
  return `<td class="hm${cls}" style="background:rgb(${c.join(",")});color:${lum < 0.55 ? "#fff" : "#0b0b0b"}">${txt}</td>`;
};
const firstPO = C.findIndex(isPlayoff);
const cls = (i) => (i === firstPO ? " po" : "");
const head = `<tr><th class="tl">Team</th>${C.map((c, i) => `<th class="${isPlayoff(c) ? "poh" : ""}${cls(i)}">${colLabel(c)}</th>`).join("")}<th class="pk">Peak</th></tr>`;
const rows = ids.map((id) => {
  const n = d.names[id];
  const pi = peakIdx(id);
  const champ = done && lastC.title[id] >= 99.95;
  return `<tr${champ ? ' class="champ"' : ""}><td class="tl"><span class="nm">${clean(n.name)}</span><span class="own">${n.owner}</span></td>${C.map((c, i) => cell(c.title[id], cls(i))).join("")}<td class="pk">${C[pi].title[id].toFixed(0)}%<span class="own"> ${colLabel(C[pi]) === "Pre" ? "Pre" : /^\d+$/.test(C[pi].label) ? "wk " + C[pi].label : colLabel(C[pi])}</span></td></tr>`;
}).join("");

// Line chart.
let lead;
if (done) {
  const sf = C.find((c) => c.label === "SF");
  lead = ids.filter((id) => sf && sf.final[id] >= 99.95);
  lead.sort((a, b) => lastC.title[b] - lastC.title[a]);
} else lead = ids.slice(0, 2);
const name = (id) => d.names[id].owner.split(" ")[0];
const series = [
  { ids: [lead[0]], label: name(lead[0]), color: "#2a78d6" },
  { ids: [lead[1]], label: name(lead[1]), color: "#e34948" },
  { ids: ids.filter((id) => !lead.includes(id)), label: "Rest of league", color: "#8a8984", dash: true },
];
const val = (s, c) => s.ids.reduce((a, id) => a + c.title[id], 0);
const ymax = Math.min(100, Math.ceil(Math.max(...C.flatMap((c) => series.map((s) => val(s, c)))) / 20) * 20);
const CW = 760, CH = 200, L = 34, R = 110, T = 10, B = 24;
const X = (i) => L + (i / (C.length - 1)) * (CW - L - R);
const Y = (v) => T + (1 - v / ymax) * (CH - T - B);
let svg = "";
for (let g = 0; g <= ymax; g += 20) svg += `<line x1="${L}" x2="${CW - R}" y1="${Y(g)}" y2="${Y(g)}" stroke="#ecebe7"/><text x="${L - 6}" y="${Y(g) + 3}" text-anchor="end" class="ax">${g}%</text>`;
if (firstPO > 0) svg += `<line x1="${(X(firstPO - 1) + X(firstPO)) / 2}" x2="${(X(firstPO - 1) + X(firstPO)) / 2}" y1="${T}" y2="${CH - B}" stroke="#c9c8c3" stroke-dasharray="2 3"/><text x="${(X(firstPO - 1) + X(firstPO)) / 2 + 4}" y="${T + 8}" class="ax">Playoffs</text>`;
C.forEach((c, i) => { svg += `<text x="${X(i)}" y="${CH - 8}" text-anchor="middle" class="ax">${colLabel(c)}</text>`; });
const ends = [];
for (const s of series) {
  const pts = C.map((c, i) => `${X(i).toFixed(1)},${Y(val(s, c)).toFixed(1)}`).join(" ");
  svg += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2"${s.dash ? ' stroke-dasharray="4 3"' : ""}/>`;
  C.forEach((c, i) => { svg += `<circle cx="${X(i)}" cy="${Y(val(s, c))}" r="3" fill="${s.color}" stroke="#fff" stroke-width="1.5"/>`; });
  ends.push({ y: Y(val(s, lastC)), text: `${s.label} ${val(s, lastC).toFixed(0)}%` });
}
// Keep end labels from overlapping.
ends.sort((a, b) => a.y - b.y);
for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 11) ends[i].y = ends[i - 1].y + 11;
ends.forEach((e) => { svg += `<text x="${X(C.length - 1) + 8}" y="${e.y + 3}" class="lab">${e.text}</text>`; });

const live = !done;
const share = (c) => Math.round((c.share || 0) * 100);
const champId = done ? ids[0] : null;
const html = `<!doctype html><html><head><meta charset="utf-8"><title>${d.year} Title Odds</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b0b0b;--ink2:#52514e;--mute:#8a8984;--line:#e4e3df;--soft:#f0efec}
@page{size:letter landscape;margin:0.42in 0.42in}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink);font-size:10pt;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:20pt;font-weight:700;margin:0 0 10px;letter-spacing:-.01em}h2{font-size:11pt;font-weight:700;margin:12px 0 4px}
.how{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:6px}.how div{border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:8pt;line-height:1.38;color:var(--ink2)}.how b{display:block;color:var(--ink);font-size:9pt;margin-bottom:2px}
table{border-collapse:separate;border-spacing:2px;width:100%;font-size:8.4pt}
th{font-size:7.4pt;color:var(--mute);font-weight:600;padding:2px 0}th.poh{color:var(--ink2)}
td.hm{text-align:center;font-variant-numeric:tabular-nums;font-weight:600;border-radius:4px;height:23px}
td.po,th.po{border-left:2px solid #fff;box-shadow:-3px 0 0 #c9c8c3}
.tl{text-align:left;white-space:nowrap;padding-right:6px}.nm{font-weight:600}.own{color:var(--mute);font-size:7.2pt;margin-left:6px;font-weight:400}
tr.champ .nm::after{content:" 🏆";font-size:8pt}
.pk{text-align:right;white-space:nowrap;font-weight:700;padding-left:8px;font-variant-numeric:tabular-nums}
svg .ax{font-size:8px;fill:#8a8984;font-weight:600}svg .lab{font-size:9px;font-weight:700;fill:#0b0b0b}
.note{font-size:7.6pt;color:var(--mute);margin-top:4px}
</style></head><body>
<h1>${d.year} Title Odds, Week by Week</h1>
<div class="how">
<div><b>What it is</b>Each team's chance to win the championship as it stood after that week, from ${d.N.toLocaleString()} simulated seasons per week.${done ? " After the regular season, the playoff columns use the real results of each round." : ""}</div>
<div><b>How games are played</b>The site's own model. Scores come partly from a team's own posted scores, partly from the league pool. The own share grows from 0% (Week 1) to ${share(C[lastReg])}% (Week ${C[lastReg].label}) and never passes 95%. Every simulated score also gets about 12 points of random noise.</div>
<div><b>How the field is set</b>The site's real seeding and tiebreakers, the same simulation behind the Title column on the site's Playoff Odds card. Then the bracket is played out: Week 15 wild-card round, Week 16 semifinals against the byes, Week 17 final.</div>
</div>
<table><thead>${head}</thead><tbody>${rows}</tbody></table>
<h2>${done ? "The two finalists" : "The two favorites"}</h2>
<svg width="${CW}" height="${CH}">${svg}</svg>
<p class="note">${live ? `Through Week ${d.last}. ` : ""}Only scores posted by each week are used, nothing about injuries or projections. Percentages are rounded; under 1% shows one decimal.${done ? " ✓ marks the champion." : ""}</p>
</body></html>`;
fs.writeFileSync(outPath, html);
