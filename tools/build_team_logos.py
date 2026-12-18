#!/usr/bin/env python3
"""Builds command-center/team-logos-data.js: the list of team logos the Mega Board shows.

Where the logos come from: ESPN's public team lists, one per pro league. The board never
copies the pictures; it only remembers where ESPN keeps them. Each team gets two addresses,
one made for dark backgrounds (the Mega Board is dark) and a normal one used as a back-up.

A team with no usable logo is left out and reported, and the build carries on with the next
team. The board then simply shows that team without a logo.

Run it where ESPN can be reached (for example a GitHub Actions run), then commit the result:
    python tools/build_team_logos.py --out command-center/team-logos-data.js
The college sections do not need this list; they use ESPN's team number that the tracker saves.
"""
import argparse
import datetime
import json
import sys
import time
from urllib.parse import urlparse

import requests

LEAGUES = {
    "NFL": "football/nfl",
    "NBA": "basketball/nba",
    "WNBA": "basketball/wnba",
    "NHL": "hockey/nhl",
    "MLB": "baseball/mlb",
}
HOST = "https://a.espncdn.com"
USER_AGENT = "MegaBoardLogoList/1.0 (+https://github.com/NikkiVeracruz)"


def _rels(logo):
    rel = logo.get("rel")
    if isinstance(rel, str):
        return {rel}
    return {str(r) for r in (rel or [])}


def _tail(href):
    """The part after https://a.espncdn.com, or None if the address is not an ESPN image address."""
    if not isinstance(href, str):
        return None
    parsed = urlparse(href)
    if parsed.scheme != "https" or parsed.netloc != "a.espncdn.com" or not parsed.path.endswith(".png"):
        return None
    if parsed.query or parsed.fragment:
        return None
    return parsed.path


def team_entry(team):
    """One list row [full name, nickname, ESPN code, normal logo, dark logo], or (None, why)."""
    if not isinstance(team, dict):
        return None, "not a team record"
    name = str(team.get("displayName") or "").strip()
    if not name:
        return None, "no name"
    nickname = str(team.get("name") or "").strip() or name
    code = str(team.get("abbreviation") or "").strip()
    normal = dark = None
    for logo in team.get("logos") or []:
        if not isinstance(logo, dict):
            continue
        rels = _rels(logo)
        tail = _tail(logo.get("href"))
        if tail is None:
            continue
        if "dark" in rels and dark is None:
            dark = tail
        if "default" in rels and normal is None:
            normal = tail
    if normal is None and dark is None:
        return None, "no logo address on ESPN's list"
    return [name, nickname, code, normal or dark, dark or normal], None


def build_league(teams):
    rows, skipped = [], []
    for team in teams:
        try:
            row, why = team_entry(team)
        except Exception as error:  # one odd record never stops the rest
            row, why = None, "unreadable record (%s)" % type(error).__name__
        if row:
            rows.append(row)
        else:
            skipped.append((str((team or {}).get("displayName") if isinstance(team, dict) else team), why))
    rows.sort(key=lambda r: r[0].lower())
    return rows, skipped


def render_js(data, day):
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return (
        "/* Mega Board team logos: where ESPN keeps each pro team's logo. Made by tools/build_team_logos.py\n"
        "   from ESPN's public team lists on " + day + ". Do not edit by hand; rebuild it instead.\n"
        "   Each row: [full name, nickname, ESPN code, normal logo, logo for dark backgrounds].\n"
        "   Addresses start after " + HOST + ". The pictures are not copied; the browser loads them from ESPN. */\n"
        "(function (root) {\n"
        "  \"use strict\";\n"
        "  var data = " + body + ";\n"
        "  if (typeof module === \"object\" && module.exports) module.exports = data;\n"
        "  if (root) root.MegaLogoData = data;\n"
        "})(typeof globalThis !== \"undefined\" ? globalThis : this);\n"
    )


def fetch_league(session, path):
    url = "https://site.api.espn.com/apis/site/v2/sports/%s/teams?limit=100" % path
    response = session.get(url, timeout=30)
    response.raise_for_status()
    leagues = response.json()["sports"][0]["leagues"][0]["teams"]
    return [item.get("team") for item in leagues]


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True)
    parser.add_argument("--date", default=datetime.date.today().isoformat())
    args = parser.parse_args(argv)
    session = requests.Session()
    session.headers["User-Agent"] = USER_AGENT
    data, report = {}, []
    for league, path in LEAGUES.items():
        try:
            teams = fetch_league(session, path)
        except Exception as error:  # a league ESPN will not answer for is reported; the others still build
            report.append("%s: could not read ESPN's list (%s: %s)" % (league, type(error).__name__, error))
            continue
        rows, skipped = build_league(teams)
        data[league] = rows
        report.append("%s: %d teams with a logo, %d left out" % (league, len(rows), len(skipped)))
        report.extend("  left out: %s (%s)" % item for item in skipped)
        time.sleep(0.5)
    with open(args.out, "w", encoding="utf-8") as handle:
        handle.write(render_js(data, args.date))
    print("\n".join(report))
    return 0 if data else 1


if __name__ == "__main__":
    sys.exit(main())
