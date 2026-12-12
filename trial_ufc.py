"""THROWAWAY READ-ONLY TRIAL (never merge). Looks at public UFC pages the way the Mega Board would.
Writes nothing. Honest User-Agent, robots.txt checked first, small number of requests, pauses between them."""
import re, sys, time, json, html
from urllib import robotparser
import requests

UA = "MegaBoardReadOnlyCheck/1.0 (+https://github.com/NikkiVeracruz)"
S = requests.Session(); S.headers["User-Agent"] = UA
PAUSE = 2.5
COUNT = {}

def get(url, **kw):
    host = url.split("/")[2]
    COUNT[host] = COUNT.get(host, 0) + 1
    time.sleep(PAUSE)
    try:
        r = S.get(url, timeout=30, **kw)
        return r
    except Exception as e:
        print(f"  !! {url} -> {type(e).__name__}: {e}")
        return None

def show(title):
    print("\n" + "=" * 8, title)

def robots(base):
    show(f"robots.txt {base}")
    r = get(base + "/robots.txt")
    if r is None:
        return None
    print("  status", r.status_code, "bytes", len(r.content))
    txt = r.text if r.status_code == 200 else ""
    print("  ----"); print("\n".join(txt.splitlines()[:40])); print("  ----")
    rp = robotparser.RobotFileParser()
    rp.parse(txt.splitlines())
    return rp

def allowed(rp, url):
    return True if rp is None else rp.can_fetch(UA, url)

# ---------- ufcstats.com ----------
rp_stats = robots("http://ufcstats.com")
base = "http://ufcstats.com"
ev_list_url = base + "/statistics/events/completed"
show("ufcstats completed events list")
print("  robots allows:", allowed(rp_stats, ev_list_url))
events = []
if allowed(rp_stats, ev_list_url):
    r = get(ev_list_url)
    if r is not None:
        print("  status", r.status_code, "final url", r.url, "bytes", len(r.content))
        t = r.text
        for m in re.finditer(r'href="([^"]*event-details/[0-9a-f]+)"[^>]*>\s*([^<]+?)\s*</a>\s*<span[^>]*>\s*([^<]+?)\s*</span>', t):
            events.append((html.unescape(m.group(2)), m.group(3), m.group(1)))
        print("  events parsed:", len(events))
        for e in events[:6]: print("   ", e)
        if not events:
            print("  RAW SNIPPET:", t[:600].replace("\n", " "))

show("ufcstats upcoming events list")
up_url = base + "/statistics/events/upcoming"
print("  robots allows:", allowed(rp_stats, up_url))
upcoming = []
if allowed(rp_stats, up_url):
    r = get(up_url)
    if r is not None:
        print("  status", r.status_code, "bytes", len(r.content))
        for m in re.finditer(r'href="([^"]*event-details/[0-9a-f]+)"[^>]*>\s*([^<]+?)\s*</a>\s*<span[^>]*>\s*([^<]+?)\s*</span>', r.text):
            upcoming.append((html.unescape(m.group(2)), m.group(3), m.group(1)))
        print("  upcoming parsed:", len(upcoming))
        for e in upcoming[:5]: print("   ", e)

def parse_event_page(url):
    r = get(url)
    if r is None or r.status_code != 200:
        print("  status", getattr(r, "status_code", None)); return []
    t = r.text
    rows = []
    for m in re.finditer(r'<tr[^>]*data-link="([^"]*fight-details/[0-9a-f]+)"[^>]*>(.*?)</tr>', t, re.S):
        names = re.findall(r'fighter-details/[0-9a-f]+"[^>]*>\s*([^<]+?)\s*</a>', m.group(2))
        rows.append((m.group(1), [html.unescape(n) for n in names[:2]]))
    return rows

target = next((e for e in events if "332" in e[0]), None) or (events[0] if events else None)
fights = []
if target:
    show(f"ufcstats event page: {target[0]} ({target[1]})")
    if allowed(rp_stats, target[2]):
        fights = parse_event_page(target[2])
        print("  fights with fight-details links:", len(fights))
        for f in fights[:16]: print("   ", f)
if fights:
    show("ufcstats one fight page")
    fu = fights[0][0]
    if allowed(rp_stats, fu):
        r = get(fu)
        if r is not None:
            print("  status", r.status_code, "bytes", len(r.content))
            m = re.search(r"<title>(.*?)</title>", r.text, re.S)
            print("  title:", (m.group(1).strip() if m else None))
if upcoming:
    show(f"ufcstats upcoming event page: {upcoming[0][0]} ({upcoming[0][1]})")
    if allowed(rp_stats, upcoming[0][2]):
        up_f = parse_event_page(upcoming[0][2])
        print("  rows with fight-details links:", len(up_f))
        r = get(upcoming[0][2])
        if r is not None:
            n = len(re.findall(r'b-fight-details__table-row', r.text))
            print("  table rows on page:", n)

# ---------- ufc.com ----------
rp_ufc = robots("https://www.ufc.com")
show("ufc.com results page -> scorecards link")
res_url = "https://www.ufc.com/news/ufc-332-silva-vs-wang-results"
print("  robots allows:", allowed(rp_ufc, res_url))
score_url = None
if allowed(rp_ufc, res_url):
    r = get(res_url)
    if r is not None:
        print("  status", r.status_code, "bytes", len(r.content))
        if r.status_code == 200:
            links = sorted(set(re.findall(r'href="([^"]*scorecards[^"]*)"', r.text)))
            print("  scorecard links found:", links)
            if links:
                score_url = links[0] if links[0].startswith("http") else "https://www.ufc.com" + links[0]
        else:
            print("  body start:", r.text[:200].replace("\n", " "))
if score_url:
    show("ufc.com scorecards page structure")
    print("  url", score_url, "robots allows:", allowed(rp_ufc, score_url))
    if allowed(rp_ufc, score_url):
        r = get(score_url)
        if r is not None and r.status_code == 200:
            t = r.text
            h3 = re.findall(r"<h3[^>]*>(.*?)</h3>", t, re.S)
            ids = re.findall(r'<h3[^>]*\bid="([^"]+)"', t)
            print("  status 200 bytes", len(t), "h3 count", len(h3), "h3 with id attr:", len(ids))
            for x in h3[:4]: print("   h3:", re.sub(r"<[^>]+>", "", x).strip()[:110])
            anchors = re.findall(r'\bid="([^"]{3,60})"', t)
            print("  sample ids on page:", anchors[:15])
            imgs = re.findall(r'<img[^>]+alt="(Official scorecard[^"]*)"', t)
            print("  scorecard images:", len(imgs))
        elif r is not None:
            print("  status", r.status_code)
show("ufc.com event page (for event -> results link discovery)")
ev = "https://www.ufc.com/event/ufc-332"
print("  robots allows:", allowed(rp_ufc, ev))
if allowed(rp_ufc, ev):
    r = get(ev)
    if r is not None:
        print("  status", r.status_code, "bytes", len(r.content))
        if r.status_code == 200:
            print("  links containing results/scorecards:", sorted(set(re.findall(r'href="([^"]*(?:results|scorecard)[^"]*)"', r.text)))[:10])

# ---------- ESPN ----------
show("ESPN UFC scoreboard (event + fight list)")
def espn(dates=None):
    u = "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard"
    if dates: u += f"?dates={dates}"
    r = get(u)
    if r is None or r.status_code != 200:
        print("  status", getattr(r, "status_code", None)); return None
    return r.json()
for label, d in [("UFC 332 night", "20261003"), ("today", None)]:
    j = espn(d)
    if not j: continue
    evs = j.get("events", [])
    print(f"  [{label}] events:", len(evs))
    for e in evs[:3]:
        comps = e.get("competitions", [])
        print("   event:", e.get("name"), "|", e.get("date"), "| fights:", len(comps), "| status:", (e.get("status") or {}).get("type", {}).get("name"))
        for c in comps[:3]:
            names = [((x.get("athlete") or {}).get("displayName")) for x in c.get("competitors", [])]
            print("     ", names, (c.get("status") or {}).get("type", {}).get("name"))
        print("   event link keys:", [l.get("rel") for l in e.get("links", [])][:6])

show("request counts"); print(" ", COUNT)
