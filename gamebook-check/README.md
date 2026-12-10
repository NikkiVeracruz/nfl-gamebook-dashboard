# Public gamebook check

The Cloudflare Worker lets visitors start or follow a search without signing in. A single Durable Object coordinates the five existing manual workflows. The workflows retain control of which games to search, how to verify reports, and what to publish.

Deploy from this directory to a production Cloudflare Workers account with Durable Objects enabled. Set the Worker secret `GAMEBOOK_ACTIONS_TOKEN` to a GitHub fine-grained credential with Actions write access to the NFL, NBA/WNBA, NHL and MLB dashboard repositories. The Worker uses the token to start and read runs. Keep the credential in the Worker secret store.

Set the `gamebook-check-endpoint` meta tag in `command-center/index.html` to the deployed HTTPS Worker URL ending in `/gamebook-check`. The Worker allows browser calls from the board's GitHub Pages origin. A deployment at another board origin needs the `BOARD_ORIGIN` Worker variable.

Verify from two browser sessions that both join the same search, that each league gets at most one workflow dispatch, and that the board reloads when the workflows finish. Visitors who click within five minutes after completion receive the most recent result. This limit caps how often the public endpoint can start another batch.
