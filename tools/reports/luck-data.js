const REPO = require("path").resolve(__dirname, "../..");
const fs=require("fs");const R=REPO+"/";global.window={};
eval(fs.readFileSync(R+"league-data.js","utf8").replace("const LEAGUE_DATA","global.LEAGUE_DATA"));
const h=fs.readFileSync(R+"2026.html","utf8");const res=eval("("+h.match(/const results = (\{[\s\S]*?\n    \});/)[1]+")");
const games26=[];for(const w in res)for(const [a,as,b,bs] of res[w])games26.push({week:+w,a,aScore:as,b,bScore:bs});
const tm26={};for(const m of h.matchAll(/^\s+(\w+):\s*\{ name: "([^"]+)"[^\n]*ownerId: "(\w+)", owner: "([^"]+)"/gm))tm26[m[1]]={name:m[2],ownerId:m[3],owner:m[4]};
const CLOSE=5;const current=new Set(Object.keys(LEAGUE_DATA.owners));
// Once all 14 weeks are posted the season is complete and ranks with the rest.
const final=Object.keys(res).length>=14;
const seasons=[...LEAGUE_DATA.seasons,...(LEAGUE_DATA.seasons.some(s=>s.year===2026)?[]:[{year:2026,teams:tm26,regularGames:games26,live:!final}])];
const rows=[],gamesOut=[];
for(const s of seasons){
 const T={},wk={};
 for(const g of s.regularGames){(wk[g.week]=wk[g.week]||[]).push([g.a,g.aScore],[g.b,g.bScore]);
  for(const [t,o,u,p] of [[g.a,g.aScore,g.b,g.bScore],[g.b,g.bScore,g.a,g.aScore]]){const x=T[t]=T[t]||{t,g:[],w:0,l:0,pf:0,pa:0,apw:0,apl:0,cw:0,cl:0,dip:0,lucky:0,bad:0};x.g.push({week:g.week,own:o,opp:u,oppScore:p});x.pf+=o;x.pa+=p;if(o>p)x.w++;else if(o<p)x.l++;}}
 for(const w in wk){const sc=wk[w];sc.forEach(([t,v])=>{const rank=sc.filter(x=>x[1]>v).length+1;T[t].g.find(q=>q.week==w).rank=rank;sc.forEach(([u,o])=>{if(u!=t){if(v>o)T[t].apw++;else if(v<o)T[t].apl++;}})});}
 const n=Object.keys(T).length;
 for(const t in T){const x=T[t];
  for(const q of x.g){const og=T[q.opp].g.filter(z=>z.week!=q.week);const oavg=og.reduce((a,z)=>a+z.own,0)/og.length;q.oavg=oavg;q.dip=oavg-q.oppScore;x.dip+=q.dip;
   const m=q.own-q.oppScore;if(Math.abs(m)<CLOSE){if(m>0)x.cw++;else x.cl++;}
   const won=m>0;if(won&&q.rank>n/2)x.lucky++;if(!won&&q.rank<=3)x.bad++;
   gamesOut.push({y:s.year,live:!!s.live,t,name:s.teams[t].name,owner:s.teams[t].owner,ownerId:s.teams[t].ownerId,week:q.week,own:q.own,oppName:s.teams[q.opp].name,oppScore:q.oppScore,rank:q.rank,n,won,oavg,dip:q.dip});}
  const G=x.g.length,ap=x.apw/(x.apw+x.apl),xw=ap*G;
  rows.push({y:s.year,live:!!s.live,t,name:s.teams[t].name.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu,"").replace(/\s+/g," ").trim(),owner:s.teams[t].owner,ownerId:s.teams[t].ownerId,fin:s.teams[t].finalRank,nt:n,G,rec:`${x.w}–${x.l}`,w:x.w,ap,xw,wae:x.w-xw,dipG:x.dip/G,close:`${x.cw}–${x.cl}`,closeNet:(x.cw-x.cl)/2,lucky:x.lucky,bad:x.bad,paIdx:0});}
}
// z-score on per-game rates using completed seasons
const done=rows.filter(r=>!r.live);
const comp={waeG:r=>r.wae/r.G,dipG:r=>r.dipG,closeG:r=>r.closeNet/r.G};
const W={waeG:0.5,dipG:0.3,closeG:0.2};const st={};
for(const k in comp){const v=done.map(comp[k]);const m=v.reduce((a,b)=>a+b)/v.length;st[k]=[m,Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/v.length)];}
rows.forEach(r=>{r.z={};for(const k in comp)r.z[k]=(comp[k](r)-st[k][0])/st[k][1];r.luck=Object.keys(W).reduce((a,k)=>a+W[k]*r.z[k],0);});
fs.writeFileSync(process.argv[2],JSON.stringify({rows,games:gamesOut,owners:LEAGUE_DATA.owners,weeks:Object.keys(res).length,CLOSE,W,final,last:final?2026:2025}));
