"""THROWAWAY (never merge). For every college team number in the tracker's list: does ESPN's usual logo exist?
For the ones without, does ESPN's team page offer a different logo address? Writes only to the log."""
import collections, json, time
import requests
S = requests.Session(); S.headers["User-Agent"] = "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"
def code(url, **kw):
    time.sleep(0.15)
    try:
        r = S.get(url, timeout=30, stream=True, **kw); r.close(); return r.status_code
    except Exception as e:
        return type(e).__name__
f = S.get("https://raw.githubusercontent.com/NikkiVeracruz/ncaa-stats-link-dashboard/ncaa-data/feed.json", timeout=30).json()
recs = list(f["current"]); a = f.get("archive", [])
recs += a if isinstance(a, list) else [x for v in a.values() if isinstance(v, list) for x in v]
sec = collections.defaultdict(set); name = {}
for g in recs:
    for side in ("home", "away"):
        t = (g.get("team_ids") or {}).get(side)
        if t:
            sec[str(t)].add((g.get("sports") or ["?"])[0]); name[str(t)] = g.get(side + "_team")
print("distinct college team numbers:", len(sec))
missing = []
for tid in sorted(sec, key=int):
    if code(f"https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png") != 200: missing.append(tid)
print("usual logo missing:", len(missing), "of", len(sec))
PATH = {"MBB": "basketball/mens-college-basketball", "WBB": "basketball/womens-college-basketball", "FBS": "football/college-football",
        "FCS": "football/college-football", "MIH": "hockey/mens-college-hockey", "WIH": "hockey/womens-college-hockey"}
found = 0
for tid in missing:
    res = "none"
    for s in sorted(sec[tid]):
        time.sleep(0.15)
        try:
            r = S.get(f"https://site.api.espn.com/apis/site/v2/sports/{PATH[s]}/teams/{tid}", timeout=30)
            if r.status_code != 200: res = f"team page {r.status_code}"; continue
            logos = r.json().get("team", {}).get("logos") or []
            hrefs = [(l.get("rel"), l.get("href")) for l in logos]
            ok = [h for h in hrefs if h[1] and code(h[1]) == 200]
            res = ("alternate works: " + json.dumps(ok[:2])) if ok else f"logos listed {len(hrefs)}, none load"
            if ok: found += 1; break
        except Exception as e:
            res = type(e).__name__
    print(f"  {tid} {name.get(tid)} [{','.join(sorted(sec[tid]))}] -> {res}")
print("missing teams that have an alternate logo:", found, "of", len(missing))
