import json,re,sys,os
from collections import defaultdict
SP=sys.argv[1];REPO=os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
d=json.load(open(SP+"/injuries.json"))
SUF=re.compile(r"\b(jr|sr|ii|iii|iv|v)\b")
FLEX={"RB","WR","TE"}
ev=defaultdict(list)
for e in d["events"]: ev[(e["y"],e["ft"],e["w"])].append(e)
games={}  # (y,w) -> list of (ftA,scoreA,ftB,scoreB) and lineups
out=defaultdict(lambda:{"gross":0.0,"net":0.0,"flips":0,"ap":0.0})
flipped=[]
for y in range(2021,2027):
  last=max(json.load(open(f"{REPO}/boxscores/2026/index.json"))) if y==2026 else 14
  for w in range(1,last+1):
    try: f=json.load(open(f"{REPO}/boxscores/{y}/week-{w}.json"))
    except FileNotFoundError: continue
    scores={};gain={}
    for g in f["games"]:
      scores[g["home"]]=g["homeScore"];scores[g["away"]]=g["awayScore"]
    for g in f["games"]:
      for ft,L in g["lineups"].items():
        E=sorted(ev.get((y,ft,w),[]),key=lambda e:-e["ppg"])
        if not E: gain[ft]=0;continue
        starters=[[p["pos"],p["slot"],p["pts"]] for p in L if p["starter"]]
        used=set();tot=0
        for e in E:
          elig=[i for i,(pos,slot,pts) in enumerate(starters) if i not in used and (pos==e["pos"] or (slot=="FLEX" and e["pos"] in FLEX) or (e["pos"] in FLEX and pos==e["pos"]))]
          if e["pos"]=="QB": elig=[i for i in elig if starters[i][0]=="QB"]
          if not elig: continue
          i=min(elig,key=lambda i:starters[i][2]); used.add(i)
          g_=max(0,e["ppg"]-starters[i][2]); tot+=g_; e["net"]=g_
          o=out[(y,ft)]; o["gross"]+=e["ppg"]; o["net"]+=g_
        gain[ft]=tot
    # flips and all-play
    allsc=list(scores.items())
    for g in f["games"]:
      for ft,opp in [(g["home"],g["away"]),(g["away"],g["home"])]:
        if gain.get(ft,0)<=0: continue
        new=scores[ft]+gain[ft]
        if scores[ft]<scores[opp]<new:
          out[(y,ft)]["flips"]+=1;flipped.append(dict(y=y,w=w,ft=ft,opp=opp,score=scores[ft],oppScore=scores[opp],healthy=new,who=[e["player"] for e in ev[(y,ft,w)]]))
        n=len(allsc)-1
        before=sum(1 for t,s in allsc if t!=ft and s<scores[ft]);after=sum(1 for t,s in allsc if t!=ft and s<new)
        out[(y,ft)]["ap"]+=(after-before)/n
rows=[]
for r in d["rows"]:
  o=out.get((r["y"],r["ft"]),{"gross":0,"net":0,"flips":0,"ap":0})
  rows.append({**r,"gross":round(o["gross"],1),"net":round(o["net"],1),"flips":o["flips"],"apw":round(o["ap"],2)})
json.dump({"rows":rows,"flipped":flipped,"events":d["events"]},open(SP+"/impact.json","w"))
