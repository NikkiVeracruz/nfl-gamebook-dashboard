"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const search = require("../command-center/search.js");

const totals = {NFL:32, NBA:30, WNBA:15, NHL:32, MLB:30};
const sample = (label, extras={}) => ({label,date:"2026-11-22", ...extras});

test("Every 2026 league has a team directory with zero games", () => {
  for (const [league,count] of Object.entries(totals)) {
    assert.equal(search.TEAMS[league].length, count, league);
    assert.equal(search.getTeams(league).length, count, league);
  }
  assert.ok(search.getTeams("all").length >= 130);
  assert.ok(search.getTeams("WNBA").includes("Portland Fire"));
  assert.ok(search.getTeams("WNBA").includes("Toronto Tempo"));
  assert.ok(search.getTeams("MLB").includes("Athletics"));
  assert.ok(search.getTeams("NHL").includes("Utah Mammoth"));
});

test("City names and common abbreviations resolve teams in every league", () => {
  const checks = [
    ["NFL","DEN","Denver Broncos"],
    ["NFL","NYC","New York Jets"],
    ["NFL","LA","Los Angeles Chargers"],
    ["NBA","Denver","Denver Nuggets"],
    ["NBA","SF","Golden State Warriors"],
    ["NBA","NY","Brooklyn Nets"],
    ["WNBA","SF","Golden State Valkyries"],
    ["WNBA","PDX","Portland Fire"],
    ["WNBA","Toronto","Toronto Tempo"],
    ["WNBA","NYC","New York Liberty"],
    ["NHL","DEN","Colorado Avalanche"],
    ["NHL","SLC","Utah Mammoth"],
    ["NHL","DC","Washington Capitals"],
    ["MLB","Denver","Colorado Rockies"],
    ["MLB","SF","San Francisco Giants"],
    ["MLB","SAC","Athletics"],
    ["MLB","NYC","New York Mets"],
    ["MLB","LAD","Los Angeles Dodgers"],
  ];
  for (const [league,query,expected] of checks) {
    assert.ok(search.findTeams(league,query).some(t => t.name === expected),
      league + " " + query + " -> " + expected);
  }
  assert.deepEqual(search.findTeams("WNBA","LA").map(x=>x.name), ["Los Angeles Sparks"]);
  assert.equal(search.findTeams("NHL","Denver").length, 1);
});

test("Active and archived matchups match market, nickname, abbreviation and typo", () => {
  const game = sample("Denver Nuggets @ Los Angeles Lakers");
  for (const q of ["DEN", "Denver", "Nuggets", "LAL", "LA", "Los Angeles", "Denvar",
                  "Nuggets @ Lakers", "Denver vs Los Angeles"]) {
    assert.equal(search.matchesQuery("NBA",game,q),true,"Match " + q);
  }
  assert.equal(search.matchesQuery("NBA",game,"New York"),false);
  assert.equal(search.matchesQuery("NBA",game,"Denver vs Miami"),false);
  assert.equal(search.matchesQuery("NBA",game,"DEN @ LAL"),true);
});

test("NFL slugs allow search when labels show only scores", () => {
  const game = sample("Watch Replay, Broncos 26, Chiefs 23, Sunday", {
    slug:"broncos-at-chiefs-2026-reg-11"
  });
  assert.deepEqual(search.readGameTeams("NFL",game),["broncos","chiefs"]);
  assert.equal(search.matchesQuery("NFL",game,"Denver"),true);
  assert.equal(search.matchesQuery("NFL",game,"KC"),true);
  assert.equal(search.matchesQuery("NFL",game,"Broncos vs Chiefs"),true);
  assert.equal(search.matchesQuery("NFL",game,"Lakers"),false);
  assert.equal(search.matchesSelectedTeam("NFL",game,"Denver Broncos"),true);
  assert.equal(search.matchesSelectedTeam("NFL",game,"New York Giants"),false);
});

test("Dropdown team selection uses identity, not literal label text", () => {
  const nhl = sample("Avalanche @ Mammoth");
  assert.equal(search.matchesSelectedTeam("NHL",nhl,"Colorado Avalanche"),true);
  assert.equal(search.matchesSelectedTeam("NHL",nhl,"Utah Mammoth"),true);
  assert.equal(search.matchesSelectedTeam("NHL",nhl,"New York Rangers"),false);
  const mlb = sample("Athletics @ Dodgers");
  assert.equal(search.matchesSelectedTeam("MLB",mlb,"Athletics"),true);
  assert.equal(search.matchesSelectedTeam("MLB",mlb,"Los Angeles Dodgers"),true);
  assert.equal(search.matchesQuery("MLB",mlb,"Sacramento"),true);
});

test("Empty WNBA and MLB feeds do not affect team search", () => {
  assert.equal(search.getTeams("WNBA").length,15);
  assert.equal(search.getTeams("MLB").length,30);
  const wnba = sample("Portland Fire @ Toronto Tempo");
  assert.equal(search.matchesQuery("WNBA",wnba,"PDX"),true);
  assert.equal(search.matchesSelectedTeam("WNBA",wnba,"Portland Fire"),true);
  assert.equal(search.matchesQuery("WNBA",wnba,"Toronto"),true);
  assert.equal(search.matchesSelectedTeam("WNBA",wnba,"Atlanta Dream"),false);
});

test("Overlapping city aliases are league scoped and not partial substrings", () => {
  const dallas = sample("Dallas Wings @ Atlanta Dream");
  assert.equal(search.matchesQuery("WNBA",dallas,"LA"),false);
  assert.equal(search.matchesQuery("WNBA",dallas,"NY"),false);
  assert.equal(search.matchesQuery("WNBA",dallas,"ATL"),true);
  assert.deepEqual(search.findTeams("MLB","LA").map(t=>t.name).sort(),
    ["Los Angeles Angels", "Los Angeles Dodgers"]);
  assert.equal(search.matchesQuery("MLB",sample("New York Yankees @ Boston Red Sox"),"NYC"),true);
  assert.equal(search.matchesQuery("NBA",sample("Brooklyn Nets @ New York Knicks"),"NYC"),true);
});

test("NCAA does not appear", () => {
  assert.deepEqual(search.getTeams("NCAA"),[]);
  assert.deepEqual(search.findTeams("NCAA","Denver"),[]);
});

test("Typo search applies to long expressions, not short abbreviations", () => {
  assert.equal(search.findTeams("MLB","Denvar").some(t=>t.name==="Colorado Rockies"),true);
  assert.equal(search.findTeams("MLB","LA").length,2);
  assert.equal(search.findTeams("MLB","B").length,0);
});

test("State and province searches cover every franchise in the directory", () => {
  for (const [league, teams] of Object.entries(search.TEAMS)) {
    for (const team of teams) {
      assert.ok(team.region, team.name);
      const opponent = teams.find(other => other.region !== team.region);
      assert.equal(search.matchesQuery(league, sample(team.name + " @ " + opponent.name),
        team.region), true, team.name + " in " + team.region);
    }
  }
});

test("State searches cover multiple markets while metro searches stay local", () => {
  const cases = [
    ["NFL", "Jaguars @ Chiefs", "Florida", "Tampa Bay"],
    ["NBA", "Magic @ Knicks", "Florida", "Tampa Bay"],
    ["NHL", "Panthers @ Bruins", "Florida", "Tampa Bay"],
    ["MLB", "Marlins @ Cubs", "Florida", "Tampa Bay"],
    ["NFL", "Bills @ Chiefs", "New York", "NYC"],
    ["NBA", "Nets @ Celtics", "New York", "Buffalo"],
    ["WNBA", "Liberty @ Sun", "New York", "Buffalo"],
    ["NHL", "Sabres @ Bruins", "New York", "NYC"],
    ["MLB", "Yankees @ Red Sox", "New York", "Buffalo"],
    ["NHL", "Senators @ Bruins", "Ontario", "Toronto"],
    ["NHL", "Hurricanes @ Bruins", "North Carolina", "Charlotte"],
  ];
  for (const [league, label, broad, local] of cases) {
    const game = sample(label);
    assert.equal(search.matchesQuery(league, game, broad), true, label + " / " + broad);
    assert.equal(search.matchesQuery(league, game, local), false, label + " / " + local);
  }
  assert.equal(search.matchesQuery("NFL", sample("Jets @ Chiefs"), "New York"), true);
  assert.equal(search.matchesQuery("NFL", sample("Jets @ Chiefs"), "New Jersey"), true);
  assert.equal(search.matchesQuery("NHL", sample("Lightning @ Bruins"), "Tampa Bay"), true);
  assert.equal(search.matchesQuery("MLB", sample("Rays @ Cubs"), "Tampa Ba"), true);
  assert.equal(search.matchesQuery("MLB", sample("Rays @ Yankees"), "Florida @ New York"), true);
});

test("Current search opens every league with a matching displayed game", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const vm = require("node:vm");
  const html = fs.readFileSync(path.join(__dirname, "../command-center/index.html"), "utf8");
  const source = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));
  const node = () => ({
    childNodes: [],
    append(...children) { this.childNodes.push(...children); },
    replaceChildren() { this.childNodes.length = 0; },
    addEventListener() {},
    classList: { toggle() {} },
  });
  const fields = new Map();
  const $ = id => {
    if (!fields.has(id)) fields.set(id, { ...node(), value: "all" });
    return fields.get(id);
  };
  const data = {
    NFL: { games: [sample("Broncos @ Chiefs")] },
    NBA: { games: [sample("Nuggets @ Lakers")] },
    NHL: { games: [sample("Avalanche @ Mammoth")] },
    MLB: { games: [sample("Rockies @ Dodgers")] },
    WNBA: { games: [sample("Wings @ Dream")] },
  };
  const state = { data, openLeagues: new Set(["WNBA"]), view: "sections" };
  const render = vm.runInNewContext([
    source("function currentDisplayedGames(", "function currentMonthET("),
    source("function filteredGames(", "function gameTeams("),
    source("function render(){", "function updateClocks("),
    "render",
  ].join("\n"), {
    $, node, state, MegaSearch: search,
    config: search.LEAGUES.map(id => ({ id })),
    threeDayDateSetET: () => new Set(["2026-11-22"]),
    links: {},
    statusFor: () => ({ st: "pre", report: {} }),
    competitionMatches: () => true,
    matchesRole: () => true,
    matchesDate: () => true,
    leagueMonitoring: () => ({ active: true }),
    updateAdvancedFilterCount() {},
    updateClocks() {},
    renderCollege() {},   // the two NCAA sections have their own tests (test_ncaa_board.cjs)
    card: node,
  });
  function opened(query) {
    $("search").value = query;
    render();
    return $("leagueSections").childNodes.flatMap((section, index) =>
      section.open ? [search.LEAGUES[index]] : []);
  }

  assert.deepEqual(opened("Nuggets"), ["NBA"]);
  assert.deepEqual(opened("Denver"), ["NFL", "NBA", "NHL", "MLB"]);
  assert.deepEqual(opened("Colorado"), ["NFL", "NBA", "NHL", "MLB"]);
  data.NFL.games = [sample("Jets @ Giants")];
  data.NHL.games[0].date = "2026-11-18";
  data.MLB.games = [];
  assert.deepEqual(opened("Colorado"), ["NBA"]);
  $("statusFilter").value = "live";
  assert.deepEqual(opened("Denver"), []);
  assert.deepEqual(opened(""), ["WNBA"]);
  assert.deepEqual([...state.openLeagues], ["WNBA"]);

  $("statusFilter").value = "all";
  data.NFL.games = [sample("Dolphins @ Bills"), sample("Buccaneers @ Chiefs")];
  data.NBA.games = [sample("Magic @ Knicks")];
  data.WNBA.games = [sample("Liberty @ Dream")];
  data.NHL.games = [sample("Lightning @ Sabres")];
  data.MLB.games = [sample("Rays @ Yankees")];
  assert.deepEqual(opened("New York"), ["NFL", "NBA", "WNBA", "NHL", "MLB"]);
  assert.deepEqual(opened("Florida"), ["NFL", "NBA", "NHL", "MLB"]);
  assert.deepEqual(opened("Tampa Bay"), ["NFL", "NHL", "MLB"]);
});
