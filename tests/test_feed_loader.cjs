const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("../command-center/feed-loader.js");

const game = { id: "101", date: "2026-12-03", label: "Away @ Home" };
const feed = { games: [game] };
const ok = body => ({ ok: true, json: async () => body });

for (const [scenario, first] of [
  ["HTTP error", async () => ({ ok: false, status: 503 })],
  ["network rejection", async () => { throw new TypeError("Network error"); }],
  ["malformed JSON", async () => ({ ok: true, json: async () => { throw new SyntaxError("Bad JSON"); } })],
  ["invalid row", async () => ok({ games: [null] })],
  ["duplicate IDs", async () => ok({ games: [game, { ...game, id: 101 }] })],
  ["nonexistent date", async () => ok({ games: [{ ...game, date: "2027-02-29" }] })],
]) {
  test("Pages fallback handles " + scenario, async () => {
    const requests = [];
    const fetcher = async url => {
      requests.push(url);
      return url === "pages" ? first() : ok(feed);
    };
    assert.equal(await load(["pages", "raw"], "NBA", fetcher), feed);
    assert.deepEqual(requests, ["pages", "raw"]);
  });
}

test("valid offseason and empty feeds do not fall back", async () => {
  const empty = { games: [], offseason: true };
  const result = await load(["pages", "raw"], "MLB", async url => {
    assert.equal(url, "pages");
    return ok(empty);
  });
  assert.equal(result, empty);
});

test("two invalid responses reject without supplying replacement data", async () => {
  let current = feed;
  await assert.rejects(async () => {
    current = await load(["pages", "raw"], "NBA", async () => ok({ games: [null] }));
  }, /Invalid or duplicate/);
  assert.equal(current, feed);
});

test("NFL feeds use slugs as the identity", async () => {
  const nfl = { games: [{ ...game, id: undefined, slug: "bears-at-lions-2026-reg-12" }] };
  assert.equal(await load(["pages"], "NFL", async () => ok(nfl)), nfl);
});
