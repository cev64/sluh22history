import csv, json, re, sys, os
from collections import defaultdict
RAW=sys.argv[1]; REPO=os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")); OUT=sys.argv[2]
SUF=re.compile(r"\b(jr|sr|ii|iii|iv|v)\b")
def norm(n): n=n.lower().replace("'","").replace(".",""); n=SUF.sub("",n); return re.sub(r"[^a-z]","",n)
ALIAS={"WSH":"WAS","LAR":"LA","JAC":"JAX"}
POS={"QB","RB","WR","TE"}
leagued=json.loads(re.search(r"const LEAGUE_DATA = (\{.*?\});\n",open(REPO+"/league-data.js").read(),re.S).group(1))
owners=leagued["owners"]
season_teams={s["year"]:s["teams"] for s in leagued["seasons"]}
h=open(REPO+"/2026.html").read()
t26={m.group(1):{"name":m.group(2),"ownerId":m.group(3),"owner":m.group(4)} for m in re.finditer(r'^\s+(\w+):\s*\{ name: "([^"]+)"[^\n]*ownerId: "(\w+)", owner: "([^"]+)"',h,re.M)}
season_teams[2026]=t26
res=[]; events=[]
for y in [2021,2022,2023,2024,2025,2026]:
  last=max(json.load(open(f"{REPO}/boxscores/2026/index.json"))) if y==2026 else 14
  played=defaultdict(dict)      # norm -> week -> (ppr, team)
  teamweeks=defaultdict(set)
  posof={}
  for r in csv.DictReader(open(f"{RAW}/w_{y}.csv")):
    if r["season_type"]!="REG": continue
    w=int(r["week"]); teamweeks[r["team"]].add(w)
    if r["position"] in POS:
      k=norm(r["player_display_name"]); played[k][w]=(float(r["fantasy_points_ppr"] or 0), r["team"]); posof[k]=r["position"]
  nstat={}
  for r in csv.DictReader(open(f"{RAW}/rw_{y}.csv")):
    if r["game_type"]!="REG" or r["position"] not in POS: continue
    nstat[(norm(r["full_name"]),int(r["week"]))]=(r["status"],r["status_description_abbr"])
  INJ_RES={"R01","R48","R04","R05","R59","R27","A01"}
  def hurt(k,w):
    st=nstat.get((k,w))
    if not st: return False
    a,b=st
    if a=="RES": return b in INJ_RES
    if a=="INA": return b!="I02"
    return False
  # league rosters
  roster=defaultdict(dict)  # week -> norm -> (fteam, slot, starter, pts, nfl, name)
  for w in range(1,last+1):
    f=f"{REPO}/boxscores/{y}/week-{w}.json"
    if not os.path.exists(f): continue
    for g in json.load(open(f))["games"]:
      for ft,L in g["lineups"].items():
        for p in L:
          if p["pos"] not in POS: continue
          roster[w][norm(p["name"])]=(ft,p["slot"],p["starter"],p["pts"],ALIAS.get(p["nfl"],p["nfl"]),p["name"],p["pos"])
  def nfl_team(k,w,fallback):
    if w in played[k]: return played[k][w][1]
    ws=sorted(played[k]); prev=[x for x in ws if x<w]; nxt=[x for x in ws if x>w]
    if prev: return played[k][prev[-1]][1]
    if nxt: return played[k][nxt[0]][1]
    return fallback
  def missed(k,w,fallback,pts=0):
    t=nfl_team(k,w,fallback)
    return (w in teamweeks.get(t,set())) and (w not in played[k]) and not pts and hurt(k,w)
  ppg=lambda k:(sum(v[0] for v in played[k].values())/len(played[k])) if played[k] else 0
  # per fantasy team: players who started at least once for them
  started=defaultdict(lambda: defaultdict(list)) # ft -> k -> weeks started
  for w,R in roster.items():
    for k,(ft,slot,st,pts,nfl,name,pos) in R.items():
      if st: started[ft][k].append(w)
  lost=defaultdict(lambda:{"games":0,"pts":0.0,"players":set()})
  for ft in started:
    for k,sw in started[ft].items():
      if len(sw)<2: continue   # must have been a real part of the lineup
      first=min(sw); name=None
      dropped_at=None
      for w in range(first, last+1):
        R=roster.get(w,{})
        if k in R and R[k][0]==ft:
          ft_,slot,st,pts,nfl,name,pos=R[k]
          if missed(k,w,nfl,pts):
            lost[ft]["games"]+=1; lost[ft]["pts"]+=ppg(k); lost[ft]["players"].add(name)
            events.append(dict(y=y,ft=ft,w=w,player=name,pos=pos,ppg=ppg(k),how="IR" if slot=="IR" else "roster"))
          dropped_at=None
        else:
          # not on this team's roster: was he dropped while hurt?
          prev=roster.get(w-1,{})
          if dropped_at is None and k in prev and prev[k][0]==ft:
            nfl=prev[k][4]
            if missed(k,w-1,nfl,prev[k][3]) or missed(k,w,nfl): dropped_at=w
            else: break   # healthy drop / trade
          if dropped_at is None: break
          onother=any(k in roster.get(x,{}) for x in [w])
          if onother or w in played[k]: break
          if missed(k,w,prev.get(k,(0,0,0,0,"",""))[4] if k in prev else ""):
            lost[ft]["games"]+=1; lost[ft]["pts"]+=ppg(k); lost[ft]["players"].add(name or k)
            events.append(dict(y=y,ft=ft,w=w,player=name or k,pos=posof.get(k,""),ppg=ppg(k),how="dropped"))
  for ft,t in season_teams[y].items():
    L=lost.get(ft,{"games":0,"pts":0.0,"players":set()})
    res.append(dict(y=y,ft=ft,name=t["name"],owner=t["owner"],ownerId=t["ownerId"],weeks=last,games=L["games"],pts=round(L["pts"],1),players=sorted(L["players"])))
json.dump({"rows":res,"events":events},open(OUT,"w"))
