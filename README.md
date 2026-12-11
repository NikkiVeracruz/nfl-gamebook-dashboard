# Five-League Official Gamebook Mega Board

A unified game and official-report reference board for customer-service agents, combining **NFL, NBA, WNBA, NHL, and MLB** data.

Five extra sections, **NCAA Men's Basketball**, **NCAA Women's Basketball**, **NCAA Football** (FBS and FCS), **NCAA Men's Hockey** and **NCAA Women's Hockey**, list games. Basketball and football games link to ESPN's own pages for each game; hockey games come from ESPN too, but ESPN gives them no game page, so a finished hockey game links to its box score on collegehockeyinc.com once that site has posted it, and has no link before then (owner decisions DEC-010 and DEC-011). They come from the separate [NCAA tracker](https://github.com/NikkiVeracruz/ncaa-stats-link-dashboard), are not official-report checks, and are not counted in the verified/partial/waiting totals (owner decisions DEC-006, DEC-008 and DEC-010). On the page the links are labelled plainly ("Game page", "Live game page", "Box score"), and each section carries the same kind of status tag as the league sections (MONITORING, OFFSEASON, PAUSED · NO GAMES, FEED UNAVAILABLE, MONITORING STATUS UNKNOWN), worked out only from the tracker's list (DEC-009). Code: `command-center/ncaa-board.js`. No other NCAA sport is on the board.

**[Open the Mega Board](https://nikkiveracruz.github.io/nfl-gamebook-dashboard/command-center/)**

## Project source of truth

- **[Master Project Register](PROJECT_REGISTER.md)** — the project mission, accepted requirements, implemented work, explicitly declined features, paused infrastructure, unapproved suggestions, unresolved requests, and known risks.
- **[Canonical machine-readable decision register](project/feature_registry.json)** — the data behind the readable master record. Future decisions and implementation changes should be captured here.
- **[Current governance monitoring status](project/STATUS.md)** — latest daily drift check across all five leagues, including completeness rules and backup/schedule safeguards.
- **[Governance monitor workflow](.github/workflows/project-governance-monitor.yml)** — daily scheduled monitoring that opens/updates a GitHub issue on detected drift or inconclusive source verification. Never changes approvals or source game archives.
- **[Forward-only policy and restoration procedure](FORWARD_ONLY_MODE.md)** — explains the user's latest direction, current/new complete-only archival, retired historical backfills, and backup branches.
- **[Independent document verification](document-verification/README.md)** — verification evidence and limitations.

## Change-control rules

**Explicit user decisions control the scope.** Do not interpret an assistant suggestion as approval. Once a user accepts, declines, defers or supersedes a proposal, update the canonical feature register with an ID and description. Change a feature's implementation state only when there is evidence in code, workflow runs or tests. The readable master document is generated automatically from JSON, so they cannot quietly disagree.

GitHub Actions detects drift and alerts via workflow failure and GitHub Issues, but it does **not** autonomously make product decisions or re-enable rejected features. A review by the assistant or a maintainer is required to reconcile the register to actual implemented changes.

The project is currently **forward-only**: current games remain visible, and only new/current completed games with the required official reports are saved in the active archive. Historical recovery scripts are retained but paused.
