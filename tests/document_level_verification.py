#!/usr/bin/env python3
"""Read-only source archive verification: inspect official documents across the retained archive.

Writes ONLY document-verification/forward-only.json in the central Mega Board repository.
No game archive, feed, or published report link is ever rewritten by this audit.
A successful run means the inspection completed, NOT that every document passed.
"""
import argparse
import hashlib
import io
import json
import re
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

import requests
from pypdf import PdfReader

ROOT = "https://raw.githubusercontent.com/NikkiVeracruz/"
REPOS = {"NFL": ("nfl-gamebook-dashboard", ""),
         "NBA": ("nba-gamebook-dashboard", ""),
         "WNBA": ("nba-gamebook-dashboard", "wnba/"),
         "NHL": ("nhl-gamebook-dashboard", ""),
         "MLB": ("mlb-gamebook-dashboard", "")}
# Do not retain or re-inspect prior historical archives after forward-only migration.
FORWARD_START = {"NFL": "2026-11-19", "NBA": "2026-11-22",
                 "WNBA": "2026-11-22", "NHL": "2026-11-22",
                 "MLB": "2026-11-22"}
REPORT = Path("document-verification/forward-only.json")
LEGACY_REPORT = REPORT.with_name("2026.json")
HEADERS = {"User-Agent": "GamebookArchiveDocumentVerifier/1.0",
           "Accept": "application/pdf,text/html,application/json,*/*"}
MAX_BYTES = 12_000_000
CUTOFF_DAYS = 3
REFRESH_DAYS = 30
PDF_HOSTS = {"NFL": {"static.www.nfl.com", "www.nfl.com", "nfl.com"},
             "NBA": {"statsdmz.nba.com"}, "WNBA": {"statsdmz.nba.com"}}
GOOD = {"verified_match", "verified_report", "verified_official_stats"}


def now_utc():
    return datetime.now(timezone.utc)


def fetch_json(url):
    r = requests.get(url, timeout=(10, 35), headers=HEADERS)
    r.raise_for_status()
    payload = r.json()
    if not isinstance(payload, dict):
        raise ValueError(f"Expected JSON object at {url}")
    return payload


def gather(league):
    repo, prefix = REPOS[league]
    combined = {}
    for filename in ("archive.json", "gamebooks.json"):
        payload = fetch_json(ROOT + repo + "/main/" + prefix + filename)
        games = payload.get("games")
        if not isinstance(games, list):
            raise ValueError(f"{league}/{filename}: invalid games list")
        source_seen = set()
        for g in games:
            if not isinstance(g, dict) or not isinstance(g.get("date"), str):
                raise ValueError(f"{league}/{filename}: invalid game")
            key = str(g.get("slug") if league == "NFL" else g.get("id") or "")
            if not key or key == "None" or key in source_seen:
                raise ValueError(f"{league}/{filename}: missing or repeated game ID {key}")
            source_seen.add(key)
            if g["date"] < FORWARD_START[league]:
                continue
            old = combined.get(key)
            if old is None:
                combined[key] = g
            else:
                if old["date"] != g["date"]:
                    raise ValueError(f"{league}: conflicting dates for {key}")
                # Retain fields from both sources while honoring existing documents.
                combined[key] = {**old, **{k: v for k, v in g.items() if v}}
    return list(combined.values())


def archive_documents(league, games, today):
    linked, missing = [], []
    for g in games:
        gid = str(g.get("slug") if league == "NFL" else g["id"])
        if league == "NHL" and g.get("competition") == "international_hockey":
            continue  # Not a standard NHL club GS/ES document.
        d = date.fromisoformat(g["date"])
        status = str(g.get("status", "")).lower()
        is_final = "final" in status or status in {"off", "completed"}
        eligible = d <= today - timedelta(days=CUTOFF_DAYS) and (
            league == "NFL" or is_final or league == "NHL" and status == "final")
        if not eligible:
            continue
        keys = (("pdf_url", "PDF"),) if league in ("NFL", "NBA", "WNBA") else (
            (("gs_url", "GS"), ("es_url", "ES")) if league == "NHL" else
            (("box_url", "BOX"), ("plays_url", "PLAYS")))
        for attr, kind in keys:
            url = g.get(attr)
            identity = f"{league}:{gid}:{kind}"
            item = {"key": identity, "league": league, "id": gid, "kind": kind,
                    "date": g["date"], "label": g.get("label", "")}
            if kind=="PDF" and is_final:
                scores=[g.get("away_score"),g.get("home_score")]
                if all(type(v) is int and v>=0 for v in scores):
                    item["scoreboard_scores"]=scores
            if isinstance(url, str) and url.startswith("https://"):
                linked.append({**item, "url": url})
            else:
                missing.append({**item, "reason": "not_linked"})
    return linked, missing


def bounded_get(url):
    # Full PDF is needed to parse and identify a game, unlike first-byte checks.
    with requests.get(url, timeout=(10, 25), stream=True, headers=HEADERS,
                      allow_redirects=True) as response:
        if response.status_code == 404:
            return None, "not_found"
        if response.status_code in (401, 403, 429) or response.status_code >= 500:
            return None, "source_unavailable_http_" + str(response.status_code)
        response.raise_for_status()
        raw = bytearray()
        for chunk in response.iter_content(chunk_size=65536):
            if chunk:
                raw.extend(chunk)
            if len(raw) > MAX_BYTES:
                return None, "too_large_to_inspect"
        return bytes(raw), "downloaded"


def slugs_from_label(item):
    if item["league"] == "NFL":
        slug = item["id"]
        m = re.fullmatch(r"(.+)-at-(.+)-20\d{2}-(?:pre|reg|post)-\d+", slug)
        return (m.group(1).split("-")[-1], m.group(2).split("-")[-1]) if m else ()
    parts = item.get("label", "").split(" @ ")
    if len(parts) != 2:
        return ()
    return tuple(side.strip().split()[-1] for side in parts)


def pdf_date_match(text, iso):
    d = date.fromisoformat(iso)
    names = ("January", "February", "March", "April", "May", "June", "July",
             "August", "September", "October", "November", "December")
    yy = d.year % 100
    patterns = (rf"\b{d.month:02d}/{d.day:02d}/{d.year}\b",
                rf"\b{d.month}/{d.day}/{d.year}\b",
                rf"\b0?{d.month}[/\-]0?{d.day}[/\-]{yy:02d}\b",
                rf"\b{d.month:02d}-{d.day:02d}-{d.year}\b",
                rf"\b{names[d.month - 1]}\s+0?{d.day},?\s+{d.year}\b",
                rf"\b{names[d.month - 1][:3]}\w*\.?\s+0?{d.day},?\s+{d.year}\b",
                rf"\b{d.year}-{d.month:02d}-{d.day:02d}\b")
    return any(re.search(p, text, flags=re.I) for p in patterns)


def expected_scores(item):
    """Only explicit final scores already retained from the scoreboard."""
    scores = item.get("scoreboard_scores")
    if isinstance(scores, list) and len(scores) == 2 and all(type(v) is int and v >= 0 for v in scores):
        return scores
    return None


def score_rows(text, item):
    """Recognize the official game-summary/final-box table, not scoring plays.
    Require exact visitor/home identity, game date, complete reconciled periods
    and a unique pair. Unrecognized formats remain inconclusive.
    """
    league = item["league"]
    if not pdf_date_match(text, item["date"]):
        return None
    lines = [" ".join(line.split()) for line in text.splitlines() if line.strip()]
    norm = lambda v: re.sub(r"[^a-z0-9]", "", v.lower())
    if league == "NFL":
        if not re.search(r"National Football League Game Summary", text, re.I):
            return None
        match = re.fullmatch(r"(.+)-at-(.+)-20\d{2}-(?:pre|reg|post)-\d+", item["id"])
        if not match:
            return None
        names = [side.split("-")[-1] for side in match.groups()]
        results = []
        for i,line in enumerate(lines):
            if not re.fullmatch(r"(?:Score by period )?1 2 3 4 (?:OT |[1-9]OT )?Total",line,re.I):
                continue
            if i+2 >= len(lines):continue
            pair=[]
            for side,row,name in zip(("VISITOR","HOME"),lines[i+1:i+3],names):
                m=re.fullmatch(rf"{side}:\s*(.+?)\s+((?:\d+\s+){{4,8}}\d+)",row,re.I)
                if not m or norm(m.group(1).split()[-1])!=norm(name):break
                vals=list(map(int,m.group(2).split()))
                if sum(vals[:-1])!=vals[-1]:break
                pair.append(vals[-1])
            if len(pair)==2:results.append(tuple(pair))
        return list(results[0]) if len(set(results))==1 else None
    if league not in ("NBA","WNBA"):
        return None
    if not re.search(r"OFFICIAL SCORER.S REPORT",text,re.I) or not re.search(r"\bFINAL BOX\b",text,re.I):
        return None
    is_wnba=bool(re.search(r"WOMEN.S NATIONAL BASKETBALL ASSOCIATION",text,re.I))
    if (league=="WNBA")!=is_wnba or not re.search(r"NATIONAL BASKETBALL ASSOCIATION",text,re.I):
        return None
    names=str(item.get("label","")).split(" @ ")
    if len(names)!=2:return None
    for side,name in zip(("VISITOR","HOME"),names):
        headers=[re.sub(r"\s+\(\d+-\d+\)$","",m.group(1)) for line in lines if (m:=re.fullmatch(side+r":\s*(.+)",line,re.I))]
        if len(headers)!=1 or norm(headers[0])!=norm(name):return None
    results=[]
    for i,line in enumerate(lines):
        if not re.fullmatch(r"SCORE BY PERIOD 1 2 3 4(?: (?:\d+|(?:\d+)?OT|OT[1-9]\d*))* FINAL",line,re.I):continue
        # Require one score per printed period plus the final total.
        column_count=len(line.split())-3
        if i+2>=len(lines):continue
        pair=[]
        for row,name in zip(lines[i+1:i+3],names):
            m=re.fullmatch(r"(.+?)\s+((?:\d+\s+){4,12}\d+)",row)
            if not m:break
            nickname=norm(m.group(1))
            if not nickname or not norm(name).endswith(nickname):break
            vals=list(map(int,m.group(2).split()))
            if len(vals)!=column_count or sum(vals[:-1])!=vals[-1]:break
            pair.append(vals[-1])
        if len(pair)==2:results.append(tuple(pair))
    return list(results[0]) if len(set(results))==1 else None


def compare_pdf_score(item, reader):
    expected=expected_scores(item)
    if expected is None:
        return {"score_status":"scoreboard_score_unavailable"}
    try:
        # Layout preserves table columns/row association, unlike plain text order.
        parsed=[]
        for page in list(reader.pages)[:2]:
            for mode in ("layout","plain"):
                result=score_rows(page.extract_text(extraction_mode=mode) or "",item)
                if result is not None:parsed.append(tuple(result))
        if len(set(parsed))!=1:
            return {"score_status":"official_score_unconfirmed","scoreboard_scores":expected}
        official=list(parsed[0])
        return {"score_status":"matched" if official==expected else "conflict",
                "scoreboard_scores":expected,"official_scores":official}
    except Exception:
        return {"score_status":"official_score_unconfirmed","scoreboard_scores":expected}


def inspect_pdf(item, raw, evidence=None):
    if not raw.startswith(b"%PDF-"):
        return "invalid_format", "Response is not a PDF"
    try:
        reader = PdfReader(io.BytesIO(raw), strict=False)
        pages = len(reader.pages)
        if pages < 1:
            return "invalid_format", "PDF has no readable pages"
        # NFL report cover/title dates can appear after the opening summary
        # pages; check more pages without requiring full-text extraction of a
        # potentially very long NBA/WNBA gamebook.
        max_pages = 8 if item["league"] == "NFL" else 3
        text = "\n".join((page.extract_text() or "") for page in list(reader.pages)[:max_pages])
    except Exception as exc:
        return "unreadable_document", str(exc)[:150]
    terms = slugs_from_label(item)
    norm = re.sub(r"[^a-z0-9]", "", text.lower())
    matches = bool(len(terms) == 2 and all(
        re.sub(r"[^a-z0-9]", "", term.lower()) in norm for term in terms))
    # Content-level match demands both distinct teams AND a date in the PDF.
    if matches and pdf_date_match(text, item["date"]):
        if evidence is not None:
            evidence.update(compare_pdf_score(item, reader))
        return "verified_match", f"{pages} pages; team names and date matched text"
    return "readable_identity_unconfirmed", (
        f"{pages} pages; teams_in_text={matches}; date_in_text={pdf_date_match(text, item['date'])}"
    )


def valid_url(item):
    url = item["url"]
    p = urlparse(url)
    if p.scheme != "https" or p.username or p.password or p.port:
        return False
    if item["kind"] == "PDF":
        if item["league"]=="NFL" and p.hostname=="static.clubs.nfl.com":
            return bool(re.fullmatch(r"/image/upload/packers/[A-Za-z0-9_-]+(?:\.pdf)?",p.path) and not p.query and not p.fragment)
        return p.hostname in PDF_HOSTS[item["league"]] and p.path.lower().endswith(".pdf")
    if item["league"] == "NHL":
        gid = item["id"]
        if not re.fullmatch(r"\d{10}", gid):
            return False
        season = int(gid[:4])
        expected = (f"/scores/htmlreports/{season}{season + 1}/"
                    f"{item['kind']}{gid[4:]}.HTM")
        return p.hostname == "www.nhl.com" and p.path == expected
    if item["league"] == "MLB":
        expected = "box-score" if item["kind"] == "BOX" else "play-by-play"
        return (p.hostname == "www.mlb.com"
                and p.path.rstrip("/") == f"/gameday/{item['id']}/{expected}")
    return False


def inspect_nhl(item, raw):
    html = raw.decode("utf-8", errors="replace").lower()
    expected = "game summary" if item["kind"] == "GS" else "event summary"
    if "<html" not in html or expected not in html:
        return "invalid_report_content", "NHL report HTML/type not found"
    # Official report path already encodes exact NHL game ID and report type.
    return "verified_report", f"Official {item['kind']} HTML contains expected report heading"


def inspect_mlb(item, evidence=None):
    gid = item["id"]
    if not gid.isdigit():
        return "invalid_game_id", "Non-numeric MLB game ID"
    # Validate the actual game's identity AND both official stats sections.
    # The underlying Gameday webpage URL by itself is not evidence that the
    # score or play-by-play exists for this game.
    try:
        url = f"https://statsapi.mlb.com/api/v1.1/game/{gid}/feed/live"
        payload = fetch_json(url)
        game_data = payload.get("gameData") or {}
        official_id = str((game_data.get("game") or {}).get("pk")
                          or payload.get("gamePk") or "")
        if official_id != gid:
            return "mismatched_game_id", f"Official API gamePk {official_id!r}, expected {gid}"
        live = payload.get("liveData") or {}
        if item["kind"] == "BOX":
            teams = (live.get("boxscore") or {}).get("teams")
            ok = isinstance(teams, dict) and all(x in teams for x in ("home", "away"))
        else:
            plays = (live.get("plays") or {}).get("allPlays")
            ok = isinstance(plays, list) and bool(plays)
        if not ok:
            return "invalid_report_content", "Official feed lacks required statistics structure"
        if evidence is not None:
            content = teams if item["kind"] == "BOX" else plays
            evidence["content_sha256"] = hashlib.sha256(json.dumps(content,sort_keys=True,separators=(",",":")).encode()).hexdigest()
        return "verified_official_stats", (
            f"Official game ID {gid} and {'box-score' if item['kind'] == 'BOX' else 'play-by-play'} data verified"
        )
    except requests.HTTPError as exc:
        n = getattr(exc.response, "status_code", "unknown")
        return "source_unavailable", f"Official stats API HTTP {n}"
    except (requests.RequestException, ValueError) as exc:
        return "source_unavailable", str(exc)[:180]


def inspect(item):
    evidence = {}
    raw = None
    if not valid_url(item):
        status, detail = "invalid_url", "Link is not the expected official document URL"
    elif item["league"] == "MLB":
        status, detail = inspect_mlb(item, evidence)
    else:
        try:
            raw, status = bounded_get(item["url"])
            if raw is None:
                detail = "Official host did not return an inspectable document: " + status
            elif item["kind"] == "PDF":
                status, detail = inspect_pdf(item, raw, evidence)
            else:
                status, detail = inspect_nhl(item, raw)
        except (requests.RequestException, OSError, ValueError) as exc:
            status, detail = "source_unavailable", str(exc)[:180]
    if item["kind"]=="PDF":
        if item["league"] in ("NBA","WNBA"):
            evidence["score_parser_version"]=2
        evidence.setdefault("score_status","official_score_unconfirmed" if expected_scores(item) is not None else "scoreboard_score_unavailable")
        if expected_scores(item) is not None:
            evidence.setdefault("scoreboard_scores",expected_scores(item))
            evidence["scoreboard_source"]=item.get("scoreboard_source","retained_feed")
    if item["league"] != "MLB" and status in GOOD and raw is not None:
        evidence["content_sha256"] = hashlib.sha256(raw).hexdigest()
    return {
        **evidence, "url": item["url"], "league": item["league"], "id": item["id"],
        "kind": item["kind"], "date": item["date"],
        "status": status, "detail": detail, "checked_at": now_utc().isoformat(),
    }


def fresh(record, item, now):
    if not isinstance(record, dict) or record.get("url") != item["url"]:
        return False
    # Previously missing NFL scores become eligible for the exact-game fallback.
    if item.get("league")=="NFL" and record.get("score_status")=="scoreboard_score_unavailable":
        return False
    # Revisit inconclusive basketball tables once after the overtime parser fix.
    if item.get("league") in ("NBA","WNBA") and record.get("score_status")=="official_score_unconfirmed" and record.get("score_parser_version")!=2:
        return False
    # Establish missing fingerprints once, within the existing bounded audit.
    if record.get("status") in GOOD and not record.get("content_sha256"):
        return False
    if item.get("kind")=="PDF" and expected_scores(item) is not None:
        if record.get("scoreboard_scores")!=expected_scores(item) or record.get("score_status") not in ("matched","conflict","official_score_unconfirmed"):
            return False
    try:
        stamp = datetime.fromisoformat(record["checked_at"].replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            return False
        age = now - stamp
        days = REFRESH_DAYS if record.get("status") in GOOD and record.get("score_status") not in ("conflict","official_score_unconfirmed","scoreboard_score_unavailable") else 1
        return timedelta(0) <= age < timedelta(days=days)
    except (KeyError, ValueError, TypeError):
        return False


def make_report(links, missing, previous, checked, now, today=None):
    existing = previous.get("results", {}) if isinstance(previous, dict) else {}
    # Preserve old verification evidence but count only currently linked documents.
    current = {it["key"]: it for it in links}
    # Drop stale legacy evidence, including old document URLs: only retained
    # current/new document identities are allowed in the active report.
    merged = {key: value for key, value in existing.items()
              if key in current and value.get("url") == current[key]["url"]}
    # Compare only freshly verified content against the prior verified baseline.
    # Retain a fingerprint through temporary source failures, but never a retired URL.
    for key,value in checked.items():
        if key not in current:
            continue
        prior=existing.get(key,{})
        if prior.get("url")!=value.get("url"):prior={}
        record=dict(value)
        before=prior.get("content_sha256")
        after=record.get("content_sha256")
        if before and not after:
            record["content_sha256"]=before
        for field in ("last_change_at","content_change_count"):
            if field in prior:record[field]=prior[field]
        if before and after and before!=after and record.get("status") in GOOD:
            record["last_change_at"]=now.isoformat()
            record["content_change_count"]=int(prior.get("content_change_count",0))+1
            print(f"REPORT CONTENT CHANGED: {key}; review official source, not proof of statistical correction",flush=True)
        merged[key]=record
    statuses = Counter()
    for key, item in current.items():
        prior = merged.get(key)
        if not prior or prior.get("url") != item["url"]:
            statuses["not_yet_checked"] += 1
        else:
            statuses[prior["status"]] += 1
    by_league = {}
    for league in REPOS:
        these = [it for it in links if it["league"] == league]
        inspected = [it for it in these if it["key"] in merged and
                     merged[it["key"]].get("url") == it["url"]]
        by_league[league] = {
            "linked": len(these),
            "inspected": len(inspected),
            "uninspected": len(these) - len(inspected),
            "no_link": sum(it["league"] == league for it in missing),
            "statuses": dict(sorted(Counter(merged[it["key"]]["status"]
                                    for it in inspected).items())),
        }
    score_summary={}
    for league in ("NFL","NBA","WNBA"):
        pdfs=[it for it in links if it["league"]==league and it["kind"]=="PDF"]
        score_summary[league]=dict(sorted(Counter(
            merged.get(it["key"],{}).get("score_status","not_yet_compared")
            if merged.get(it["key"],{}).get("scoreboard_scores")==expected_scores(it) or expected_scores(it) is None
            else "not_yet_compared" for it in pdfs).items()))
    return {
        "score_verification":score_summary,
        "scope": {
            "game_dates_start": FORWARD_START,
            "game_dates_through": ((today or now.date()) - timedelta(days=CUTOFF_DAYS)).isoformat(),
        },
        "updated_at": now.isoformat(),
        "meaning": "A successful workflow does not mean every document has passed.",
        "summary": {"linked": len(links), "inspected": len(links) -
                    statuses["not_yet_checked"], "no_link": len(missing),
                    "statuses": dict(sorted(statuses.items()))},
        "leagues": by_league,
        "no_link_samples": missing[:75],
        "results": dict(sorted(merged.items())),
    }


def select_due(links, old_results, now, limit):
    """Ensure unresolved documents get retries without starving unscanned ones."""
    pending = [it for it in links if not fresh(old_results.get(it["key"]), it, now)]
    retry_quota = max(1, limit // (5 * len(REPOS)))
    buckets = {}
    for league in REPOS:
        items = sorted((it for it in pending if it["league"] == league),
                       key=lambda x: (x["date"], x["key"]))
        retries, unseen, stale_good = [], [], []
        for item in items:
            record = old_results.get(item["key"])
            if not record or record.get("url") != item["url"]:
                unseen.append(item)
            elif record.get("status") not in GOOD:
                retries.append(item)
            else:
                stale_good.append(item)
        buckets[league] = (retries[:retry_quota] + unseen +
                           retries[retry_quota:] + stale_good)
    chosen = []
    while len(chosen) < limit and any(buckets.values()):
        for league in REPOS:
            if buckets[league] and len(chosen) < limit:
                chosen.append(buckets[league].pop(0))
    return chosen, len(pending)


def attach_scoreboard_finals(items):
    """Read existing ESPN scoreboards for retained games without a final score.
    NFL uses its existing exact slug/season/week matcher and Eastern date.
    Basketball requires the exact event ID and designated team names.
    Never write these observations into game feeds or archives.
    """
    from zoneinfo import ZoneInfo
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from nfl_pending import event_match
    days={}
    for item in items:
        if item["league"] not in ("NFL","NBA","WNBA") or item["kind"]!="PDF" or expected_scores(item) is not None:
            continue
        if item["date"] < FORWARD_START[item["league"]]:
            continue
        days.setdefault((item["league"],item["date"]),[]).append(item)
    norm=lambda v:re.sub(r"[^a-z0-9]","",str(v).lower())
    def nfl_date(event,day):
        try:
            when=datetime.fromisoformat(event["date"].replace("Z","+00:00"))
            return when.tzinfo is not None and when.astimezone(ZoneInfo("America/New_York")).date().isoformat()==day
        except (KeyError,TypeError,AttributeError,ValueError):
            return False
    for (league,day),group in days.items():
        sport={"NFL":"football/nfl","NBA":"basketball/nba","WNBA":"basketball/wnba"}[league]
        try:
            payload=fetch_json("https://site.api.espn.com/apis/site/v2/sports/"+sport+"/scoreboard?dates="+day.replace("-","")+"&limit=100")
            events=payload.get("events")
            if not isinstance(events,list) or len(events)>=100 or any(not isinstance(e,dict) for e in events):raise ValueError("Incomplete scoreboard events")
        except (requests.RequestException,ValueError,TypeError) as exc:
            print(f"SCOREBOARD COMPARISON UNAVAILABLE {league} {day}: {exc}",flush=True)
            continue
        for item in group:
            if league=="NFL":
                matches=[e for e in events if nfl_date(e,day) and event_match(item["id"],e)]
            else:
                matches=[e for e in events if str(e.get("id"))==item["id"]]
            if len(matches)!=1:continue
            e=matches[0]
            typ=(e.get("status") or {}).get("type") or {}
            if typ.get("completed") is not True or typ.get("state")!="post" or "FINAL" not in str(typ.get("name","")):continue
            sides=(e.get("competitions") or [{}])[0].get("competitors",[])
            if len(sides)!=2 or {t.get("homeAway") for t in sides}!={"away","home"}:continue
            selected=[next(t for t in sides if t.get("homeAway")==role) for role in ("away","home")]
            if league!="NFL":
                names=item.get("label","").split(" @ ")
                if len(names)!=2 or not all(norm((t.get("team") or {}).get("displayName"))==norm(name) for t,name in zip(selected,names)):continue
            if not all(re.fullmatch(r"\d+",str(t.get("score",""))) for t in selected):continue
            item["scoreboard_scores"]=[int(t["score"]) for t in selected]
            item["scoreboard_source"]="espn_exact_matchup_date" if league=="NFL" else "espn_exact_event"



def run(limit=150, workers=6, today=None, output=REPORT):
    now = now_utc()
    today = today or now.date()
    # Seed the first rolling report with existing evidence, while leaving its snapshot intact.
    prior = LEGACY_REPORT if output == REPORT and not output.exists() else output
    old = json.loads(prior.read_text()) if prior.exists() else {}
    links, missing = [], []
    for league in REPOS:
        games = gather(league)
        x, y = archive_documents(league, games, today)
        links.extend(x)
        missing.extend(y)
        print(f"SOURCE {league}: {len(games)} forward-only games; {len(x)} linked documents, "
              f"{len(y)} eligible reports not linked", flush=True)
    # Only re-read scoreboards for the bounded set of documents due for inspection.
    old_results = old.get("results", {})
    chosen, due_count = select_due(links, old_results, now, limit)
    attach_scoreboard_finals(chosen)
    print(f"VERIFYING {len(chosen)} of {due_count} eligible due documents", flush=True)
    checked = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        future_map = {pool.submit(inspect, item): item for item in chosen}
        for future in as_completed(future_map):
            item = future_map[future]
            try:
                checked[item["key"]] = future.result()
            except Exception as exc:
                checked[item["key"]] = {
                    "url": item["url"], "league": item["league"], "id": item["id"],
                    "kind": item["kind"], "date": item["date"],
                    "status": "inspection_error", "detail": str(exc)[:180],
                    "checked_at": now_utc().isoformat(),
                }
    report = make_report(links, missing, old, checked, now, today)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print("DOCUMENT VERIFICATION RESULTS (workflow success != full document coverage)")
    print(json.dumps(report["leagues"], indent=2))
    print("SUMMARY " + json.dumps(report["summary"], sort_keys=True))
    print("INDEPENDENT PDF SCORES "+json.dumps(report["score_verification"],sort_keys=True))
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=150)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    run(limit=max(1, min(args.limit, 800)), workers=max(1, min(args.workers, 8)))


if __name__ == "__main__":
    main()
