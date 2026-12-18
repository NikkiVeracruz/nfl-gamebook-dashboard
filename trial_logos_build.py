"""THROWAWAY (never merge). Builds the logo list, including colleges that need a different ESPN picture. Output goes only to the log."""
import subprocess, sys
subprocess.run([sys.executable, "tools/build_team_logos.py", "--out", "/tmp/team-logos-data.js", "--date", "2026-12-18",
                "--college-feed", "https://raw.githubusercontent.com/NikkiVeracruz/ncaa-stats-link-dashboard/ncaa-data/feed.json"], check=True)
print("===BEGIN-DATA===")
print(open("/tmp/team-logos-data.js", encoding="utf-8").read())
print("===END-DATA===")
