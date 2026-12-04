"""A schedule outage cannot silently rotate away the NFL feed."""
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import archive
import monitor
import nfl_pending
import requests


class NFLScheduleAvailabilityTests(unittest.TestCase):
    def run_rollover(self, board):
        start, end = date(2026, 12, 3), date(2026, 12, 10)
        last_game = {"slug": "bears-at-lions-2026-reg-12", "date": "2026-11-29",
                     "label": "Bears at Lions"}
        prior = {"games": [last_game], "updated_at": "2026-11-29T09:00:00Z"}
        state = {"notified": {}, "last_checked_at": "2026-11-29T09:00:00Z"}
        with tempfile.TemporaryDirectory() as folder:
            feed = Path(folder) / "gamebooks.json"
            state_file = Path(folder) / "monitor-state.json"
            feed.write_text(json.dumps(prior))
            state_file.write_text(json.dumps(state))
            with patch.object(monitor, "OUT", feed), patch.object(monitor, "STATE", state_file), \
                 patch.object(monitor, "window", return_value=(start, end)), \
                 patch.object(monitor, "datetime", wraps=monitor.datetime) as clock, \
                 patch.object(archive, "load_payload", side_effect=[prior, {"games": []}]), \
                 patch.object(nfl_pending, "pending_games", return_value={}), \
                 patch.object(nfl_pending, "read_board", side_effect=board), \
                 patch.object(monitor, "get", side_effect=requests.ConnectionError("NFL.com offline")), \
                 patch.object(monitor, "protect_current_feed_before_update") as protect, \
                 patch.object(monitor, "recover_older_missing_pdfs"), \
                 self.assertLogs("nfl-gamebooks", level="INFO"):
                clock.now.side_effect = lambda tz: monitor.datetime.fromisoformat(
                    "2026-12-03T19:00:00+00:00"
                ).astimezone(tz)
                monitor.main()
            return prior, state, json.loads(feed.read_text()), json.loads(state_file.read_text()), protect.call_count

    def test_outage_keeps_previous_feed_and_heartbeat(self):
        def failed_board(*args):
            raise requests.ConnectionError("ESPN offline")

        prior, old_state, feed, state, protected = self.run_rollover(failed_board)
        self.assertEqual(feed["games"], prior["games"])
        self.assertEqual(feed["updated_at"], prior["updated_at"])
        self.assertIn("Showing the last available listings", feed["warning"])
        self.assertEqual(state, old_state)
        self.assertEqual(protected, 0)

    def test_confirmed_empty_window_rotates_and_advances_heartbeat(self):
        prior, old_state, feed, state, protected = self.run_rollover(lambda *_: [])
        self.assertEqual(feed["games"], [])
        self.assertNotIn("warning", feed)
        self.assertNotEqual(feed["updated_at"], prior["updated_at"])
        self.assertNotEqual(state["last_checked_at"], old_state["last_checked_at"])
        self.assertEqual(protected, 1)
