const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const MegaLogos = require("../command-center/team-logos.js");
const MegaSearch = require("../command-center/search.js");
const MegaNcaa = require("../command-center/ncaa-board.js");
const DATA = require("../command-center/team-logos-data.js");

// ---- a tiny stand-in for the browser page ----
class FakeNode {
  constructor(tag) { this.tagName = tag; this.children = []; this.className = ""; this._text = null; this.listeners = {}; this.attrs = {}; this.hidden = false; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text !== null ? this._text : this.children.map(c => c.textContent).join(""); }
  append(...items) { for (const item of items) this.children.push(typeof item === "string" ? Object.assign(new FakeNode("#text"), { _text: item }) : item); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type) { for (const fn of this.listeners[type] || []) fn(); }
  all(test, out = []) { if (test(this)) out.push(this); for (const c of this.children) c.all(test, out); return out; }
}
const doc = { createElement: tag => new FakeNode(tag) };
const imgs = root => root.all(n => n.tagName === "img");
const hasClass = (n, c) => n.className.split(/\s+/).includes(c);

// ---- every team on the Mega Board's own team list ----
const EXPECTED_WITHOUT_LOGO = ["WNBA: Connecticut Sun"]; // ESPN's WNBA list has no team by that name today

test("every pro team on the Mega Board's list gets its own logo, except the ones named here", () => {
  const without = [];
  for (const league of MegaSearch.LEAGUES) {
    for (const team of MegaSearch.TEAMS[league]) {
      const byName = MegaLogos.proLogo(league, team.name, MegaSearch);
      const byNickname = MegaLogos.proLogo(league, team.nickname, MegaSearch);
      if (!byName) { without.push(league + ": " + team.name); continue; }
      // the logo found must belong to this team and nobody else
      assert.ok(MegaLogos.norm(byName.name).includes(MegaLogos.norm(team.nickname)), team.name + " matched " + byName.name);
      assert.equal(byNickname && byNickname.name, byName.name, team.name + " by nickname");
    }
  }
  assert.deepEqual(without, EXPECTED_WITHOUT_LOGO);
});

test("every team ESPN lists is reachable by its own full name", () => {
  let count = 0;
  for (const league of Object.keys(DATA.pro)) {
    for (const row of DATA.pro[league]) {
      const found = MegaLogos.proLogo(league, row[0], MegaSearch);
      assert.ok(found && found.name === row[0], league + " " + row[0]);
      count++;
    }
  }
  assert.ok(count >= 139, "ESPN list size " + count);
});

test("names as the games spell them find the right logo", () => {
  const cases = [
    ["NHL", "Blues", "St. Louis Blues"], ["NHL", "Bruins", "Boston Bruins"], ["NHL", "Utah", "Utah Mammoth"],
    ["NBA", "LA Clippers", "LA Clippers"], ["NBA", "Los Angeles Clippers", "LA Clippers"], ["NBA", "Hawks", "Atlanta Hawks"],
    ["NFL", "49ers", "San Francisco 49ers"], ["NFL", "San Francisco 49ers", "San Francisco 49ers"], ["NFL", "Chargers", "Los Angeles Chargers"],
    ["MLB", "St Louis Cardinals", "St. Louis Cardinals"], ["MLB", "Athletics", "Athletics"], ["MLB", "White Sox", "Chicago White Sox"],
    ["WNBA", "Houston Comets", "Houston Comets"], ["WNBA", "Valkyries", "Golden State Valkyries"],
  ];
  for (const [league, name, expected] of cases) {
    const found = MegaLogos.proLogo(league, name, MegaSearch);
    assert.equal(found && found.name, expected, league + " " + name);
  }
});

test("an unclear or unknown name gets no logo rather than a wrong one", () => {
  for (const [league, name] of [["NBA", "Nowhere Foo"], ["NFL", "New York"], ["NBA", "Los Angeles"], ["NHL", ""], ["MLB", "Sox"], ["WNBA", "Connecticut Sun"], ["XYZ", "Hawks"]]) {
    assert.equal(MegaLogos.proLogo(league, name, MegaSearch), null, league + " " + name);
  }
});

test("odd input never throws and never gives a logo", () => {
  const weird = [undefined, null, 0, 42, {}, [], ["Hawks"], () => 1, "<img src=x onerror=alert(1)>", "../../etc/passwd", "a".repeat(5000), Symbol.iterator.toString()];
  for (const value of weird) {
    assert.doesNotThrow(() => MegaLogos.proLogo("NBA", value, MegaSearch));
    assert.doesNotThrow(() => MegaLogos.proLogo(value, "Hawks", MegaSearch));
    assert.doesNotThrow(() => MegaLogos.collegeLogo(value));
    assert.doesNotThrow(() => MegaLogos.proRow(doc, "NBA", value, MegaSearch));
    assert.doesNotThrow(() => MegaLogos.collegeRow(doc, value, value, value, value));
    assert.doesNotThrow(() => MegaLogos.row(value, value, value));
  }
  assert.equal(MegaLogos.proLogo("NBA", {}, MegaSearch), null);
  assert.equal(MegaLogos.proRow(doc, "NBA", null, MegaSearch), null);
  assert.equal(MegaLogos.proRow(undefined, "NBA", { label: "Atlanta Hawks @ Denver Nuggets" }, MegaSearch), null);
});

test("every picture address points at ESPN's image server and nowhere else", () => {
  for (const league of Object.keys(DATA.pro)) {
    for (const row of DATA.pro[league]) {
      const entry = MegaLogos.proLogo(league, row[0], MegaSearch);
      for (const url of [entry.normal, entry.dark]) {
        const parsed = new URL(url);
        assert.equal(parsed.protocol, "https:");
        assert.equal(parsed.host, "a.espncdn.com");
        assert.match(parsed.pathname, /^\/[A-Za-z0-9._\/-]+\.png$/);
        assert.equal(parsed.search, "");
      }
    }
  }
  assert.equal(MegaLogos.collegeLogo("2349").dark, "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2349.png");
  assert.equal(MegaLogos.collegeLogo(2349).normal, "https://a.espncdn.com/i/teamlogos/ncaa/500/2349.png");
  for (const bad of ["", "abc", "12/../3", "2349.png", "-5", "1e3", "12345678", " ", "２３４９"]) assert.equal(MegaLogos.collegeLogo(bad), null, JSON.stringify(bad));
});

test("a data row with a bad address is skipped and the others still work", () => {
  const rows = { pro: { NBA: [["Bad Team", "Bad", "BAD", "http://evil.example/x.png", "/../x.png"], ["Atlanta Hawks", "Hawks", "ATL", "/i/teamlogos/nba/500/atl.png", "/i/teamlogos/nba/500-dark/atl.png"], null, 7] }, collegeExtra: { "5": ["/guid/not-a-picture", "http://evil.example/x.png"], "6": "text", "7": ["/guid/ok/logos/a.png", "/guid/ok/logos/a-dark.png"] } };
  const fs2 = require("node:fs"), src = fs2.readFileSync(path.join(__dirname, "../command-center/team-logos.js"), "utf8");
  const mod = { exports: {} };
  new Function("module", "require", "globalThis", src)(mod, undefined, { MegaLogoData: rows });
  const api = mod.exports;
  assert.equal(api.proLogo("NBA", "Bad Team"), null);
  assert.equal(api.proLogo("NBA", "Atlanta Hawks").dark, "https://a.espncdn.com/i/teamlogos/nba/500-dark/atl.png");
  // bad or unusable college entries fall back to the usual address; a good one is used
  assert.equal(api.collegeLogo("5").dark, "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/5.png");
  assert.equal(api.collegeLogo("6").dark, "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/6.png");
  assert.equal(api.collegeLogo("7").dark, "https://a.espncdn.com/guid/ok/logos/a-dark.png");
});

test("colleges whose usual picture is missing use ESPN's different picture when there is one", () => {
  const extras = Object.entries(DATA.collegeExtra);
  assert.ok(extras.length >= 15, "extras listed: " + extras.length);
  for (const [id, pair] of extras) {
    assert.match(id, /^\d{1,7}$/);
    const logo = MegaLogos.collegeLogo(id);
    assert.match(logo.normal, /^https:\/\/a\.espncdn\.com\/guid\/[0-9a-f-]{36}\/logos\/[A-Za-z0-9._-]+\.png$/);
    assert.match(logo.dark, /^https:\/\/a\.espncdn\.com\/guid\/[0-9a-f-]{36}\/logos\/[A-Za-z0-9._-]+\.png$/);
    assert.equal(logo.normal, "https://a.espncdn.com" + pair[0]);
  }
  assert.equal(MegaLogos.collegeLogo("2349").dark, "https://a.espncdn.com/i/teamlogos/ncaa/500-dark/2349.png", "others keep the usual address");
});

// ---- the little row of logos ----
test("a pro game gets away logo, then home logo, loading the dark-background pictures", () => {
  const games = {
    NBA: { label: "Atlanta Hawks @ Denver Nuggets", date: "2026-12-17" },
    NHL: { label: "Blues @ Bruins" },
    NFL: { slug: "49ers-at-chargers-2026-reg-15", away_name: "San Francisco 49ers", home_name: "Los Angeles Chargers", label: "Watch Replay, 49ers 31, Chargers 21, Thursday, December 17" },
    MLB: { label: "New York Yankees @ Boston Red Sox" },
    WNBA: { label: "Houston Comets @ Seattle Storm" },
  };
  for (const [league, game] of Object.entries(games)) {
    const row = MegaLogos.proRow(doc, league, game, MegaSearch);
    assert.ok(row, league);
    const pics = imgs(row);
    assert.equal(pics.length, 2, league);
    for (const pic of pics) { assert.match(pic.src, /^https:\/\/a\.espncdn\.com\/i\/teamlogos\/[a-z]+\/500-dark\/[a-z]+\.png$/); assert.equal(pic.alt, ""); assert.equal(pic.width, 22); }
    assert.equal(row.attrs["aria-hidden"], "true");
  }
  const nba = imgs(MegaLogos.proRow(doc, "NBA", games.NBA, MegaSearch));
  assert.match(nba[0].src, /\/atl\.png$/); assert.match(nba[1].src, /\/den\.png$/);
  assert.equal(nba[0].title, "Atlanta Hawks");
});

test("a team without a logo leaves an empty space and the other logo stays on its own side", () => {
  const row = MegaLogos.proRow(doc, "WNBA", { label: "Connecticut Sun @ Seattle Storm" }, MegaSearch);
  assert.equal(imgs(row).length, 1);
  assert.match(imgs(row)[0].src, /\/sea\.png$/);
  assert.equal(row.children[0].className, "logo-gap");            // away side is the empty one
  assert.equal(row.children[2].tagName, "img");                    // home logo sits on the right
  assert.equal(MegaLogos.proRow(doc, "WNBA", { label: "Connecticut Sun @ Nowhere Foo" }, MegaSearch), null);
});

test("a picture that will not load: plain version tried once, then only that logo is hidden", () => {
  const row = MegaLogos.proRow(doc, "NBA", { label: "Atlanta Hawks @ Denver Nuggets" }, MegaSearch);
  const [away, home] = imgs(row);
  assert.match(away.src, /500-dark\/atl\.png$/);
  away.fire("error");
  assert.match(away.src, /\/500\/atl\.png$/, "tries the plain version");
  away.fire("error");
  assert.ok(hasClass(away, "logo-missing"), "then hides itself");
  assert.ok(!hasClass(home, "logo-missing"), "the other logo is untouched");
  assert.equal(row.hidden, false);
  home.fire("error"); home.fire("error");
  assert.equal(row.hidden, true, "no logo left: the whole row hides");
});

// ---- college sections ----
const ESPN = "https://www.espn.com/";
function raw(over = {}) {
  return {
    key: "mbb:401923326", espn_game_id: "401923326", sports: ["MBB"], date_et: "2026-12-10", start_utc: "2026-12-10T23:30Z",
    state: "pre", status: "STATUS_SCHEDULED", status_text: "12/10 - 6:30 PM EST", completed: false,
    home_team: "Sacred Heart Pioneers", away_team: "UMass Lowell River Hawks", home_score: null, away_score: null, neutral_site: false,
    team_ids: { home: "2529", away: "2349" }, schools: { home: { name: "Sacred Heart University" }, away: null },
    espn_links: { game_page: ESPN + "mens-college-basketball/game/_/gameId/401923326/x" }, reports: [], ...over,
  };
}
const modelOf = (...current) => {
  const feed = { updated_at: "2026-12-10T23:25:49.990011+00:00", current, archive: [], scoreboards: {} };
  const read = MegaNcaa.readGames(feed);
  return { feed, games: read.games, skipped: read.skipped, error: false, loaded: true };
};
const ctxOf = over => ({ league: "all", query: "", status: "all", team: "all", competition: "all", date: "all", timeZone: "America/New_York",
  view: "combined", now: Date.parse("2026-12-10T23:40:00Z"), matchesDate: () => true, ...over });
const draw = (model, ctx) => { const sections = new FakeNode("div"), combined = new FakeNode("div"); MegaNcaa.render(sections, combined, ctx, model, doc); return combined; };
const labelOf = root => root.all(n => hasClass(n, "label"))[0].textContent;

test("college games carry ESPN's team numbers, and anything that is not a plain number is ignored", () => {
  const good = modelOf(raw()).games[0];
  assert.equal(good.awayId, "2349"); assert.equal(good.homeId, "2529");
  const odd = modelOf(raw({ team_ids: { home: "../x", away: { a: 1 } } })).games[0];
  assert.equal(odd.awayId, ""); assert.equal(odd.homeId, "");
  for (const bad of [null, "text", 5, [], undefined]) {
    const game = modelOf(raw({ team_ids: bad })).games[0];
    assert.ok(game, "game still read");
    assert.equal(game.awayId, ""); assert.equal(game.homeId, "");
  }
});

test("college cards show both logos, and look the same without them", () => {
  const model = modelOf(raw());
  const withLogos = draw(model, ctxOf({ logos: MegaLogos }));
  const pics = imgs(withLogos);
  assert.equal(pics.length, 2);
  assert.match(pics[0].src, /ncaa\/500-dark\/2349\.png$/); assert.match(pics[1].src, /ncaa\/500-dark\/2529\.png$/);
  const plain = draw(model, ctxOf());
  assert.equal(imgs(plain).length, 0);
  assert.equal(labelOf(withLogos), labelOf(plain));
  assert.equal(withLogos.textContent, plain.textContent.replace("NCAA Men's Basketball", "NCAA Men's Basketball@"), "only the small @ between the logos is added");
});

test("a college team with no number simply has no logo, and the next team is not affected", () => {
  const model = modelOf(raw({ team_ids: { home: "2529" } }), raw({ key: "mbb:2", espn_game_id: "2", team_ids: { home: "1", away: "2" } }), raw({ key: "mbb:3", espn_game_id: "3", team_ids: {} }));
  const combined = draw(model, ctxOf({ logos: MegaLogos }));
  const cards = combined.all(n => n.tagName === "article");
  assert.equal(cards.length, 3);
  assert.deepEqual(cards.map(c => imgs(c).length), [1, 2, 0]);
});

test("if the logo helper itself fails, the college cards are still drawn", () => {
  const model = modelOf(raw());
  const broken = { collegeRow() { throw new Error("boom"); } };
  const combined = draw(model, ctxOf({ logos: broken }));
  assert.equal(combined.all(n => n.tagName === "article").length, 1);
  assert.match(labelOf(combined), /UMass Lowell River Hawks @ Sacred Heart Pioneers/);
  assert.equal(imgs(combined).length, 0);
});

// ---- the page ----
test("the Mega Board page loads the logo files first and draws logos safely", () => {
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  const order = ['src="./search.js"', 'src="./team-logos-data.js"', 'src="./team-logos.js"', 'src="./ncaa-board.js"'].map(s => html.indexOf(s));
  assert.ok(order.every(i => i > 0), "all four scripts present");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "loaded in this order");
  assert.match(html, /function teamLogoRow\(g,l\)\{try\{return typeof MegaLogos==="undefined"\?null:MegaLogos\.proRow\(document,l,g,MegaSearch\)\}catch\{return null\}\}/);
  assert.equal((html.match(/teamLogoRow\(/g) || []).length, 3, "defined once, used on the current and archive cards");
  assert.match(html, /logos:typeof MegaLogos==="undefined"\?null:MegaLogos/);
});
