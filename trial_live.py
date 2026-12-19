"""Throwaway READ-ONLY check (never merged): are the live Mega Board files the same as the merged files?"""
import hashlib, urllib.request
UA = "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"
BASE = "https://nikkiveracruz.github.io/nfl-gamebook-dashboard/command-center/"
for name, markers in [("index.html", ["College football playoff games carry a tag"]), ("ncaa-board.js", ["playoff-tag", "isExceptional", "playoffLabel"])]:
    local = open("command-center/" + name, "rb").read()
    try:
        req = urllib.request.Request(BASE + name + "?check=1", headers={"User-Agent": UA})
        live = urllib.request.urlopen(req, timeout=30).read()
    except Exception as exc:
        print(name, "LIVE READ FAILED", repr(exc)[:120]); continue
    same = hashlib.sha256(live).hexdigest() == hashlib.sha256(local).hexdigest()
    print(name, "merged bytes", len(local), "live bytes", len(live), "identical" if same else "DIFFERENT",
          {m: (m.encode() in live) for m in markers})
