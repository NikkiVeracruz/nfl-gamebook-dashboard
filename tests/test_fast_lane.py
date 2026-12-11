"""Fast-lane safety tests: bounded, read-only, fail-open and chain decisions."""
import contextlib
import hashlib
import io
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fast_lane as fl

UTC = timezone.utc
T0 = datetime(2026, 12, 11, 1, 15, tzinfo=UTC)          # a scheduled start


class Clock:
    def __init__(self, now):
        self.now = now
        self.slept = []

    def __call__(self):
        return self.now

    def sleep(self, seconds):
        self.slept.append(seconds)
        self.now += timedelta(seconds=seconds)


class FakeAdapter:
    key = "id"

    def __init__(self, hits_on_check=None, boom=False):
        self.hits_on_check = hits_on_check or {}     # check number -> {key: [links]}
        self.boom = boom
        self.calls = []

    def needs_report(self, game):
        return not game.get("report")

    def probe(self, games):
        self.calls.append([g["id"] for g in games])
        if self.boom:
            raise RuntimeError("source unavailable")
        return self.hits_on_check.get(len(self.calls), {})


def plan(**overrides):
    values = dict(league="TST", feed="feed.json", archive="archive.json",
                  opens=timedelta(hours=2), closes=timedelta(hours=6),
                  interval=60, budget=600, grace=45)
    values.update(overrides)
    return fl.Plan(**values)


def game(key="g1", start=T0, **extra):
    return {"id": key, "start_time": start.strftime("%Y-%m-%dT%H:%MZ"), **extra}


def quiet(function, *args, **kwargs):
    with contextlib.redirect_stdout(io.StringIO()) as out:
        value = function(*args, **kwargs)
    return value, out.getvalue()


class TimeAndWindowTests(unittest.TestCase):
    def test_parses_feed_time_formats_and_rejects_bad_ones(self):
        self.assertEqual(fl.parse_time("2026-12-11T01:15Z"), T0)
        self.assertEqual(fl.parse_time("2026-12-11T01:15:00Z"), T0)
        self.assertEqual(fl.parse_time("2026-12-10T20:15:00-05:00"), T0)
        for bad in (None, "", "tomorrow", "2026-12-11T01:15", 12345):
            self.assertIsNone(fl.parse_time(bad))

    def test_window_states(self):
        p = plan()
        g = game()
        self.assertIsNone(fl.window_state(g, T0 + timedelta(hours=1), p))
        self.assertEqual(fl.window_state(g, T0 + timedelta(hours=1, minutes=45), p), "soon")
        self.assertEqual(fl.window_state(g, T0 + timedelta(hours=2), p), "open")
        self.assertEqual(fl.window_state(g, T0 + timedelta(hours=6), p), "open")
        self.assertIsNone(fl.window_state(g, T0 + timedelta(hours=6, seconds=1), p))
        self.assertIsNone(fl.window_state({"id": "x"}, T0 + timedelta(hours=3), p))

    def test_watch_list_skips_done_unscheduled_and_skipped_games(self):
        p, now = plan(), T0 + timedelta(hours=3)
        games = [game("a"), game("b", report="yes"), {"id": "c"}, game("d"),
                 game("e", start=T0 - timedelta(days=1))]
        listed = fl.watch_list(games, now, p, FakeAdapter(), skip={"d"})
        self.assertEqual([g["id"] for _, g in listed], ["a"])


class WaitTests(unittest.TestCase):
    def run_wait(self, adapter, games, clock=None, **plan_args):
        clock = clock or Clock(T0 + timedelta(hours=3))
        result, out = quiet(fl.wait, plan(**plan_args), adapter, games,
                            now_fn=clock, sleep_fn=clock.sleep)
        return result, clock, out

    def test_nothing_finishing_means_no_waiting_and_no_requests(self):
        adapter = FakeAdapter()
        result, clock, _ = self.run_wait(adapter, [game(start=T0 - timedelta(days=1))])
        self.assertEqual(result["outcome"], "idle")
        self.assertEqual((adapter.calls, clock.slept), ([], []))

    def test_stops_shortly_after_the_report_appears(self):
        adapter = FakeAdapter({3: {"g1": ["https://example.test/report.pdf"]}})
        result, clock, _ = self.run_wait(adapter, [game()])
        self.assertEqual(result["outcome"], "found")
        self.assertEqual(result["found"], {"g1": ["https://example.test/report.pdf"]})
        self.assertEqual(len(adapter.calls), 3)            # nothing else left to watch
        self.assertEqual(result["waited_seconds"], 120)    # hands over the moment it is found

    def test_found_game_is_not_asked_about_again_and_grace_catches_a_second_game(self):
        adapter = FakeAdapter({1: {"a": ["u1"]}, 2: {"b": ["u2"]}})
        result, _, _ = self.run_wait(adapter, [game("a"), game("b")])
        self.assertEqual(adapter.calls, [["a", "b"], ["b"]])
        self.assertEqual(sorted(result["found"]), ["a", "b"])

    def test_grace_period_is_bounded(self):
        adapter = FakeAdapter({1: {"a": ["u1"]}})
        result, clock, _ = self.run_wait(adapter, [game("a"), game("b")], grace=45)
        self.assertEqual(result["outcome"], "found")
        self.assertLessEqual(result["waited_seconds"], 45)
        self.assertLessEqual(max(clock.slept), 45)
        self.assertGreater(len(adapter.calls), 1)          # looked again during the grace period

    def test_gives_up_at_the_budget_when_nothing_appears(self):
        adapter = FakeAdapter()
        result, _, _ = self.run_wait(adapter, [game()], budget=600)
        self.assertEqual(result["outcome"], "budget")
        self.assertLessEqual(result["waited_seconds"], 660)
        self.assertEqual(len(adapter.calls), 10)

    def test_stops_when_the_window_closes(self):
        clock = Clock(T0 + timedelta(hours=5, minutes=57))
        adapter = FakeAdapter()
        result, _, _ = self.run_wait(adapter, [game()], clock=clock, budget=3600)
        self.assertEqual(result["outcome"], "window_closed")
        self.assertLess(result["waited_seconds"], 300)

    def test_does_not_probe_before_the_window_opens(self):
        clock = Clock(T0 + timedelta(hours=1, minutes=50))          # "soon", not yet open
        adapter = FakeAdapter({1: {"g1": ["u"]}})
        result, _, _ = self.run_wait(adapter, [game()], clock=clock, budget=3600)
        self.assertGreater(len(clock.slept), 0)
        self.assertGreaterEqual(fl.parse_time(result["began"]) + timedelta(seconds=result["waited_seconds"]),
                                T0 + timedelta(hours=2))
        self.assertEqual(result["outcome"], "found")

    def test_source_errors_never_raise_and_stop_after_repeated_failures(self):
        adapter = FakeAdapter(boom=True)
        result, _, out = self.run_wait(adapter, [game()])
        self.assertEqual(result["outcome"], "probe_failing")
        self.assertEqual(len(adapter.calls), fl.MAX_PROBE_FAILURES)
        self.assertIn("::warning::", out)

    def test_a_good_check_resets_the_failure_count(self):
        class Flaky(FakeAdapter):
            def probe(self, games):
                self.calls.append(1)
                if len(self.calls) in (1, 2, 3, 5, 6, 7):
                    raise RuntimeError("blip")
                return {}
        result, _, _ = self.run_wait(Flaky(), [game()], budget=600)
        self.assertEqual(result["outcome"], "budget")


class ChainTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.p = plan(feed=str(self.dir / "feed.json"), archive=str(self.dir / "archive.json"))
        self.now = T0 + timedelta(hours=3)

    def tearDown(self):
        self.tmp.cleanup()

    def write(self, feed, archive=()):
        (self.dir / "feed.json").write_text(json.dumps({"games": list(feed)}))
        (self.dir / "archive.json").write_text(json.dumps({"games": list(archive)}))

    def test_follow_up_when_confirmed_and_more_games_are_finishing(self):
        self.write([game("a", report="https://x/a"), game("b")])
        chain, _ = fl.decide_chain(self.p, FakeAdapter(), {"found": {"a": ["https://x/a"]}}, self.now)
        self.assertTrue(chain)

    def test_no_follow_up_when_nothing_is_left(self):
        self.write([game("a", report="https://x/a")])
        chain, _ = fl.decide_chain(self.p, FakeAdapter(), {"found": {"a": ["https://x/a"]}}, self.now)
        self.assertFalse(chain)

    def test_no_follow_up_when_the_seen_report_never_reached_the_board(self):
        self.write([game("a"), game("b")])                       # monitor did not publish "a"
        chain, reason = fl.decide_chain(self.p, FakeAdapter(), {"found": {"a": ["https://x/a"]}}, self.now)
        self.assertFalse(chain)
        self.assertIn("not yet on the board", reason)

    def test_confirmation_can_come_from_the_archive(self):
        self.write([game("b")], archive=[{"id": "a", "report": "https://x/a"}])
        chain, _ = fl.decide_chain(self.p, FakeAdapter(), {"found": {"a": ["https://x/a"]}}, self.now)
        self.assertTrue(chain)

    def test_budget_expiry_continues_while_the_window_is_open(self):
        self.write([game("a")])
        chain, _ = fl.decide_chain(self.p, FakeAdapter(), {"found": {}}, self.now)
        self.assertTrue(chain)
        chain, _ = fl.decide_chain(self.p, FakeAdapter(), {"found": {}}, T0 + timedelta(hours=7))
        self.assertFalse(chain)

    def test_missing_files_mean_no_follow_up(self):
        chain, _ = fl.decide_chain(self.p, FakeAdapter(), {"found": {}}, self.now)
        self.assertFalse(chain)


class CommandLineTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        self.feed = self.dir / "feed.json"
        self.feed.write_text(json.dumps({"games": [game(start=T0 - timedelta(days=2))]}))
        (self.dir / "archive.json").write_text(json.dumps({"games": []}))
        self.p = plan(feed=str(self.feed), archive=str(self.dir / "archive.json"))
        self.registry = {"TST": (self.p, FakeAdapter())}
        self.env = {"RUNNER_TEMP": str(self.dir), "GITHUB_OUTPUT": str(self.dir / "out.txt")}

    def tearDown(self):
        self.tmp.cleanup()

    def digest(self):
        return {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                for p in (self.feed, self.dir / "archive.json")}

    def test_wait_is_read_only_and_always_succeeds(self):
        before = self.digest()
        old = {k: os.environ.get(k) for k in self.env}
        os.environ.update(self.env)
        try:
            code, _ = quiet(fl.cli, self.registry, ["fast_lane.py", "wait", "tst"])
        finally:
            for k, v in old.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        self.assertEqual(code, 0)
        self.assertEqual(self.digest(), before)
        saved = json.loads((self.dir / "fast_lane_tst.json").read_text())
        self.assertEqual(saved["outcome"], "idle")

    def test_an_unexpected_error_still_exits_cleanly(self):
        class Broken(FakeAdapter):
            def needs_report(self, game):
                raise ValueError("unexpected feed shape")
        self.feed.write_text(json.dumps({"games": [game(start=datetime.now(UTC) - timedelta(hours=3))]}))
        old = os.environ.get("RUNNER_TEMP")
        os.environ["RUNNER_TEMP"] = str(self.dir)
        try:
            code, out = quiet(fl.cli, {"TST": (self.p, Broken())}, ["fast_lane.py", "wait", "TST"])
        finally:
            os.environ.pop("RUNNER_TEMP") if old is None else os.environ.__setitem__("RUNNER_TEMP", old)
        self.assertEqual(code, 0)
        self.assertIn("::warning::", out)

    def test_chain_writes_a_true_or_false_answer(self):
        old = {k: os.environ.get(k) for k in self.env}
        os.environ.update(self.env)
        try:
            quiet(fl.cli, self.registry, ["fast_lane.py", "chain", "TST"])
        finally:
            for k, v in old.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
        self.assertEqual((self.dir / "out.txt").read_text().strip(), "chain=false")

    def test_rejects_unknown_leagues_and_actions(self):
        for argv in (["x"], ["x", "wait"], ["x", "wait", "NOPE"], ["x", "run", "TST"]):
            with self.assertRaises(SystemExit):
                fl.cli(self.registry, argv)



# ---------------------------------------------------------------------------
# NFL adapter and workflow wiring
# ---------------------------------------------------------------------------
import requests  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
SLUG = "vikings-at-patriots-2026-reg-14"
GAME_URL = "https://www.nfl.com/games/" + SLUG
PDF_URL = "https://static.www.nfl.com/image/upload/v1796963129/gamecenter/ac208212.pdf"
BOARD = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard"


class FakeResponse:
    def __init__(self, payload=None, text="", status=200, content=b""):
        self.payload, self.text, self.status, self.content = payload, text, status, content

    def raise_for_status(self):
        if self.status >= 400:
            raise requests.HTTPError(f"HTTP {self.status}")

    def json(self):
        return self.payload

    def iter_content(self, size=1):
        yield self.content[:size]


class FakeSession:
    def __init__(self, routes):
        self.routes, self.requests, self.headers = routes, [], {}

    def get(self, url, params=None, timeout=None, headers=None, stream=False):
        self.requests.append(url)
        return self.routes.get(url) or FakeResponse(status=404)


def espn_event(state="post", away="Vikings", home="Patriots", count=1):
    final = state == "post"
    event = {"id": "401", "date": "2026-12-11T01:15Z", "season": {"year": 2026, "type": 2},
             "week": {"number": 14},
             "status": {"type": {"state": state, "completed": final,
                                 "name": "STATUS_FINAL" if final else "STATUS_IN_PROGRESS"}},
             "competitions": [{"competitors": [
                 {"homeAway": "away", "score": "10", "team": {"name": away, "displayName": away}},
                 {"homeAway": "home", "score": "9", "team": {"name": home, "displayName": home}}]}]}
    return [event] * count


def gamebook_page(href=PDF_URL):
    return FakeResponse(text=f'<html><a href="{href}">Gamebook</a></html>')


class NflAdapterTests(unittest.TestCase):
    adapter = fl.REGISTRY["NFL"][1]

    def feed_game(self, **extra):
        return {"slug": SLUG, "date": "2026-12-10", "label": "Vikings at Patriots", "game_url": GAME_URL,
                "start_time": "2026-12-11T01:15Z", "scoreboard_id": "401", **extra}

    def routes(self, events=None, page=None, pdf=True):
        routes = {BOARD: FakeResponse({"events": espn_event() if events is None else events}),
                  GAME_URL + "?tab=recap": page or gamebook_page()}
        if pdf:
            routes[PDF_URL] = FakeResponse(content=b"%PDF-1.7 official gamebook")
        return routes

    def test_which_games_still_need_a_gamebook(self):
        self.assertTrue(self.adapter.needs_report(self.feed_game()))
        self.assertFalse(self.adapter.needs_report(self.feed_game(pdf_url=PDF_URL)))
        self.assertFalse(self.adapter.needs_report(self.feed_game(status="Postponed")))
        self.assertFalse(self.adapter.needs_report(self.feed_game(status="Canceled")))
        self.assertFalse(self.adapter.needs_report(self.feed_game(exceptional_status="Cancelled")))
        self.assertTrue(self.adapter.needs_report(self.feed_game(exceptional_status="Delayed")))

    def test_finds_the_gamebook_once_the_game_is_final(self):
        session = FakeSession(self.routes())
        self.assertEqual(self.adapter.probe([self.feed_game()], session=session), {SLUG: [PDF_URL]})
        self.assertEqual(len(session.requests), 3)               # scoreboard, game page, PDF check

    def test_does_not_ask_nfl_com_while_the_game_is_still_being_played(self):
        session = FakeSession(self.routes(events=espn_event("in")))
        self.assertEqual(self.adapter.probe([self.feed_game()], session=session), {})
        self.assertEqual(session.requests, [BOARD])

    def test_a_final_game_without_a_gamebook_yet_costs_a_few_light_requests(self):
        session = FakeSession({BOARD: FakeResponse({"events": espn_event()}),
                               GAME_URL + "?tab=recap": FakeResponse(text="<html>Recap</html>"),
                               GAME_URL: FakeResponse(text="<html>Game</html>"),
                               GAME_URL + "?tab=stats": FakeResponse(text="<html>Stats</html>")})
        self.assertEqual(self.adapter.probe([self.feed_game()], session=session), {})
        self.assertLessEqual(len(session.requests), 4)

    def test_only_official_nfl_documents_that_really_are_pdfs_count(self):
        evil = self.routes(page=gamebook_page("https://evil.example/gamebook.pdf"))
        self.assertEqual(self.adapter.probe([self.feed_game()], session=FakeSession(evil)), {})
        notpdf = self.routes()
        notpdf[PDF_URL] = FakeResponse(content=b"<html>not a pdf</html>")
        self.assertEqual(self.adapter.probe([self.feed_game()], session=FakeSession(notpdf)), {})

    def test_an_unclear_scoreboard_match_is_skipped_not_guessed(self):
        for events in (espn_event(count=2), espn_event(away="Bears"), []):
            session = FakeSession(self.routes(events=events))
            self.assertEqual(self.adapter.probe([self.feed_game()], session=session), {})
            self.assertEqual(session.requests, [BOARD])

    def test_probe_finds_exactly_what_the_monitor_would_publish(self):
        import monitor
        session = FakeSession(self.routes())
        published = dict(self.feed_game(status="Final"))
        self.assertTrue(monitor.fetch_gamebook(session, published))
        hits = self.adapter.probe([self.feed_game()], session=session)
        self.assertEqual(hits[SLUG], [published["pdf_url"]])

    def test_probe_never_writes_files(self):
        names = ("gamebooks.json", "archive.json", "monitor-state.json")
        before = {n: (ROOT / n).read_bytes() for n in names}
        self.adapter.probe([self.feed_game()], session=FakeSession(self.routes()))
        self.assertEqual(before, {n: (ROOT / n).read_bytes() for n in names})

    def test_real_feed_loads_and_plan_matches_measured_upload_times(self):
        p = fl.REGISTRY["NFL"][0]
        self.assertIsInstance(fl.load_games(p.feed), list)
        self.assertEqual((p.opens, p.closes), (timedelta(hours=2), timedelta(hours=6)))
        self.assertLessEqual(p.budget, 20 * 60)       # monitor still runs at least every ~25 min
        self.assertGreaterEqual(p.interval, 120)


class WorkflowWiringTests(unittest.TestCase):
    """The accelerator is wired in beside, never in place of, the normal pipeline."""
    name, league, old_timeout = "update.yml", "NFL", 15

    def text(self):
        return (ROOT / ".github" / "workflows" / self.name).read_text(encoding="utf-8")

    def test_steps_are_in_the_right_order_and_fail_open(self):
        text = self.text()
        order = [text.index("pip install -r requirements.txt"),
                 text.index("python fast_lane.py wait NFL"),
                 text.index("python monitor.py"),
                 text.index("Publish updated data"),
                 text.index("Alert if the last available NFL schedule was retained"),
                 text.index("python fast_lane.py chain NFL"),
                 text.index("Suspend NFL polling once overdue PDFs are recovered")]
        self.assertEqual(order, sorted(order))
        wait_step = text[text.rindex("      - name:", 0, order[1]):order[1]]
        self.assertIn("continue-on-error: true", wait_step)
        self.assertIn("timeout-minutes: 25", wait_step)
        self.assertNotIn("secrets.", wait_step)           # waiting can never send e-mail
        self.assertNotIn("SMTP", wait_step)
        refresh = text.index("git reset --hard FETCH_HEAD")
        self.assertTrue(order[1] < refresh < order[2])
        self.assertIn("continue-on-error: true", text[text.rindex("      - name:", 0, refresh):refresh])

    def test_existing_schedule_guard_and_failure_behaviour_are_unchanged(self):
        text = self.text()
        self.assertIn('cron: "*/5 * * * *"', text)
        self.assertIn("python nfl_calendar.py should-poll", text)
        self.assertIn("cancel-in-progress: false", text)
        self.assertIn("python tests/archive_integrity_gate.py", text)
        self.assertIn("SMTP_PASSWORD: ${{ secrets.SMTP_PASSWORD }}", text)
        timeout = int(next(l for l in text.splitlines() if l.strip().startswith("timeout-minutes:")).split(":")[1])
        self.assertGreaterEqual(timeout, self.old_timeout + 30)

    def test_manual_and_watchdog_runs_do_not_wait_unless_asked(self):
        text = self.text()
        self.assertIn("fast_lane:", text)
        self.assertIn("default: \"off\"", text)
        self.assertIn("vars.FAST_LANE != 'off'", text)
        self.assertEqual(text.count("vars.FAST_LANE != 'off'"), 2)       # wait step and follow-up decision
        self.assertIn("github.event_name == 'schedule' || inputs.fast_lane == 'on'", text)
        self.assertIn("gh workflow run update.yml --ref main -f fast_lane=on", text)


if __name__ == "__main__":
    unittest.main()
