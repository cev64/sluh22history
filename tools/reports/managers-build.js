const REPO = require("path").resolve(__dirname, "../..");
const fs=require("fs");const SP=process.argv[2];
const d=JSON.parse(fs.readFileSync(SP+"/data.json","utf8"));
global.window={};eval(fs.readFileSync(REPO + "/league-data.js","utf8").replace("const LEAGUE_DATA","global.LEAGUE_DATA"));
const OW=LEAGUE_DATA.owners;const ownerName=Object.fromEntries(Object.entries(OW).map(([k,v])=>[v.name,k]));
const W26=d.weeks;
// season stats: rows (2021-25, Deves removed) + cur (2026)
const all=[...d.rows.map(r=>({...r,G:14})),...d.cur.map(r=>({...r,y:2026,G:W26,now:true}))].filter(r=>ownerName[r.owner]);
// same scaling as the season rankings: mean/sd over completed team-seasons (Deves included in data.js scaling)
const done=d.rows;const st={};for(const k of ["ap","idx"]){const m=done.reduce((a,r)=>a+r[k],0)/done.length;st[k]=[m,Math.sqrt(done.reduce((a,r)=>a+(r[k]-m)**2,0)/done.length)];}
const sc=(ap,idx)=>0.6*(ap-st.ap[0])/st.ap[1]+0.4*(idx-st.idx[0])/st.idx[1];
// titles / last places from league data
const fin={};for(const s of LEAGUE_DATA.seasons){const n=Object.keys(s.teams).length;for(const t of Object.values(s.teams)){const f=fin[t.owner]=fin[t.owner]||{t:0,l:0,w:0,lo:0};if(t.finalRank===1)f.t++;if(t.finalRank===n)f.l++;}}
const M={};for(const r of all){const m=M[r.owner]=M[r.owner]||{owner:r.owner,G:0,apG:0,idxG:0,w:0,l:0,seasons:0,best:null,worst:null};
 const [w,l]=r.rec.split("–").map(Number);m.w+=w;m.l+=l;m.G+=r.G;m.apG+=r.ap*r.G;m.idxG+=r.idx*r.G;m.seasons++;
 if(!r.now){if(!m.best||r.s>m.best.s)m.best=r;if(!m.worst||r.s<m.worst.s)m.worst=r;}}
const man=Object.values(M).map(m=>{const ap=m.apG/m.G,idx=m.idxG/m.G;return {...m,ap,idx,s:sc(ap,idx)};}).sort((a,b)=>b.s-a.s);
const clean=s=>s.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,"").replace(/\s+/g," ").trim();
const sg=(x,p=2)=>{const r=Number(x.toFixed(p));return (r>0?"+":r<0?"−":"")+Math.abs(r).toFixed(p);};
const pct=x=>(x>=1?"+":"−")+Math.abs((x-1)*100).toFixed(1)+"%";
const BLUE="#2a78d6",RED="#e34948";
const PW=170,lo=Math.min(...man.map(m=>m.s))-0.1,hi=Math.max(...man.map(m=>m.s))+0.1;
function bar(v){const RH=24,BH=13,X=t=>(t-lo)/(hi-lo)*PW,z=X(0),x=X(v),col=v>=0?BLUE:RED,y=(RH-BH)/2,rad=4,x0=Math.min(z,x),x1=Math.max(z,x),r=Math.min(rad,(x1-x0)/2);
 const p=v>=0?`M${x0},${y}H${x1-r}Q${x1},${y} ${x1},${y+r}V${y+BH-r}Q${x1},${y+BH} ${x1-r},${y+BH}H${x0}Z`:`M${x1},${y}H${x0+r}Q${x0},${y} ${x0},${y+r}V${y+BH-r}Q${x0},${y+BH} ${x0+r},${y+BH}H${x1}Z`;
 return `<svg width="${PW}" height="${RH}"><line x1="${z}" y1="0" x2="${z}" y2="${RH}" stroke="#c9c8c3"/><path d="${p}" fill="${col}"/></svg>`;}
let ticks="";for(let t=Math.ceil(lo*2)/2;t<=hi;t+=0.5)ticks+=`<span style="left:${(t-lo)/(hi-lo)*PW}px">${t>0?"+"+t:t<0?"−"+(-t):"0"}</span>`;
const trophy='<svg class="ic" width="14" height="14" viewBox="0 0 24 24"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V17h3v2.5H8V17h3v-2.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3V3zm0 4H6v1a2 2 0 0 0 1.2 1.8A6 6 0 0 1 7 8.5V7zm10 0v1.5a6 6 0 0 1-.2 1.3A2 2 0 0 0 18 8V7h-1z" fill="#c9971c"/><rect x="6" y="20" width="12" height="2" rx="1" fill="#c9971c"/></svg>';
const toilet='<svg class="ic" width="14" height="14" viewBox="0 0 24 24"><rect x="4" y="2" width="6" height="10" rx="1.2" fill="#7a5c3e"/><rect x="3" y="11" width="18" height="2.4" rx="1.2" fill="#7a5c3e"/><path d="M4.5 14h15a7.5 4.5 0 0 1-6 4.4V20H16v2H8v-2h2.5v-1.6A7.5 4.5 0 0 1 4.5 14z" fill="#7a5c3e"/></svg>';
const icons=(n,ic)=>n?ic.repeat(n):"<span class='mut'>—</span>";
const rows=man.map((m,i)=>`<div class="row"><div class="rk">#${i+1}</div><div class="tm"><span class="nm">${m.owner}</span></div><div class="plot">${bar(m.s)}</div>
<div class="v">${m.w}–${m.l}</div><div class="v ic2">${icons((fin[m.owner]||{}).t||0,trophy)}</div><div class="v ic2">${icons((fin[m.owner]||{}).l||0,toilet)}</div><div class="v">${m.ap.toFixed(3).replace(/^0/,"")}</div><div class="v">${pct(m.idx)}</div><div class="v sc">${sg(m.s)}</div></div>
<div class="sub"><span>Best <b>${m.best.y}</b> ${clean(m.best.name)} <i>#${m.best.rank}</i></span><span>Worst <b>${m.worst.y}</b> ${clean(m.worst.name)} <i>#${m.worst.rank}</i></span></div>`).join("");
const html=`<!doctype html><html><head><meta charset="utf-8"><title>All-Time Manager Rankings</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--ink:#0b0b0b;--ink2:#52514e;--mute:#8a8984;--line:#e4e3df;--soft:#f0efec}
@page{size:letter;margin:0.5in 0.45in}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Helvetica,Arial,sans-serif;color:var(--ink);font-size:10pt;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:20pt;font-weight:700;margin:0 0 12px;letter-spacing:-.01em}
.how{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px}.how div{border:1px solid var(--line);border-radius:8px;padding:10px 12px;font-size:8.6pt;line-height:1.4;color:var(--ink2)}.how b{display:block;color:var(--ink);font-size:9.4pt;margin-bottom:3px}
.row{display:grid;grid-template-columns:28px 1fr 170px 52px 64px 52px 48px 58px 44px;align-items:center;gap:8px;height:28px}
.hd{height:22px;border-bottom:1px solid var(--line)}.hd .v{white-space:nowrap;font-size:7.8pt;color:var(--mute);font-weight:600}
.rk{font-weight:700;font-size:9.5pt;color:var(--ink2);text-align:right}.nm{font-weight:600;font-size:10pt}
.plot{position:relative;height:24px}.plot svg{display:block}.axis{height:22px;font-size:7.8pt;color:var(--mute);font-weight:600}.axis span{position:absolute;top:5px;transform:translateX(-50%)}
.v{text-align:right;font-variant-numeric:tabular-nums;font-size:9.2pt;color:var(--ink2)}.v.sc{font-weight:700;color:var(--ink)}.ic{vertical-align:-2px;margin-left:1px}.ic2{white-space:nowrap}
.sub{display:flex;gap:18px;padding:0 0 7px 36px;font-size:7.8pt;color:var(--mute);border-bottom:1px solid var(--soft)}.sub b{color:var(--ink2)}.sub i{font-style:normal;color:var(--ink2)}
.mut{color:#c9c8c3}.note{font-size:7.8pt;color:var(--mute);margin-top:10px}
</style></head><body>
<h1>All-Time Manager Rankings</h1>
<div class="how">
<div><b>All-play · 60%</b>How often your score beat every other team's each week, across your whole career. Each season counts by its real games, so 2021's twelve-team weeks get no extra weight.</div>
<div><b>Points vs league · 40%</b>Your points compared with each season's league average, averaged across your career.</div>
<div><b>Score</b>Scaled the same way as the season rankings. 0 is an average team. Record, titles and last places are shown but don't count.</div>
</div>
<div class="row hd"><div></div><div></div><div class="plot axis">${ticks}</div><div class="v">Record</div><div class="v">Titles</div><div class="v">Last</div><div class="v">All-play</div><div class="v">Pts vs avg</div><div class="v sc">Score</div></div>
${rows}
<p class="note">2021–2026, with 2026 through Week ${W26}. Best and worst seasons are their spot in the all-time season rankings, out of ${d.n} completed seasons.</p>
</body></html>`;
fs.writeFileSync(SP+"/career.html",html);
console.log(man.map((m,i)=>`${i+1} ${m.owner} ${m.w}-${m.l} ap ${m.ap.toFixed(3)} idx ${((m.idx-1)*100).toFixed(1)} s ${m.s.toFixed(2)} titles ${(fin[m.owner]||{}).t} last ${(fin[m.owner]||{}).l}`).join("\n"));
