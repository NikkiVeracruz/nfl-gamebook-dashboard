"""Offline tests for hourly read-only audit. Never call public APIs."""
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from zoneinfo import ZoneInfo

from missing_game_audit import audit, main, independent_games


class CurrentScheduleAuditTests(unittest.TestCase):
    @patch("missing_game_audit.independent_games")
    def test_detects_missing_nba_id_even_if_games_list_is_nonempty(self, schedule):
        schedule.return_value = {"1", "2"}
        warnings = audit("NBA", {"games": [
            {"id": "1", "date": "2026-11-22", "status": "Final"}]})
        self.assertTrue(any("MISSING GAME" in item for item in warnings))

    @patch("missing_game_audit.independent_games")
    def test_detects_wrong_nfl_matchup_even_with_matching_count(self, schedule):
        schedule.return_value = {("2026-11-22", "bears", "packers")}
        warnings = audit("NFL", {"games": [
            {"slug": "bears-at-lions-2026-reg-11", "date": "2026-11-22"}]})
        self.assertTrue(any("missing NFL matchups" in item for item in warnings))
        self.assertTrue(any("unmatched NFL matchups" in item for item in warnings))

    def test_offseason_has_no_current_game_requirement(self):
        self.assertEqual(audit("WNBA", {"offseason": True, "games": []}), [])

    @patch("missing_game_audit.fetch_json")
    def test_source_unavailable_exits_nonzero(self, fetch):
        fetch.side_effect = OSError("upstream unavailable")
        with self.assertRaises(SystemExit) as cm:
            main()
        self.assertEqual(cm.exception.code, 1)

    @patch("missing_game_audit.fetch_json")
    def test_mlb_scoreboard_asks_for_all_star_and_exhibition(self, fetch):
        fetch.return_value = {"dates": []}
        self.assertEqual(independent_games("MLB", "2026-07-14"), set())
        self.assertIn("A%2CE", fetch.call_args.args[0])


    @patch("missing_game_audit.fetch_json")
    def test_independent_scores_require_unambiguous_identity_and_final(self,fetch):
        from missing_game_audit import independent_score_discrepancies
        start="2026-11-28T20:00:00Z"
        game={"id":"1","status":"Final","label":"Boston Bruins @ Colorado Avalanche","start_time":start,"away_score":2,"home_score":3}
        event={"date":start,"status":{"type":{"state":"post","completed":True,"name":"STATUS_FINAL"}},"competitions":[{"competitors":[{"homeAway":"away","team":{"displayName":"Boston Bruins"},"score":"2"},{"homeAway":"home","team":{"displayName":"Colorado Avalanche"},"score":"4"}]}]}
        fetch.return_value={"events":[event]}
        self.assertEqual(len(independent_score_discrepancies("NHL","2026-11-28",[game])),1)
        fetch.return_value={"events":[event,event]}
        self.assertEqual(independent_score_discrepancies("NHL","2026-11-28",[game]),[])
        fetch.return_value={"events":[event]}
        self.assertEqual(independent_score_discrepancies("MLB","2026-11-28",[dict(game,doubleheader=True)]),[])

class PlannedBreakTests(unittest.TestCase):
    """DEC-016: a feed with no games passes only when the independent schedule also shows none."""
    NOW = datetime(2026, 12, 24, 17, 42, tzinfo=timezone.utc)
    FEED = {"window_dates": ["2026-12-23", "2026-12-24", "2026-12-25"], "games": []}

    @patch("missing_game_audit.independent_games")
    def test_empty_window_passes_when_schedule_agrees(self, schedule):
        schedule.return_value = set()
        self.assertEqual(audit("NHL", dict(self.FEED), self.NOW), [])
        self.assertEqual(schedule.call_count, 3)
        self.assertEqual([c.args for c in schedule.call_args_list],
                         [("NHL", "2026-12-23"), ("NHL", "2026-12-24"), ("NHL", "2026-12-25")])

    @patch("missing_game_audit.independent_games")
    def test_empty_window_fails_when_schedule_lists_a_game(self, schedule):
        schedule.side_effect = lambda league, day: {"2026020001"} if day == "2026-12-24" else set()
        warnings = audit("NHL", dict(self.FEED), self.NOW)
        self.assertEqual(len(warnings), 1)
        self.assertIn("2026-12-24", warnings[0])
        self.assertIn("POSSIBLE MISSING GAMES", warnings[0])

    @patch("missing_game_audit.independent_games")
    def test_empty_window_fails_when_schedule_unreachable(self, schedule):
        schedule.side_effect = OSError("upstream unavailable")
        warnings = audit("NHL", dict(self.FEED), self.NOW)
        self.assertEqual(len(warnings), 3)
        self.assertTrue(all("inconclusive" in item for item in warnings))

    @patch("missing_game_audit.independent_games")
    def test_empty_window_without_window_dates_still_fails(self, schedule):
        schedule.return_value = set()
        for feed in ({"games": []}, {"window_dates": [], "games": []}, {"window_dates": "2026-12-24", "games": []},
                     {"window_dates": ["2026-12-24", "2026-12-24"], "games": []},
                     {"window_dates": ["20261224"], "games": []}, {"window_dates": ["2026-13-45"], "games": []},
                     {"window_dates": [20261224], "games": []},
                     {"window_dates": [f"2026-12-{d:02d}" for d in range(10, 20)], "games": []}):
            with self.subTest(feed=feed):
                self.assertEqual(audit("NHL", feed, self.NOW), ["active feed has no dated games; cannot establish completeness"])
        schedule.assert_not_called()

    @patch("missing_game_audit.independent_games")
    def test_stale_window_that_misses_today_fails(self, schedule):
        schedule.return_value = set()
        stale = {"window_dates": ["2026-12-20", "2026-12-21", "2026-12-22"], "games": []}
        warnings = audit("NHL", stale, self.NOW)
        self.assertEqual(len(warnings), 1)
        self.assertIn("does not cover today", warnings[0])
        schedule.assert_not_called()

    @patch("missing_game_audit.independent_games")
    def test_window_rolls_at_3_am_eastern(self, schedule):
        schedule.return_value = set()
        # 06:00 UTC on Dec 25 is 1 AM Eastern: the board still treats Dec 24 as today.
        feed = {"window_dates": ["2026-12-23", "2026-12-24", "2026-12-25"], "games": []}
        self.assertEqual(audit("NHL", feed, datetime(2026, 12, 25, 6, 0, tzinfo=timezone.utc)), [])
        later = {"window_dates": ["2026-12-21", "2026-12-22", "2026-12-23"], "games": []}
        self.assertTrue(audit("NHL", later, datetime(2026, 12, 25, 6, 0, tzinfo=timezone.utc)))

    @patch("missing_game_audit.independent_games")
    def test_games_without_dates_are_never_an_empty_window(self, schedule):
        schedule.return_value = set()
        feed = {"window_dates": ["2026-12-23", "2026-12-24", "2026-12-25"], "games": [{"id": "1"}]}
        self.assertEqual(audit("NHL", feed, self.NOW), ["active feed has no dated games; cannot establish completeness"])
        schedule.assert_not_called()

    @patch("missing_game_audit.independent_games")
    def test_offseason_flag_still_skips_and_nonempty_feeds_unchanged(self, schedule):
        schedule.return_value = {"1"}
        self.assertEqual(audit("MLB", {"offseason": True, "window_dates": ["2026-12-24"], "games": []}, self.NOW), [])
        schedule.assert_not_called()
        warnings = audit("NBA", {"games": [{"id": "1", "date": "2026-12-23"}, {"id": "2", "date": "2026-12-23"}]}, self.NOW)
        self.assertTrue(any("UNMATCHED PUBLISHED GAME IDS" in item for item in warnings))

    @patch("missing_game_audit.independent_games")
    def test_nfl_feed_without_window_dates_keeps_old_behavior(self, schedule):
        schedule.return_value = set()
        self.assertEqual(audit("NFL", {"window_label": "Thursday to Wednesday", "games": []}, self.NOW),
                         ["active feed has no dated games; cannot establish completeness"])

    @patch("missing_game_audit.fetch_json")
    def test_main_exit_code_follows_the_planned_break_rule(self, fetch):
        # Whole-run check with canned answers: only the NHL feed is empty, and the NHL schedule agrees.
        today = datetime.now(timezone.utc).astimezone(ZoneInfo("America/New_York")).date()
        window = [(today + timedelta(days=i)).isoformat() for i in (-1, 0, 1)]
        def answer(url):
            if "api-web.nhle.com" in url:
                return {"games": []}
            return {"window_dates": window, "games": []}
        fetch.side_effect = answer
        import missing_game_audit
        with patch.dict(missing_game_audit.FEEDS, {"NHL": "https://example.invalid/nhl.json"}, clear=True):
            missing_game_audit.main()          # no SystemExit: nothing to flag
        def answer_with_game(url):
            if "api-web.nhle.com" in url:
                return {"games": [{"id": 2026020400}]}
            return {"window_dates": window, "games": []}
        fetch.side_effect = answer_with_game
        with patch.dict(missing_game_audit.FEEDS, {"NHL": "https://example.invalid/nhl.json"}, clear=True):
            with self.assertRaises(SystemExit) as cm:
                missing_game_audit.main()
            self.assertEqual(cm.exception.code, 1)


if __name__ == "__main__":
    unittest.main()
