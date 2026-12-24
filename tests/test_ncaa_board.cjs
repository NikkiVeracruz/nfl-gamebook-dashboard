const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const MegaNcaa = require("../command-center/ncaa-board.js");
const { matchesDate } = require("../command-center/game-reference.js");

// ---- a tiny stand-in for the browser page, so drawing can be tested without a browser ----
class FakeNode {
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ""; this._text = null; this.listeners = {}; this.isConnected = true; this.open = false; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text !== null ? this._text : this.children.map(c => c.textContent).join(""); }
  append(...items) { for (const item of items) this.children.push(typeof item === "string" ? Object.assign(new FakeNode("#text"), { _text: item }) : item); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type) { for (const fn of this.listeners[type] || []) fn(); }
  all(test, out = []) { if (test(this)) out.push(this); for (const c of this.children) c.all(test, out); return out; }
}
const doc = { createElement: tag => new FakeNode(tag) };
const fresh = () => ({ sections: new FakeNode("div"), combined: new FakeNode("div") });
const classes = node => node.className.split(/\s+/);
const byClass = (root, name) => root.all(n => classes(n).includes(name));
const byTag = (root, tag) => root.all(n => n.tagName === tag);

// ---- sample games shaped exactly like the tracker's feed ----
const ESPN = "https://www.espn.com/";
function game(over = {}) {
  const sport = over.sports ? over.sports[0] : "MBB";
  const league = { MBB: "mens-college-basketball", WBB: "womens-college-basketball", FBS: "college-football", FCS: "college-football" }[sport];
  const id = over.espn_game_id || "401923326";
  return {
    key: sport.toLowerCase() + ":" + id, espn_game_id: id, sports: [sport], date_et: "2026-12-10",
    start_utc: "2026-12-10T23:30Z", state: "pre", status: "STATUS_SCHEDULED", status_text: "12/10 - 6:30 PM EST",
    completed: false, home_team: "Sacred Heart Pioneers", away_team: "UMass Lowell River Hawks",
    home_score: null, away_score: null, neutral_site: false, clock: null, period: null,
    schools: { home: { name: "Sacred Heart University" }, away: null },
    espn_links: { game_page: ESPN + league + "/game/_/gameId/" + id + "/umass-lowell-sacred-heart" },
    reports: [],
    ...over,
  };
}
const finalGame = (over = {}) => {
  const base = game(over), league = base.espn_links.game_page.split("/")[3], id = base.espn_game_id;
  return { ...base, state: "post", status: "STATUS_FINAL", status_text: "Final", completed: true, home_score: 62, away_score: 63,
    espn_links: { ...base.espn_links, box_score: ESPN + league + "/boxscore/_/gameId/" + id, play_by_play: ESPN + league + "/playbyplay/_/gameId/" + id }, ...over };
};
const liveGame = (over = {}) => ({ ...finalGame(over), state: "in", status: "STATUS_IN_PROGRESS", status_text: "9:24 - 1st", completed: false, home_score: 18, away_score: 10, ...over });
const feedOf = (...current) => ({ updated_at: "2026-12-10T23:25:49.990011+00:00", current, archive: [], scoreboards: {} });
const modelOf = (...current) => {
  const feed = feedOf(...current), read = MegaNcaa.readGames(feed);
  return { feed, games: read.games, skipped: read.skipped, error: false, loaded: true };
};
const ctxOf = over => ({ league: "all", query: "", status: "all", team: "all", competition: "all", date: "all", timeZone: "America/New_York", view: "sections", now: Date.parse("2026-12-10T23:40:00Z"), openSet: new Set(), matchesDate: (g, choice) => matchesDate(g, choice, "", "", new Date("2026-12-10T18:00:00Z")), ...over });

// ---- the feed ----
test("an invalid list is rejected, a real one is accepted", () => {
  for (const bad of [null, {}, { current: {} }, { current: [] }, { current: [], updated_at: "nonsense" }, "text"]) {
    assert.throws(() => MegaNcaa.validateFeed(bad), undefined, JSON.stringify(bad));
  }
  assert.doesNotThrow(() => MegaNcaa.validateFeed(feedOf(game())));
});

test("only men's and women's basketball, FBS and FCS football, and men's and women's hockey are ever shown", () => {
  assert.deepEqual(MegaNcaa.SECTIONS.map(s => s.id), ["NCAA Men's Basketball", "NCAA Women's Basketball", "NCAA Football", "NCAA Men's Hockey", "NCAA Women's Hockey"]);
  assert.deepEqual(MegaNcaa.SECTIONS.flatMap(s => s.groups.map(g => g.sport)), ["MBB", "WBB", "FBS", "FCS", "MIH", "WIH"]);
  const others = ["HOCKEY", "IH", "HKY", "MHK", "VB", "MVB", "WVB", "BSB", "SB", "MSOC", "WSOC", "LAX", "NFL", "xyz", "__proto__", "constructor"];
  const model = modelOf(...others.map((s, i) => game({ sports: [s], key: "x" + i, espn_game_id: String(500 + i) })), game());
  assert.equal(model.games.length, 1);
  assert.equal(model.skipped, 0, "out-of-scope sports are ignored, not reported as errors");
  assert.equal(model.games[0].sport, "MBB");
});

test("malformed and duplicate records are skipped and counted", () => {
  const good = game();
  const bad = [null, "text", { ...good, key: "" }, { ...good, key: "a1", state: "weird" }, { ...good, key: "a2", home_team: "" },
    { ...good, key: "a3", away_team: 5 }, { ...good, key: "a4", date_et: "12/10/2026" }, { ...good }];
  const model = modelOf(good, ...bad);
  assert.equal(model.games.length, 1);
  assert.equal(model.skipped, bad.length);
});

test("scores never show for a game that has not started", () => {
  const sneaky = game({ home_score: 5, away_score: 7 });
  assert.equal(modelOf(sneaky).games[0].homeScore, null);
  const live = modelOf(liveGame()).games[0];
  assert.deepEqual([live.awayScore, live.homeScore], [10, 18]);
  assert.equal(modelOf(liveGame({ home_score: "18" })).games[0].homeScore, null);
});

test("status wording", () => {
  const word = g => modelOf(g).games[0].statusText;
  assert.equal(word(game()), "Scheduled");
  assert.equal(word(liveGame()), "Live · 9:24 - 1st");
  assert.equal(word(finalGame()), "Final");
  assert.equal(word(finalGame({ status_text: "" })), "Final");
  assert.equal(word(game({ status: "STATUS_POSTPONED", status_text: "Postponed" })), "Postponed");
});

// ---- ESPN links ----
const U = (rest) => "https://www.espn.com/" + rest;
test("ESPN links: only ESPN's own https page for exactly this game and sport", () => {
  const ok = (href, page, league = "mens-college-basketball", id = "401923326") => MegaNcaa.safeEspnUrl(href, league, page, id);
  assert.ok(ok(U("mens-college-basketball/game/_/gameId/401923326/umass-lowell-sacred-heart"), "game"));
  assert.ok(ok(U("mens-college-basketball/game/_/gameId/401923326"), "game"));
  assert.ok(ok(U("mens-college-basketball/boxscore/_/gameId/401923326"), "boxscore"));
  assert.ok(ok(U("mens-college-basketball/playbyplay/_/gameId/401923326"), "playbyplay"));
  assert.ok(ok(U("mens-college-basketball/game?gameId=401923326"), "game"), "live game page");
  assert.ok(ok("https://espn.com/mens-college-basketball/game/_/gameId/401923326/hawaiʻi-hilo-hawaii", "game"), "non-English letter in the name part");
  const refused = [
    ["http://www.espn.com/mens-college-basketball/game/_/gameId/401923326", "game"],
    ["https://www.espn.com.evil.example/mens-college-basketball/game/_/gameId/401923326", "game"],
    ["https://evil.example/www.espn.com/mens-college-basketball/game/_/gameId/401923326", "game"],
    ["https://www.espn.com@evil.example/mens-college-basketball/game/_/gameId/401923326", "game"],
    ["https://user:pw@www.espn.com/mens-college-basketball/game/_/gameId/401923326", "game"],
    ["https://www.espn.com:8443/mens-college-basketball/game/_/gameId/401923326", "game"],
    [U("womens-college-basketball/game/_/gameId/401923326"), "game"],
    [U("college-football/game/_/gameId/401923326"), "game"],
    [U("mens-college-basketball/game/_/gameId/401923999"), "game"],
    [U("mens-college-basketball/boxscore/_/gameId/401923326"), "game"],
    [U("mens-college-basketball/game/_/gameId/401923326?x=1"), "game"],
    [U("mens-college-basketball/game/_/gameId/401923326#top"), "game"],
    [U("mens-college-basketball/game/_/gameId/401923326/a/b"), "game"],
    [U("mens-college-basketball/game?gameId=401923999"), "game"],
    [U("mens-college-basketball/boxscore?gameId=401923326"), "boxscore"],
    ["javascript:alert(1)", "game"], ["", "game"], [null, "game"], [42, "game"], ["not a url", "game"],
  ];
  for (const [href, page] of refused) assert.equal(ok(href, page), null, String(href));
});

test("one link per game: the game page, the box score only when there is no game page, never named ESPN", () => {
  const labels = g => modelOf(g).games[0].links.map(l => l.label);
  assert.deepEqual(labels(game()), ["Game page"]);
  assert.deepEqual(labels(finalGame()), ["Game page"], "box score and play-by-play are not linked when there is a game page");
  assert.deepEqual(labels(liveGame()), ["Live game page"]);
  const noGame = finalGame(); delete noGame.espn_links.game_page;
  assert.deepEqual(labels(noGame), ["Box score"], "no game page: the box score, never the play-by-play");
  const liveNoGame = liveGame(); delete liveNoGame.espn_links.game_page;
  assert.deepEqual(labels(liveNoGame), ["Box score"]);
  const onlyPlays = finalGame(); delete onlyPlays.espn_links.game_page; delete onlyPlays.espn_links.box_score;
  assert.deepEqual(labels(onlyPlays), [], "play-by-play alone is never linked");
  const notStarted = game(); notStarted.espn_links = { box_score: finalGame().espn_links.box_score };
  assert.deepEqual(labels(notStarted), [], "no box score link for a game that has not started");
  const badGamePage = finalGame({ espn_links: { ...finalGame().espn_links, game_page: "https://evil.example/x" } });
  assert.deepEqual(labels(badGamePage), ["Box score"], "an unsafe game page is dropped, the checked box score is used");
  assert.deepEqual(labels(game({ espn_links: { game_page: "https://evil.example/x" } })), []);
  assert.deepEqual(labels(game({ espn_game_id: "abc" })), []);
  for (const g of [game(), finalGame(), liveGame()]) assert.equal(modelOf(g).games[0].links.length, 1);
  for (const g of [game(), finalGame(), liveGame()]) assert.ok(modelOf(g).games[0].links.every(l => !/espn/i.test(l.label)), "the label does not name the source");
});

test("football links must be football pages and basketball links must match the sport", () => {
  const fb = game({ sports: ["FBS"], espn_game_id: "401900001" });
  assert.equal(modelOf(fb).games[0].links.length, 1);
  const swapped = game({ sports: ["WBB"], espn_game_id: "401900002", espn_links: { game_page: U("mens-college-basketball/game/_/gameId/401900002") } });
  assert.deepEqual(modelOf(swapped).games[0].links, []);
});

// ---- search and filters ----
test("search is by school name, ignores accents and punctuation, and needs every word", () => {
  const g = modelOf(game({ home_team: "Hawaiʻi Rainbow Warriors", away_team: "Texas A&M Aggies", schools: { home: null, away: null } })).games[0];
  for (const q of ["", "hawaii", "HAWAI'I", "texas a&m", "texas a and m", "aggies hawaii", "Aggies vs Hawaii", "sacred", "warriors"]) {
    if (q === "sacred") assert.equal(MegaNcaa.matchesQuery(g, q), false);
    else assert.equal(MegaNcaa.matchesQuery(g, q), true, q);
  }
  assert.equal(MegaNcaa.matchesQuery(g, "duke"), false);
  const withSchool = modelOf(game()).games[0];
  assert.equal(MegaNcaa.matchesQuery(withSchool, "sacred heart university"), true, "school name from the tracker also counts");
});

test("filters: what applies to these sections and what hides them", () => {
  const games = modelOf(game(), liveGame({ espn_game_id: "401900003", key: "l1" }), finalGame({ espn_game_id: "401900004", key: "f1", date_et: "2026-12-09" })).games;
  const n = over => MegaNcaa.selectGames(games, ctxOf(over)).length;
  assert.equal(n({}), 3);
  assert.equal(n({ status: "live" }), 1);
  assert.equal(n({ status: "scheduled" }), 1);
  for (const status of ["verified", "partial", "pending", "waiting", "exception"]) assert.equal(n({ status }), 0, status);
  assert.equal(n({ team: "Boston Celtics" }), 0, "a pro team choice hides these games");
  assert.equal(n({ competition: "Playoffs" }), 0);
  assert.equal(n({ date: "yesterday" }), 1);
  assert.equal(n({ date: "today" }), 2);
  assert.equal(n({ date: "tomorrow" }), 0);
  assert.equal(n({ date: "today", matchesDate: undefined }), 0, "an unusable date filter hides rather than guesses");
  assert.equal(n({ query: "umass" }), 3);
  assert.equal(n({ query: "duke" }), 0);
});

test("live games come first, then by start time", () => {
  const model = modelOf(
    finalGame({ key: "a", espn_game_id: "401900010", start_utc: "2026-12-10T01:00Z", away_team: "Early Final" }),
    game({ key: "b", espn_game_id: "401900011", start_utc: "2026-12-10T22:00Z", away_team: "Later Game" }),
    liveGame({ key: "c", espn_game_id: "401900012", start_utc: "2026-12-10T20:00Z", away_team: "Live Game" }));
  const names = MegaNcaa.buildView(model, ctxOf()).sections[0].groups[0].games.map(g => g.away);
  assert.deepEqual(names, ["Live Game", "Early Final", "Later Game"]);
});

test("league choice controls which sections show; pro leagues show none", () => {
  const model = modelOf(game(), game({ sports: ["FBS"], key: "fb1", espn_game_id: "401900020" }));
  const vis = league => MegaNcaa.buildView(model, ctxOf({ league })).sections.map(s => s.visible);
  assert.deepEqual(vis("all"), [true, true, true, true, true]);
  assert.deepEqual(vis("NCAA Men's Basketball"), [true, false, false, false, false]);
  assert.deepEqual(vis("NCAA Women's Basketball"), [false, true, false, false, false]);
  assert.deepEqual(vis("NCAA Football"), [false, false, true, false, false]);
  assert.deepEqual(vis("NCAA Men's Hockey"), [false, false, false, true, false]);
  assert.deepEqual(vis("NCAA Women's Hockey"), [false, false, false, false, true]);
  for (const league of ["NFL", "NBA", "WNBA", "NHL", "MLB", "NCAA Basketball", "NCAA Hockey"]) assert.deepEqual(vis(league), [false, false, false, false, false], league);
});

test("men's and women's basketball are separate sections: each game is only in its own", () => {
  const model = modelOf(game(), game({ key: "m2", espn_game_id: "401900021" }), game({ sports: ["WBB"], key: "w1", espn_game_id: "401900022" }));
  const view = MegaNcaa.buildView(model, ctxOf());
  assert.deepEqual(view.sections.map(s => [s.id, s.total, s.shown]), [["NCAA Men's Basketball", 2, 2], ["NCAA Women's Basketball", 1, 1], ["NCAA Football", 0, 0], ["NCAA Men's Hockey", 0, 0], ["NCAA Women's Hockey", 0, 0]]);
  assert.ok(view.sections[0].groups.every(g => g.games.every(x => x.sport === "MBB")));
  assert.ok(view.sections[1].groups.every(g => g.games.every(x => x.sport === "WBB")));
  assert.deepEqual(MegaNcaa.buildView(model, ctxOf({ league: "NCAA Women's Basketball" })).combined.map(g => g.sport), ["WBB"]);
});

// ---- drawing ----
test("the five sections draw, closed by default, with counts and a note that these are not verified reports", () => {
  const model = modelOf(game(), game({ sports: ["WBB"], key: "w1", espn_game_id: "401900030" }), game({ sports: ["FCS"], key: "fc1", espn_game_id: "401900031" }), game({ sports: ["FCS"], key: "fc2", espn_game_id: "401900032" }));
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf(), model, doc);
  const drawn = byClass(sections, "league");
  assert.equal(drawn.length, 5);
  assert.deepEqual(drawn.map(d => byClass(d, "league-title")[0].textContent), ["NCAA Men's Basketball", "NCAA Women's Basketball", "NCAA Football", "NCAA Men's Hockey", "NCAA Women's Hockey"]);
  assert.deepEqual(drawn.map(d => d.open), [false, false, false, false, false]);
  assert.match(drawn[0].textContent, /1 games/);
  assert.match(drawn[2].textContent, /2 games/);
  assert.match(drawn[0].textContent, /do not check official reports and are not counted in the totals above/);
  for (const d of drawn) assert.equal(byTag(d, "a").length, byClass(d, "game").length, "the only links in a section are the one-per-game ESPN links");
  assert.match(drawn[0].textContent, /Last feed update:/);
  assert.equal(combined.children.length, 0, "the combined list stays empty in the sections view");
  // Basketball games sit directly in their section (like NBA / WNBA); football keeps FBS and FCS headings.
  assert.equal(byClass(drawn[0], "link-group").length, 0);
  assert.equal(byClass(drawn[1], "link-group").length, 0);
  assert.equal(byClass(drawn[2], "link-group").length, 1);
  const pills = d => byClass(byClass(d, "game")[0], "pill").map(n => n.textContent);
  assert.deepEqual(pills(drawn[0]).slice(0, 1), ["NCAA Men's Basketball"]);
  assert.ok(!pills(drawn[0]).includes("Men's basketball"), "no repeated sub-label on a basketball card");
  assert.deepEqual(pills(drawn[2]).slice(0, 2), ["NCAA Football", "FCS"]);
});

test("the only links are one ESPN link per game, opened safely; no link to any other board", () => {
  const model = modelOf(finalGame(), liveGame({ key: "l", espn_game_id: "401900041" }), game({ sports: ["FBS"], key: "fb1", espn_game_id: "401900040" }));
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ query: "umass" }), model, doc);   // a search opens everything
  const anchors = byTag(sections, "a");
  assert.equal(anchors.length, byClass(sections, "game").length, "exactly one link on each game card");
  assert.ok(anchors.length >= 2);
  for (const a of anchors) {
    assert.match(a.href, /^https:\/\/www\.espn\.com\//);
    assert.equal(a.target, "_blank");
    assert.equal(a.rel, "noopener noreferrer");
  }
  assert.doesNotMatch(sections.textContent, /tracker|archive|play-by-play/i);
  const closed = fresh();
  MegaNcaa.render(closed.sections, closed.combined, ctxOf(), model, doc);
  assert.equal(byTag(closed.sections, "a").filter(a => !a.href.startsWith("https://www.espn.com/")).length, 0);
});

test("a search opens the sections that have matches and shows only the matching games", () => {
  const model = modelOf(game(), game({ sports: ["FBS"], key: "fb1", espn_game_id: "401900050", home_team: "Navy Midshipmen", away_team: "Army Black Knights" }));
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ query: "navy" }), model, doc);
  const drawn = byClass(sections, "league");
  assert.deepEqual(drawn.map(d => d.open), [false, false, true, false, false]);
  assert.equal(byClass(drawn[2], "game").length, 1);
  assert.equal(byClass(drawn[0], "game").length + byClass(drawn[1], "game").length + byClass(drawn[3], "game").length + byClass(drawn[4], "game").length, 0);
  assert.match(drawn[0].textContent, /No games match the current filters/);
});

test("football: short groups open, long groups stay closed until opened, and the choice is remembered", () => {
  const many = Array.from({ length: 25 }, (_, i) => game({ sports: ["FBS"], key: "m" + i, espn_game_id: String(401800000 + i) }));
  const model = modelOf(...many, game({ sports: ["FCS"], key: "w1", espn_game_id: "401900060" }));
  const draw = over => { const r = fresh(); MegaNcaa.render(r.sections, r.combined, ctxOf({ league: "NCAA Football", ...over }), model, doc); return byClass(r.sections, "link-group"); };
  let groups = draw();
  assert.deepEqual(groups.map(g => g.open), [false, true]);
  assert.match(byTag(groups[0], "summary")[0].textContent, /^FBS \(25\)$/);
  byTag(groups[0], "summary")[0].fire("click");          // the person opens the long group
  groups = draw();
  assert.deepEqual(groups.map(g => g.open), [true, true]);
  byTag(groups[0], "summary")[0].fire("click");          // and closes it again
  assert.equal(draw()[0].open, false);
  assert.equal(draw({ query: "umass" })[0].open, true, "a search opens it regardless");
});

test("the combined view lists the games as cards and leaves the sections empty", () => {
  const model = modelOf(finalGame(), game({ sports: ["FBS"], key: "fb1", espn_game_id: "401900070" }));
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ view: "combined" }), model, doc);
  assert.equal(sections.children.length, 0);
  const cards = byClass(combined, "game");
  assert.equal(cards.length, 2);
  assert.match(cards[0].textContent, /NCAA (Men's Basketball|Football)/, "each card says which section it is from");
  const only = fresh();
  MegaNcaa.render(only.sections, only.combined, ctxOf({ view: "combined", league: "NCAA Football" }), model, doc);
  assert.equal(byClass(only.combined, "game").length, 1);
  const none = fresh();
  MegaNcaa.render(none.sections, none.combined, ctxOf({ view: "combined", league: "MLB" }), model, doc);
  assert.equal(none.combined.children.length, 0);
});

test("a card shows teams, date, score only once play has started, and links", () => {
  const model = modelOf(game({ neutral_site: true }), finalGame({ key: "f", espn_game_id: "401900080" }));
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ view: "combined" }), model, doc);
  const [scheduled, final] = byClass(combined, "game");
  const text = [scheduled, final].map(c => c.textContent);
  const sched = text.find(t => t.includes("Scheduled")), fin = text.find(t => t.includes("Final"));
  assert.ok(sched.includes("UMass Lowell River Hawks @ Sacred Heart Pioneers") && sched.includes("Neutral site"));
  assert.ok(!/\d+ — /.test(sched), "no score before the game starts");
  assert.ok(fin.includes("UMass Lowell River Hawks 63 — Sacred Heart Pioneers 62"));
  assert.ok(sched.includes("Game page") && fin.includes("Game page") && !/espn/i.test(sched + fin));
  assert.ok(!fin.includes("box score") && !fin.includes("play-by-play"), "no box score or play-by-play link next to a game page");
  assert.ok(text.every(t => /not an official league report/i.test(t)));
});

// ---- no source name in the visible text ----
test("nothing drawn in the three sections names ESPN", () => {
  const noLink = game({ key: "n", espn_game_id: "401900090", espn_links: {} });
  const model = modelOf(game(), finalGame({ key: "f", espn_game_id: "401900091" }), liveGame({ key: "l", espn_game_id: "401900092" }), noLink,
    game({ sports: ["WBB"], key: "w", espn_game_id: "401900093" }), game({ sports: ["FBS"], key: "b", espn_game_id: "401900094" }), game({ sports: ["FCS"], key: "c", espn_game_id: "401900095" }));
  for (const view of ["sections", "combined"]) {
    const { sections, combined } = fresh();
    MegaNcaa.render(sections, combined, ctxOf({ view, league: "all" }), model, doc);
    const drawn = (view === "sections" ? sections : combined).textContent;
    assert.ok(drawn.length > 100);
    assert.ok(!/espn/i.test(drawn), view + ": " + (drawn.match(/.{0,30}espn.{0,30}/i) || [""])[0]);
  }
  const errored = { ...modelOf(game()), error: true };
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf(), errored, doc);
  assert.ok(!/espn/i.test(sections.textContent));
  const empty = fresh();
  MegaNcaa.render(empty.sections, empty.combined, ctxOf(), { ...modelOf(), loaded: false }, doc);
  assert.ok(!/espn/i.test(empty.sections.textContent));
  assert.ok(modelOf(noLink).games[0].links.length === 0);
});

// ---- section status tags (same wording as the league sections) ----
const tag = (model, now, id = "NCAA Men's Basketball") =>
  MegaNcaa.buildView(model, ctxOf({ now: Date.parse(now) })).sections.find(s => s.id === id).status;
const at = (iso, ...games) => ({ ...modelOf(...games), feed: { ...feedOf(...games), updated_at: iso } });

test("status tag: live or scheduled games mean MONITORING, as on the league sections", () => {
  const now = "2026-12-10T23:40:00Z";
  const fresh10 = (...g) => at("2026-12-10T23:30:00Z", ...g);
  assert.deepEqual(tag(fresh10(liveGame()), now), { label: "MONITORING", style: "active", note: "" });
  assert.equal(tag(fresh10(game()), now).label, "MONITORING");
  assert.equal(tag(fresh10(finalGame(), game({ key: "s", espn_game_id: "401900101" })), now).label, "MONITORING", "one scheduled game is enough");
});

test("status tag: only finished games during the season is PAUSED · NO GAMES, and a quiet month is OFFSEASON", () => {
  const paused = tag(at("2026-12-10T23:30:00Z", finalGame()), "2026-12-10T23:40:00Z");
  assert.equal(paused.label, "PAUSED · NO GAMES");
  assert.equal(paused.style, "offseason");
  assert.match(paused.note, /No games in this section are live or scheduled right now/);
  assert.equal(tag(at("2026-12-10T23:30:00Z"), "2026-12-10T23:40:00Z").label, "PAUSED · NO GAMES", "an empty list during the season");
  const off = tag(at("2026-07-15T12:00:00Z"), "2026-07-15T12:10:00Z");
  assert.deepEqual([off.label, off.style], ["OFFSEASON", "offseason"]);
  assert.match(off.note, /in its offseason/);
  // a live game is never called offseason, whatever the month
  assert.equal(tag(at("2026-07-15T12:00:00Z", liveGame()), "2026-07-15T12:10:00Z").label, "MONITORING");
});

test("status tag: each section uses its own season (basketball Nov-Apr, football Aug-Jan, hockey Oct-Apr, Eastern time)", () => {
  const seasons = Object.fromEntries(MegaNcaa.SECTIONS.map(s => [s.id, s.months]));
  assert.deepEqual(seasons, { "NCAA Men's Basketball": [11, 12, 1, 2, 3, 4], "NCAA Women's Basketball": [11, 12, 1, 2, 3, 4], "NCAA Football": [8, 9, 10, 11, 12, 1],
    "NCAA Men's Hockey": [10, 11, 12, 1, 2, 3, 4], "NCAA Women's Hockey": [10, 11, 12, 1, 2, 3, 4] });
  const labels = iso => {
    const model = at(new Date(Date.parse(iso) - 600000).toISOString());
    return MegaNcaa.SECTIONS.map(s => tag(model, iso, s.id).label);
  };
  // columns: men's basketball, women's basketball, football, men's hockey, women's hockey
  assert.deepEqual(labels("2026-04-10T16:00:00Z"), ["PAUSED · NO GAMES", "PAUSED · NO GAMES", "OFFSEASON", "PAUSED · NO GAMES", "PAUSED · NO GAMES"]);
  assert.deepEqual(labels("2026-05-10T16:00:00Z"), ["OFFSEASON", "OFFSEASON", "OFFSEASON", "OFFSEASON", "OFFSEASON"]);
  assert.deepEqual(labels("2027-01-15T16:00:00Z"), ["PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES"]);
  assert.deepEqual(labels("2027-02-15T16:00:00Z"), ["PAUSED · NO GAMES", "PAUSED · NO GAMES", "OFFSEASON", "PAUSED · NO GAMES", "PAUSED · NO GAMES"]);
  assert.deepEqual(labels("2026-10-15T16:00:00Z"), ["OFFSEASON", "OFFSEASON", "PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES"]);
  assert.deepEqual(labels("2026-09-15T16:00:00Z"), ["OFFSEASON", "OFFSEASON", "PAUSED · NO GAMES", "OFFSEASON", "OFFSEASON"], "hockey starts in October");
  // July 31 at 10 PM Eastern is still July (football not yet in season); 1 AM Eastern on Aug 1 is August
  assert.equal(labels("2026-08-01T02:00:00Z")[2], "OFFSEASON");
  assert.equal(labels("2026-08-01T05:00:00Z")[2], "PAUSED · NO GAMES");
});

test("status tag: each section is judged on its own games", () => {
  const model = at("2026-12-10T23:30:00Z", liveGame(), finalGame({ sports: ["WBB"], key: "w", espn_game_id: "401900102" }));
  const view = MegaNcaa.buildView(model, ctxOf());
  assert.deepEqual(view.sections.map(s => s.status.label), ["MONITORING", "PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES"]);
});

test("status tag: a failed refresh is FEED UNAVAILABLE; loading or an old list is MONITORING STATUS UNKNOWN", () => {
  const good = at("2026-12-10T23:30:00Z", liveGame());
  assert.deepEqual(tag({ ...good, error: true }, "2026-12-10T23:40:00Z"), { label: "FEED UNAVAILABLE", style: "error", note: "" });
  assert.equal(tag({ feed: null, games: [], skipped: 0, error: true, loaded: false }, "2026-12-10T23:40:00Z").label, "FEED UNAVAILABLE");
  assert.deepEqual(tag({ feed: null, games: [], skipped: 0, error: false, loaded: false }, "2026-12-10T23:40:00Z"), { label: "MONITORING STATUS UNKNOWN", style: "", note: "" });
  // two hours is the limit; the tracker normally refreshes about every five minutes
  assert.equal(tag(good, "2026-12-11T01:29:00Z").label, "MONITORING", "1h59m old is still current");
  const old = tag(good, "2026-12-11T01:31:00Z");
  assert.deepEqual([old.label, old.style], ["MONITORING STATUS UNKNOWN", ""]);
  assert.match(old.note, /may be out of date/);
  assert.equal(tag(at("2026-07-15T12:00:00Z"), "2026-07-15T15:00:00Z").label, "MONITORING STATUS UNKNOWN", "an old list is not called offseason or paused either");
});

test("status tag: only the five league wordings are used, none of the report-based ones", () => {
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  const leagueWords = html.match(/function leagueMonitoring[\s\S]*?\n}/)[0];
  const used = new Set();
  const now = "2026-12-10T23:40:00Z";
  for (const m of [at("2026-12-10T23:30:00Z", liveGame()), at("2026-12-10T23:30:00Z", finalGame()), at("2026-07-15T12:00:00Z"),
    { ...at("2026-12-10T23:30:00Z"), error: true }, { feed: null, games: [], skipped: 0, error: false, loaded: false }]) {
    for (const s of MegaNcaa.buildView(m, ctxOf({ now: Date.parse(m.feed ? m.feed.updated_at : now) + 600000 })).sections) used.add(s.status.label);
  }
  assert.deepEqual([...used].sort(), ["FEED UNAVAILABLE", "MONITORING", "MONITORING STATUS UNKNOWN", "OFFSEASON", "PAUSED · NO GAMES"]);
  for (const label of used) assert.ok(leagueWords.includes(label), label + " is worded the same as on the league sections");
  assert.ok(![...used].some(l => /REPORT|RECOVERY/.test(l)));
});

test("status tag: drawn next to the section name, with its explanation, and the ESPN tag is gone", () => {
  const draw = (model, over) => {
    const { sections, combined } = fresh();
    MegaNcaa.render(sections, combined, ctxOf(over), model, doc);
    return byClass(sections, "league");
  };
  const live = draw(at("2026-12-10T23:30:00Z", liveGame()), {});
  const livePill = byTag(live[0], "summary")[0].all(n => classes(n).includes("pill"))[0];
  assert.deepEqual([livePill.className.trim(), livePill.textContent], ["pill active", "MONITORING"]);
  assert.ok(live.every(d => !/ESPN/i.test(byTag(d, "summary")[0].textContent)));
  const quiet = draw(at("2026-12-10T23:30:00Z", finalGame()), {});
  assert.match(quiet[0].textContent, /PAUSED · NO GAMES/);
  assert.match(quiet[0].textContent, /No games in this section are live or scheduled right now/);
  const off = draw(at("2026-07-15T12:00:00Z"), { now: Date.parse("2026-07-15T12:10:00Z") });
  assert.ok(off.every(d => /OFFSEASON/.test(d.textContent) && /in its offseason/.test(d.textContent)));
  const failed = draw({ ...at("2026-12-10T23:30:00Z", liveGame()), error: true }, {});
  assert.match(failed[0].textContent, /FEED UNAVAILABLE/);
  assert.match(failed[0].textContent, /This feed could not be refreshed/);
  assert.ok(!/in its offseason|live or scheduled right now/.test(failed[0].textContent), "only the warning explains a failed refresh");
  const err = byTag(failed[0], "summary")[0].all(n => classes(n).includes("pill"))[0];
  assert.equal(err.className.trim(), "pill error");
  const loading = draw({ feed: null, games: [], skipped: 0, error: false, loaded: false }, {});
  assert.match(loading[0].textContent, /MONITORING STATUS UNKNOWN/);
  assert.match(loading[0].textContent, /Loading the game list/);
  const stale = draw(at("2026-12-10T20:00:00Z", liveGame()), {});
  assert.match(stale[0].textContent, /may be out of date/);
});

test("start time follows the selected time zone", () => {
  const model = modelOf(game({ start_utc: "2026-12-10T23:30Z" }));
  const show = zone => { const r = fresh(); MegaNcaa.render(r.sections, r.combined, ctxOf({ view: "combined", timeZone: zone }), model, doc); return r.combined.textContent; };
  assert.match(show("America/New_York"), /6:30 PM EST/);
  assert.match(show("America/Los_Angeles"), /3:30 PM PST/);
});

test("team names are drawn as plain text, never as page code", () => {
  const nasty = game({ home_team: "<img src=x onerror=alert(1)>", away_team: "<script>alert(2)</script>" });
  const model = modelOf(nasty);
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ view: "combined" }), model, doc);
  assert.match(combined.textContent, /<script>alert\(2\)<\/script> @ <img src=x onerror=alert\(1\)>/);
  assert.equal(byTag(combined, "img").length + byTag(combined, "script").length, 0);
  const source = fs.readFileSync(path.join(__dirname, "../command-center/ncaa-board.js"), "utf8");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/.test(source));
});

test("everything the person can read says NCAA only as one of the five approved section names", () => {
  const model = modelOf(finalGame(), liveGame({ key: "l", espn_game_id: "401900090", sports: ["FBS"] }), game({ key: "p", espn_game_id: "401900091", sports: ["WBB"] }));
  const texts = [];
  for (const over of [{}, { view: "combined" }, { league: "NCAA Football", query: "umass" }]) {
    const r = fresh();
    MegaNcaa.render(r.sections, r.combined, ctxOf(over), model, doc);
    texts.push(r.sections.textContent, r.combined.textContent);
  }
  const broken = { ...model, error: true, skipped: 2 }; const r = fresh();
  MegaNcaa.render(r.sections, r.combined, ctxOf(), broken, doc); texts.push(r.sections.textContent);
  const r2 = fresh(); MegaNcaa.render(r2.sections, r2.combined, ctxOf({ view: "combined" }), broken, doc); texts.push(r2.combined.textContent);
  for (const text of texts) {
    const left = ["NCAA Men's Basketball", "NCAA Women's Basketball", "NCAA Football", "NCAA Men's Hockey", "NCAA Women's Hockey"].reduce((t, name) => t.replaceAll(name, ""), text);
    assert.ok(!/ncaa/i.test(left), left.slice(0, 200));
  }
});

// ---- failures ----
test("loading: second address is used when the first fails, and an invalid list never replaces a good one", async () => {
  const model = { feed: null, games: [], skipped: 0, error: false, loaded: false };
  const good = feedOf(game());
  const calls = [];
  const readJson = async url => { calls.push(url); if (url === "first") throw new Error("down"); return good; };
  assert.equal(await MegaNcaa.fetchFeed({ urls: ["first", "second"], readJson }, model), true);
  assert.deepEqual(calls, ["first", "second"]);
  assert.equal(model.games.length, 1);
  assert.equal(model.loaded, true);
  assert.equal(await MegaNcaa.fetchFeed({ urls: ["first", "second"], readJson: async () => ({ current: "oops" }) }, model), false);
  assert.equal(model.error, true);
  assert.equal(model.games.length, 1, "the last good list is kept");
  assert.equal(await MegaNcaa.fetchFeed({ urls: ["x"], readJson: async () => good }, model), true);
  assert.equal(model.error, false);
});

test("loading never throws, even with no reader at all", async () => {
  const model = { feed: null, games: [], skipped: 0, error: false, loaded: false };
  assert.equal(await MegaNcaa.fetchFeed({ urls: ["x"], readJson: null }, model), false);
  assert.equal(await MegaNcaa.fetchFeed({ urls: ["x"], readJson: async () => { throw new TypeError("net"); } }, model), false);
  assert.equal(model.error, true);
});

test("the real addresses: tracker page first, then the saved copy of the same file", async () => {
  const seen = [];
  const model = { feed: null, games: [], skipped: 0, error: false, loaded: false };
  await MegaNcaa.fetchFeed({ readJson: async url => { seen.push(url); throw new Error("down"); } }, model);
  assert.equal(seen.length, 2);
  assert.match(seen[0], /^https:\/\/nikkiveracruz\.github\.io\/ncaa-stats-link-dashboard\/feed\.json\?ts=\d+$/);
  assert.match(seen[1], /^https:\/\/raw\.githubusercontent\.com\/NikkiVeracruz\/ncaa-stats-link-dashboard\/ncaa-data\/feed\.json\?ts=\d+$/);
});

test("a failed refresh shows a warning but keeps the last good games on screen", () => {
  const model = { ...modelOf(game()), error: true };
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf(), model, doc);
  assert.match(sections.textContent, /could not be refreshed/);
  assert.equal(byClass(sections, "game").length, 1);
  const first = { feed: null, games: [], skipped: 0, error: true, loaded: false };
  const r = fresh();
  MegaNcaa.render(r.sections, r.combined, ctxOf(), first, doc);
  assert.match(r.sections.textContent, /could not be refreshed/);
  assert.doesNotMatch(r.sections.textContent, /Loading/);
  const loading = { feed: null, games: [], skipped: 0, error: false, loaded: false };
  const l = fresh();
  MegaNcaa.render(l.sections, l.combined, ctxOf(), loading, doc);
  assert.match(l.sections.textContent, /Loading the game list/);
});

test("skipped records are reported on the page", () => {
  const model = modelOf(game(), { ...game(), key: "" });
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf(), model, doc);
  assert.match(sections.textContent, /1 game was left out because the record was incomplete/);
});

// ---- the page is wired safely ----
test("the page loads the board defensively and leaves the five league boards alone", () => {
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  assert.ok(html.includes('<script src="./ncaa-board.js"></script>'));
  assert.ok(html.indexOf("./ncaa-board.js") > html.indexOf("./game-model.js"), "loads after the shared helpers");
  assert.ok(html.includes('typeof MegaNcaa==="undefined"'), "a missing file is tolerated");
  assert.match(html, /try\{\s*if\(!board\)throw[\s\S]*?board\.render\([\s\S]*?\}catch\{/, "drawing problems are contained");
  assert.ok(html.includes("board.fetchFeed().catch("), "a failed download cannot break the refresh");
  // The league feed refresh must not wait for this download.
  assert.ok(/const college=startCollege\(\);await Promise\.all\(config\.map\(fetchLeague\)\)/.test(html));
  assert.ok(!/await college/.test(html));
  // The five league configuration is unchanged.
  const config = html.match(/const config=\[([\s\S]*?)\n\];/)[1];
  assert.deepEqual([...config.matchAll(/id:"([A-Z]+)"/g)].map(m => m[1]), ["NFL", "NBA", "WNBA", "NHL", "MLB"]);
  // No section links to an individual board (owner request, 2026-12-10).
  assert.ok(!html.includes("Open individual"));
  assert.ok(!/const links=\{NFL:/.test(html) && !html.includes("links[cfg.id]"));
  const helpBox = html.match(/<details><summary>NCAA Men's Basketball, NCAA Women's Basketball, NCAA Football, NCAA Men's Hockey and NCAA Women's Hockey<\/summary>[\s\S]*?<\/details>/)[0];
  assert.ok(!/<a /.test(helpBox) && !/ncaa-stats-link-dashboard/.test(html), "the help text does not link to the tracker either");
  // League filter offers the five sections; the archive filter does not.
  const current = html.match(/<select id="leagueFilter">[\s\S]*?<\/select>/)[0];
  const archive = html.match(/<select id="history-league">[\s\S]*?<\/select>/)[0];
  assert.ok(current.includes("<option>NCAA Men's Basketball</option><option>NCAA Women's Basketball</option><option>NCAA Football</option><option>NCAA Men's Hockey</option><option>NCAA Women's Hockey</option>"));
  assert.ok(!current.includes("<option>NCAA Hockey</option>"), "hockey is two sections, not one");
  assert.ok(!current.includes("<option>NCAA Basketball</option>"), "no single basketball section any more");
  assert.ok(!/NCAA/.test(archive));
});

// ---- hockey (DEC-010) ----
const hockey = (over = {}) => game({ sports: ["MIH"], espn_links: {}, key: "mih:1", espn_game_id: "401923168", ...over });
const womensHockey = (over = {}) => hockey({ sports: ["WIH"], key: "wih:1", espn_game_id: "401903792", ...over });

test("hockey: the feed's hockey games are read into their own sections, and nothing else is let in", () => {
  const model = modelOf(hockey(), womensHockey(), game({ sports: ["HKY"], key: "z", espn_game_id: "401900777" }));
  assert.deepEqual(model.games.map(g => [g.sport, g.sectionId, g.groupLabel]), [["MIH", "NCAA Men's Hockey", ""], ["WIH", "NCAA Women's Hockey", ""]]);
  assert.equal(model.skipped, 0);
  const view = MegaNcaa.buildView(model, ctxOf());
  assert.deepEqual(view.sections.map(s => [s.id, s.total]), [["NCAA Men's Basketball", 0], ["NCAA Women's Basketball", 0], ["NCAA Football", 0], ["NCAA Men's Hockey", 1], ["NCAA Women's Hockey", 1]]);
  assert.ok(view.sections.slice(3).every(s => s.groups.length === 1), "no nested heading in a hockey section");
});

test("hockey: with no link yet the card and intro say so plainly, other sections are unchanged", () => {
  const model = modelOf(hockey(), womensHockey(), game());
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf(), model, doc);
  const drawn = byClass(sections, "league");
  for (const i of [3, 4]) {
    assert.match(drawn[i].textContent, /A finished game links to its box score on collegehockeyinc\.com once that site has posted it\. Before then there is no link\./);
    assert.match(drawn[i].textContent, /Box score link appears after the game, if one is posted/);
    assert.ok(!/No game link/.test(byClass(drawn[i], "game")[0].textContent));
    assert.equal(byTag(drawn[i], "a").length, 0);
    assert.ok(!/Game list with a link to each game's page/.test(drawn[i].textContent));
  }
  assert.match(drawn[0].textContent, /Game list with a link to each game's page/);
  assert.ok(!/collegehockeyinc/.test(drawn[0].textContent));
  const noLinkBasketball = fresh();
  MegaNcaa.render(noLinkBasketball.sections, noLinkBasketball.combined, ctxOf(), modelOf(game({ espn_links: {} })), doc);
  assert.match(noLinkBasketball.sections.textContent, /No game link available yet/, "basketball may still get a link later");
});

test("hockey: a game page ESPN puts on a hockey game is shown, but only for the right league and game", () => {
  const page = (league, id) => ESPN + league + "/game/_/gameId/" + id + "/x";
  const links = g => modelOf(g).games.map(x => x.links.map(l => l.label));
  assert.deepEqual(links(hockey({ espn_links: { game_page: page("mens-college-hockey", "401923168") } })), [["Game page"]]);
  assert.deepEqual(links(womensHockey({ espn_links: { game_page: page("womens-college-hockey", "401903792") } })), [["Game page"]]);
  for (const bad of [page("womens-college-hockey", "401923168"), page("mens-college-basketball", "401923168"), page("mens-college-hockey", "1"), "https://evil.example/mens-college-hockey/game/_/gameId/401923168/x"]) {
    assert.deepEqual(links(hockey({ espn_links: { game_page: bad } })), [[]], bad);
  }
  assert.deepEqual(links(liveGame({ sports: ["MIH"], key: "h", espn_game_id: "401923169", espn_links: { game_page: page("mens-college-hockey", "401923169") } })), [["Live game page"]]);
});

// ---- hockey box score link from the other site (DEC-011) ----
const SITE = "https://www.collegehockeyinc.com/box/final/";
const finishedHockey = (over = {}) => hockey({ state: "post", status: "STATUS_FINAL", status_text: "Final", completed: true, home_score: 3, away_score: 2, ...over });
const finishedWomens = (over = {}) => womensHockey({ state: "post", status: "STATUS_FINAL", status_text: "Final", completed: true, home_score: 2, away_score: 3, ...over });
const linksOf = g => modelOf(g).games.map(x => x.links.map(l => [l.label, l.url]));

test("hockey: a finished game with a box score address from the tracker shows one plain Box score link", () => {
  const men = SITE + "20261210/brn/bu_/m", women = SITE + "20261210/psu/prn/w";
  assert.deepEqual(linksOf(finishedHockey({ site_box_score: men })), [[["Box score", men]]]);
  assert.deepEqual(linksOf(finishedWomens({ site_box_score: women })), [[["Box score", women]]]);
  const r = fresh();
  MegaNcaa.render(r.sections, r.combined, ctxOf(), modelOf(finishedHockey({ site_box_score: men })), doc);
  const anchors = byTag(byClass(r.sections, "league")[3], "a");
  assert.equal(anchors.length, 1, "one link per game");
  assert.equal(anchors[0].textContent, "Box score");
  assert.equal(anchors[0].href, men);
  assert.ok(!/box score link/i.test(byClass(byClass(r.sections, "league")[3], "game")[0].textContent), "no 'no link' line next to a link");
});

test("hockey: a box score address is only shown when it is exactly the site's page for this game", () => {
  const ok = SITE + "20261210/brn/bu_/m";
  for (const bad of [
    "http://www.collegehockeyinc.com/box/final/20261210/brn/bu_/m",            // not https
    "https://collegehockeyinc.com/box/final/20261210/brn/bu_/m",               // other host spelling
    "https://www.collegehockeyinc.com.evil.example/box/final/20261210/brn/bu_/m",
    "https://evil.example/box/final/20261210/brn/bu_/m",
    "https://user:pw@www.collegehockeyinc.com/box/final/20261210/brn/bu_/m",
    "https://www.collegehockeyinc.com:8443/box/final/20261210/brn/bu_/m",
    ok + "?x=1", ok + "#top", ok + "/", ok + "/extra",
    SITE + "20261209/brn/bu_/m",                                              // wrong date
    SITE + "20261210/brn/bu_/w",                                              // women's page on a men's game
    SITE + "20261210/BRN/bu_/m", SITE + "20261210/brn/bu_/M",                  // capital letters
    SITE + "2026121/brn/bu_/m", SITE + "20261210/brn/toolongcode/m", SITE + "20261210/brn/b-u/m",
    "https://www.collegehockeyinc.com/men/compnat27.php",                      // not a box page
    "https://www.collegehockeyinc.com/box/final/20261210/brn/bu_/m/../x",
    "javascript:alert(1)", "//www.collegehockeyinc.com/box/final/20261210/brn/bu_/m", "box/final/20261210/brn/bu_/m", "", "   ",
    null, 7, {}, [ok], true,
  ]) assert.deepEqual(linksOf(finishedHockey({ site_box_score: bad })), [[]], JSON.stringify(bad));
  assert.deepEqual(linksOf(finishedWomens({ site_box_score: SITE + "20261210/brn/bu_/m" })), [[]], "men's page on a women's game");
  assert.deepEqual(linksOf(finishedHockey({ site_box_score: ok })), [[["Box score", ok]]], "the good one still works");
});

test("hockey: the box score link is shown only once the game is finished", () => {
  const url = SITE + "20261210/brn/bu_/m";
  assert.deepEqual(linksOf(hockey({ site_box_score: url })), [[]], "scheduled");
  assert.deepEqual(linksOf(hockey({ state: "in", status: "STATUS_IN_PROGRESS", status_text: "9:24 - 1st", home_score: 1, away_score: 0, site_box_score: url })), [[]], "live");
  assert.deepEqual(linksOf(finishedHockey({ site_box_score: url })), [[["Box score", url]]], "finished");
});

test("hockey: a finished game with no address says the link is not there yet; ESPN's own page still wins if there is none from the site", () => {
  const r = fresh();
  MegaNcaa.render(r.sections, r.combined, ctxOf(), modelOf(finishedHockey()), doc);
  const text = byClass(byClass(r.sections, "league")[3], "game")[0].textContent;
  assert.match(text, /No box score link available yet/);
  assert.equal(byTag(r.sections, "a").length, 0);
  const page = ESPN + "mens-college-hockey/game/_/gameId/401923168/x";
  assert.deepEqual(linksOf(finishedHockey({ espn_links: { game_page: page } })), [[["Game page", page]]]);
  const url = SITE + "20261210/brn/bu_/m";
  assert.deepEqual(linksOf(finishedHockey({ espn_links: { game_page: page }, site_box_score: url })), [[["Box score", url]]], "still one link only");
});

test("hockey: the other site's address means nothing for basketball or football", () => {
  const url = SITE + "20261210/brn/bu_/m";
  const none = sport => ({ ...finalGame({ sports: [sport] }), espn_links: {}, site_box_score: url });
  assert.deepEqual(linksOf(none("MBB")), [[]]);
  assert.deepEqual(linksOf(none("WBB")), [[]]);
  assert.deepEqual(linksOf(none("FBS")), [[]]);
  assert.deepEqual(linksOf({ ...finalGame(), site_box_score: url }).map(l => l.map(x => x[0])), [["Game page"]], "basketball keeps its ESPN page");
});

test("hockey: the tracker naming a sport it could not update marks only that section FEED UNAVAILABLE", () => {
  const now = "2026-12-10T23:40:00Z";
  const withDown = (down, ...games) => { const m = at("2026-12-10T23:30:00Z", ...games); m.feed.unavailable_sports = down; return m; };
  const labels = m => MegaNcaa.buildView(m, ctxOf({ now: Date.parse(now) })).sections.map(s => s.status.label);
  assert.deepEqual(labels(withDown(["MIH"], liveGame(), hockey({ state: "in" }), womensHockey({ state: "in" }))),
    ["MONITORING", "PAUSED · NO GAMES", "PAUSED · NO GAMES", "FEED UNAVAILABLE", "MONITORING"]);
  const down = MegaNcaa.buildView(withDown(["MIH", "WIH"], hockey()), ctxOf({ now: Date.parse(now) })).sections;
  assert.deepEqual([down[3].status.style, down[4].status.style], ["error", "error"]);
  assert.match(down[3].status.note, /could not be updated recently, so these games may be out of date/);
  assert.deepEqual(down.slice(0, 3).map(s => s.status.label), ["PAUSED · NO GAMES", "PAUSED · NO GAMES", "PAUSED · NO GAMES"]);
  assert.equal(MegaNcaa.buildView(withDown(["FBS"], hockey()), ctxOf({ now: Date.parse(now) })).sections[2].status.label, "FEED UNAVAILABLE", "football is covered too");
  // a missing, empty or malformed list changes nothing
  for (const bad of [undefined, null, [], "MIH", { MIH: true }, 7, [null, 5, {}]]) {
    const m = at("2026-12-10T23:30:00Z", hockey()); if (bad !== undefined) m.feed.unavailable_sports = bad;
    assert.equal(MegaNcaa.buildView(m, ctxOf({ now: Date.parse(now) })).sections[3].status.label, "MONITORING", JSON.stringify(bad));
  }
  // drawn
  const r = fresh();
  MegaNcaa.render(r.sections, r.combined, ctxOf({ now: Date.parse(now) }), withDown(["WIH"], hockey(), womensHockey()), doc);
  const drawn = byClass(r.sections, "league");
  assert.match(drawn[4].textContent, /FEED UNAVAILABLE/);
  assert.match(drawn[4].textContent, /could not be updated recently/);
  assert.match(drawn[3].textContent, /MONITORING/);
  assert.ok(!/FEED UNAVAILABLE/.test(drawn[3].textContent));
});

test("hockey: the warning names all five sections", () => {
  assert.equal(MegaNcaa.sectionNames(), "NCAA Men's Basketball, NCAA Women's Basketball, NCAA Football, NCAA Men's Hockey and NCAA Women's Hockey");
  const broken = { ...modelOf(game()), error: true };
  const r = fresh();
  MegaNcaa.render(r.sections, r.combined, ctxOf({ view: "combined" }), broken, doc);
  assert.match(r.combined.textContent, /NCAA Men's Hockey and NCAA Women's Hockey: This feed could not be refreshed/);
});

test("hockey: the page's own fallback warning names all five sections", () => {
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  assert.ok(html.includes("NCAA Men's Basketball, NCAA Women's Basketball, NCAA Football, NCAA Men's Hockey and NCAA Women's Hockey could not be displayed. The league boards are not affected."));
});

test("hockey: the help text names hockey, says why links are missing, and does not name ESPN", () => {
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  const help = html.match(/<details><summary>NCAA Men's Basketball[\s\S]*?<\/details>/)[0];
  assert.ok(help.includes("men's college hockey and women's college hockey"));
  assert.ok(help.includes("a finished hockey game links to its box score on collegehockeyinc.com once that site has posted it"));
  assert.ok(!help.includes("Hockey games usually have no link at all"));
  assert.ok(help.includes("Basketball and hockey show yesterday, today and tomorrow"));
  assert.ok(!/espn/i.test(help));
});

test("the NCAA help text does not name ESPN and explains the status tags", () => {
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  const help = html.match(/<details><summary>NCAA Men's Basketball[\s\S]*?<\/details>/)[0];
  assert.ok(!/espn/i.test(help));
  for (const word of ["MONITORING", "OFFSEASON", "PAUSED", "FEED UNAVAILABLE", "MONITORING STATUS UNKNOWN"]) assert.ok(help.includes(word), word);
  assert.ok(/not official league reports/.test(help));
});

// ---- status tag colours (DEC-014): the college cards use the same classes as the league cards ----
test("college cards: live, scheduled and final tags get the same colour classes as the league cards", () => {
  const model = modelOf(game(), liveGame({ key: "l", espn_game_id: "401900041" }), finalGame({ key: "f", espn_game_id: "401900042" }));
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ query: "umass" }), model, doc);
  const tags = byClass(sections, "game").map(g => {
    const pill = byClass(byClass(g, "game-status")[0], "pill")[0];
    return [pill.textContent, pill.className];
  });
  const byText = Object.fromEntries(tags.map(([text, cls]) => [text, cls]));
  assert.equal(Object.values(byText).length, 3, JSON.stringify(tags));
  assert.deepEqual(Object.values(byText).sort(), ["pill game-final", "pill game-live", "pill game-scheduled"]);
  assert.ok(!Object.values(byText).some(cls => classes({ className: cls }).includes("active")), "the green monitoring colour is no longer used on game tags");
});

// ---- playoff tag (DEC-015) and warning colour for college games (DEC-014 follow-up) ----
const CFP = "College Football Playoff \u00b7 First Round";
const renderQuery = (model, query = "") => {
  const { sections, combined } = fresh();
  MegaNcaa.render(sections, combined, ctxOf({ query }), model, doc);
  return sections;
};
const cardsOf = sections => byClass(sections, "game");
const cardText = card => card.textContent;
const tagsOf = card => byClass(card, "playoff-tag").map(n => n.textContent);
const pillOf = card => byClass(byClass(card, "game-status")[0], "pill")[0];

test("playoff games show a tag naming the round; other games show none", () => {
  const cfp = game({ sports: ["FBS"], key: "football:401874295", espn_game_id: "401874295", home_team: "BYU Cougars", away_team: "Indiana Hoosiers", playoff: CFP });
  const fcs = game({ sports: ["FCS"], key: "football:401935634", espn_game_id: "401935634", home_team: "South Dakota State Jackrabbits", away_team: "South Dakota Coyotes", playoff: "FCS Playoff \u00b7 Semifinals" });
  const bowl = game({ sports: ["FBS"], key: "football:401874406", espn_game_id: "401874406", home_team: "Alabama Crimson Tide", away_team: "Cincinnati Bearcats" });
  const sections = renderQuery(modelOf(cfp, fcs, bowl));
  const found = cardsOf(sections).map(card => [cardText(card).includes("Indiana") ? "cfp" : cardText(card).includes("South Dakota") ? "fcs" : "bowl", tagsOf(card)]);
  const by = Object.fromEntries(found);
  assert.deepEqual(by.cfp, [CFP]);
  assert.deepEqual(by.fcs, ["FCS Playoff \u00b7 Semifinals"]);
  assert.deepEqual(by.bowl, []);
  // the tag uses the same small-tag style as the league cards' "Playoffs" tag
  const tag = byClass(cardsOf(sections)[0], "playoff-tag")[0] || byClass(sections, "playoff-tag")[0];
  assert.ok(classes(tag).includes("pill") && classes(tag).includes("competition-type"));
});

test("every round's label is accepted; unsafe or odd labels are ignored", () => {
  const good = [CFP, "College Football Playoff \u00b7 Quarterfinal \u00b7 Vrbo Fiesta Bowl", "College Football Playoff \u00b7 Quarterfinal \u00b7 Chick-fil-A Peach Bowl",
    "College Football Playoff \u00b7 Semifinal \u00b7 Capital One Orange Bowl", "College Football Playoff \u00b7 National Championship",
    "FCS Playoff \u00b7 Quarterfinals", "FCS Playoff \u00b7 Championship"];
  good.forEach((label, i) => {
    const sport = label.startsWith("FCS") ? "FCS" : "FBS";
    const read = MegaNcaa.readGames(feedOf(game({ sports: [sport], key: "football:" + (700 + i), espn_game_id: String(700 + i), playoff: label })));
    assert.equal(read.games[0].playoff, label, label);
  });
  const bad = ["<b>x</b>", "College Football Playoff", "College Football Playoff \u00b7 <img src=x>", "Playoffs \u00b7 First Round", "NCAA Tournament \u00b7 First Round",
    "College Football Playoff \u00b7 " + "x".repeat(200), "College Football Playoff - First Round", "", null, 5, {}, ["College Football Playoff \u00b7 First Round"]];
  bad.forEach((label, i) => {
    const read = MegaNcaa.readGames(feedOf(game({ sports: ["FBS"], key: "football:" + (800 + i), espn_game_id: String(800 + i), playoff: label })));
    assert.equal(read.games[0].playoff, "", JSON.stringify(label));
    assert.equal(read.skipped, 0, "a bad label never drops the game");
  });
  // basketball and hockey never show a football playoff tag, even if one were sent
  for (const sport of ["MBB", "WBB", "MIH", "WIH"]) {
    const read = MegaNcaa.readGames(feedOf(game({ sports: [sport], key: "x:" + sport, espn_game_id: "9" + sport.length, playoff: CFP })));
    assert.equal(read.games[0].playoff, "", sport);
  }
});

test("searching playoff, playoffs, CFP or the round finds playoff games only", () => {
  const cfp = game({ sports: ["FBS"], key: "football:1", espn_game_id: "401874295", home_team: "BYU Cougars", away_team: "Indiana Hoosiers", playoff: CFP });
  const fcs = game({ sports: ["FCS"], key: "football:2", espn_game_id: "401935634", home_team: "Montana State Bobcats", away_team: "Stephen F. Austin Lumberjacks", playoff: "FCS Playoff \u00b7 Semifinals" });
  const bowl = game({ sports: ["FBS"], key: "football:3", espn_game_id: "401874406", home_team: "Alabama Crimson Tide", away_team: "Cincinnati Bearcats" });
  const model = modelOf(cfp, fcs, bowl);
  const names = query => cardsOf(renderQuery(model, query)).map(card => /Indiana/.test(cardText(card)) ? "cfp" : /Montana/.test(cardText(card)) ? "fcs" : "bowl").sort();
  assert.deepEqual(names("playoff"), ["cfp", "fcs"]);
  assert.deepEqual(names("playoffs"), ["cfp", "fcs"]);
  assert.deepEqual(names("cfp"), ["cfp"], "CFP means the College Football Playoff, not the FCS bracket");
  assert.deepEqual(names("first round"), ["cfp"]);
  assert.deepEqual(names("semifinals"), ["fcs"]);
  assert.deepEqual(names("indiana"), ["cfp"], "team search still works");
  assert.deepEqual(names("alabama"), ["bowl"]);
});

test("college games that are postponed, cancelled, suspended or delayed get the violet warning tag", () => {
  const cases = [
    ["suspended after the start", finalGame({ key: "e1", espn_game_id: "401900051", status: "STATUS_SUSPENDED", status_text: "Suspended" }), "Suspended", "pill game-exception"],
    ["postponed", game({ key: "e2", espn_game_id: "401900052", status: "STATUS_POSTPONED", status_text: "Postponed" }), "Postponed", "pill game-exception"],
    ["canceled", game({ key: "e3", espn_game_id: "401900053", status: "STATUS_CANCELED", status_text: "Canceled" }), "Canceled", "pill game-exception"],
    ["delayed while live", liveGame({ key: "e4", espn_game_id: "401900054", status: "STATUS_DELAYED", status_text: "Delayed - 1st" }), "Live \u00b7 Delayed - 1st", "pill game-exception"],
    ["ordinary scheduled", game({ key: "n1", espn_game_id: "401900055" }), "Scheduled", "pill game-scheduled"],
    ["ordinary live", liveGame({ key: "n2", espn_game_id: "401900056" }), "Live \u00b7 9:24 - 1st", "pill game-live"],
    ["ordinary final", finalGame({ key: "n3", espn_game_id: "401900057" }), "Final", "pill game-final"],
    ["final in overtime", finalGame({ key: "n4", espn_game_id: "401900058", status_text: "Final/OT" }), "Final/OT", "pill game-final"],
  ];
  const model = modelOf(...cases.map(c => c[1]));
  const sections = renderQuery(model);
  const seen = new Map(cardsOf(sections).map(card => [pillOf(card).textContent, pillOf(card).className]));
  for (const [name, , text, cls] of cases) assert.equal(seen.get(text), cls, name + ": " + [...seen].join(" | "));
  // the words on the card are exactly what ESPN said; only the colour class differs
  assert.equal(MegaNcaa.readGames(feedOf(cases[0][1])).games[0].statusText, "Suspended");
});

test("a rescheduled game is not shown as a warning, and bad status values never break a card", () => {
  const odd = [null, undefined, 5, {}, ["STATUS_POSTPONED"], "STATUS_RESCHEDULED"];
  odd.forEach((status, i) => {
    const read = MegaNcaa.readGames(feedOf(game({ key: "r" + i, espn_game_id: String(401900100 + i), status, status_text: status === "STATUS_RESCHEDULED" ? "Rescheduled" : "12/10 - 6:30 PM EST" })));
    assert.equal(read.games.length, 1, String(status));
    assert.equal(read.games[0].exceptional, false, String(status));
  });
});

// ---- DEC-016: "Next game: <date>" beside a paused or offseason tag ----
const withNext = (model, next) => ({ ...model, feed: { ...model.feed, next_games: next } });
const nextOf = (model, now, id = "NCAA Men's Hockey") => tag(model, now, id).next;
const entry = (date, checked = "2026-12-24") => ({ date, checked_on: checked, looked_through: "2027-01-08" });

test("next game: a paused section shows the date the tracker found, in Eastern time, worded like the league sections", () => {
  const now = "2026-12-24T17:40:00Z";
  const model = withNext(at("2026-12-24T17:30:00Z"), { MIH: entry("2026-12-28"), WIH: entry("2027-01-02") });
  assert.equal(tag(model, now, "NCAA Men's Hockey").label, "PAUSED · NO GAMES");
  assert.equal(nextOf(model, now, "NCAA Men's Hockey"), "Next game: Mon, Dec 28");
  assert.equal(nextOf(model, now, "NCAA Women's Hockey"), "Next game: Sat, Jan 2, 2027", "a different year says the year");
});

test("next game: a section with two sports shows the earlier date, and ignores the sport with none", () => {
  const now = "2026-12-24T17:40:00Z";
  const model = withNext(at("2026-12-24T17:30:00Z"), { FBS: entry("2027-01-09"), FCS: entry("2026-12-31") });
  assert.equal(nextOf(model, now, "NCAA Football"), "Next game: Thu, Dec 31");
  assert.equal(nextOf(withNext(at("2026-12-24T17:30:00Z"), { FBS: entry(null), FCS: entry("2027-01-09") }), now, "NCAA Football"), "Next game: Sat, Jan 9, 2027");
});

test("next game: offseason shows a date only when the tracker found one", () => {
  const now = "2026-07-15T12:10:00Z";
  assert.equal(tag(withNext(at("2026-07-15T12:00:00Z"), { MBB: entry("2026-11-03") }), now).label, "OFFSEASON");
  assert.equal(nextOf(withNext(at("2026-07-15T12:00:00Z"), { MBB: entry("2026-11-03") }), now, "NCAA Men's Basketball"), "Next game: Tue, Nov 3");
  assert.equal(nextOf(at("2026-07-15T12:00:00Z"), now, "NCAA Men's Basketball"), "");
});

test("next game: nothing is shown for anything that is not a real, current date", () => {
  const now = "2026-12-24T17:40:00Z";
  const bad = [undefined, null, "text", 5, [], { MIH: null }, { MIH: "2026-12-28" }, { MIH: entry("2026-12-23") }, { MIH: entry("2026-02-30") },
    { MIH: entry("20261228") }, { MIH: entry("2026-12-28 ") }, { MIH: entry(20261228) }, { MIH: entry(["2026-12-28"]) }, { MIH: { checked_on: "2026-12-24" } },
    { MIH: entry("2026-13-01") }, { WBB: entry("2026-12-28") }];
  for (const next of bad) assert.equal(nextOf(withNext(at("2026-12-24T17:30:00Z"), next), now), "", JSON.stringify(next));
  assert.equal(nextOf(withNext(at("2026-12-24T17:30:00Z"), { MIH: entry("2026-12-24") }), now), "Next game: Thu, Dec 24", "today counts");
});

test("next game: not shown while monitoring, when the feed is down, or when the list is out of date", () => {
  const now = "2026-12-24T17:40:00Z";
  const next = { MIH: entry("2026-12-28"), MBB: entry("2026-12-28") };
  assert.equal(tag(withNext(at("2026-12-24T17:30:00Z", game({ sports: ["MIH"], key: "mih1", espn_game_id: "401900301" })), next), now, "NCAA Men's Hockey").label, "MONITORING");
  assert.equal(nextOf(withNext(at("2026-12-24T17:30:00Z", game({ sports: ["MIH"], key: "mih1", espn_game_id: "401900301" })), next), now, "NCAA Men's Hockey"), undefined);
  assert.equal(nextOf(withNext(at("2026-12-20T17:30:00Z"), next), now), undefined, "stale list: status unknown");
  assert.equal(nextOf({ ...withNext(at("2026-12-24T17:30:00Z"), next), error: true }, now), undefined);
});

test("next game: drawn right after the status tag, before the game count, only when there is one", () => {
  const draw = model => {
    const { sections, combined } = fresh();
    MegaNcaa.render(sections, combined, ctxOf({ now: Date.parse("2026-12-24T17:40:00Z") }), model, doc);
    return byClass(sections, "league");
  };
  const model = withNext(at("2026-12-24T17:30:00Z"), { MIH: entry("2026-12-28") });
  const hockey = draw(model).find(l => byClass(l, "league-title")[0].textContent === "NCAA Men's Hockey");
  const parts = byTag(hockey, "summary")[0].children.map(c => [c.className.trim(), c.textContent]);
  assert.deepEqual(parts, [["league-title", "NCAA Men's Hockey"], ["pill offseason", "PAUSED · NO GAMES"], ["muted next-game", "Next game: Mon, Dec 28"], ["muted", "0 games"]]);
  const other = draw(model).find(l => byClass(l, "league-title")[0].textContent === "NCAA Women's Hockey");
  assert.deepEqual(byTag(other, "summary")[0].children.map(c => c.className.trim()), ["league-title", "pill offseason", "muted"]);
});

test("next game: the feed check still accepts a feed that has no next_games, and one that has them", () => {
  assert.doesNotThrow(() => MegaNcaa.validateFeed(feedOf(game())));
  assert.doesNotThrow(() => MegaNcaa.validateFeed({ ...feedOf(game()), next_games: { MIH: entry("2026-12-28") } }));
  assert.doesNotThrow(() => MegaNcaa.validateFeed({ ...feedOf(game()), next_games: "garbage" }));
});
