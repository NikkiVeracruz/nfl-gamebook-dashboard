"""Offline tests for actual document verification and archive nonmutation."""
import io
import tempfile
import unittest
from datetime import date, datetime, timezone, timedelta
from pathlib import Path
from unittest.mock import patch

from pypdf import PdfWriter
from document_level_verification import (
    archive_documents, bounded_get, fresh, inspect_nhl, inspect_pdf,
    make_report, valid_url, inspect_mlb, pdf_date_match, select_due, score_rows, compare_pdf_score, slugs_from_label,
)


def sample(**kwargs):
    base = {"league": "NBA", "id": "401900001", "kind": "PDF",
            "date": "2026-11-05", "label": "Boston Celtics @ Denver Nuggets",
            "url": "https://statsdmz.nba.com/pdfs/20261105/20261105_BOSDEN_book.pdf",
            "key": "NBA:401900001:PDF"}
    base.update(kwargs)
    return base


class DocumentVerificationTests(unittest.TestCase):
    def test_january_playoffs_and_next_nfl_season_keep_game_identity(self):
        for day, slug in (
            ("2027-01-17", "bears-at-lions-2026-post-2"),
            ("2027-09-12", "bears-at-lions-2027-reg-1"),
        ):
            with self.subTest(day=day):
                game = {"slug": slug, "date": day, "status": "Final",
                        "pdf_url": "https://static.www.nfl.com/gamebook.pdf"}
                today = date.fromisoformat(day) + timedelta(days=3)
                linked, missing = archive_documents("NFL", [game], today)
                self.assertEqual(missing, [])
                self.assertEqual(slugs_from_label(linked[0]), ("bears", "lions"))
                report = make_report(linked, missing, {}, {}, datetime.now(timezone.utc), today)
                self.assertEqual(report["scope"]["game_dates_through"], day)

    def test_only_final_old_games_require_documents(self):
        games = [{"id": "one", "date": "2026-07-25", "status": "Final", "label": "A @ B"},
                 {"id": "two", "date": "2026-11-23", "status": "Scheduled", "label": "A @ B"},
                 {"id": "three", "date": "2026-11-22", "status": "Final", "label": "A @ B"}]
        links, missing = archive_documents("WNBA", games, date(2026, 11, 23))
        self.assertEqual(links, [])
        self.assertEqual([i["id"] for i in missing], ["one"])

    def test_international_hockey_not_required_as_regular_nhl_reports(self):
        games = [{"id": "2025090001", "date": "2026-02-11",
                  "status": "FINAL", "competition": "international_hockey"}]
        links, missing = archive_documents("NHL", games, date(2026, 11, 23))
        self.assertEqual((links, missing), ([], []))

    def test_nhl_club_game_requires_both_report_types(self):
        games = [{"id": "2026010002", "date": "2026-09-19", "status": "FINAL",
                  "gs_url": "https://www.nhl.com/scores/htmlreports/20262027/GS010002.HTM"}]
        links, missing = archive_documents("NHL", games, date(2026, 11, 23))
        self.assertEqual([i["kind"] for i in links], ["GS"])
        self.assertEqual([i["kind"] for i in missing], ["ES"])

    def test_only_expected_official_urls_are_accepted(self):
        self.assertTrue(valid_url(sample()))
        self.assertFalse(valid_url(sample(url="https://evil.example/game.pdf")))
        self.assertFalse(valid_url(sample(url="http://statsdmz.nba.com/pdf.pdf")))
        nhl = {"league": "NHL", "id": "2026010002", "kind": "GS",
               "url": "https://www.nhl.com/scores/htmlreports/20262027/GS010002.HTM"}
        self.assertTrue(valid_url(nhl))
        self.assertFalse(valid_url({**nhl, "url": nhl["url"].replace("GS", "ES")}))

    def test_extensionless_official_packers_gamebook_url(self):
        item=sample(league="NFL",id="packers-at-rams-2026-reg-12",url="https://static.clubs.nfl.com/image/upload/packers/abc")
        self.assertTrue(valid_url(item))
        self.assertFalse(valid_url(dict(item,url="https://static.clubs.nfl.com/image/upload/unknown/abc")))
        self.assertFalse(valid_url(dict(item,url=item["url"]+"?untrusted=1")))

    def test_invalid_pdf_is_not_reported_verified(self):
        status, detail = inspect_pdf(sample(), b"<html>access denied</html>")
        self.assertEqual(status, "invalid_format")

    def test_parseable_pdf_without_team_or_date_is_not_claimed_matched(self):
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        body = io.BytesIO()
        writer.write(body)
        status, detail = inspect_pdf(sample(), body.getvalue())
        self.assertEqual(status, "readable_identity_unconfirmed")

    def test_nfl_short_date_formats_are_recognized(self):
        self.assertTrue(pdf_date_match("Thursday 9/10/26", "2026-09-10"))
        self.assertTrue(pdf_date_match("Thursday September 10, 2026", "2026-09-10"))
        self.assertFalse(pdf_date_match("Thursday 9/11/26", "2026-09-10"))

    def test_nhl_wrong_report_type_rejected(self):
        item = {"kind": "GS", "id": "2026020384"}
        status, _ = inspect_nhl(item, b"<html>Event Summary</html>")
        self.assertEqual(status, "invalid_report_content")
        status, _ = inspect_nhl(item, b"<html>Game Summary</html>")
        self.assertEqual(status, "verified_report")

    def test_due_selection_retries_unconfirmed_without_starving_unseen(self):
        now = datetime(2026, 11, 23, tzinfo=timezone.utc)
        items = [sample(key=f"NBA:{n}:PDF", id=str(n)) for n in range(10)]
        retry = items[0]
        previous = {retry["key"]: {
            "url": retry["url"], "status": "readable_identity_unconfirmed",
            "checked_at": (now - timedelta(days=2)).isoformat()}}
        chosen, count = select_due(items, previous, now, limit=5)
        self.assertEqual(count, 10)
        self.assertEqual(chosen[0]["key"], retry["key"])
        self.assertEqual(len(chosen), 5)
        self.assertTrue(any(it["key"] != retry["key"] for it in chosen))

    def test_stale_or_changed_url_rechecked(self):
        item = sample()
        now = datetime(2026, 11, 23, tzinfo=timezone.utc)
        fresh_record = {"url": item["url"], "status": "verified_match", "content_sha256":"baseline",
                        "checked_at": (now - timedelta(days=2)).isoformat()}
        self.assertTrue(fresh(fresh_record, item, now))
        self.assertFalse(fresh({**fresh_record, "url": "https://different.example"}, item, now))
        self.assertFalse(fresh({**fresh_record, "status": "source_unavailable"}, item, now))

    def test_report_purges_out_of_scope_legacy_evidence_and_counts_pending(self):
        item = sample()
        older = {"results": {"NFL:old:PDF": {"status": "verified_match", "url": "x"}}}
        report = make_report([item], [], older, {}, datetime(2026, 11, 23, tzinfo=timezone.utc))
        self.assertEqual(report["summary"]["linked"], 1)
        self.assertEqual(report["summary"]["statuses"]["not_yet_checked"], 1)
        self.assertNotIn("NFL:old:PDF", report["results"])

    @patch("document_level_verification.fetch_json")
    def test_mlb_inspects_actual_stats_structure(self, fetch):
        item = {"league": "MLB", "id": "823543", "kind": "BOX"}
        fetch.return_value = {"gameData": {"game": {"pk": 823543}},
                              "liveData": {"boxscore": {"teams": {"home": {}, "away": {}}},
                                           "plays": {"allPlays": [{"about": {}}]}}}
        status, _ = inspect_mlb(item)
        self.assertEqual(status, "verified_official_stats")
        status, _ = inspect_mlb({**item, "kind": "PLAYS"})
        self.assertEqual(status, "verified_official_stats")
        fetch.return_value = {"gameData": {"game": {"pk": 823544}}}
        status, _ = inspect_mlb(item)
        self.assertEqual(status, "mismatched_game_id")


    def test_verified_content_revision_preserves_baseline_and_drops_old_urls(self):
        item=sample()
        now=datetime(2026,11,29,tzinfo=timezone.utc)
        prior={"results":{item["key"]:{"url":item["url"],"status":"verified_match","content_sha256":"a"}}}
        result=make_report([item],[],prior,{item["key"]:{"url":item["url"],"status":"source_unavailable"}},now)
        self.assertEqual(result["results"][item["key"]]["content_sha256"],"a")
        checked={item["key"]:{"url":item["url"],"status":"verified_match","content_sha256":"b"}}
        result=make_report([item],[],result,checked,now)
        self.assertEqual(result["results"][item["key"]]["content_change_count"],1)
        self.assertEqual(result["results"][item["key"]]["last_change_at"],now.isoformat())
        self.assertEqual(make_report([],[],result,{},now)["results"],{})

    def test_official_final_box_scores_and_wrong_identity(self):
        from unittest.mock import Mock
        nba=sample(date="2025-11-23",label="Miami Heat @ Philadelphia 76ers",
                   scoreboard_scores=[127,117])
        nba_text="""NATIONAL BASKETBALL ASSOCIATION OFFICIAL SCORER'S REPORT
FINAL BOX
Sunday, November 23, 2025
VISITOR: Miami Heat (11-6)
HOME: PHILADELPHIA 76ERS (9-7)
SCORE BY PERIOD 1 2 3 4 FINAL
Heat 37 34 28 28 127
76ERS 27 40 26 24 117"""
        self.assertEqual(score_rows(nba_text,nba),[127,117])
        self.assertIsNone(score_rows(nba_text,dict(nba,date="2025-11-24")))
        self.assertIsNone(score_rows(nba_text,dict(nba,label="Philadelphia 76ers @ Miami Heat")))
        self.assertIsNone(score_rows(nba_text.replace("FINAL BOX","1st QUARTER ONLY"),nba))
        self.assertIsNone(score_rows(nba_text.replace("28 127","28 128"),nba))
        reader=Mock()
        page=Mock()
        page.extract_text.return_value=nba_text
        reader.pages=[page]
        self.assertEqual(compare_pdf_score(nba,reader)["score_status"],"matched")
        result=compare_pdf_score(dict(nba,scoreboard_scores=[126,117]),reader)
        self.assertEqual(result["score_status"],"conflict")
        self.assertEqual(result["official_scores"],[127,117])
        self.assertEqual(compare_pdf_score(dict(nba,scoreboard_scores=None),reader)["score_status"],"scoreboard_score_unavailable")
        wnba=sample(league="WNBA",date="2025-09-14",label="Seattle Storm @ Las Vegas Aces",scoreboard_scores=[77,102])
        wnba_text="""WOMEN'S NATIONAL BASKETBALL ASSOCIATION OFFICIAL SCORER'S REPORT
FINAL BOX
Sunday, September 14, 2025
VISITOR: Seattle Storm (0-1)
HOME: LAS VEGAS ACES (1-0)
SCORE BY PERIOD 1 2 3 4 FINAL
Storm 12 13 27 25 77
ACES 22 23 31 26 102"""
        self.assertEqual(score_rows(wnba_text,wnba),[77,102])
        self.assertIsNone(score_rows(wnba_text,dict(wnba,league="NBA")))
        self.assertEqual(score_rows(wnba_text.replace("4 FINAL","4 OT FINAL").replace("25 77","25 6 83").replace("26 102","26 5 107"),wnba),[83,107])

    def test_nfl_official_score_table(self):
        item=sample(league="NFL",id="titans-at-jaguars-2024-reg-17",date="2024-12-29",scoreboard_scores=[13,20])
        text="""National Football League Game Summary
Date: Sunday, 12/29/2024
1 2 3 4 OT Total
VISITOR: Tennessee Titans 0 3 7 3 0 13
HOME: Jacksonville Jaguars 3 10 0 7 0 20
Scoring Plays"""
        self.assertEqual(score_rows(text,item),[13,20])
        self.assertIsNone(score_rows(text,dict(item,id="jaguars-at-titans-2024-reg-17")))
        self.assertIsNone(score_rows(text.replace("0 13","0 14"),item))
        self.assertIsNone(score_rows(text.replace("Total","Partial"),item))
        self.assertIsNone(score_rows(text.replace("Tennessee Titans","Houston Texans"),item))

    def test_new_fingerprints_and_changed_scores_are_due(self):
        now=datetime(2026,11,29,tzinfo=timezone.utc)
        item=sample(scoreboard_scores=[100,101])
        record={"url":item["url"],"status":"verified_match","checked_at":now.isoformat(),"score_status":"matched","scoreboard_scores":[100,101]}
        self.assertFalse(fresh(record,item,now))
        record["content_sha256"]="baseline"
        self.assertTrue(fresh(record,item,now))
        self.assertFalse(fresh(record,dict(item,scoreboard_scores=[101,102]),now))
        self.assertFalse(fresh(dict(record,score_status=None),item,now))

    @patch("document_level_verification.fetch_json")
    def test_basketball_scoreboard_fallback_requires_exact_final_id_and_teams(self,fetch):
        from document_level_verification import attach_scoreboard_finals
        item=sample(id="123",date="2026-11-25",label="Miami Heat @ Philadelphia 76ers")
        event={"id":"123","status":{"type":{"completed":True,"state":"post","name":"STATUS_FINAL"}},"competitions":[{"competitors":[{"homeAway":"away","score":"100","team":{"displayName":"Miami Heat"}},{"homeAway":"home","score":"105","team":{"displayName":"Philadelphia 76ers"}}]}]}
        fetch.return_value={"events":[event]}
        wrong=dict(item,id="456")
        reversed_game=dict(item,label="Philadelphia 76ers @ Miami Heat")
        attach_scoreboard_finals([item,wrong,reversed_game])
        self.assertEqual(item["scoreboard_scores"],[100,105])
        self.assertNotIn("scoreboard_scores",wrong)
        self.assertNotIn("scoreboard_scores",reversed_game)
        self.assertEqual(fetch.call_count,1)
        ambiguous=sample(id="123",date="2026-11-25",label="Miami Heat @ Philadelphia 76ers")
        fetch.return_value={"events":[event,event]}
        attach_scoreboard_finals([ambiguous])
        self.assertNotIn("scoreboard_scores",ambiguous)
        fetch.return_value={"events":[dict(event,status={"type":{"completed":False,"state":"in"}})]}
        attach_scoreboard_finals([ambiguous])
        self.assertNotIn("scoreboard_scores",ambiguous)

    @patch("document_level_verification.fetch_json")
    def test_nfl_scoreboard_fallback_exact_matchup_week_and_eastern_date(self,fetch):
        from document_level_verification import attach_scoreboard_finals
        item=sample(league="NFL",id="bengals-at-commanders-2026-reg-11",date="2026-11-23")
        event={"id":"123","date":"2026-11-24T01:15:00Z","season":{"year":2026,"type":2},"week":{"number":11},"status":{"type":{"completed":True,"state":"post","name":"STATUS_FINAL"}},"competitions":[{"competitors":[{"homeAway":"away","score":"21","team":{"name":"Bengals"}},{"homeAway":"home","score":"24","team":{"name":"Commanders"}}]}]}
        fetch.return_value={"events":[event]}
        wrong_week=dict(item,id="bengals-at-commanders-2026-reg-12")
        reversed_game=dict(item,id="commanders-at-bengals-2026-reg-11")
        old=dict(item,date="2026-11-18")
        wrong_day=dict(item,date="2026-11-24")
        attach_scoreboard_finals([item,wrong_week,reversed_game,old,wrong_day])
        self.assertEqual(item["scoreboard_scores"],[21,24])
        self.assertEqual(item["scoreboard_source"],"espn_exact_matchup_date")
        for invalid in (wrong_week,reversed_game,old,wrong_day):
            self.assertNotIn("scoreboard_scores",invalid)
        self.assertEqual(fetch.call_count,2)
        retry=dict(item)
        retry.pop("scoreboard_scores")
        fetch.return_value={"events":[event,event]}
        attach_scoreboard_finals([retry])
        self.assertNotIn("scoreboard_scores",retry)
        fetch.return_value={"events":[dict(event,status={"type":{"completed":False,"state":"in"}})]}
        attach_scoreboard_finals([retry])
        self.assertNotIn("scoreboard_scores",retry)

    def test_numbered_basketball_overtime_columns(self):
        for league,heading in (("NBA","NATIONAL BASKETBALL ASSOCIATION"),("WNBA","WOMEN'S NATIONAL BASKETBALL ASSOCIATION")):
            item=sample(league=league,date="2026-11-23",label="Example Tigers @ Example Lions")
            for count in (1,2,3,4):
                for style in ("prefix","suffix","numeric"):
                    columns=" ".join("OT"+str(i) if style=="prefix" else str(i)+"OT" if style=="suffix" else str(i+4) for i in range(1,count+1))
                    away=[20,20,20,20]+[10]*count
                    home=[20,20,20,20]+[10]*(count-1)+[8]
                    text=f"{heading} OFFICIAL SCORER'S REPORT\\nFINAL BOX\\nNovember 23, 2026\\nVISITOR: Example Tigers\\nHOME: Example Lions\\nSCORE BY PERIOD 1 2 3 4 {columns} FINAL\\nTigers "+" ".join(map(str,away+[sum(away)]))+"\\nLions "+" ".join(map(str,home+[sum(home)]))
                    text=text.replace("\\n","\n")
                    with self.subTest(league=league,count=count,style=style):
                        self.assertEqual(score_rows(text,item),[sum(away),sum(home)])
                        self.assertIsNone(score_rows(text.replace("Tigers ","Tigers 0 "),item))
                        self.assertIsNone(score_rows(text.replace("FINAL BOX","PARTIAL BOX"),item))
                        self.assertIsNone(score_rows(text.replace("November 23","November 24"),item))
                        self.assertIsNone(score_rows(text.replace(str(sum(home)),str(sum(home)+1)),item))

    def test_old_inconclusive_basketball_score_is_due_once(self):
        now=datetime(2026,11,29,tzinfo=timezone.utc)
        for league in ("NBA","WNBA"):
            item=sample(league=league,scoreboard_scores=[100,101])
            record={"url":item["url"],"status":"verified_match","content_sha256":"baseline","checked_at":now.isoformat(),"score_status":"official_score_unconfirmed","scoreboard_scores":[100,101]}
            self.assertFalse(fresh(record,item,now))
            self.assertTrue(fresh(dict(record,score_parser_version=2),item,now))
            self.assertTrue(fresh(dict(record,score_status="matched"),item,now))

if __name__ == "__main__":
    unittest.main()
