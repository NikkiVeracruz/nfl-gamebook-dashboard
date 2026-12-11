# Game-night fast lane (all five leagues)

**Approved December 10, 2026** (owner: "Yes, please implement the game-night fast lane for each sport.").
Applies to the NFL / Mega Board, NBA and WNBA, NHL and MLB repositories.

## The problem it solves

Official reports are usually posted at about the time a game ends, but the board showed them later:

- **NFL:** the league posts a gamebook roughly 3 to 3.5 hours after kickoff (measured 2.9 to 4.1 hours over 30 games since Nov 26). The board showed it a median of **30 minutes later** (average 36, worst 80). Thursday night's Vikings at Patriots gamebook was posted at 11:25 PM ET and reached the board 38 minutes later.
- **Why:** each league's monitor is set to run every five minutes, but GitHub starts scheduled runs "when it has capacity". Since Dec 3 the real gap between NFL checks was a median of **66 minutes** (90th percentile 103, longest 147).
- **NBA and NHL:** the reports were already posted by the time the board first showed "Final" (67 of 69 NBA games, 92 of 92 NHL games), so the delay there is purely how often the board looks.

## What the fast lane does

Just before the normal monitor runs, the fast lane looks at the current feed. If a game is in its "finishing" window and its official report is still missing, it **waits and checks the source read-only** (about once a minute; every two minutes for NFL). As soon as the report exists it hands over to the normal monitor, archive and publish steps, which are unchanged. When a run finishes and more games are still finishing, it asks for one follow-up run, so watching continues through a whole game night.

| League | Watches a game from | until | Checks | What counts as "found" |
|---|---|---|---|---|
| NFL | 2 h after kickoff | 6 h after | every 2 min, only after ESPN says the game is final | the official gamebook PDF on NFL.com |
| NBA, WNBA | 1 h 45 min after start | 6 h after | every minute, only for finished games | the official PDF on the league's report host |
| NHL | 1 h 45 min after start | 6 h after | every minute, only when the game is ending or over | Game Summary or Event Summary page |
| MLB | 10 min before first pitch | 90 min after | every 90 sec | box-score and play-by-play links confirmed by MLB's data |

The NFL, NBA and NHL windows come from the measurements above. **MLB and WNBA are in the offseason, so they could not be measured; they use the same method with conservative windows and were rehearsed on real finished 2026 games.**

## What it does not change

- The five-minute schedules, idle-day pausing, the daily calendar, the backup watchdogs and the nightly recovery runs.
- Report verification, the archive, and the "never lose a report" integrity check before every publish.
- GitHub failure e-mails. The fast lane never sends e-mail and has no access to secrets.
- A manual "Run workflow" click still checks immediately, without waiting (unless you switch **fast_lane** to **on**).

## Safety rules

- **Read-only:** it never writes the feed, archive or state files.
- **Fail-open:** any error means "stop waiting and run the normal monitor".
- **Bounded:** one wait lasts at most 20 minutes (15 for MLB), so during a game window the normal monitor still runs at least about every 25 minutes (the real gap before was a median of 66). Follow-ups are only requested while a game is inside its window and only after the previous report was confirmed on the board.
- **Polite to the sources:** one light status request per check, plus a request only for a report that is actually due. Reports already found are never asked for again.

## Limits

- It cannot beat the league. If the NFL posts a gamebook late, the board is late too.
- GitHub still has to start at least one run during the window. Since the longest gap seen was 147 minutes and each window is 4 hours or more, this is very likely but not guaranteed.
- The NFL sometimes replaces a night game's gamebook with a newer upload the next morning (same document, new version stamp; seen on two games, about 7.6 hours later). The board keeps the first link, which still opens.

## How to turn it off

In the repository: **Settings → Secrets and variables → Actions → Variables → New repository variable**, name `FAST_LANE`, value `off`. Waiting and follow-ups stop immediately; everything else keeps running as before. Delete the variable to turn it back on.

## Where the code is

`fast_lane.py` in each repository (the shared engine plus that league's check), tested by `tests/test_fast_lane.py` and run by the pre-merge safety workflow. The board's "usually posts about…" note on waiting cards lives in `command-center/report-status.js`.
