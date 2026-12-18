#!/usr/bin/env python3
"""Builds command-center/team-logos-data.js: the list of team logos the Mega Board shows.

Where the logos come from: ESPN's public team lists, one per pro league. The board never
copies the pictures; it only remembers where ESPN keeps them. Each team gets two addresses,
one made for dark backgrounds (the Mega Board is dark) and a normal one used as a back-up.

A team with no usable logo is left out and reported, and the build carries on with the next
team. The board then simply shows that team without a logo.

Run it where ESPN can be reached (for example a GitHub Actions run), then commit the result:
    python tools/build_team_logos.py --out command-center/team-logos-data.js
College teams need no list: the tracker saves ESPN's team number with every game and the usual address is
built from it. The one exception is a school whose usual picture does not exist but whose ESPN team page
offers a different one. With --college-feed (the tracker's saved list) this script finds those schools and
records the different address, so as many colleges as possible show a logo. A school with no picture
anywhere on ESPN is reported and simply shown without a logo.
"""
import argparse
import datetime
import json
import re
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
COLLEGE_PATHS = {
    "MBB": "basketball/mens-college-basketball",
    "WBB": "basketball/womens-college-basketball",
    "FBS": "football/college-football",
    "FCS": "football/college-football",
    "MIH": "hockey/mens-college-hockey",
    "WIH": "hockey/womens-college-hockey",
}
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


def college_teams(feed):
    """{ESPN team number: set of section codes} from the tracker's saved list. Odd records are skipped."""
    teams = {}
    records = list(feed.get("current") or []) if isinstance(feed, dict) else []
    archive = feed.get("archive") if isinstance(feed, dict) else None
    if isinstance(archive, list):
        records += archive
    elif isinstance(archive, dict):
        records += [x for v in archive.values() if isinstance(v, list) for x in v]
    for record in records:
        try:
            ids = record.get("team_ids") or {}
            sports = [s for s in (record.get("sports") or []) if s in COLLEGE_PATHS]
            if not sports:
                continue
            for side in ("home", "away"):
                number = str(ids.get(side) or "")
                if re.fullmatch(r"\d{1,7}", number):
                    teams.setdefault(number, set()).update(sports)
        except Exception:
            continue
    return teams


def alternate_from_team_record(record):
    """[normal, dark] picture paths from an ESPN team page, or None. Only ESPN's own /guid/ pictures count."""
    team = (record or {}).get("team") if isinstance(record, dict) else None
    normal = dark = None
    for logo in (team or {}).get("logos") or []:
        tail = _tail(logo.get("href")) if isinstance(logo, dict) else None
        if not tail or not re.fullmatch(r"/guid/[0-9a-f-]{36}/logos/[A-Za-z0-9._-]+\.png", tail):
            continue
        rels = _rels(logo)
        if "default" in rels and normal is None:
            normal = tail
        if "dark" in rels and dark is None:
            dark = tail
    if not normal and not dark:
        return None
    return [normal or dark, dark or normal]


def picture_exists(session, url):
    try:
        response = session.get(url, timeout=30, stream=True)
        response.close()
        return response.status_code == 200 and response.headers.get("content-type", "").startswith("image/")
    except Exception:
        return False


def build_college_extra(session, feed, pause=0.2):
    """For each college team number whose usual picture is missing, the different ESPN picture if there is one."""
    extra, none_found, checked = {}, [], 0
    for number, sections in sorted(college_teams(feed).items(), key=lambda kv: int(kv[0])):
        checked += 1
        time.sleep(pause)
        if picture_exists(session, "%s/i/teamlogos/ncaa/500/%s.png" % (HOST, number)):
            continue
        found = None
        for section in sorted(sections):
            try:
                time.sleep(pause)
                response = session.get("https://site.api.espn.com/apis/site/v2/sports/%s/teams/%s" % (COLLEGE_PATHS[section], number), timeout=30)
                if response.status_code != 200:
                    continue
                pair = alternate_from_team_record(response.json())
                if pair and picture_exists(session, HOST + pair[0]):
                    if pair[1] != pair[0] and not picture_exists(session, HOST + pair[1]):
                        pair = [pair[0], pair[0]]
                    found = pair
                    break
            except Exception:
                continue  # this school is skipped; the next one is still checked
        if found:
            extra[number] = found
        else:
            none_found.append(number)
    return extra, none_found, checked


def render_js(data, day):
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    return (
        "/* Mega Board team logos: where ESPN keeps each pro team's logo. Made by tools/build_team_logos.py\n"
        "   from ESPN's public team lists on " + day + ". Do not edit by hand; rebuild it instead.\n"
        "   pro: league -> rows of [full name, nickname, ESPN code, normal logo, logo for dark backgrounds].\n"
        "   collegeExtra: ESPN college team number -> [normal logo, dark logo] for schools whose usual picture is missing.\n"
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
    parser.add_argument("--college-feed", help="address of the tracker's saved list (feed.json), to find colleges with a different picture")
    args = parser.parse_args(argv)
    session = requests.Session()
    session.headers["User-Agent"] = USER_AGENT
    pro, report = {}, []
    for league, path in LEAGUES.items():
        try:
            teams = fetch_league(session, path)
        except Exception as error:  # a league ESPN will not answer for is reported; the others still build
            report.append("%s: could not read ESPN's list (%s: %s)" % (league, type(error).__name__, error))
            continue
        rows, skipped = build_league(teams)
        pro[league] = rows
        report.append("%s: %d teams with a logo, %d left out" % (league, len(rows), len(skipped)))
        report.extend("  left out: %s (%s)" % item for item in skipped)
        time.sleep(0.5)
    college_extra = {}
    if args.college_feed:
        try:
            feed = session.get(args.college_feed, timeout=60).json()
            college_extra, none_found, checked = build_college_extra(session, feed)
            report.append("College: %d teams checked; %d use a different ESPN picture; %d have no picture on ESPN" % (checked, len(college_extra), len(none_found)))
        except Exception as error:  # the pro list is still written
            report.append("College: could not check (%s: %s)" % (type(error).__name__, error))
    with open(args.out, "w", encoding="utf-8") as handle:
        handle.write(render_js({"pro": pro, "collegeExtra": college_extra}, args.date))
    print("\n".join(report))
    return 0 if pro else 1


if __name__ == "__main__":
    sys.exit(main())
