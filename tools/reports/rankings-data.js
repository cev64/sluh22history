const REPO = require("path").resolve(__dirname, "../..");
const fs=require("fs");const R=REPO+"/";global.window={};
eval(fs.readFileSync(R+"league-data.js","utf8").replace("const LEAGUE_DATA","global.LEAGUE_DATA"));
const h=fs.readFileSync(R+"2026.html","utf8");const r=eval("("+h.match(/const results = (\{[\s\S]*?\n    \});/)[1]+")");
const games=[];for(const w in r)for(const [a,as,b,bs] of r[w])games.push({week:+w,a,aScore:as,b,bScore:bs});
const tm={};for(const m of h.matchAll(/^\s+(\w+):\s*\{ name: "([^"]+)"[^\n]*owner: "([^"]+)"/gm))tm[m[1]]={name:m[2],owner:m[3]};
function lines(s){const st={};const wk={};
 for(const g of s.regularGames){for(const [t,o,p] of [[g.a,g.aScore,g.bScore],[g.b,g.bScore,g.aScore]]){const x=st[t]=st[t]||{pf:0,apw:0,apl:0,w:0,l:0};x.pf+=o;if(o>p)x.w++;else if(o<p)x.l++;}(wk[g.week]=wk[g.week]||[]).push([g.a,g.aScore],[g.b,g.bScore]);}
 for(const w in wk){const sc=wk[w];sc.forEach(([t,v])=>sc.forEach(([u,o])=>{if(u!=t){if(v>o)st[t].apw++;else if(v<o)st[t].apl++;}}));}
 const avg=Object.values(st).reduce((a,x)=>a+x.pf,0)/Object.keys(st).length;
 return Object.entries(st).map(([t,x])=>({y:s.year,name:s.teams[t].name.trim().replace(/\s+/g," "),owner:s.teams[t].owner,fin:s.teams[t].finalRank,nt:Object.keys(s.teams).length,rec:`${x.w}–${x.l}`,idx:x.pf/avg,ap:x.apw/(x.apw+x.apl),apr:`${x.apw}–${x.apl}`}));}
const rows=LEAGUE_DATA.seasons.flatMap(lines);let cur=lines({year:2026,teams:tm,regularGames:games});
// Once all 14 weeks are posted the season is complete: it joins the ranked
// seasons (and the scaling) instead of being placed among them as a live one.
const final=Object.keys(r).length>=14&&!LEAGUE_DATA.seasons.some(s=>s.year===2026);
if(final){cur.forEach(c=>{c.fin=null;});rows.push(...cur);cur=[];}
const st={};for(const k of ["ap","idx"]){const m=rows.reduce((a,r)=>a+r[k],0)/rows.length;st[k]=[m,Math.sqrt(rows.reduce((a,r)=>a+(r[k]-m)**2,0)/rows.length)];}
const sc=r=>0.6*(r.ap-st.ap[0])/st.ap[1]+0.4*(r.idx-st.idx[0])/st.idx[1];
const allRows=rows.slice();rows.forEach(r=>r.s=sc(r));for(let i=rows.length-1;i>=0;i--)if(rows[i].owner==="Stephen Deves")rows.splice(i,1);cur.forEach(r=>{r.s=sc(r);r.now=true;r.rank=rows.filter(x=>x.s>r.s).length+1;r.worst=rows.filter(x=>x.s<r.s).length+1;});
rows.sort((a,b)=>b.s-a.s);rows.forEach((r,i)=>{r.rank=i+1;r.worst=rows.length-i;});
fs.writeFileSync(process.argv[2],JSON.stringify({rows,cur:cur.sort((a,b)=>b.s-a.s),n:rows.length,weeks:Object.keys(r).length,final,last:final?2026:2025}));
