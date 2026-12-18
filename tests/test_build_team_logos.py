"""Tests for tools/build_team_logos.py: the builder that makes command-center/team-logos-data.js.
They use made-up ESPN answers only; nothing here touches the internet."""
import json
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import build_team_logos as b  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def team(name="Atlanta Hawks", nick="Hawks", code="ATL", league="nba", extra=None):
    logos = [
        {"href": "https://a.espncdn.com/i/teamlogos/%s/500/%s.png" % (league, code.lower()), "rel": ["full", "default"]},
        {"href": "https://a.espncdn.com/i/teamlogos/%s/500-dark/%s.png" % (league, code.lower()), "rel": ["full", "dark"]},
        {"href": "https://a.espncdn.com/i/teamlogos/%s/500/scoreboard/%s.png" % (league, code.lower()), "rel": ["full", "scoreboard"]},
    ]
    return {"displayName": name, "name": nick, "abbreviation": code, "logos": logos + (extra or [])}


class TeamRows(unittest.TestCase):
    def test_a_normal_team_gets_a_row_with_both_pictures(self):
        row, why = b.team_entry(team())
        self.assertIsNone(why)
        self.assertEqual(row, ["Atlanta Hawks", "Hawks", "ATL", "/i/teamlogos/nba/500/atl.png", "/i/teamlogos/nba/500-dark/atl.png"])

    def test_only_espn_picture_addresses_are_accepted(self):
        for href in ["http://a.espncdn.com/x.png", "https://evil.example/x.png", "https://a.espncdn.com/x.png?size=9",
                     "https://a.espncdn.com/x.svg", "https://a.espncdn.com.evil.example/x.png", None, 5, "javascript:alert(1)"]:
            self.assertIsNone(b._tail(href), href)
        self.assertEqual(b._tail("https://a.espncdn.com/i/teamlogos/nba/500/atl.png"), "/i/teamlogos/nba/500/atl.png")

    def test_a_missing_dark_logo_uses_the_normal_one_and_the_reverse(self):
        only_normal = team(); only_normal["logos"] = only_normal["logos"][:1]
        self.assertEqual(b.team_entry(only_normal)[0][3:], ["/i/teamlogos/nba/500/atl.png"] * 2)
        only_dark = team(); only_dark["logos"] = only_dark["logos"][1:2]
        self.assertEqual(b.team_entry(only_dark)[0][3:], ["/i/teamlogos/nba/500-dark/atl.png"] * 2)

    def test_a_team_with_no_usable_logo_is_reported_not_fatal(self):
        for bad in [{"displayName": "No Logo", "logos": []}, {"displayName": "Wrong Host", "logos": [{"href": "https://evil.example/a.png", "rel": ["default"]}]},
                    {"displayName": ""}, None, 7, "text", []]:
            row, why = b.team_entry(bad)
            self.assertIsNone(row)
            self.assertTrue(why)

    def test_one_bad_team_never_stops_the_next_team(self):
        teams = [team("Zeta Zebras", "Zebras", "ZEB"), {"displayName": "Broken", "logos": "oops"}, None, 5,
                 team("Alpha Ants", "Ants", "ANT"), {"displayName": "No Logo", "logos": []}, team("Mid Moles", "Moles", "MOL")]
        rows, skipped = b.build_league(teams)
        self.assertEqual([r[0] for r in rows], ["Alpha Ants", "Mid Moles", "Zeta Zebras"])
        self.assertEqual(len(skipped), 4)


class Output(unittest.TestCase):
    def test_the_written_file_holds_exactly_the_data(self):
        data = {"pro": {"NBA": [["Atlanta Hawks", "Hawks", "ATL", "/i/teamlogos/nba/500/atl.png", "/i/teamlogos/nba/500-dark/atl.png"]]},
                "collegeExtra": {"22": ["/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default.png", "/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default-dark.png"]}}
        text = b.render_js(data, "2026-12-18")
        self.assertIn("2026-12-18", text)
        body = re.search(r"var data = (.*);\n  if", text).group(1)
        self.assertEqual(json.loads(body), data)

    def test_the_committed_file_is_one_the_builder_could_have_made(self):
        text = (ROOT / "command-center" / "team-logos-data.js").read_text(encoding="utf-8")
        data = json.loads(re.search(r"var data = (.*);\n  if", text).group(1))
        self.assertEqual(sorted(data), ["collegeExtra", "pro"])
        self.assertEqual(sorted(data["pro"]), sorted(b.LEAGUES))
        self.assertEqual({k: len(v) for k, v in data["pro"].items()}, {"NFL": 32, "NBA": 30, "WNBA": 15, "NHL": 32, "MLB": 30})
        for rows in data["pro"].values():
            for row in rows:
                self.assertEqual(len(row), 5)
                self.assertTrue(row[3].startswith("/") and row[4].startswith("/"))
        for number, pair in data["collegeExtra"].items():
            self.assertRegex(number, r"^\d{1,7}$")
            for path in pair:
                self.assertRegex(path, r"^/guid/[0-9a-f-]{36}/logos/[A-Za-z0-9._-]+\.png$")


class College(unittest.TestCase):
    def test_team_numbers_come_from_the_trackers_list_and_odd_records_are_skipped(self):
        feed = {"current": [
            {"sports": ["MBB"], "team_ids": {"home": "2529", "away": "2349"}},
            {"sports": ["WBB"], "team_ids": {"home": "2349", "away": "12/../3"}},
            {"sports": ["VB"], "team_ids": {"home": "9", "away": "10"}},          # not an approved section
            {"sports": ["FBS"], "team_ids": None}, None, "text", {"sports": "MBB"},
        ], "archive": [{"sports": ["MIH"], "team_ids": {"home": "77", "away": ""}}]}
        found = b.college_teams(feed)
        self.assertEqual(found, {"2529": {"MBB"}, "2349": {"MBB", "WBB"}, "77": {"MIH"}})
        self.assertEqual(b.college_teams(None), {})
        self.assertEqual(b.college_teams({"current": "x"}), {})

    def test_a_different_picture_is_accepted_only_if_it_is_ESPNs_own_guid_picture(self):
        good = {"team": {"logos": [
            {"href": "https://a.espncdn.com/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default.png", "rel": ["full", "default"]},
            {"href": "https://a.espncdn.com/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default-dark.png", "rel": ["full", "dark"]}]}}
        self.assertEqual(b.alternate_from_team_record(good), [
            "/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default.png", "/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default-dark.png"])
        for bad in [None, {}, {"team": {}}, {"team": {"logos": []}}, {"team": {"logos": [{"href": "https://a.espncdn.com/i/teamlogos/ncaa/500/9.png", "rel": ["default"]}]}},
                    {"team": {"logos": [{"href": "https://evil.example/guid/a386d410-eb7a-ea4b-920a-0c3856a57f3d/logos/default.png", "rel": ["default"]}]}}, {"team": {"logos": ["x", 5]}}]:
            self.assertIsNone(b.alternate_from_team_record(bad))


if __name__ == "__main__":
    unittest.main()
