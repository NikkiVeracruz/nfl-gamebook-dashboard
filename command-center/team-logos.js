/*
 * Mega Board team logos (display only).
 * - Never fetches or changes games, reports, links, statuses, filters or searches.
 * - A team with no logo is simply shown without one. Nothing in here can stop a card from drawing:
 *   every public function catches its own problems and answers "no logo" instead.
 * - Pro teams are matched by name against team-logos-data.js (made from ESPN's team lists).
 * - College teams use ESPN's team number, which the college tracker already saves with every game.
 * - Pictures are loaded by the browser from ESPN's image server. Nothing is copied or stored here.
 * - If a picture does not load, the browser tries the plain version once, then that one logo is hidden.
 */
(function (root, factory) {
  let data = root && root.MegaLogoData;
  if (!data && typeof require === "function") {
    try { data = require("./team-logos-data.js"); } catch (error) { data = null; }
  }
  const api = factory(data && typeof data === "object" ? data : {});
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.MegaLogos = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (DATA) {
  "use strict";

  const BASE = "https://a.espncdn.com";
  const SIZE = 22;

  function norm(value) {
    return String(value == null ? "" : value).normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()
      .replace(/\s+/g, " ");
  }

  // Only plain ESPN picture paths are ever used to build an address.
  const isPath = value => typeof value === "string" && /^\/[A-Za-z0-9._\/-]+\.png$/.test(value) && !value.includes("..");

  const PRO = DATA.pro && typeof DATA.pro === "object" ? DATA.pro : {};
  const EXTRA = DATA.collegeExtra && typeof DATA.collegeExtra === "object" ? DATA.collegeExtra : {};

  const INDEX = {};
  for (const league of Object.keys(PRO)) {
    const full = new Map(), nick = new Map(), repeated = new Set();
    for (const row of Array.isArray(PRO[league]) ? PRO[league] : []) {
      try {
        const name = String(row[0] || ""), nickname = String(row[1] || ""), normal = row[3], dark = row[4];
        if (!name || (!isPath(normal) && !isPath(dark))) continue;
        const entry = Object.freeze({
          name,
          normal: BASE + (isPath(normal) ? normal : dark),
          dark: BASE + (isPath(dark) ? dark : normal),
        });
        full.set(norm(name), entry);
        const key = norm(nickname);
        if (key) { if (nick.has(key)) repeated.add(key); else nick.set(key, entry); }
      } catch (error) { /* one odd row never affects the others */ }
    }
    for (const key of repeated) nick.delete(key); // a nickname shared by two teams is never guessed
    INDEX[String(league).toUpperCase()] = { full, nick };
  }

  /* A pro team's logo, found by the name the game uses (full name, nickname, or anything the
     Mega Board's own team list recognises as exactly one team). Unknown or unclear: null. */
  function proLogo(league, name, search) {
    try {
      const index = INDEX[String(league || "").toUpperCase()];
      const key = norm(name);
      if (!index || !key) return null;
      let entry = index.full.get(key) || index.nick.get(key);
      if (!entry && search && typeof search.findTeams === "function") {
        const found = search.findTeams(league, name, false);
        if (found.length === 1) entry = index.full.get(norm(found[0].name)) || index.nick.get(norm(found[0].nickname));
      }
      return entry || null;
    } catch (error) { return null; }
  }

  /* A college team's logo from ESPN's team number. Anything that is not a plain number: null.
     A few schools have no picture at the usual address but do have a different one on ESPN; those are listed
     in the data file and used instead. */
  function collegeLogo(teamId) {
    try {
      const id = String(teamId == null ? "" : teamId).trim();
      if (!/^\d{1,7}$/.test(id)) return null;
      const other = Object.prototype.hasOwnProperty.call(EXTRA, id) ? EXTRA[id] : null;
      if (Array.isArray(other) && (isPath(other[0]) || isPath(other[1]))) {
        return Object.freeze({
          name: "",
          normal: BASE + (isPath(other[0]) ? other[0] : other[1]),
          dark: BASE + (isPath(other[1]) ? other[1] : other[0]),
        });
      }
      return Object.freeze({
        name: "",
        normal: BASE + "/i/teamlogos/ncaa/500/" + id + ".png",
        dark: BASE + "/i/teamlogos/ncaa/500-dark/" + id + ".png",
      });
    } catch (error) { return null; }
  }

  /* The two team names of a pro game, away first. */
  function proSides(league, game, search) {
    try {
      if (!game || typeof game !== "object") return [];
      const away = game.away_name || game.away_team, home = game.home_name || game.home_team;
      if (away && home) return [String(away), String(home)];
      return search && typeof search.readGameTeams === "function" ? search.readGameTeams(league, game) : [];
    } catch (error) { return []; }
  }

  /* One small row: away logo, "@", home logo. A side without a logo keeps an empty space so the
     other logo stays on the correct side. No logo on either side: null (nothing is drawn). A logo
     that fails to load is hidden by itself; if both fail, the whole row is hidden. */
  function row(doc, away, home) {
    try {
      if (!doc || !((away && away.logo) || (home && home.logo))) return null;
      const box = doc.createElement("span");
      box.className = "team-logos";
      if (typeof box.setAttribute === "function") box.setAttribute("aria-hidden", "true");
      const pictures = [];
      const side = (logo, title) => {
        if (!logo) { const gap = doc.createElement("span"); gap.className = "logo-gap"; return gap; }
        const img = doc.createElement("img");
        img.className = "team-logo";
        img.alt = "";
        img.width = SIZE; img.height = SIZE;
        img.loading = "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer";
        if (title) img.title = String(title);
        const tries = logo.dark === logo.normal ? [logo.dark] : [logo.dark, logo.normal];
        let next = 0;
        const load = () => {
          if (next < tries.length) { img.src = tries[next++]; return; }
          img.className = "team-logo logo-missing";
          if (pictures.every(p => /logo-missing/.test(p.className))) box.hidden = true;
        };
        img.addEventListener("error", load);
        pictures.push(img);
        load();
        return img;
      };
      const at = doc.createElement("span");
      at.className = "logo-at"; at.textContent = "@";
      box.append(side(away && away.logo, away && away.title), at, side(home && home.logo, home && home.title));
      return box;
    } catch (error) { return null; }
  }

  /* Ready-made rows for the page. */
  function proRow(doc, league, game, search) {
    try {
      const sides = proSides(league, game, search);
      if (sides.length !== 2) return null;
      const [a, h] = sides;
      return row(doc, { logo: proLogo(league, a, search), title: a }, { logo: proLogo(league, h, search), title: h });
    } catch (error) { return null; }
  }
  function collegeRow(doc, awayId, awayName, homeId, homeName) {
    try {
      return row(doc, { logo: collegeLogo(awayId), title: awayName }, { logo: collegeLogo(homeId), title: homeName });
    } catch (error) { return null; }
  }

  return Object.freeze({ norm, proLogo, collegeLogo, proSides, row, proRow, collegeRow, leagues: Object.freeze(Object.keys(INDEX)) });
});
