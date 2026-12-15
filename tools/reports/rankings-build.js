const fs=require("fs");const SP=process.argv[2];
const d=JSON.parse(fs.readFileSync(SP+"/data.json","utf8"));
const clean=s=>s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,"").replace(/\s+/g," ").trim();
const esc=s=>clean(s).replace(/&/g,"&amp;").replace(/</g,"&lt;");
const pct=x=>(x>=1?"+":"−")+Math.abs((x-1)*100).toFixed(1)+"%";
const sgn=x=>(x>=0?"+":"−")+Math.abs(x).toFixed(2);
const first=o=>o.split(" ")[0]+" "+o.split(" ")[1][0]+".";
const best=d.rows.slice(0,10),worst=d.rows.slice(-10);
const minS=Math.min(...d.rows.map(r=>r.s)),maxS=Math.max(...d.rows.map(r=>r.s),...d.cur.map(r=>r.s));
const lo=Math.floor(minS*2)/2-0.1,hi=maxS+0.12;
const X=v=>((v-lo)/(hi-lo))*100;
const PW=150,RH=22,BH=12;
const ord=n=>n+(n%100>=11&&n%100<=13?"th":["th","st","nd","rd"][n%10]||"th");
let uid=0;
function bar(r){const z=X(0)/100*PW,x=X(r.s)/100*PW,col=r.s>=0?"#2a78d6":"#e34948";const y=(RH-BH)/2,rad=4;
 const x0=Math.min(z,x),x1=Math.max(z,x);
 const d=r.s>=0?`M${x0},${y}H${x1-rad}Q${x1},${y} ${x1},${y+rad}V${y+BH-rad}Q${x1},${y+BH} ${x1-rad},${y+BH}H${x0}Z`
               :`M${x1},${y}H${x0+rad}Q${x0},${y} ${x0},${y+rad}V${y+BH-rad}Q${x0},${y+BH} ${x0+rad},${y+BH}H${x1}Z`;
 const zl=`<line x1="${z}" y1="0" x2="${z}" y2="${RH}" stroke="#c9c8c3" stroke-width="1"/>`;
 if(!r.now)return `<svg width="${PW}" height="${RH}">${zl}<path d="${d}" fill="${col}"/></svg>`;
 const id="c"+(uid++);let lines="";for(let t=x0-BH;t<x1+BH;t+=4.5)lines+=`<line x1="${t}" y1="${y+BH}" x2="${t+BH}" y2="${y}" stroke="${col}" stroke-width="1.6"/>`;
 return `<svg width="${PW}" height="${RH}"><defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs><path d="${d}" fill="#ffffff"/><g clip-path="url(#${id})">${lines}</g>${zl}<path d="${d}" fill="none" stroke="${col}" stroke-width="1.5"/></svg>`;}
function row(r,label,kind){
 const fin=r.now||r.fin==null?"—":r.fin===r.nt?'<svg class="tro" width="16" height="16" viewBox="0 0 24 24" aria-label="Last place"><rect x="4" y="2" width="6" height="10" rx="1.2" fill="#7a5c3e"/><rect x="3" y="11" width="18" height="2.4" rx="1.2" fill="#7a5c3e"/><path d="M4.5 14h15a7.5 4.5 0 0 1-6 4.4V20H16v2H8v-2h2.5v-1.6A7.5 4.5 0 0 1 4.5 14z" fill="#7a5c3e"/></svg>':r.fin===1?'<svg class="tro" width="16" height="16" viewBox="0 0 24 24" aria-label="Champion"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V17h3v2.5H8V17h3v-2.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1.2 1.8A6 6 0 0 1 7 8.5V7zm10 0v1.5a6 6 0 0 1-.2 1.3A2 2 0 0 0 18 8V7h-1z" fill="#c9971c"/><rect x="6" y="20" width="12" height="2" rx="1" fill="#c9971c"/></svg>':ord(r.fin);
 return `<div class="row ${kind}${r.now?" now":""}">
  <div class="rk">${r.now?"":label}</div>
  <div class="tm"><span class="nm"><b class="yr">${r.y}</b>${esc(r.name)}</span><span class="own">${r.owner}</span></div>
  <div class="plot">${bar(r)}</div>
  <div class="v">${r.rec}</div><div class="v">${fin}</div>
  <div class="v">${r.ap.toFixed(3).replace(/^0/,"")}</div><div class="v">${pct(r.idx)}</div><div class="v sc">${sgn(r.s)}</div></div>`;}
const top=[...best.map(r=>({r,l:"#"+r.rank})),...d.cur.filter(c=>c.rank<=10).map(r=>({r,l:"#"+r.rank}))].sort((a,b)=>b.r.s-a.r.s);
const bot=[...worst.map(r=>({r,l:"#"+r.worst})),...d.cur.filter(c=>c.worst<=10).map(r=>({r,l:"#"+r.worst}))].sort((a,b)=>b.r.s-a.r.s);
const ticks=[];for(let t=Math.ceil(lo);t<=hi;t++)ticks.push(`<span style="left:${X(t)}%">${t>0?"+"+t:t<0?"−"+(-t):"0"}</span>`);
const head=`<div class="row hd"><div class="rk"></div><div class="tm"></div><div class="plot axis">${ticks.join("")}</div><div class="v">Record</div><div class="v">Finish</div><div class="v">All-play</div><div class="v">Pts vs avg</div><div class="v sc">Score</div></div>`;
const curRows=d.cur.map(c=>`<tr><td>${esc(c.name)}</td><td>${c.owner}</td><td class="n">${c.apr}</td><td class="n">${c.ap.toFixed(3).replace(/^0/,"")}</td><td class="n">${pct(c.idx)}</td><td class="n">${sgn(c.s)}</td><td class="n"><b>${c.rank<=10?"#"+c.rank+" best":c.worst<=10?"#"+c.worst+" worst":c.rank+" of "+(d.n+1)}</b></td></tr>`).join("");
const html=`<!doctype html><html><head><meta charset="utf-8"><title>All-Time Regular Season Rankings</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b0b0b;--ink2:#52514e;--mute:#8a8984;--line:#e4e3df;--soft:#f0efec;--best:#2a78d6;--worst:#e34948}
@page{size:letter;margin:0.5in 0.45in}
*{box-sizing:border-box}body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink);font-size:10pt;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:20pt;font-weight:700;margin:0 0 14px;letter-spacing:-.01em}
h2{font-size:11.5pt;font-weight:700;margin:20px 0 8px}
.how{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
.how div{border:1px solid var(--line);border-radius:8px;padding:10px 12px;font-size:8.8pt;line-height:1.4;color:var(--ink2)}
.how b{display:block;color:var(--ink);font-size:9.6pt;margin-bottom:3px}
.row{display:grid;grid-template-columns:24px 1fr 150px 40px 42px 44px 52px 40px;align-items:center;gap:7px;height:22px;border-bottom:1px solid var(--soft)}
.row.hd{height:22px;border-bottom:1px solid var(--line);font-size:7.8pt;color:var(--mute);font-weight:600}
.rk{font-weight:700;font-size:9pt;color:var(--ink2);text-align:right}
.tm{display:flex;align-items:baseline;gap:8px;min-width:0}.yr{font-weight:700;margin-right:6px}.own{font-size:7.6pt;color:var(--mute);white-space:nowrap;margin-left:auto}.nm{font-weight:500;font-size:8.8pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.meta{font-size:7.6pt;color:var(--mute)}
.plot{position:relative;height:22px}.plot svg{display:block}
.axis span{position:absolute;top:5px;transform:translateX(-50%)}
.bar{position:absolute;top:6px;height:12px}.bar.pos{background:var(--best);border-radius:0 4px 4px 0}.bar.neg{background:var(--worst);border-radius:4px 0 0 4px}
.now{background:#fafaf8}

.pill{font-weight:700;color:var(--ink);background:var(--soft);border-radius:4px;padding:0 4px;font-size:7pt}
.v{text-align:right;font-variant-numeric:tabular-nums;font-size:8.8pt;color:var(--ink2)}.tro{vertical-align:-3px}.v.sc{font-weight:700;color:var(--ink)}
.hd .v{white-space:nowrap;font-size:7.8pt;color:var(--mute);font-weight:600}
.sec{display:flex;align-items:center;gap:8px;font-weight:700;font-size:9.5pt;margin:14px 0 2px}.sec i{width:10px;height:10px;border-radius:2px;display:inline-block}
.gap{text-align:center;color:var(--mute);font-size:8pt;padding:6px 0 0}
.legend{display:flex;gap:16px;font-size:8pt;color:var(--ink2);margin-top:10px}.legend span{display:flex;align-items:center;gap:5px}
.sw{width:16px;height:10px;display:inline-block;border-radius:2px}
.sw.h{background:none}
table{width:100%;border-collapse:collapse;font-size:9pt}th{text-align:left;font-size:7.8pt;color:var(--mute);font-weight:600;border-bottom:1px solid var(--line);padding:6px 6px}
td{padding:7px 6px;border-bottom:1px solid var(--soft)}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.p2{break-before:page}
.note{font-size:8.4pt;color:var(--ink2);line-height:1.45;margin-top:12px}
</style></head><body>
<h1>All-Time Regular Season Rankings</h1>
<div class="how">
 <div><b>All-play · 60%</b>Each week your score is compared with every other team's. Measures how good you were, no matter who you drew.</div>
 <div><b>Points vs league · 40%</b>Season points for compared with that year's league average, so high- and low-scoring years compare fairly.</div>
 <div><b>Combined score</b>Both are scaled across every team-season from 2021–${String(d.last||2025).slice(2)}. 0 is an average team. Record and playoffs don't count.</div>
</div>
<div class="sec"><i style="background:var(--best)"></i>Best 10</div>
${head}${top.map(x=>row(x.r,x.l,"b")).join("")}
<div class="gap">· · · ${d.n-20} team-seasons in between · · ·</div>
<div class="sec"><i style="background:var(--worst)"></i>Worst 10</div>
${head}${bot.map(x=>row(x.r,x.l,"w")).join("")}
<div class="legend"><span><i class="sw" style="background:var(--best)"></i>Above average</span><span><i class="sw" style="background:var(--worst)"></i>Below average</span>${d.cur.length?`<span><svg width="16" height="10"><defs><clipPath id="lg"><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="2"/></clipPath></defs><g clip-path="url(#lg)"><line x1="-6" y1="10" x2="4" y2="0" stroke="#52514e" stroke-width="1.6"/><line x1="-1.5" y1="10" x2="8.5" y2="0" stroke="#52514e" stroke-width="1.6"/><line x1="3" y1="10" x2="13" y2="0" stroke="#52514e" stroke-width="1.6"/><line x1="7.5" y1="10" x2="17.5" y2="0" stroke="#52514e" stroke-width="1.6"/><line x1="12" y1="10" x2="22" y2="0" stroke="#52514e" stroke-width="1.6"/></g><rect x="0.75" y="0.75" width="14.5" height="8.5" rx="2" fill="none" stroke="#52514e" stroke-width="1.5"/></svg>2026 team, through Week ${d.weeks}</span>`:d.final?`<span>2026 playoffs still to come, so no finish yet</span>`:""}</div>
</body></html>`;
fs.writeFileSync(SP+"/rankings.html",html);
