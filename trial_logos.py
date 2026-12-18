"""THROWAWAY READ-ONLY TRIAL (never merge). Checks whether ESPN has a logo for every team and whether the images load.
Writes nothing. Honest User-Agent; a short pause between requests."""
import re, json, time, random, collections
import requests

UA = "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"
S = requests.Session(); S.headers["User-Agent"] = UA
random.seed(18)
N = collections.Counter()

def get(url, **kw):
    N[url.split("/")[2]] += 1
    time.sleep(0.4)
    try:
        return S.get(url, timeout=30, **kw)
    except Exception as e:
        print("  !!", url, type(e).__name__, e); return None

def head_img(url):
    r = get(url, stream=True)
    if r is None: return "ERR"
    ct = r.headers.get("content-type", ""); ln = r.headers.get("content-length", "?")
    r.close()
    return f"{r.status_code} {ct} {ln}B"

# --- Mega Board registry (team code per league) read from search.js ---
src = open("command-center/search.js", encoding="utf-8").read()
reg = {}
for lg in ["NFL", "NBA", "WNBA", "NHL", "MLB"]:
    m = re.search(lg + r": \[(.*?)\n    \]", src, re.S)
    rows = re.findall(r'"([^"|]+)\|([^"|]+)\|([^"|]*)\|', m.group(1))
    reg[lg] = {f"{a} {b}": c for a, b, c in rows}
print("registry sizes", {k: len(v) for k, v in reg.items()})

ESPN = {"NFL": "football/nfl", "NBA": "basketball/nba", "WNBA": "basketball/wnba", "NHL": "hockey/nhl", "MLB": "baseball/mlb"}
samples = []
for lg, path in ESPN.items():
    print("\n=====", lg)
    r = get(f"https://site.api.espn.com/apis/site/v2/sports/{path}/teams?limit=100")
    if r is None or r.status_code != 200:
        print("  status", getattr(r, "status_code", None)); continue
    teams = [t["team"] for t in r.json()["sports"][0]["leagues"][0]["teams"]]
    withlogo = [t for t in teams if t.get("logos")]
    print("  ESPN teams:", len(teams), "| with a logo:", len(withlogo))
    t0 = teams[0]
    print("  sample:", t0.get("displayName"), t0.get("abbreviation"), [(l.get("rel"), l.get("href")) for l in t0.get("logos", [])][:3])
    rels = collections.Counter(tuple(sorted(set(l.get("rel", [""])[0] if isinstance(l.get("rel"), list) else str(l.get("rel")) for l in t.get("logos", [])))) for t in teams)
    print("  logo kinds offered per team:", dict(rels))
    # compare with registry: name and code
    names = {t["displayName"]: t for t in teams}
    miss_name = [n for n in reg[lg] if n not in names]
    code_diff = [(n, reg[lg][n], names[n].get("abbreviation")) for n in reg[lg] if n in names and reg[lg][n].lower() != str(names[n].get("abbreviation", "")).lower()]
    extra = [n for n in names if n not in reg[lg]]
    print("  registry names not found at ESPN:", miss_name)
    print("  ESPN teams not in registry:", extra)
    print("  code differs (registry vs ESPN):", code_diff)
    for t in random.sample(withlogo, min(3, len(withlogo))):
        samples.append((lg, t["displayName"], t["logos"][0]["href"]))
    # dark variant availability
    dark = [t["displayName"] for t in teams if any("dark" in str(l.get("rel")) for l in t.get("logos", []))]
    print("  teams offering a dark-background logo:", len(dark))

print("\n===== do the pro logo images load?")
for lg, name, url in samples:
    print(f"  {lg} {name}: {url.split('espncdn.com')[-1]} -> {head_img(url)}")

# --- NCAA: team ids already in the tracker's saved feed ---
print("\n===== NCAA")
r = get("https://raw.githubusercontent.com/NikkiVeracruz/ncaa-stats-link-dashboard/ncaa-data/feed.json")
if r is not None and r.status_code == 200:
    f = r.json()
    ids = collections.defaultdict(set)
    recs = list(f.get("current", []))
    arch = f.get("archive", [])
    if isinstance(arch, list): recs += arch
    elif isinstance(arch, dict): recs += [x for v in arch.values() if isinstance(v, list) for x in v]
    nohave = 0
    for g in recs:
        ti = g.get("team_ids") or {}
        for side in ("home", "away"):
            if ti.get(side): ids[(g.get("sports") or ["?"])[0]].add(ti[side])
            else: nohave += 1
    print("  records:", len(recs), "| sides without a team id:", nohave)
    print("  distinct team ids by section:", {k: len(v) for k, v in ids.items()})
    pool = sorted({i for v in ids.values() for i in v})
    for tid in random.sample(pool, min(14, len(pool))):
        print(f"  ncaa id {tid}: {head_img(f'https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png')}")
    # how many ids is that overall? check ALL once with a light pass (HEAD-like via stream) for 40 more
    bad = []
    for tid in random.sample(pool, min(40, len(pool))):
        res = head_img(f"https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png")
        if not res.startswith("200 image"): bad.append((tid, res))
    print("  extra 40 ids checked; not an image:", bad)
else:
    print("  feed status", getattr(r, "status_code", None))
print("\nrequest counts", dict(N))
