"""THROWAWAY (never merge). Builds the logo list and checks college dark-background logos. Writes only to the log."""
import collections, random, subprocess, sys, time
import requests
subprocess.run([sys.executable, "tools/build_team_logos.py", "--out", "/tmp/team-logos-data.js", "--date", "2026-12-18"], check=True)
print("===BEGIN-DATA===")
print(open("/tmp/team-logos-data.js", encoding="utf-8").read())
print("===END-DATA===")
S = requests.Session(); S.headers["User-Agent"] = "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"
def status(url):
    time.sleep(0.25)
    try:
        r = S.get(url, timeout=30, stream=True); r.close()
        return r.status_code
    except Exception as e:
        return type(e).__name__
f = S.get("https://raw.githubusercontent.com/NikkiVeracruz/ncaa-stats-link-dashboard/ncaa-data/feed.json", timeout=30).json()
recs = list(f["current"]); a = f.get("archive", [])
recs += a if isinstance(a, list) else [x for v in a.values() if isinstance(v, list) for x in v]
ids = collections.defaultdict(set)
for g in recs:
    for side in ("home", "away"):
        t = (g.get("team_ids") or {}).get(side)
        if t: ids[(g.get("sports") or ["?"])[0]].add(str(t))
allids = sorted({i for v in ids.values() for i in v})
print("college ids:", len(allids), {k: len(v) for k, v in ids.items()})
random.seed(7)
sample = random.sample(allids, 100)
c = collections.Counter(); neither = []
for tid in sample:
    n = status(f"https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png")
    d = status(f"https://a.espncdn.com/i/teamlogos/ncaa/500-dark/{tid}.png")
    c[("normal ok" if n == 200 else f"normal {n}", "dark ok" if d == 200 else f"dark {d}")] += 1
    if n != 200 and d != 200: neither.append(tid)
print("college logo check on 100 ids:", dict(c))
print("neither exists:", neither)
