"""THROWAWAY (never merge). Reads the LIVE Mega Board files after the merge and checks them. Writes only to the log."""
import json, re, time
import requests
S = requests.Session(); S.headers["User-Agent"] = "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"
base = "https://nikkiveracruz.github.io/nfl-gamebook-dashboard/command-center/"
got = {}
for name in ["index.html", "team-logos.js", "team-logos-data.js", "ncaa-board.js"]:
    time.sleep(0.5)
    r = S.get(base + name + "?ts=%d" % time.time(), timeout=30)
    got[name] = r.text
    print(name, r.status_code, len(r.text), "bytes")
html = got["index.html"]
print("index loads logo data then helper:", html.index("team-logos-data.js") < html.index("team-logos.js") < html.index("ncaa-board.js"))
print("index draws logo rows:", html.count("teamLogoRow("), "uses; college hand-over:", "logos:typeof MegaLogos" in html)
data = json.loads(re.search(r"var data = (.*);\n  if", got["team-logos-data.js"]).group(1))
print("live pro teams:", {k: len(v) for k, v in data["pro"].items()}, "| college extras:", len(data["collegeExtra"]))
print("helper has safety net:", "logo-missing" in got["team-logos.js"] and "catch (error)" in got["team-logos.js"])
print("college board passes ids:", "awayId" in got["ncaa-board.js"] and "collegeRow" in got["ncaa-board.js"])
# sample of live logo pictures actually load from ESPN
import random; random.seed(3)
pics = [(lg, r[0], r[4]) for lg, rows in data["pro"].items() for r in rows]
bad = []
for lg, name, tail in random.sample(pics, 15):
    time.sleep(0.2); x = S.get("https://a.espncdn.com" + tail, timeout=30, stream=True); x.close()
    if x.status_code != 200: bad.append((lg, name, x.status_code))
print("15 random dark-background pro logos not loading:", bad)
