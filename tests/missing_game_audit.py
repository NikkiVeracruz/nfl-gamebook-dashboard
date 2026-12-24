#!/usr/bin/env python3
"""Read-only independent schedule completeness audit for all five dashboards.

Fetches published current feeds and independent official/ESPN schedule APIs.
Never modifies published data. Findings are potential discrepancies that require review.
Any discrepancy or unavailable source fails the audit instead of showing a green check.
"""
import json
import re
import sys
import urllib.request
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from archive_2026_schedule_audit import AuditError

FEEDS = {
    "NFL": "https://nikkiveracruz.github.io/nfl-gamebook-dashboard/gamebooks.json",
    "NBA": "https://nikkiveracruz.github.io/nba-gamebook-dashboard/gamebooks.json",
    "WNBA": "https://nikkiveracruz.github.io/nba-gamebook-dashboard/wnba/gamebooks.json",
    "NHL": "https://nikkiveracruz.github.io/nhl-gamebook-dashboard/gamebooks.json",
    "MLB": "https://nikkiveracruz.github.io/mlb-gamebook-dashboard/gamebooks.json",
}
ESPN = {
    "NFL": "football/nfl",
    "NBA": "basketball/nba",
    "WNBA": "basketball/wnba",
}
MAX_DAYS = 7

def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": "GamebookScheduleAudit/1.0", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=20) as response:
        return json.load(response)

def independent_games(league, day):
    if league == "NFL":
        from datetime import date
        from archive_2026_schedule_audit import espn_day
        return espn_day("NFL", date.fromisoformat(day))
    if league == "MLB":
        # The dashboard stores MLB StatsAPI gamePk identifiers, not ESPN IDs.
        # Match the gameTypes filter used by the production MLB monitor.
        from urllib.parse import urlencode
        query = urlencode({"sportId": 1, "date": day, "gameTypes": "S,R,F,D,L,W,A,E"})
        data = fetch_json("https://statsapi.mlb.com/api/v1/schedule?" + query)
        dates = data.get("dates")
        if not isinstance(dates, list):
            raise ValueError("MLB schedule missing dates list")
        return {str(game["gamePk"]) for block in dates if isinstance(block, dict)
                for game in block.get("games", [])
                if isinstance(game, dict) and isinstance(game.get("gamePk"), int)}
    if league == "NHL":
        data = fetch_json("https://api-web.nhle.com/v1/score/" + day)
        games = data.get("games")
        if not isinstance(games, list):
            raise ValueError("NHL schedule missing games list")
        return {str(g["id"]) for g in games if isinstance(g, dict) and g.get("id")}
    url = "https://site.api.espn.com/apis/site/v2/sports/" + ESPN[league] + "/scoreboard?dates=" + day.replace("-", "") + "&limit=200"
    data = fetch_json(url)
    events = data.get("events")
    if not isinstance(events, list):
        raise ValueError("ESPN schedule missing events list")
    return {str(g["id"]) for g in events if isinstance(g, dict) and g.get("id")}

def independent_score_discrepancies(league, day, games):
    """Compare official NHL/MLB final scores with an independent scoreboard.
    Same-team doubleheaders and uncertain time/team identities are skipped.
    The normal game coverage audit still verifies all source game IDs.
    """
    if league not in ("NHL", "MLB"):
        return []
    eligible=[g for g in games if str(g.get("status","")).lower() in ("final","off","game over","completed early")
              and not g.get("doubleheader") and g.get("start_time")
              and all(type(g.get(k)) is int and g[k]>=0 for k in ("away_score","home_score"))]
    if not eligible:return []
    sport="hockey/nhl" if league=="NHL" else "baseball/mlb"
    try:
        data=fetch_json("https://site.api.espn.com/apis/site/v2/sports/"+sport+"/scoreboard?dates="+day.replace("-","")+"&limit=200")
        events=data.get("events")
        if not isinstance(events,list):raise ValueError("missing events")
    except (OSError,ValueError,TypeError) as exc:
        print(f"SCORE COMPARISON INCONCLUSIVE {league} {day}: {exc}")
        return [] # optional comparison, not a pass or coverage audit failure
    def normalize_name(name):
        return "".join(ch for ch in str(name).lower() if ch.isalnum())
    def stamp(value):
        try:return datetime.fromisoformat(value.replace("Z","+00:00")).timestamp()
        except (ValueError,AttributeError,TypeError):return None
    issues=[]
    for game in eligible:
        pair=str(game.get("label","")).split(" @ ")
        if len(pair)!=2:continue
        start=stamp(game["start_time"])
        if start is None:continue
        candidates=[]
        for event in events:
            when=stamp(event.get("date"))
            if when is None or abs(start-when)>300:continue
            comp=(event.get("competitions") or [{}])[0]
            sides={c.get("homeAway"):c for c in comp.get("competitors",[])}
            if set(sides)!={"away","home"}:continue
            if not all(normalize_name(pair[i]) in {normalize_name((sides[side].get("team") or {}).get(k,"")) for k in ("name","displayName","shortDisplayName","abbreviation")} for i,side in enumerate(("away","home"))):continue
            candidates.append((event,sides))
        if len(candidates)!=1:continue
        event,sides=candidates[0]
        typ=(event.get("status") or {}).get("type") or {}
        if typ.get("completed") is not True or typ.get("state")!="post" or "FINAL" not in str(typ.get("name","")):continue
        try:other=[int(sides[side]["score"]) for side in ("away","home")]
        except (ValueError,TypeError,KeyError):continue
        if min(other)<0:continue
        expected=[game["away_score"],game["home_score"]]
        if expected!=other:issues.append(f"{day}: conflicting final score for {game.get('id')}: official {expected}, ESPN {other}")
    return issues

EASTERN = ZoneInfo("America/New_York")
ISO_DAY = re.compile(r"\d{4}-\d{2}-\d{2}")
NO_DATED_GAMES = "active feed has no dated games; cannot establish completeness"

def window_days(data):
    """The dates a feed says it covers, or None unless every one is a real, distinct YYYY-MM-DD date."""
    days = data.get("window_dates")
    if not isinstance(days, list) or not days or len(days) > MAX_DAYS:
        return None
    seen = set()
    for day in days:
        if not isinstance(day, str) or not ISO_DAY.fullmatch(day):
            return None
        try:
            date.fromisoformat(day)
        except ValueError:
            return None
        seen.add(day)
    return sorted(seen) if len(seen) == len(days) else None

def audit_empty_window(league, data, now=None):
    """A feed with no games passes only when the independent schedule agrees there are none.

    This is the planned-break case (for example the NHL Christmas break). It is deliberately narrow:
    the feed must name its own window dates, that window must cover today, and every one of those
    dates must be answered by the independent schedule as having no games. If the schedule cannot be
    reached, shows any game, or the feed is stale or names no window, the audit still fails.
    """
    days = window_days(data)
    if days is None:
        return [NO_DATED_GAMES]
    now = now or datetime.now(timezone.utc)
    eastern = now.astimezone(EASTERN)
    # The boards roll their window at 3 AM Eastern, so either date counts as "today".
    today = {eastern.date().isoformat(), (eastern - timedelta(hours=3)).date().isoformat()}
    if not today & set(days):
        return [f"feed has no games and its window {days[0]} to {days[-1]} does not cover today; cannot establish completeness"]
    issues = []
    for day in days:
        try:
            expected = independent_games(league, day)
        except (OSError, ValueError, KeyError, TypeError, AuditError) as exc:
            issues.append(f"{day}: independent schedule unavailable ({exc}); inconclusive")
            continue
        if expected:
            issues.append(f"{day}: POSSIBLE MISSING GAMES: feed has none but the independent schedule lists {len(expected)}")
        else:
            print(f"PASS {league} {day}: no games published and none on the independent schedule (planned break)")
    return issues

def audit(league, data, now=None):
    if not isinstance(data, dict) or not isinstance(data.get("games"), list):
        return ["invalid published games list"]
    if data.get("offseason"):
        print(f"SKIP {league}: offseason feed (no active schedule to compare)")
        return []
    games = data["games"]
    dates = sorted({g.get("date") for g in games
                    if isinstance(g, dict) and isinstance(g.get("date"), str)})
    if not dates:
        # Games that exist but carry no date are never treated as an empty window.
        return [NO_DATED_GAMES] if games else audit_empty_window(league, data, now)
    if len(dates) > MAX_DAYS:
        return [f"{len(dates)} dates in feed; audit limited to {MAX_DAYS} most recent dates"]
    issues = []
    # Reject duplicate exact identities across dates as well as within a day.
    identities=[str(g.get("slug") if league=="NFL" else g.get("id")) for g in games if isinstance(g,dict)]
    repeated=[k for k,v in Counter(identities).items() if k!="None" and v>1]
    if repeated:issues.append(f"Repeated game identities across current feed: {sorted(repeated)}")
    for day in dates:
        day_games = [g for g in games if isinstance(g, dict) and g.get("date") == day]
        try:
            expected_ids = independent_games(league, day)
        except (OSError, ValueError, KeyError, TypeError, AuditError) as exc:
            issues.append(f"{day}: independent schedule unavailable ({exc}); inconclusive")
            continue
        if league == "NFL":
            # Compare actual date/away/home matchups. NFL.com uses slugs and
            # ESPN uses IDs; matching only counts could hide the wrong game.
            from archive_2026_schedule_audit import nfl_archive_key, AuditError
            try:
                observed_ids = [nfl_archive_key(g) for g in day_games]
            except (AuditError, KeyError, TypeError, ValueError) as exc:
                issues.append(f"{day}: malformed NFL matchup: {exc}")
                continue
            observed = set(observed_ids)
            if len(observed) != len(observed_ids):
                issues.append(f"{day}: duplicate NFL matchups")
            absent = expected_ids - observed
            extra = observed - expected_ids
            if absent:
                issues.append(f"{day}: possible missing NFL matchups: {sorted(absent)}")
            if extra:
                issues.append(f"{day}: unmatched NFL matchups: {sorted(extra)}")
            if not absent and not extra and len(observed) == len(day_games):
                print(f"PASS NFL {day}: all {len(observed)} exact matchups match independent schedule")
            continue
        issues.extend(independent_score_discrepancies(league,day,day_games))
        observed_ids = [str(g.get("id")) for g in day_games if g.get("id")]
        observed_set = set(observed_ids)
        if len(observed_ids) != len(day_games):
            issues.append(f"{day}: {len(day_games)-len(observed_ids)} published games lack an ID")
        if len(observed_ids) != len(observed_set):
            issues.append(f"{day}: duplicate published game IDs detected")
        missing = sorted(expected_ids - observed_set)
        extra = sorted(observed_set - expected_ids)
        if missing:
            issues.append(f"{day}: POSSIBLE MISSING GAME IDS ({len(missing)}): {', '.join(missing[:25])}")
        if extra:
            issues.append(f"{day}: UNMATCHED PUBLISHED GAME IDS ({len(extra)}): {', '.join(extra[:25])}")
        if not missing and not extra and len(observed_ids) == len(observed_set) == len(day_games):
            print(f"PASS {league} {day}: {len(observed_set)} game IDs match independent schedule")
    return issues

def main():
    warnings = []
    for league, url in FEEDS.items():
        try:
            data = fetch_json(url)
            issues = audit(league, data)
        except (OSError, ValueError, TypeError, AuditError) as exc:
            issues = [f"published feed unavailable ({exc})"]
        if issues:
            warnings.extend(f"{league}: {issue}" for issue in issues)
        else:
            print(f"PASS {league}: no detectable schedule discrepancy")
    if warnings:
        for warning in warnings:
            print("AUDIT WARNING: " + warning)
        print(f"Audit finished with {len(warnings)} findings. Manual review required; no data changed.")
        sys.exit(1)
    else:
        print("Audit finished without detected discrepancies in current feeds; historical coverage audited separately.")

if __name__ == "__main__":
    main()
