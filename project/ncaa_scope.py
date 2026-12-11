#!/usr/bin/env python3
"""The one place that says where "NCAA" may appear on the Mega Board page.

History
- DEC-001 (Nov 22, 2026): the owner removed all NCAA boards from the Mega Board.
- DEC-006 (Dec 10, 2026): the owner explicitly approved ONE exception: NCAA
  basketball (men's and women's) and NCAA football (FBS and FCS) may be shown.
- DEC-008 (Dec 10, 2026): the owner asked for men's and women's basketball to be separate
  sections, like NBA and WNBA, so the wording rule allows "NCAA Men's Basketball" and
  "NCAA Women's Basketball". It is the same two sports; no new sport was approved.
- DEC-010 (Dec 10, 2026): the owner asked to start implementing NCAA hockey. Men's and women's
  hockey are separate sections, like basketball, so the wording rule also allows
  "NCAA Men's Hockey" and "NCAA Women's Hockey". The bare words "NCAA Hockey" stay rejected.
  NCAA volleyball, baseball and every other NCAA sport stay excluded
  until the owner says otherwise.

Three automatic checks use this file (the pre-merge safety workflow, the
search-safety workflow and the daily drift monitor), so they cannot disagree.

What this check can and cannot do: it stops the page from naming any NCAA sport
other than the approved ones (basketball, football and hockey), in any
capitalisation. It cannot judge meaning. The board code itself also only accepts
the approved feed categories, and that is covered by its own tests.

Usage: python project/ncaa_scope.py command-center/index.html
"""
import re
import sys
from pathlib import Path

# Words a visitor can read on the page. Exact capitalisation.
# DEC-008 (2026-12-10): men's and women's basketball are separate sections, so the earlier single
# name "NCAA Basketball" is no longer allowed.
# DEC-010 (2026-12-10): men's and women's hockey are added, as separate sections.
ALLOWED_TEXT = ("NCAA Men's Basketball", "NCAA Women's Basketball", "NCAA Football",
                "NCAA Men's Hockey", "NCAA Women's Hockey")
# Names used by the code and links. These never show on the page as words.
ALLOWED_CODE = ("ncaa-board.js", "ncaa-stats-link-dashboard", "MegaNcaa")


def ncaa_scope_problems(text):
    """Return a list of plain-language problems; an empty list means in scope."""
    remainder = str(text)
    for token in ALLOWED_TEXT + ALLOWED_CODE:
        remainder = remainder.replace(token, " ")
    problems = []
    for found in re.finditer(r"ncaa", remainder, re.IGNORECASE):
        start = max(0, found.start() - 25)
        snippet = " ".join(remainder[start:found.end() + 25].split())
        problems.append("NCAA mentioned outside the approved basketball, football and hockey "
                        "wording: ..." + snippet + "...")
    return problems


def assert_ncaa_scope(text, name="page"):
    problems = ncaa_scope_problems(text)
    if problems:
        raise ValueError(name + ": " + "; ".join(problems[:3]))
    return "NCAA limited to the approved basketball, football and hockey wording"


def main(argv):
    if not argv:
        print("usage: ncaa_scope.py FILE [FILE ...]", file=sys.stderr)
        return 2
    failed = False
    for name in argv:
        try:
            print("PASS " + name + ": " + assert_ncaa_scope(
                Path(name).read_text(encoding="utf-8"), name))
        except ValueError as error:
            failed = True
            print("FAIL " + str(error))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
