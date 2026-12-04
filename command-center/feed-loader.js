/* Validate the full candidate before a caller replaces the last good feed. */
const MegaFeeds = (() => {
  function validate(feed, league) {
    if (!feed || !Array.isArray(feed.games)) throw new Error("Invalid games list");
    const seen = new Set();
    for (const game of feed.games) {
      const id = league === "NFL" ? game?.slug : game?.id;
      const key = typeof id === "string" || typeof id === "number" ? String(id) : "";
      if (!key || seen.has(key) || typeof game.label !== "string" || !game.label.trim() ||
          typeof game.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(game.date)) {
        throw new Error("Invalid or duplicate game record");
      }
      const day = new Date(game.date);
      if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== game.date) {
        throw new Error("Invalid game date");
      }
      seen.add(key);
    }
    return feed;
  }

  async function readJson(url, fetcher = fetch) {
    const response = await fetcher(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  async function load(urls, league, fetcher = fetch) {
    let lastError;
    for (const url of urls) {
      try {
        return validate(await readJson(url, fetcher), league);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }

  return { load, readJson };
})();

if (typeof module !== "undefined") module.exports = MegaFeeds;
