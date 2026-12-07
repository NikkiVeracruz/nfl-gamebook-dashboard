const OWNER = "NikkiVeracruz";
const BOARD_ORIGIN = "https://nikkiveracruz.github.io";
const COOLDOWN_MS = 5 * 60_000;
const POLL_MS = 15_000;
const MAX_SEARCH_MS = 30 * 60_000;
const WORKFLOWS = [
  ["NFL", "nfl-gamebook-dashboard", "nfl-manual-update.yml"],
  ["NBA", "nba-gamebook-dashboard", "manual-nba.yml"],
  ["WNBA", "nba-gamebook-dashboard", "manual-wnba.yml"],
  ["NHL", "nhl-gamebook-dashboard", "manual-nhl.yml"],
  ["MLB", "mlb-gamebook-dashboard", "manual-mlb.yml"],
];

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowedOrigin = env.BOARD_ORIGIN || BOARD_ORIGIN;
    const headers = {
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Vary": "Origin",
      "Cache-Control": "no-store",
    };
    if (origin !== allowedOrigin) return new Response(null, { status: 403 });
    if (new URL(request.url).pathname !== "/gamebook-check") {
      return new Response(null, { status: 404, headers });
    }
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (!["GET", "POST"].includes(request.method)) {
      return new Response(null, { status: 405, headers });
    }
    const response = await env.SEARCH.getByName("mega-board").fetch(request);
    headers["Content-Type"] = "application/json";
    return new Response(response.body, { status: response.status, headers });
  },
};

export class GamebookSearch {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.token = env.GAMEBOOK_ACTIONS_TOKEN;
  }

  async fetch(request) {
    const id = new URL(request.url).searchParams.get("id");
    if (request.method === "GET") {
      const search = id && await this.storage.get("search:" + id);
      return search ? this.view(search) : Response.json({}, { status: 404 });
    }

    const search = await this.storage.transaction(async txn => {
      const previousId = await txn.get("current");
      const previous = previousId && await txn.get("search:" + previousId);
      const now = Date.now();
      if (previous && (!previous.finishedAt || now < previous.finishedAt + COOLDOWN_MS)) {
        return previous;
      }
      const next = {
        id: crypto.randomUUID(),
        startedAt: now,
        jobs: WORKFLOWS.map(([league]) => ({ league, state: "queued" })),
      };
      // Keep the previous result available for browsers still polling it.
      const older = await txn.get("previous");
      if (older) await txn.delete("search:" + older);
      if (previous) await txn.put("previous", previousId);
      await txn.put("current", next.id);
      await txn.put("search:" + next.id, next);
      await txn.setAlarm(now);
      return next;
    });
    return this.view(search);
  }

  view(search) {
    return Response.json({
      id: search.id,
      status: search.finishedAt ? "complete" : "checking",
      failedLeagues: search.jobs.filter(job => job.state === "failed").map(job => job.league),
    });
  }

  async github(path, body) {
    const response = await fetch("https://api.github.com/repos/" + OWNER + "/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + this.token,
        "Content-Type": "application/json",
        "User-Agent": "mega-board-gamebook-check",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("GitHub returned " + response.status);
    return response.json();
  }

  async alarm() {
    const id = await this.storage.get("current");
    if (!id) return;
    const key = "search:" + id;
    const search = await this.storage.get(key);
    if (!search || search.finishedAt) return;

    // Persist dispatch intent before network I/O. After an interrupted alarm, never
    // blindly repeat a dispatch that GitHub may already have accepted.
    const dispatch = search.jobs.filter(job => job.state === "queued");
    for (const job of dispatch) job.state = "dispatching";
    await this.storage.put(key, search);
    await Promise.all(search.jobs.map(async (job, index) => {
      const [, repo, workflow] = WORKFLOWS[index];
      if (job.state === "succeeded" || job.state === "failed") return;
      if (Date.now() >= search.startedAt + MAX_SEARCH_MS) {
        job.state = "failed";
        return;
      }
      try {
        if (dispatch.includes(job)) {
          const workflowPath = repo + "/actions/workflows/" + workflow;
          const { workflow_runs: recent } = await this.github(workflowPath + "/runs?branch=main&per_page=20");
          const active = recent.find(run => run.status !== "completed");
          const result = active || await this.github(workflowPath + "/dispatches", {
            ref: "main",
            return_run_details: true,
          });
          job.runId = active ? active.id : result.workflow_run_id;
          if (!Number.isSafeInteger(job.runId)) throw new Error("Missing workflow run ID");
          job.state = "running";
        } else if (job.state === "dispatching") {
          job.state = "failed";
        } else {
          const run = await this.github(repo + "/actions/runs/" + job.runId);
          if (run.status === "completed") {
            job.state = run.conclusion === "success" ? "succeeded" : "failed";
          }
        }
      } catch {
        // Polling can be retried. Dispatch can fail after GitHub accepts the request.
        if (job.state === "dispatching") job.state = "failed";
      }
    }));

    await this.storage.transaction(async txn => {
      if (search.jobs.every(job => ["succeeded", "failed"].includes(job.state))) {
        search.finishedAt = Date.now();
      } else {
        await txn.setAlarm(Date.now() + POLL_MS);
      }
      await txn.put(key, search);
    });
  }
}
