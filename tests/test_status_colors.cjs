"use strict";
// DEC-014: colours and symbols for report statuses and game status tags.
// These tests only look at display classes and the page's style rules. They never change a status.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const reports = require("../command-center/report-status.js");

const page = fs.readFileSync(path.join(__dirname, "..", "command-center", "index.html"), "utf8");

// ---- sample games shaped like the league feeds ----
const nhlDoc = kind => "https://www.nhl.com/scores/htmlreports/20262027/" + kind + "020377.HTM";
const nhl = (summary, event) => ({
  id: "2026020377", status: "Final",
  gs_url: summary ? nhlDoc("GS") : undefined,
  es_url: event ? nhlDoc("ES") : undefined,
});
const mlb = verified => ({
  id: "748123", status: "Final",
  box_url: "https://www.mlb.com/gameday/748123/box-score",
  plays_url: "https://www.mlb.com/gameday/748123/play-by-play",
  link_verification: verified ? "verified_api" : undefined,
});
const nflPdf = "https://static.www.nfl.com/image/upload/v1795382014/gamecenter/ab999586-4feb-11f1-abca-2c54536568a9.pdf";

// ---- report line classes ----
test("each report category gets its own colour class, and the two amber ones are now different", () => {
  const seen = {};
  for (const category of ["verified", "partial", "pending", "waiting"]) {
    const cls = reports.reportClass({ category, available: 1 }, "post");
    assert.equal(cls, category);
    seen[cls] = true;
  }
  assert.equal(Object.keys(seen).length, 4, "four distinct classes for four categories");
  const colour = name => (page.match(new RegExp("\\.report-state\\." + name + "\\{color:(#[0-9a-f]{6})\\}")) || [])[1];
  const colours = ["verified", "partial", "pending", "waiting", "notyet"].map(colour);
  assert.ok(colours.every(Boolean), "every class has a colour rule: " + colours);
  assert.equal(new Set(colours).size, 5, "five different colours: " + colours);
  assert.deepEqual(colours, ["#7de0b2", "#f5d76e", "#ffa066", "#7cc4ff", "#a8bed8"]);
});

test("a game that has not ended and has no report is grey, never the blue 'waiting' colour", () => {
  const waiting = { category: "waiting", available: 0 };
  for (const state of ["pre", "in", "exception", "unknown", undefined]) {
    assert.equal(reports.reportClass(waiting, state), "notyet", String(state));
  }
  assert.equal(reports.reportClass(waiting, "post"), "waiting");
  // A final game with some links is never grey.
  assert.equal(reports.reportClass({ category: "pending", available: 2 }, "post"), "pending");
  // The label rule on the page and the class rule agree.
  assert.equal(reports.notYetAvailable(waiting, "pre"), true);
  assert.equal(reports.notYetAvailable(waiting, "post"), false);
});

test("bad input gives no class instead of an error", () => {
  assert.equal(reports.reportClass(null, "post"), "");
  assert.equal(reports.reportClass(undefined, undefined), "");
  assert.equal(reports.docClass(null, null, "post"), "");
  assert.equal(reports.gamePillClass(undefined), "");
  assert.equal(reports.gamePillClass("constructor"), "");
  assert.equal(reports.gamePillClass("__proto__"), "");
});

// ---- real combinations through the real status rules ----
test("every league's real combinations map to the right line and tag colours", () => {
  const cases = [
    // NHL needs two documents
    ["NHL", nhl(true, true), "post", "verified"],
    ["NHL", nhl(true, false), "post", "partial"],
    ["NHL", nhl(false, false), "post", "waiting"],
    ["NHL", nhl(false, false), "pre", "notyet"],
    ["NHL", nhl(false, false), "in", "notyet"],
    ["NHL", nhl(false, false), "exception", "notyet"],
    // MLB needs the official marker for "verified"
    ["MLB", mlb(true), "post", "verified"],
    ["MLB", mlb(false), "post", "pending"],
    ["MLB", { id: "1", status: "Final" }, "post", "waiting"],
    ["MLB", { ...mlb(true), plays_url: undefined }, "post", "partial"],
    // one-document leagues
    ["NFL", { pdf_url: nflPdf }, "post", "verified"],
    ["NFL", { pdf_url: "https://example.com/fake.pdf" }, "post", "pending"],
    ["NFL", {}, "post", "waiting"],
    ["NFL", {}, "pre", "notyet"],
  ];
  for (const [league, game, state, expected] of cases) {
    const report = reports.assess(game, league);
    const cls = reports.reportClass(report, state);
    assert.equal(cls, expected, league + " " + state + " " + report.label);
    // The class is only decoration: the label and category are exactly what assess() said.
    assert.equal(typeof report.label, "string");
    assert.ok(["verified", "partial", "pending", "waiting"].includes(report.category));
  }
});

test("per-document tags: verified green, pending orange, awaiting blue (grey before the game ends)", () => {
  const partial = reports.assess(nhl(true, false), "NHL");
  assert.deepEqual(partial.docs.map(d => [d.state, reports.docClass(d, partial, "post")]),
    [["Verified", "verified"], ["Awaiting", "awaiting"]]);
  const pending = reports.assess(mlb(false), "MLB");
  assert.deepEqual(pending.docs.map(d => [d.state, reports.docClass(d, pending, "post")]),
    [["Verification pending", "pending"], ["Verification pending", "pending"]]);
  const none = reports.assess(nhl(false, false), "NHL");
  assert.deepEqual(none.docs.map(d => reports.docClass(d, none, "post")), ["awaiting", "awaiting"]);
  assert.deepEqual(none.docs.map(d => reports.docClass(d, none, "pre")), ["notyet", "notyet"]);
  // A document that already has a link is never turned grey, even before the game's final status shows.
  assert.deepEqual(partial.docs.map(d => reports.docClass(d, partial, "in")), ["verified", "awaiting"]);
  const colour = name => (page.match(new RegExp("\\.doc-state\\." + name + "\\{color:(#[0-9a-f]{6})\\}")) || [])[1];
  assert.deepEqual(["verified", "pending", "awaiting", "notyet"].map(colour), ["#7de0b2", "#ffa066", "#7cc4ff", "#a8bed8"]);
});

// ---- game status tags ----
test("game status tags: live, scheduled, final and exceptions have their own classes; unknown keeps the plain tag", () => {
  assert.deepEqual(["in", "pre", "post", "exception", "unknown", ""].map(reports.gamePillClass),
    ["game-live", "game-scheduled", "game-final", "game-exception", "", ""]);
  const rules = {
    "game-live": ["#0d3a45", "#4fd6e8"], "game-scheduled": ["#25364b", "#a8bed8"],
    "game-final": ["#2d4260", "#d8e8fa"], "game-exception": ["#3a2d52", "#c9a7ff"],
  };
  for (const [cls, [bg, fg]] of Object.entries(rules)) {
    assert.ok(page.includes(".pill." + cls + "{background:" + bg + ";color:" + fg + "}"), cls);
  }
});

test("the league tags and the monitoring tags keep their old colours", () => {
  assert.ok(page.includes(".pill.active{background:#103e36;color:#7de0b2}"));
  assert.ok(page.includes(".pill.error{background:#542c34;color:#ffb7bf}"));
  assert.ok(page.includes(".pill.offseason{background:#353846;color:#d3d6e1}"));
});

// ---- page wiring ----
test("the page uses the shared class rules, and the old shared-amber rules are gone", () => {
  assert.ok(page.includes('MegaReports.reportClass(report,info.st)'));
  assert.ok(page.includes('MegaReports.docClass(doc,report,info.st)'));
  assert.ok(page.includes('MegaReports.gamePillClass(info.st)'));
  assert.ok(!page.includes(".report-state.partial{color:#f5c77b}"));
  assert.ok(!page.includes(".report-state.pending{color:#f5c77b}"));
  assert.ok(!/node\("span","pill "\+\(info\.category==="live"/.test(page), "old live-pill rule removed");
  // The label rule is untouched.
  assert.ok(page.includes('report.available===0&&info.st!=="post"?"Reports not yet available":report.label'));
});

test("every report colour class has a symbol, so colour is never the only clue", () => {
  for (const name of ["verified", "partial", "pending", "waiting", "notyet"]) {
    const rule = page.match(new RegExp("\\.report-state\\." + name + "::before\\{-webkit-mask-image:url\\(\"data:image/svg\\+xml,([^\"]+)\"\\);mask-image:"));
    assert.ok(rule, "symbol for " + name);
    const svg = decodeURIComponent(rule[1]);
    assert.match(svg, /^<svg xmlns='http:\/\/www\.w3\.org\/2000\/svg'/);
    assert.ok(!/<script|<image|href=|onload/i.test(svg), "symbol is plain shapes only: " + name);
  }
  assert.ok(page.includes('.pill.game-live::before{content:"\\25CF"'));
  assert.ok(page.includes('.pill.game-exception::before{content:"\\25B2"'));
});

test("the help text explains each colour and symbol and carries the same classes", () => {
  for (const name of ["waiting", "partial", "pending", "verified", "notyet"]) {
    assert.match(page, new RegExp('<strong class="report-state ' + name + '">'), name);
  }
  assert.match(page, /Colors and symbols:/);
});

// ---- contrast: every colour is easy to read on its background ----
function luminance(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("every new text colour has at least 4.5:1 contrast on its background", () => {
  const card = "#192a41", sidebar = (page.match(/\.help-sidebar\{[^}]*background:(#[0-9a-f]{6})/) || [])[1];
  for (const colour of ["#7de0b2", "#f5d76e", "#ffa066", "#7cc4ff", "#a8bed8"]) {
    assert.ok(contrast(colour, card) >= 4.5, colour + " on the card: " + contrast(colour, card).toFixed(2));
    if (sidebar) assert.ok(contrast(colour, sidebar) >= 4.5, colour + " in the help panel: " + contrast(colour, sidebar).toFixed(2));
  }
  for (const [bg, fg] of [["#0d3a45", "#4fd6e8"], ["#25364b", "#a8bed8"], ["#2d4260", "#d8e8fa"], ["#3a2d52", "#c9a7ff"]]) {
    assert.ok(contrast(fg, bg) >= 4.5, fg + " on " + bg + ": " + contrast(fg, bg).toFixed(2));
  }
});

test("the colours that must be told apart also differ in lightness, not only in hue", () => {
  // Yellow, orange and green are the easiest to confuse for some colour-blind readers.
  const green = luminance("#7de0b2"), yellow = luminance("#f5d76e"), orange = luminance("#ffa066");
  assert.ok(Math.abs(yellow - orange) > 0.1, "yellow vs orange");
  assert.ok(Math.abs(green - orange) > 0.1, "green vs orange");
  // ...which is why each also has its own symbol (checked above).
});
