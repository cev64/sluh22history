const fs=require("fs");const SP=process.argv[2];
const d=JSON.parse(fs.readFileSync(SP+"/luck.json","utf8"));
const clean=s=>s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,"").replace(/\s+/g," ").trim();
const esc=s=>clean(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
const sg=(x,p=1)=>(x>=0.05||(p==2&&x>=0.005)?"+":x<=-0.05||(p==2&&x<=-0.005)?"−":"")+Math.abs(x).toFixed(p);
const ord=n=>n+(n%100>=11&&n%100<=13?"th":["th","st","nd","rd"][n%10]||"th");
const BLUE="#2a78d6",RED="#e34948";
const trophy='<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V17h3v2.5H8V17h3v-2.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1.2 1.8A6 6 0 0 1 7 8.5V7zm10 0v1.5a6 6 0 0 1-.2 1.3A2 2 0 0 0 18 8V7h-1z" fill="#c9971c"/><rect x="6" y="20" width="12" height="2" rx="1" fill="#c9971c"/></svg>';
const toilet='<svg class="ic" width="16" height="16" viewBox="0 0 24 24"><rect x="4" y="2" width="6" height="10" rx="1.2" fill="#7a5c3e"/><rect x="3" y="11" width="18" height="2.4" rx="1.2" fill="#7a5c3e"/><path d="M4.5 14h15a7.5 4.5 0 0 1-6 4.4V20H16v2H8v-2h2.5v-1.6A7.5 4.5 0 0 1 4.5 14z" fill="#7a5c3e"/></svg>';
const finish=r=>r.live||r.fin==null?"—":r.fin===r.nt?toilet:r.fin===1?trophy:ord(r.fin);
let uid=0;
function barSvg(v,lo,hi,PW,striped){const RH=22,BH=12,X=t=>(t-lo)/(hi-lo)*PW,z=X(0),x=X(v),col=v>=0?BLUE:RED,y=(RH-BH)/2,rad=4;
 const x0=Math.min(z,x),x1=Math.max(z,x),r=Math.min(rad,(x1-x0)/2);
 const p=v>=0?`M${x0},${y}H${x1-r}Q${x1},${y} ${x1},${y+r}V${y+BH-r}Q${x1},${y+BH} ${x1-r},${y+BH}H${x0}Z`:`M${x1},${y}H${x0+r}Q${x0},${y} ${x0},${y+r}V${y+BH-r}Q${x0},${y+BH} ${x0+r},${y+BH}H${x1}Z`;
 const zl=`<line x1="${z}" y1="0" x2="${z}" y2="${RH}" stroke="#c9c8c3"/>`;
 if(!striped)return `<svg width="${PW}" height="${RH}">${zl}<path d="${p}" fill="${col}"/></svg>`;
 const id="c"+(uid++);let L="";for(let t=x0-BH;t<x1+BH;t+=4.5)L+=`<line x1="${t}" y1="${y+BH}" x2="${t+BH}" y2="${y}" stroke="${col}" stroke-width="1.6"/>`;
 return `<svg width="${PW}" height="${RH}"><defs><clipPath id="${id}"><path d="${p}"/></clipPath></defs><path d="${p}" fill="#fff"/><g clip-path="url(#${id})">${L}</g>${zl}<path d="${p}" fill="none" stroke="${col}" stroke-width="1.5"/></svg>`;}
function axis(lo,hi,PW){let s="";for(let t=Math.ceil(lo);t<=Math.floor(hi);t++)s+=`<span style="left:${(t-lo)/(hi-lo)*PW}px">${t>0?"+"+t:t<0?"−"+(-t):"0"}</span>`;return `<div class="plot axis" style="width:${PW}px">${s}</div>`;}

const rows=d.rows.filter(r=>d.owners[r.ownerId]);
const done=rows.filter(r=>!r.live).sort((a,b)=>b.luck-a.luck),live=rows.filter(r=>r.live).sort((a,b)=>b.luck-a.luck);
done.forEach((r,i)=>{r.rank=i+1;r.worst=done.length-i;});
live.forEach(r=>{r.rank=done.filter(x=>x.luck>r.luck).length+1;r.worst=done.filter(x=>x.luck<r.luck).length+1;});
const PW=140,lo=Math.floor(Math.min(...rows.map(r=>r.luck))*2)/2-0.1,hi=Math.max(...rows.map(r=>r.luck))+0.15;
const cols='<div class="v">Record</div><div class="v">Finish</div><div class="v">WAE</div><div class="v">Opp dip</div><div class="v">Close</div><div class="v sc">Luck</div>';
const head=`<div class="row s hd"><div></div><div></div>${axis(lo,hi,PW)}${cols}</div>`;
const srow=(r,label)=>`<div class="row s${r.live?" now":""}"><div class="rk">${r.live?"":label}</div>
 <div class="tm"><span class="nm"><b class="yr">${r.y}</b>${esc(r.name)}</span><span class="own">${r.owner}</span></div>
 <div class="plot">${barSvg(r.luck,lo,hi,PW,r.live)}</div>
 <div class="v">${r.rec}</div><div class="v">${finish(r)}</div><div class="v">${sg(r.wae)}</div><div class="v">${sg(r.dipG)}</div><div class="v">${r.close}</div><div class="v sc">${sg(r.luck,2)}</div></div>`;
const top=[...done.slice(0,10).map(r=>[r,"#"+r.rank]),...live.filter(r=>r.rank<=10).map(r=>[r,""])].sort((a,b)=>b[0].luck-a[0].luck);
const bot=[...done.slice(-10).map(r=>[r,"#"+r.worst]),...live.filter(r=>r.worst<=10).map(r=>[r,""])].sort((a,b)=>b[0].luck-a[0].luck);

// 2026 table
const cur26=live.length?live:rows.filter(r=>r.y===2026).sort((a,b)=>b.luck-a.luck);
const PW2=200,lo2=Math.floor(Math.min(...cur26.map(r=>r.luck))*2)/2-0.1,hi2=Math.ceil(Math.max(...cur26.map(r=>r.luck))*2)/2+0.1;
const lrow=r=>`<div class="row l"><div class="tm"><span class="nm">${esc(r.name)}</span><span class="own">${r.owner}</span></div><div class="plot">${barSvg(r.luck,lo2,hi2,PW2,false)}</div>
 <div class="v">${r.rec}</div><div class="v">${Math.round(r.xw)}–${r.G-Math.round(r.xw)}</div><div class="v">${sg(r.wae)}</div><div class="v">${sg(r.dipG)}</div><div class="v">${r.close}</div><div class="v sc">${sg(r.luck,2)}</div></div>`;
const lhead=`<div class="row l hd"><div></div>${axis(lo2,hi2,PW2)}<div class="v">Record</div><div class="v">Earned</div><div class="v">WAE</div><div class="v">Opp dip</div><div class="v">Close</div><div class="v sc">Luck</div></div>`;

// career
const C={};for(const r of rows){const c=C[r.owner]=C[r.owner]||{owner:r.owner,wae:0,dip:0,G:0,cw:0,cl:0,luck:0,n:0};c.wae+=r.wae;c.dip+=r.dipG*r.G;c.G+=r.G;const [a,b]=r.close.split("–").map(Number);c.cw+=a;c.cl+=b;c.luck+=r.luck*r.G;c.n++;}
const car=Object.values(C).map(c=>({...c,l:c.luck/c.G,dg:c.dip/c.G})).sort((a,b)=>b.l-a.l);
const lo3=-0.6,hi3=0.9,PW3=200;
const crow=c=>`<div class="row c"><div class="tm"><span class="nm">${c.owner}</span></div><div class="plot">${barSvg(c.l,lo3,hi3,PW3,false)}</div><div class="v">${sg(c.wae)}</div><div class="v">${sg(c.dg)}</div><div class="v">${c.cw}–${c.cl}</div><div class="v sc">${sg(c.l,2)}</div></div>`;
const chead=`<div class="row c hd"><div></div>${(()=>{let s="";for(const t of [-0.5,0,0.5])s+=`<span style="left:${(t-lo3)/(hi3-lo3)*PW3}px">${t>0?"+"+t:t<0?"−"+(-t):"0"}</span>`;return `<div class="plot axis" style="width:${PW3}px">${s}</div>`})()}<div class="v">WAE</div><div class="v">Opp dip</div><div class="v">Close</div><div class="v sc">Luck</div></div>`;

// single games: margin vs weekly median
const wkMed={};for(const g of d.games){const k=g.y+"-"+g.week;(wkMed[k]=wkMed[k]||[]).push(g.own);}
for(const k in wkMed){const a=wkMed[k].sort((x,y)=>x-y),n=a.length;wkMed[k]=n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;}
const G=d.games.filter(g=>d.owners[g.ownerId]).map(g=>({...g,vm:g.own-wkMed[g.y+"-"+g.week]}));
const luckyW=G.filter(g=>g.won).sort((a,b)=>a.vm-b.vm).slice(0,5),badL=G.filter(g=>!g.won).sort((a,b)=>b.vm-a.vm).slice(0,5);
const gtab=(list,verb)=>`<table><thead><tr><th>Game</th><th class="n">Score</th><th class="n">vs median</th><th class="n">Place</th></tr></thead><tbody>${list.map(g=>`<tr><td><b>${g.y}</b> Wk ${g.week} · ${esc(g.name)} <span class="mut">${verb} ${esc(g.oppName)}</span></td><td class="n">${g.own.toFixed(2)}–${g.oppScore.toFixed(2)}</td><td class="n">${sg(g.vm)}</td><td class="n">${ord(g.rank)} of ${g.n}</td></tr>`).join("")}</tbody></table>`;

const hatch=`<svg width="16" height="10"><defs><clipPath id="lg"><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="2"/></clipPath></defs><g clip-path="url(#lg)">${[-6,-1.5,3,7.5,12].map(x=>`<line x1="${x}" y1="10" x2="${x+10}" y2="0" stroke="#52514e" stroke-width="1.6"/>`).join("")}</g><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="2" fill="none" stroke="#52514e" stroke-width="1.5"/></svg>`;
const html=`<!doctype html><html><head><meta charset="utf-8"><title>League Luck Index</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b0b0b;--ink2:#52514e;--mute:#8a8984;--line:#e4e3df;--soft:#f0efec}
@page{size:letter;margin:0.5in 0.45in}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink);font-size:10pt;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:20pt;font-weight:700;margin:0 0 12px;letter-spacing:-.01em}h2{font-size:11.5pt;font-weight:700;margin:18px 0 6px}
.how{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.how div{border:1px solid var(--line);border-radius:8px;padding:9px 10px;font-size:8.2pt;line-height:1.38;color:var(--ink2)}.how b{display:block;color:var(--ink);font-size:9.2pt;margin-bottom:3px}
.row{display:grid;align-items:center;gap:7px;height:22px;border-bottom:1px solid var(--soft)}
.row.s{grid-template-columns:22px 1fr 140px 38px 38px 34px 44px 34px 38px}
.row.l{grid-template-columns:1fr 200px 40px 44px 38px 48px 38px 40px}
.row.c{grid-template-columns:1fr 200px 44px 52px 48px 40px}
.row.hd{height:20px;border-bottom:1px solid var(--line)}.hd .v{white-space:nowrap;font-size:7.6pt;color:var(--mute);font-weight:600}
.rk{font-weight:700;font-size:8.6pt;color:var(--ink2);text-align:right}
.tm{display:flex;align-items:baseline;gap:8px;min-width:0}.nm{font-weight:500;font-size:8.7pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.yr{font-weight:700;margin-right:6px}.own{font-size:7.5pt;color:var(--mute);white-space:nowrap;margin-left:auto}
.plot{position:relative;height:22px}.plot svg{display:block}.axis{height:20px;font-size:7.6pt;color:var(--mute);font-weight:600}.axis span{position:absolute;top:4px;transform:translateX(-50%)}
.v{text-align:right;font-variant-numeric:tabular-nums;font-size:8.6pt;color:var(--ink2)}.v.sc{font-weight:700;color:var(--ink)}.ic{vertical-align:-3px}
.now{background:#fafaf8}
.sec{display:flex;align-items:center;gap:8px;font-weight:700;font-size:9.5pt;margin:12px 0 2px}.sec i{width:10px;height:10px;border-radius:2px;display:inline-block}
.gap{text-align:center;color:var(--mute);font-size:7.8pt;padding:5px 0 0}
.legend{display:flex;gap:16px;font-size:7.8pt;color:var(--ink2);margin-top:8px}.legend span{display:flex;align-items:center;gap:5px}.sw{width:16px;height:10px;display:inline-block;border-radius:2px}
.p2{break-before:page}.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}
table{width:100%;border-collapse:collapse;font-size:8.2pt}th{text-align:left;font-size:7.4pt;color:var(--mute);font-weight:600;border-bottom:1px solid var(--line);padding:4px 4px}td{padding:5px 4px;border-bottom:1px solid var(--soft);vertical-align:top}td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.mut{color:var(--mute);display:block;font-size:7.4pt}
</style></head><body>
<h1>League Luck Index</h1>
<div class="how">
<div><b>WAE · 50%</b>Wins above expected: your actual wins minus the wins your all-play rate earned.</div>
<div><b>Opponent dip · 30%</b>Points per game your opponents scored below their own season average when they faced you. Plus is lucky.</div>
<div><b>Close games · 20%</b>Record in games decided by under ${d.CLOSE} points, measured against an even split.</div>
<div><b>Luck score</b>Each part is scaled across every 2021–${String(d.last||2025).slice(2)} season, per game, and combined. 0 is neutral.</div>
</div>
<div class="sec"><i style="background:${BLUE}"></i>Luckiest 10</div>${head}${top.map(([r,l])=>srow(r,l)).join("")}
<div class="gap">· · · ${done.length-20} team-seasons in between · · ·</div>
<div class="sec"><i style="background:${RED}"></i>Unluckiest 10</div>${head}${bot.map(([r,l])=>srow(r,l)).join("")}
<div class="legend"><span><i class="sw" style="background:${BLUE}"></i>Lucky</span><span><i class="sw" style="background:${RED}"></i>Unlucky</span>${live.length?`<span>${hatch}2026 team, through Week ${d.weeks}</span>`:d.final?`<span>2026 playoffs still to come, so no finish yet</span>`:""}</div>
<div class="p2">
<h2 style="margin-top:0">${live.length?`2026 so far · through Week ${d.weeks}`:"2026 regular season · final"}</h2>${lhead}${cur26.map(lrow).join("")}
<h2>Career luck by manager · 2021–26</h2>${chead}${car.map(crow).join("")}
<div class="two"><div><h2>Luckiest wins</h2>${gtab(luckyW,"beat")}</div><div><h2>Cruelest losses</h2>${gtab(badL,"lost to")}</div></div>
</div></body></html>`;
fs.writeFileSync(SP+"/luck.html",html);
