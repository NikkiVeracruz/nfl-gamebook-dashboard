# THROWAWAY READ-ONLY CHECK. Never merge. Reads our own public pages only.
import hashlib, sys, time, urllib.request
BASE = "https://nikkiveracruz.github.io/nfl-gamebook-dashboard/command-center/"
HEADERS = {"User-Agent": "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"}
bad = 0
for name in ["index.html", "report-status.js", "ncaa-board.js", "team-logos.js"]:
    last = None
    for attempt in range(3):
        req = urllib.request.Request(BASE + name + "?check=" + str(int(time.time())), headers=HEADERS)
        with urllib.request.urlopen(req, timeout=30) as r:
            live = r.read()
        local = open("command-center/" + name, "rb").read()
        last = (live == local)
        if last: break
        time.sleep(20)
    print(name, "live matches repository:", last, len(live), len(local))
    bad += 0 if last else 1
    time.sleep(2)
html = live_index = urllib.request.urlopen(urllib.request.Request(BASE + "index.html?c=" + str(int(time.time())), headers=HEADERS), timeout=30).read().decode()
for marker in ["MegaReports.reportClass(report,info.st)", "MegaReports.docClass(doc,report,info.st)", "MegaReports.gamePillClass(info.st)", ".report-state.waiting{color:#7cc4ff}", ".pill.game-live{background:#0d3a45;color:#4fd6e8}", "Colors and symbols:"]:
    ok = marker in html
    print("marker", ok, marker)
    bad += 0 if ok else 1
sys.exit(1 if bad else 0)
