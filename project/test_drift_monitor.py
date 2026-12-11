"""Offline regression tests for the scheduled project governance monitor."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "project"))
from drift_monitor import (
    REPO, LEGACY_WORKFLOWS, audit_archive, audit_backfill,
    audit_registry, audit_workflow_job_conditions, inspect, markdown, valid_archived_game,
)
from render_register import SOURCE

NCAA_MODULE = (ROOT / "command-center" / "ncaa-board.js").read_text(encoding="utf-8")


def sample_record(league):
    row = {"id": "123", "slug": "bears-at-bills-2026-reg-11",
           "date": "2026-11-23", "status": "Final", "label": "Away @ Home"}
    if league in ("NFL", "NBA", "WNBA"):
        row["pdf_url"] = "https://official.example/game.pdf"
    if league == "NHL":
        row.update(gs_url="https://www.nhl.com/GS", es_url="https://www.nhl.com/ES",
                   status="OFF")
    if league == "MLB":
        row.update(box_url="https://www.mlb.com/box",
                   plays_url="https://www.mlb.com/plays", link_verification="verified_api")
    return row


class DriftMonitorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.registry = json.loads(SOURCE.read_text(encoding="utf-8"))

    def test_archive_accepts_completed_documents_only(self):
        for league in REPO:
            with self.subTest(league=league):
                g = sample_record(league)
                self.assertIsNone(valid_archived_game(g, league, "2026-11-19"))
                self.assertEqual(audit_archive(league, {"games": [g]}, "2026-11-19"), 1)

    def test_missing_documents_and_old_records_are_detected(self):
        g = sample_record("NHL")
        g.pop("es_url")
        with self.assertRaises(ValueError):
            audit_archive("NHL", {"games": [g]}, "2026-11-22")
        g = sample_record("MLB")
        g["date"] = "2026-06-01"
        with self.assertRaises(ValueError):
            audit_archive("MLB", {"games": [g]}, "2026-11-22")

    def test_backfill_guard_and_no_schedule_required(self):
        audit_backfill("on:\n  workflow_dispatch:\nENABLE_HISTORICAL_BACKFILL", "ENABLE_HISTORICAL_BACKFILL")
        with self.assertRaises(ValueError):
            audit_backfill("on:\n  workflow_dispatch:\n  schedule:\n    - cron: '* * * * *'\nENABLE_HISTORICAL_BACKFILL",
                           "ENABLE_HISTORICAL_BACKFILL")
        with self.assertRaises(ValueError):
            audit_backfill("on:\n  workflow_dispatch:\n", "ENABLE_HISTORICAL_BACKFILL")

    def test_duplicate_job_if_is_rejected_before_repeated_error_emails(self):
        bad = ("name: dormant restoration\\njobs:\\n  restore:\\n"
               "    if: ${{ vars.ENABLE_HISTORICAL_BACKFILL == 'true' }}\\n"
               "    if: github.ref == 'refs/heads/main'\\n"
               "    runs-on: ubuntu-latest\\n").replace("\\n", "\n")
        with self.assertRaisesRegex(ValueError, "duplicate if condition"):
            audit_workflow_job_conditions(bad, "restore-nfl-nov-2025.yml")
        good = bad.replace("    if: github.ref == 'refs/heads/main'\\n".replace("\\n", "\n"), "")
        self.assertEqual(audit_workflow_job_conditions(good, "fixed.yml"), 1)

    def test_unapproved_feature_cannot_be_implemented(self):
        x = copy.deepcopy(self.registry)
        for row in x["features"]:
            if row["id"] == "IDEA-001":
                row["state"] = "implemented"
        with self.assertRaises(ValueError):
            audit_registry(x)

    def test_five_league_end_to_end_drift_detection_with_fake_sources(self):
        board = ("NFL NBA WNBA NHL MLB history-disclosure How to Use This Dashboard leagueFilter statusFilter "
                 "NCAA Men's Basketball NCAA Women's Basketball NCAA Football NCAA Men's Hockey NCAA Women's Hockey ncaa-board.js")
        paths = {("nfl-gamebook-dashboard", "command-center/ncaa-board.js"): NCAA_MODULE}
        for league, (repo, archive, live, backfill) in REPO.items():
            paths[(repo, archive)] = json.dumps({"games": [sample_record(league)]})
            paths[(repo, live)] = json.dumps({"games": []})
            paths[(repo, "forward_only.py")] = (
                self.registry["project"]["operating_policy"]["archive_start_date_by_league"][league]
                + "\nfilter_archive complete")
            paths[(repo, backfill)] = "workflow_dispatch:\nENABLE_HISTORICAL_BACKFILL"
        paths[("nfl-gamebook-dashboard", "command-center/index.html")] = board
        paths[("nfl-gamebook-dashboard", ".github/workflows/archive-2026-completeness.yml")] = (
            "workflow_dispatch:\nENABLE_HISTORICAL_BACKFILL")
        for repo, file in LEGACY_WORKFLOWS:
            paths[(repo, file)] = "ENABLE_HISTORICAL_BACKFILL"
        paths[("nfl-gamebook-dashboard", ".github/workflows/missing-game-audit.yml")] = "schedule:"
        paths[("nfl-gamebook-dashboard", ".github/workflows/document-level-verification.yml")] = "schedule:"
        def read(repo, path):
            return paths.get((repo, path), "# existing implementation evidence")
        ok = inspect(self.registry, read=read)
        self.assertEqual(ok["status"], "pass", ok["failures"])
        self.assertIn("PASS", markdown(ok))
        paths[("mlb-gamebook-dashboard", "archive.json")] = json.dumps({
            "games": [{**sample_record("MLB"), "link_verification": "needs_review"}]})
        fail = inspect(self.registry, read=read)
        self.assertEqual(fail["status"], "drift_or_inconclusive")
        self.assertTrue(any("MLB" in x for x in fail["failures"]))

    def test_daily_monitor_allows_only_ncaa_basketball_football_and_hockey(self):
        base = ("NFL NBA WNBA NHL MLB history-disclosure How to Use This Dashboard leagueFilter statusFilter "
                "NCAA Men's Basketball NCAA Women's Basketball NCAA Football NCAA Men's Hockey NCAA Women's Hockey ncaa-board.js")
        def central(board, module=None):
            def read(repo, path):
                if path == "command-center/ncaa-board.js":
                    return NCAA_MODULE if module is None else module
                return board if path == "command-center/index.html" else "# existing implementation evidence"
            result = inspect(self.registry, read=read)
            return next(x for x in result["checks"]
                        if x["check"] == "Central Mega Board basic functionality")
        self.assertEqual(central(base)["status"], "pass")
        for sport in ("Hockey", "Volleyball", "Baseball"):  # bare "NCAA Hockey" is not an approved name
            row = central(base + " NCAA Football NCAA " + sport)
            self.assertEqual(row["status"], "drift_or_inconclusive", sport)
            self.assertIn("NCAA", row["detail"])
        # Losing a section, or adding another sport to the board code, is drift too.
        self.assertEqual(central(base.replace("NCAA Football", ""))["status"], "drift_or_inconclusive")
        self.assertEqual(central(base.replace("NCAA Men's Hockey", ""))["status"], "drift_or_inconclusive")
        self.assertEqual(central(base.replace("NCAA Women's Hockey", ""))["status"], "drift_or_inconclusive")
        self.assertEqual(central(base, NCAA_MODULE.replace('sport: "MIH"', 'sport: "FCS"'))["status"], "drift_or_inconclusive", "a lost hockey category is drift")
        self.assertEqual(central(base.replace("NCAA Women's Basketball", ""))["status"], "drift_or_inconclusive")
        self.assertEqual(central(base.replace("NCAA Men's Basketball", "NCAA Basketball"))["status"], "drift_or_inconclusive")
        self.assertEqual(central(base, NCAA_MODULE.replace('sport: "FCS"', 'sport: "HKY"'))["status"],
                         "drift_or_inconclusive")
        self.assertEqual(central(base, NCAA_MODULE + '\n{ sport: "VB", label: "x" }')["status"],
                         "drift_or_inconclusive")


if __name__ == "__main__":
    unittest.main()
