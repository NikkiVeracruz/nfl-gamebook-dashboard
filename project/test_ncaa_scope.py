"""Offline tests: NCAA may appear on the Mega Board only as basketball, football and hockey."""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "project"))
from ncaa_scope import assert_ncaa_scope, ncaa_scope_problems


class NcaaScopeTests(unittest.TestCase):
    def test_page_without_ncaa_passes(self):
        self.assertEqual(ncaa_scope_problems("<h2>NFL</h2><h2>MLB</h2>"), [])

    def test_approved_wording_and_code_names_pass(self):
        page = ('<script src="./ncaa-board.js"></script><h2>NCAA Men\'s Basketball</h2>'
                '<h2>NCAA Football</h2><a href="https://nikkiveracruz.github.io/'
                'ncaa-stats-link-dashboard/">tracker</a><script>MegaNcaa.render()</script>')
        self.assertEqual(ncaa_scope_problems(page), [])

    def test_the_old_single_basketball_name_is_no_longer_allowed(self):
        self.assertTrue(ncaa_scope_problems("<h2>NCAA Basketball</h2>"))

    def test_separate_mens_and_womens_basketball_wording_passes(self):
        page = "<h2>NCAA Men's Basketball</h2><h2>NCAA Women's Basketball</h2><h2>NCAA Football</h2>"
        self.assertEqual(ncaa_scope_problems(page), [])

    def test_separate_mens_and_womens_hockey_wording_passes(self):
        # DEC-010: hockey is approved, as two separate sections like basketball.
        page = ("<h2>NCAA Men's Basketball</h2><h2>NCAA Women's Basketball</h2><h2>NCAA Football</h2>"
                "<h2>NCAA Men's Hockey</h2><h2>NCAA Women's Hockey</h2>")
        self.assertEqual(ncaa_scope_problems(page), [])

    def test_hockey_only_in_the_two_approved_names(self):
        for text in ("NCAA Hockey", "ncaa men's hockey", "NCAA Mens Hockey", "NCAA Ice Hockey",
                     "NCAA Women's Ice Hockey", "NCAA Men's Hockey and NCAA Hockey",
                     "NCAA Men's Hockey NCAA Men's Volleyball"):
            with self.subTest(text=text):
                self.assertTrue(ncaa_scope_problems(text))

    def test_other_sports_are_still_rejected_in_the_new_style(self):
        for text in ("NCAA Men's Volleyball", "NCAA Women's Volleyball", "NCAA Men's Baseball",
                     "NCAA Women's Soccer", "ncaa men's basketball", "NCAA Mens Basketball",
                     "NCAA Men's Basketball and NCAA Women's Softball"):
            with self.subTest(text=text):
                self.assertTrue(ncaa_scope_problems(text))

    def test_every_other_ncaa_sport_is_rejected(self):
        for sport in ("Volleyball", "Baseball", "Softball", "Soccer", "Lacrosse", "Hockey"):  # bare "NCAA Hockey" is not an approved name
            with self.subTest(sport=sport):
                self.assertTrue(ncaa_scope_problems("<h2>NCAA " + sport + "</h2>"))

    def test_capitalisation_cannot_hide_a_mention(self):
        for text in ("ncaa volleyball", "Ncaa Hockey", "NCAA", "NCAA basketball", "ncaa football", "ncaa men's hockey"):
            with self.subTest(text=text):
                self.assertTrue(ncaa_scope_problems(text))

    def test_an_approved_phrase_does_not_excuse_a_second_mention(self):
        self.assertTrue(ncaa_scope_problems("NCAA Football and NCAA Volleyball"))
        self.assertTrue(ncaa_scope_problems("NCAA Basketball NCAA Volleyball"))

    def test_assert_raises_with_the_offending_text(self):
        with self.assertRaises(ValueError) as caught:
            assert_ncaa_scope("<h2>NCAA Volleyball</h2>", "page")
        self.assertIn("NCAA Volleyball", str(caught.exception))

    def test_current_mega_board_page_is_in_scope(self):
        html = (ROOT / "command-center" / "index.html").read_text(encoding="utf-8")
        self.assertEqual(ncaa_scope_problems(html), [])

    def test_all_three_automatic_checks_use_the_shared_rule(self):
        for path in (".github/workflows/pre-merge-safety.yml",
                     ".github/workflows/mega-search-safety.yml", "project/drift_monitor.py"):
            with self.subTest(path=path):
                text = (ROOT / path).read_text(encoding="utf-8")
                self.assertIn("ncaa_scope", text)
                self.assertNotRegex(text, r"""assert\s+['"]NCAA['"]\s+not\s+in""")
                self.assertNotIn('"NCAA" in board', text)

    def test_register_records_the_owner_decision_and_keeps_the_old_one(self):
        data = json.loads((ROOT / "project" / "feature_registry.json").read_text(encoding="utf-8"))
        rows = {r["id"]: r for r in data["features"]}
        # The Nov 22 removal of the OLD NCAA boards is still on record, unchanged.
        self.assertEqual((rows["DEC-001"]["decision"], rows["DEC-001"]["state"]),
                         ("declined", "removed"))
        self.assertIn("DEC-006", rows["DEC-001"]["notes"])
        # The Dec 10 decision is a separate, narrow exception.
        new = rows["DEC-006"]
        self.assertEqual(new["decision"], "accepted")
        # Dec 10, later: the owner asked for men's and women's basketball as separate sections.
        self.assertEqual(rows["DEC-008"]["decision"], "accepted")
        self.assertRegex(rows["DEC-008"]["summary"], r"(?i)own sections")
        self.assertRegex(new["summary"], r"(?i)basketball")
        self.assertRegex(new["summary"], r"(?i)football")
        self.assertRegex(new["notes"], r"(?i)hockey")
        self.assertRegex(new["notes"], r"(?i)volleyball")
        # Dec 10, later: the owner asked to start NCAA hockey (men's and women's, separate sections).
        self.assertEqual(rows["DEC-010"]["decision"], "accepted")
        self.assertRegex(rows["DEC-010"]["summary"], r"(?i)men's hockey")
        self.assertRegex(rows["DEC-010"]["summary"], r"(?i)women's hockey")
        self.assertRegex(rows["DEC-010"]["notes"], r"(?i)volleyball")
        self.assertEqual(data["project"]["supported_leagues"], ["NFL", "NBA", "WNBA", "NHL", "MLB"])


if __name__ == "__main__":
    unittest.main()
