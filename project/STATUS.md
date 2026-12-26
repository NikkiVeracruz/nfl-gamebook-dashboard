# Mega Board — Project Governance Monitor

**Latest observation:** 2026-12-26T16:52:21.336198+00:00

**Outcome:** DRIFT OR INCONCLUSIVE — manual investigation needed

This monitor never changes game data, archive contents, feature approvals, or user preferences. An unreachable source is not counted as a pass.

| Check | Result | Detail |
|---|---|---|
| Canonical user decisions | pass | 100 tracked decisions/requirements |
| Readable register matches JSON | pass | Generated Markdown matches |
| Exactly five supported leagues | pass | NFL NBA WNBA NHL MLB |
| NFL forward-only archive, current feed and backup | drift_or_inconclusive | nfl-gamebook-dashboard/forward_only.py: source inaccessible or malformed: HTTP Error 503: Backend.max_conn reached |
| NBA forward-only archive, current feed and backup | pass | 217 complete retained games; live feed valid; backfill gated; backup present |
| WNBA forward-only archive, current feed and backup | drift_or_inconclusive | nba-gamebook-dashboard/forward_only.py: source inaccessible or malformed: HTTP Error 503: Backend.max_conn reached |
| NHL forward-only archive, current feed and backup | drift_or_inconclusive | nhl-gamebook-dashboard/archive.json: source inaccessible or malformed: HTTP Error 503: Backend.max_conn reached |
| MLB forward-only archive, current feed and backup | pass | 0 complete retained games; live feed valid; backfill gated; backup present |
| Central Mega Board basic functionality | pass | Five league filters, archive/current separation and help are present; NCAA limited to the approved basketball, football and hockey wording; the five sections cover men's and women's basketball, FBS/FCS football and men's and women's hockey only |
| Approvals and auditing workflow modes | drift_or_inconclusive | nfl-gamebook-dashboard/.github/workflows/restore-nfl-2026-season.yml: source inaccessible or malformed: HTTP Error 503: Backend.max_conn reached |
| Implementation evidence files still present | drift_or_inconclusive | nfl-gamebook-dashboard/tests/test_build_team_logos.py: nfl-gamebook-dashboard/tests/test_build_team_logos.py: source inaccessible or malformed: HTTP Error 503: Backend.max_conn reached / ncaa-stats-link-dashboard/tests/test_hockey_site_links.py: ncaa-stats-link-dashboard/tests/test_hockey_site_links.py: source inaccessible or malformed: HTTP Error  |

**Findings requiring attention:** 5.

[Open the master register](../PROJECT_REGISTER.md) or [the canonical JSON](feature_registry.json).
