const REPO = require("path").resolve(__dirname, "../..");
const fs=require("fs");const SP=process.argv[2];
const d=JSON.parse(fs.readFileSync(SP+"/impact.json","utf8"));
global.window={};eval(fs.readFileSync(REPO + "/league-data.js","utf8").replace("const LEAGUE_DATA","global.LEAGUE_DATA"));
const OW=LEAGUE_DATA.owners;const W26=Math.max(...JSON.parse(fs.readFileSync(REPO + "/boxscores/2026/index.json","utf8")));
const clean=s=>s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,"").replace(/\s+/g," ").trim();
const esc=s=>clean(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
const sg=(x,p=1)=>{const r=Number(x.toFixed(p));return (r>0?"+":r<0?"−":"")+Math.abs(r).toFixed(p);};
const BLUE="#2a78d6",RED="#e34948";
const finOf={};for(const s of LEAGUE_DATA.seasons)for(const [t,v] of Object.entries(s.teams))finOf[s.year+"|"+t]=[v.finalRank,Object.keys(s.teams).length];
const ord=n=>n+(n%100>=11&&n%100<=13?"th":["th","st","nd","rd"][n%10]||"th");
const trophy='<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V17h3v2.5H8V17h3v-2.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1.2 1.8A6 6 0 0 1 7 8.5V7zm10 0v1.5a6 6 0 0 1-.2 1.3A2 2 0 0 0 18 8V7h-1z" fill="#c9971c"/><rect x="6" y="20" width="12" height="2" rx="1" fill="#c9971c"/></svg>';
const toilet='<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><rect x="4" y="2" width="6" height="10" rx="1.2" fill="#7a5c3e"/><rect x="3" y="11" width="18" height="2.4" rx="1.2" fill="#7a5c3e"/><path d="M4.5 14h15a7.5 4.5 0 0 1-6 4.4V20H16v2H8v-2h2.5v-1.6A7.5 4.5 0 0 1 4.5 14z" fill="#7a5c3e"/></svg>';
const finish=r=>{if(r.y==2026)return "—";const [f,n]=finOf[r.y+"|"+r.ft];return f===n?toilet:f===1?trophy:ord(f);};
let uid=0;
function barSvg(v,lo,hi,PW,striped,colorBy){const RH=22,BH=12,X=t=>(t-lo)/(hi-lo)*PW,z=X(0),x=X(v),col=colorBy!=null?colorBy:(v>=0?RED:BLUE),y=(RH-BH)/2,rad=4;
 const x0=Math.min(z,x),x1=Math.max(z,x),r=Math.min(rad,(x1-x0)/2);
 const p=v>=0?`M${x0},${y}H${x1-r}Q${x1},${y} ${x1},${y+r}V${y+BH-r}Q${x1},${y+BH} ${x1-r},${y+BH}H${x0}Z`:`M${x1},${y}H${x0+r}Q${x0},${y} ${x0},${y+r}V${y+BH-r}Q${x0},${y+BH} ${x0+r},${y+BH}H${x1}Z`;
 const zl=`<line x1="${z}" y1="0" x2="${z}" y2="${RH}" stroke="#c9c8c3"/>`;
 if(!striped)return `<svg width="${PW}" height="${RH}">${zl}<path d="${p}" fill="${col}"/></svg>`;
 const id="c"+(uid++);let L="";for(let t=x0-BH;t<x1+BH;t+=4.5)L+=`<line x1="${t}" y1="${y+BH}" x2="${t+BH}" y2="${y}" stroke="${col}" stroke-width="1.6"/>`;
 return `<svg width="${PW}" height="${RH}"><defs><clipPath id="${id}"><path d="${p}"/></clipPath></defs><path d="${p}" fill="#fff"/><g clip-path="url(#${id})">${L}</g>${zl}<path d="${p}" fill="none" stroke="${col}" stroke-width="1.5"/></svg>`;}
function axis(lo,hi,PW,step=1,fmt=t=>t>0?"+"+t:t<0?"−"+(-t):"0"){let s="";for(let t=Math.ceil(lo/step)*step;t<=hi+1e-9;t+=step)s+=`<span style="left:${(t-lo)/(hi-lo)*PW}px">${fmt(Number(t.toFixed(2)))}</span>`;return `<div class="plot axis" style="width:${PW}px">${s}</div>`;}

const rows=d.rows.filter(r=>OW[r.ownerId]).map(r=>({...r,name:clean(r.name),G:r.weeks,pace:r.apw*14/r.weeks}));
// season averages (all teams) of pace
const all=d.rows.map(r=>({...r,pace:r.apw*14/r.weeks}));
const done=rows.filter(r=>r.y<2026),live=rows.filter(r=>r.y==2026);
const mean=all.filter(r=>r.y<2026).reduce((a,r)=>a+r.pace,0)/all.filter(r=>r.y<2026).length;
rows.forEach(r=>r.rel=r.pace-mean);
done.sort((a,b)=>b.rel-a.rel);done.forEach((r,i)=>{r.rank=i+1;r.best=done.length-i;});
live.forEach(r=>{r.rank=done.filter(x=>x.rel>r.rel).length+1;r.best=done.filter(x=>x.rel<r.rel).length+1;});
const absorbed=r=>r.gross?Math.round((1-r.net/r.gross)*100)+"%":"—";

// ---- season lists
const PW=140,lo=Math.min(...rows.map(r=>r.rel))-0.15,hi=Math.max(...rows.map(r=>r.rel))+0.15;
const scol='<div class="v">Record</div><div class="v">Finish</div><div class="v">Missed</div><div class="v">Net pts</div><div class="v">Losses</div><div class="v sc">Wins lost</div>';
const shead=`<div class="row s hd"><div></div><div></div>${axis(lo,hi,PW)}${scol}</div>`;
const recOf={};for(const s of LEAGUE_DATA.seasons){const st={};for(const g of s.regularGames){for(const [t,o,p] of [[g.a,g.aScore,g.bScore],[g.b,g.bScore,g.aScore]]){st[t]=st[t]||[0,0];if(o>p)st[t][0]++;else if(o<p)st[t][1]++;}}for(const t in st)recOf[s.year+"|"+t]=st[t].join("–");}
{const h=fs.readFileSync(REPO + "/2026.html","utf8");const res=eval("("+h.match(/const results = (\{[\s\S]*?\n    \});/)[1]+")");const st={};for(const w in res)for(const [a,as,b,bs] of res[w])for(const [t,o,p] of [[a,as,bs],[b,bs,as]]){st[t]=st[t]||[0,0];if(o>p)st[t][0]++;else if(o<p)st[t][1]++;}for(const t in st)recOf["2026|"+t]=st[t].join("–");}
const srow=(r,label)=>`<div class="row s${r.y==2026?" now":""}"><div class="rk">${r.y==2026?"":label}</div>
 <div class="tm"><span class="nm"><b class="yr">${r.y}</b>${esc(r.name)}</span><span class="own">${r.owner}</span></div>
 <div class="plot">${barSvg(r.rel,lo,hi,PW,r.y==2026)}</div>
 <div class="v">${recOf[r.y+"|"+r.ft]}</div><div class="v">${finish(r)}</div><div class="v">${r.games}</div><div class="v">${Math.round(r.net)}</div><div class="v">${r.flips}</div><div class="v sc">${r.apw.toFixed(1)}</div></div>`;
const top=[...done.slice(0,10).map(r=>[r,"#"+r.rank]),...live.filter(r=>r.rank<=10).map(r=>[r,""])].sort((a,b)=>b[0].rel-a[0].rel);
const bot=[...done.slice(-10).map(r=>[r,"#"+r.best]),...live.filter(r=>r.best<=10).map(r=>[r,""])].sort((a,b)=>b[0].rel-a[0].rel);

// ---- all-time by manager
const M={};for(const r of rows){const m=M[r.owner]=M[r.owner]||{owner:r.owner,games:0,gross:0,net:0,flips:0,apw:0,rel:0};m.games+=r.games;m.gross+=r.gross;m.net+=r.net;m.flips+=r.flips;m.apw+=r.apw;}
const seasAvg={};for(let y=2021;y<=2026;y++){const R=d.rows.filter(r=>r.y==y);seasAvg[y]=R.reduce((a,r)=>a+r.apw,0)/R.length;}
for(const r of rows)M[r.owner].rel+=r.apw-seasAvg[r.y];
const man=Object.values(M).sort((a,b)=>b.rel-a.rel);
const PW2=190,lo2=Math.min(...man.map(m=>m.rel))-0.3,hi2=Math.max(...man.map(m=>m.rel))+0.3;
const mhead=`<div class="row m hd"><div></div>${axis(lo2,hi2,PW2)}<div class="v">Missed</div><div class="v">Raw pts</div><div class="v">Net pts</div><div class="v">Absorbed</div><div class="v">Losses</div><div class="v">Wins lost</div><div class="v sc">vs avg</div></div>`;
const mrow=m=>`<div class="row m"><div class="tm"><span class="nm">${m.owner}</span></div><div class="plot">${barSvg(m.rel,lo2,hi2,PW2,false)}</div><div class="v">${m.games}</div><div class="v">${Math.round(m.gross).toLocaleString()}</div><div class="v">${Math.round(m.net)}</div><div class="v">${absorbed(m)}</div><div class="v">${m.flips}</div><div class="v">${m.apw.toFixed(1)}</div><div class="v sc">${sg(m.rel)}</div></div>`;

// ---- yearly heatmap (wins lost)
const years=[2021,2022,2023,2024,2025,2026];
const lerp=(a,b,t)=>Math.round(a+(b-a)*t);const c0=[252,234,233],c1=[176,36,38];
const cell=v=>{const t=Math.min(1,v/2.5);const c=c0.map((x,i)=>lerp(x,c1[i],t));const lum=(0.299*c[0]+0.587*c[1]+0.114*c[2])/255;return `<td class="hm" style="background:rgb(${c.join(",")});color:${lum<0.6?"#fff":"#0b0b0b"}">${v.toFixed(1)}</td>`;};
const byO={};for(const r of rows)(byO[r.owner]=byO[r.owner]||{})[r.y]=r;
const heat=`<table class="heat"><thead><tr><th>Manager</th>${years.map(y=>`<th class="n">${y}${y==2026?"*":""}</th>`).join("")}<th class="n">Total</th></tr></thead><tbody>
${man.map(m=>`<tr><td>${m.owner}</td>${years.map(y=>byO[m.owner][y]?cell(byO[m.owner][y].apw):"<td></td>").join("")}<td class="n"><b>${m.apw.toFixed(1)}</b></td></tr>`).join("")}
<tr class="avg"><td>League average</td>${years.map(y=>`<td class="n">${seasAvg[y].toFixed(1)}</td>`).join("")}<td></td></tr></tbody></table>`;
const yearMost=years.map(y=>{const R=rows.filter(r=>r.y==y).sort((a,b)=>b.apw-a.apw);return R[0];});

// ---- 2026
const l26=live.slice().sort((a,b)=>b.apw-a.apw);
const PW3=190,hi3=Math.max(...l26.map(r=>r.apw))+0.2;
const lhead=`<div class="row l hd"><div></div>${axis(0,hi3,PW3,0.5,t=>t.toFixed(1))}<div class="v">Record</div><div class="v">Missed</div><div class="v">Net pts</div><div class="v">Losses</div><div class="v sc">Wins lost</div></div>`;
const lrow=r=>`<div class="row l"><div class="tm"><span class="nm">${esc(r.name)}</span><span class="own">${r.owner}</span></div><div class="plot">${barSvg(r.apw,0,hi3,PW3,false,RED)}</div><div class="v">${recOf["2026|"+r.ft]}</div><div class="v">${r.games}</div><div class="v">${Math.round(r.net)}</div><div class="v">${r.flips}</div><div class="v sc">${r.apw.toFixed(1)}</div></div>`;
// costliest injuries (player-team-season by net)
const P={};for(const e of d.events){const own=rows.find(r=>r.y==e.y&&r.ft==e.ft);if(!own)continue;const k=e.y+"|"+e.ft+"|"+e.player;const p=P[k]=P[k]||{y:e.y,team:own.name,owner:own.owner,player:e.player,pos:e.pos,games:0,net:0,ppg:e.ppg};p.games++;p.net+=e.net||0;}
const PL=Object.values(P);
const itab=(list)=>`<table><thead><tr><th>Player</th><th>Team</th><th class="n">Missed</th><th class="n">Net pts</th></tr></thead><tbody>${list.map(p=>`<tr><td><b>${p.y}</b> ${esc(p.player)} <span class="mut">${p.pos} · ${p.ppg.toFixed(1)} per game</span></td><td>${esc(p.team)}<span class="mut">${p.owner}</span></td><td class="n">${p.games}</td><td class="n"><b>${Math.round(p.net)}</b></td></tr>`).join("")}</tbody></table>`;
const cost=PL.filter(p=>p.y<2026).sort((a,b)=>b.net-a.net).slice(0,5),cost26=PL.filter(p=>p.y==2026).sort((a,b)=>b.net-a.net).slice(0,8);
const nm=(y,ft)=>{const r=d.rows.find(r=>r.y==y&&r.ft==ft);return r?clean(r.name):ft;};
const flips=d.flipped.filter(f=>rows.find(r=>r.y==f.y&&r.ft==f.ft));
const ftab=list=>`<table><thead><tr><th>Game</th><th class="n">Actual</th><th class="n">Healthy</th></tr></thead><tbody>${list.map(f=>`<tr><td><b>${f.y}</b> Wk ${f.w} · ${esc(nm(f.y,f.ft))} <span class="mut">lost to ${esc(nm(f.y,f.opp))} · without ${f.who.map(esc).join(", ")}</span></td><td class="n">${f.score.toFixed(2)}–${f.oppScore.toFixed(2)}</td><td class="n"><b>${f.healthy.toFixed(1)}</b></td></tr>`).join("")}</tbody></table>`;
const flipBig=flips.filter(f=>f.y<2026).sort((a,b)=>(b.healthy-b.oppScore)-(a.healthy-a.oppScore)).slice(0,4);
const flip26=flips.filter(f=>f.y==2026);

const hatch=`<svg width="16" height="10"><defs><clipPath id="lg"><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="2"/></clipPath></defs><g clip-path="url(#lg)">${[-6,-1.5,3,7.5,12].map(x=>`<line x1="${x}" y1="10" x2="${x+10}" y2="0" stroke="#52514e" stroke-width="1.6"/>`).join("")}</g><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="2" fill="none" stroke="#52514e" stroke-width="1.5"/></svg>`;
const html=`<!doctype html><html><head><meta charset="utf-8"><title>Injury Impact</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b0b0b;--ink2:#52514e;--mute:#8a8984;--line:#e4e3df;--soft:#f0efec}
@page{size:letter;margin:0.5in 0.45in}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink);font-size:10pt;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:20pt;font-weight:700;margin:0 0 12px;letter-spacing:-.01em}h2{font-size:11.5pt;font-weight:700;margin:16px 0 6px}
.how{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.how div{border:1px solid var(--line);border-radius:8px;padding:9px 10px;font-size:8.2pt;line-height:1.38;color:var(--ink2)}.how b{display:block;color:var(--ink);font-size:9.2pt;margin-bottom:3px}
.row{display:grid;align-items:center;gap:7px;height:22px;border-bottom:1px solid var(--soft)}
.row.s{grid-template-columns:22px 1fr 140px 38px 38px 38px 40px 38px 50px}
.row.m{grid-template-columns:1fr 190px 40px 46px 44px 52px 40px 50px 40px}
.row.l{grid-template-columns:1fr 190px 40px 44px 46px 42px 54px}
.row.hd{height:20px;border-bottom:1px solid var(--line)}.hd .v{white-space:nowrap;font-size:7.6pt;color:var(--mute);font-weight:600}
.rk{font-weight:700;font-size:8.6pt;color:var(--ink2);text-align:right}
.tm{display:flex;align-items:baseline;gap:8px;min-width:0}.nm{font-weight:500;font-size:8.7pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.yr{font-weight:700;margin-right:6px}.own{font-size:7.5pt;color:var(--mute);white-space:nowrap;margin-left:auto}
.plot{position:relative;height:22px}.plot svg{display:block}.axis{height:20px;font-size:7.6pt;color:var(--mute);font-weight:600}.axis span{position:absolute;top:4px;transform:translateX(-50%)}
.v{text-align:right;font-variant-numeric:tabular-nums;font-size:8.6pt;color:var(--ink2)}.v.sc{font-weight:700;color:var(--ink)}.ic{vertical-align:-3px}
.now{background:#fafaf8}
.sec{display:flex;align-items:center;gap:8px;font-weight:700;font-size:9.5pt;margin:12px 0 2px}.sec i{width:10px;height:10px;border-radius:2px;display:inline-block}
.gap{text-align:center;color:var(--mute);font-size:7.8pt;padding:5px 0 0}
.legend{display:flex;gap:16px;font-size:7.8pt;color:var(--ink2);margin-top:8px}.legend span{display:flex;align-items:center;gap:5px}.sw{width:16px;height:10px;display:inline-block;border-radius:2px}
.pb{break-before:page}.two{break-inside:avoid;display:grid;grid-template-columns:1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:8.2pt}th{text-align:left;font-size:7.4pt;color:var(--mute);font-weight:600;border-bottom:1px solid var(--line);padding:4px 4px}td{padding:5px 4px;border-bottom:1px solid var(--soft);vertical-align:top}td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.mut{color:var(--mute);display:block;font-size:7.4pt}
.heat td,.heat th{padding:5px 6px;font-size:8.6pt}.heat td.hm{text-align:center;font-variant-numeric:tabular-nums;font-weight:600;border:2px solid #fff;border-radius:4px}.heat th.n{text-align:center}.heat .avg td{color:var(--ink2);font-size:8pt;text-align:center}.heat .avg td:first-child{text-align:left}
.note{font-size:7.8pt;color:var(--mute);margin-top:6px}
</style></head><body>
<h1>Injury Impact</h1>
<div class="how">
<div><b>Missed games</b>A player who started at least twice for you missed an NFL game while listed as injured, ill or inactive. Players you dropped while hurt still count until they returned.</div>
<div><b>Net points lost</b>His season average minus what the starter who took his spot actually scored that week. Good depth shrinks it.</div>
<div><b>Losses caused</b>Games you lost that the net points would have flipped to wins.</div>
<div><b>Wins lost</b>All-play wins lost: your healthy score rerun against every team's score that week. The main measure.</div>
</div>
<h2>All-time by manager · 2021–26</h2>${mhead}${man.map(mrow).join("")}
<p class="note">vs avg: all-play wins lost compared with an average team in the same seasons. Red means injuries hit harder than average. Absorbed is the share of raw points your fill-ins covered.</p>
<h2>Year by year · all-play wins lost</h2>${heat}
<p class="note">*2026 through Week ${W26}. Darker red means injuries cost more wins.</p>
<div class="pb"></div>
<div class="sec" style="margin-top:0"><i style="background:${RED}"></i>Hit hardest · 10 seasons</div>${shead}${top.map(([r,l])=>srow(r,l)).join("")}
<div class="gap">· · · ${done.length-20} team-seasons in between · · ·</div>
<div class="sec"><i style="background:${BLUE}"></i>Healthiest · 10 seasons</div>${shead}${bot.map(([r,l])=>srow(r,l)).join("")}
<div class="legend"><span><i class="sw" style="background:${RED}"></i>More injury impact than average</span><span><i class="sw" style="background:${BLUE}"></i>Less</span><span>${hatch}2026 team, on pace through Week ${W26}</span></div>
<div class="two"><div><h2>Costliest injuries · 2021–25</h2>${itab(cost)}</div><div><h2>Losses caused · biggest swings</h2>${ftab(flipBig)}</div></div>
<div class="pb"></div>
<h2 style="margin-top:0">2026 so far · through Week ${W26}</h2>${lhead}${l26.map(lrow).join("")}
<div class="two"><div><h2>Costliest injuries · 2026</h2>${itab(cost26)}</div><div><h2>Losses caused by injuries · 2026</h2>${flip26.length?ftab(flip26):"<p class='note'>None yet.</p>"}</div></div>
</body></html>`;
fs.writeFileSync(SP+"/injury.html",html);
