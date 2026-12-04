"""Recheck a changed saved NFL report against the game itself."""
from document_level_verification import inspect


def verify_report(league, game, field, url):
    if league != "NFL" or field != "pdf_url":
        return False
    item = {"league": league, "id": game["slug"], "date": game["date"],
            "label": game["label"], "kind": "PDF", "url": url}
    result = inspect(item)
    return result["status"] == "verified_match" and result.get("score_status") != "conflict"
