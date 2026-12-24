/* NCAA Men's Basketball, NCAA Women's Basketball and NCAA Football sections of the Mega Board.
 *
 * Owner decisions DEC-006 and DEC-008 (2026-12-10): men's and women's basketball (each its own
 * section, like NBA and WNBA) and FBS/FCS football (one section) only. Every other NCAA sport stays off: this file only accepts the four
 * feed categories listed in SECTIONS and silently ignores anything else.
 *
 * What these sections are: a game list from the separate NCAA tracker, with links
 * to ESPN's own pages for each game. They do NOT check or verify official reports
 * and are never counted in the verified/partial/waiting totals of the five league
 * boards. No link to the tracker's own page is shown; its archive is not part of this board.
 *
 * Safety: the five league boards never depend on this file. The page loads it
 * defensively, a failed or slow download only affects these two sections, and all
 * text is always set as plain text, never as page code.
 */
const MegaNcaa = (() => {
  "use strict";

  const TRACKER_PAGE = "https://nikkiveracruz.github.io/ncaa-stats-link-dashboard/";
  const RAW_FEED = "https://raw.githubusercontent.com/NikkiVeracruz/ncaa-stats-link-dashboard/ncaa-data/feed.json";
  const ESPN_HOSTS = new Set(["www.espn.com", "espn.com"]);
  // DEC-011: the one other site this board ever links to, only for a finished hockey game's box score.
  const SITE_HOST = "www.collegehockeyinc.com";
  const AUTO_OPEN_AT_MOST = 20;
  // The tracker is set to run every five minutes, but GitHub usually runs it about once an hour.
  // A list older than this is shown as out of date.
  const STALE_AFTER_MS = 2 * 60 * 60 * 1000;

  // The ONLY categories this board will ever show.
  const SECTIONS = [
    { id: "NCAA Men's Basketball", months: [11, 12, 1, 2, 3, 4], groups: [
      { sport: "MBB", label: "Men's basketball", espn: "mens-college-basketball" },
    ] },
    { id: "NCAA Women's Basketball", months: [11, 12, 1, 2, 3, 4], groups: [
      { sport: "WBB", label: "Women's basketball", espn: "womens-college-basketball" },
    ] },
    { id: "NCAA Football", months: [8, 9, 10, 11, 12, 1], groups: [
      { sport: "FBS", label: "FBS", espn: "college-football" },
      { sport: "FCS", label: "FCS", espn: "college-football" },
    ] },
    // DEC-010 / DEC-011: hockey. ESPN gives hockey games no game page, box score or play-by-play link
    // (checked on every game on Dec 10-11). The game list comes from ESPN; a finished game links
    // to its box score on collegehockeyinc.com once the tracker has found it there (siteSide).
    { id: "NCAA Men's Hockey", months: [10, 11, 12, 1, 2, 3, 4], siteBox: true, siteSide: "m", groups: [
      { sport: "MIH", label: "Men's hockey", espn: "mens-college-hockey" },
    ] },
    { id: "NCAA Women's Hockey", months: [10, 11, 12, 1, 2, 3, 4], siteBox: true, siteSide: "w", groups: [
      { sport: "WIH", label: "Women's hockey", espn: "womens-college-hockey" },
    ] },
  ];
  const SPORT_INFO = {};
  for (const section of SECTIONS) {
    // A section with a single category (men's or women's basketball) needs no sub-heading.
    for (const group of section.groups) {
      SPORT_INFO[group.sport] = { ...group, section: section.id, showGroup: section.groups.length > 1, siteBox: section.siteBox === true, siteSide: section.siteSide || "" };
    }
  }

  const state = { feed: null, games: [], skipped: 0, error: false, loaded: false };
  const groupMemory = new Map();

  const feedUrls = () => {
    const stamp = "?ts=" + Date.now();
    return [TRACKER_PAGE + "feed.json" + stamp, RAW_FEED + stamp];
  };

  function norm(value) {
    return String(value == null ? "" : value).normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase()
      // Apostrophes and the Hawaiian okina join letters (St. John's, Hawai\u02bbi), so typing
      // "johns" or "hawaii" must still find them.
      .replace(/['`\u02bb\u02bc\u2018\u2019]/g, "")
      .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
  }

  function validateFeed(feed) {
    if (!feed || typeof feed !== "object" || !Array.isArray(feed.current)) {
      throw new Error("Invalid game list");
    }
    if (typeof feed.updated_at !== "string" || !Number.isFinite(Date.parse(feed.updated_at))) {
      throw new Error("Invalid update time");
    }
    return feed;
  }

  /* ESPN's own page for exactly this game, or null. Mirrors the tracker's checks:
     https, espn.com, no credentials/port/fragment, the right sport path, the right
     page type and the exact game id. Nothing is ever built or guessed here. */
  function safeEspnUrl(href, league, page, gameId) {
    if (typeof href !== "string") return null;
    let u;
    try { u = new URL(href); } catch { return null; }
    if (u.protocol !== "https:" || !ESPN_HOSTS.has(u.hostname) || u.username || u.password ||
        u.port || u.hash) return null;
    const parts = u.pathname.replace(/^\/+|\/+$/g, "").split("/");
    if (parts[0] !== league || parts[1] !== page) return null;
    if (parts[2] === "_" && parts[3] === "gameId" && parts[4] === gameId && !u.search &&
        (parts.length === 5 || (parts.length === 6 && /^[^/\\?#\s]{1,200}$/.test(parts[5])))) {
      return u.href;
    }
    if (page === "game" && parts.length === 2 && u.search === "?gameId=" + gameId) return u.href;
    return null;
  }

  /* One link per game (owner request, 2026-12-10): ESPN's game page, which ESPN turns into
     its live game page while the game is on. Only when ESPN has no game page for a game that
     has started is its box score linked instead. Play-by-play is never linked here. */
  function espnLinks(raw, info, gameState) {
    const id = String(raw.espn_game_id == null ? "" : raw.espn_game_id);
    if (!/^\d{1,12}$/.test(id)) return [];
    const given = raw.espn_links && typeof raw.espn_links === "object" ? raw.espn_links : {};
    const game = safeEspnUrl(given.game_page, info.espn, "game", id);
    if (game) return [{ label: gameState === "in" ? "Live game page" : "Game page", url: game }];
    const box = safeEspnUrl(given.box_score, info.espn, "boxscore", id);
    if (box && gameState !== "pre") return [{ label: "Box score", url: box }];
    return [];
  }

  /* DEC-011: the box score address the tracker found on collegehockeyinc.com for a finished
     hockey game, or null. Checked here again before it is ever shown: https, that one host,
     no credentials/port/query/fragment, exactly /box/final/<game date>/<team>/<team>/<m|w>
     with the game's own date and the right men's/women's letter. Nothing is built or guessed. */
  function safeSiteBoxUrl(href, day, side) {
    if (typeof href !== "string" || !side || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    let u;
    try { u = new URL(href); } catch { return null; }
    if (u.protocol !== "https:" || u.hostname !== SITE_HOST || u.username || u.password ||
        u.port || u.search || u.hash) return null;
    const m = /^\/box\/final\/(\d{8})\/[a-z0-9_]{1,8}\/[a-z0-9_]{1,8}\/([mw])$/.exec(u.pathname);
    if (!m || m[1] !== day.replace(/-/g, "") || m[2] !== side) return null;
    return u.href;
  }

  /* Links for a game. Hockey: a finished game's box score on the other site when the tracker
     has one; otherwise whatever ESPN itself supplies (normally nothing). Still one link only. */
  function gameLinks(raw, info, gameState, day) {
    if (info.siteBox && gameState === "post") {
      const box = safeSiteBoxUrl(raw.site_box_score, day, info.siteSide);
      if (box) return [{ label: "Box score", url: box }];
    }
    return espnLinks(raw, info, gameState);
  }

  const textOrEmpty = value => (typeof value === "string" ? value.trim() : "");
  const scoreOrNull = value => (typeof value === "number" && Number.isFinite(value) ? value : null);

  function statusLabel(raw, gameState) {
    const text = textOrEmpty(raw.status_text);
    if (gameState === "in") return text ? "Live \u00b7 " + text : "Live";
    if (gameState === "post") return text || "Final";
    // Not started. Keep ESPN's own words for postponed/cancelled/delayed games.
    const plain = !raw.status || raw.status === "STATUS_SCHEDULED";
    return plain || !text ? "Scheduled" : text;
  }

  /* DEC-015: the tracker saves a short "playoff" text for College Football Playoff and FCS playoff games, taken from
     ESPN's own game note (for example "College Football Playoff \u00b7 First Round"). It is shown only when it has exactly
     that shape and the game is FBS or FCS football; anything else is ignored and the card simply has no playoff tag. */
  const PLAYOFF_PART = "[A-Za-z0-9][A-Za-z0-9 '&.\\-]{0,59}";
  const PLAYOFF_LABEL = new RegExp("^(?:College Football Playoff|FCS Playoff) \u00b7 " + PLAYOFF_PART + "(?: \u00b7 " + PLAYOFF_PART + ")?$");
  function playoffLabel(value, sport) {
    return (sport === "FBS" || sport === "FCS") && typeof value === "string" && value.length <= 140 && PLAYOFF_LABEL.test(value) ? value : "";
  }

  /* DEC-014 follow-up: a postponed, cancelled, suspended or delayed game gets the same violet warning tag the league cards
     use. The words are the ones the league cards look for in ESPN's status; "rescheduled" is not a warning there either. */
  function isExceptional(raw) {
    return [raw.status, raw.status_text].some(value => {
      if (typeof value !== "string") return false;
      const s = value.toLowerCase().replace(/_/g, " ");
      return /\b(?:cancelled|canceled|cancel)\b/.test(s) || /\bpostpon(?:ed|ement)\b/.test(s) ||
        /\bsuspend(?:ed|sion)\b/.test(s) || /\bdelay(?:ed)?\b/.test(s);
    });
  }

  /* Turn the tracker's list into plain game records. Anything outside the four
     approved categories is ignored. A malformed or duplicate record is skipped and
     counted so the page can say so. */
  function readGames(feed) {
    const games = [];
    const seen = new Set();
    let skipped = 0;
    for (const raw of feed.current) {
      if (!raw || typeof raw !== "object") { skipped++; continue; }
      const sport = (Array.isArray(raw.sports) ? raw.sports : []).find(s => Object.hasOwn(SPORT_INFO, s));
      if (!sport) continue;
      const info = SPORT_INFO[sport];
      const key = textOrEmpty(raw.key);
      const gameState = raw.state;
      const home = textOrEmpty(raw.home_team), away = textOrEmpty(raw.away_team);
      const day = typeof raw.date_et === "string" ? raw.date_et : "";
      if (!key || seen.has(key) || !["pre", "in", "post"].includes(gameState) || !home || !away ||
          !/^\d{4}-\d{2}-\d{2}$/.test(day)) { skipped++; continue; }
      seen.add(key);
      const start = typeof raw.start_utc === "string" && Number.isFinite(Date.parse(raw.start_utc))
        ? raw.start_utc : "";
      const schools = raw.schools && typeof raw.schools === "object" ? raw.schools : {};
      // ESPN's team numbers, used only to show small team logos. Anything unusual is simply ignored.
      const ids = raw.team_ids && typeof raw.team_ids === "object" ? raw.team_ids : {};
      const teamNumber = value => (typeof value === "string" || typeof value === "number") && /^\d{1,7}$/.test(String(value)) ? String(value) : "";
      const schoolNames = ["home", "away"].map(side => textOrEmpty(schools[side] && schools[side].name));
      const playoff = playoffLabel(raw.playoff, sport);
      games.push({
        key, sport, sectionId: info.section, groupLabel: info.showGroup ? info.label : "",
        state: gameState, date: day, start,
        away, home, awayId: teamNumber(ids.away), homeId: teamNumber(ids.home),
        awayScore: gameState === "pre" ? null : scoreOrNull(raw.away_score),
        homeScore: gameState === "pre" ? null : scoreOrNull(raw.home_score),
        statusText: statusLabel(raw, gameState),
        neutral: raw.neutral_site === true,
        links: gameLinks(raw, info, gameState, day), siteBox: info.siteBox,
        playoff, exceptional: isExceptional(raw),
        // "playoff", "playoffs" and (for the College Football Playoff) "cfp" find these games in the search box.
        searchText: norm([away, home, ...schoolNames, playoff, playoff ? "playoffs" : "", playoff.startsWith("College") ? "cfp" : ""].join(" ")),
      });
    }
    return { games, skipped };
  }

  const NOISE_WORDS = new Set(["vs", "v", "at", "versus"]);
  function matchesQuery(game, query) {
    const terms = norm(query).split(" ").filter(term => term && !NOISE_WORDS.has(term));
    return terms.every(term => game.searchText.includes(term));
  }

  /* Which of the board's controls apply to these sections.
     - Team menu (pro teams), competition menu and the report-based status choices
       cannot describe these games, so choosing one hides them rather than guessing.
     - League, search, Live/Scheduled status, date shortcut and time zone all work. */
  function filtersActive(ctx) {
    return Boolean(norm(ctx.query)) || (ctx.status && ctx.status !== "all") ||
      (ctx.date && ctx.date !== "all");
  }

  function selectGames(games, ctx) {
    if (ctx.team && ctx.team !== "all") return [];
    if (ctx.competition && ctx.competition !== "all") return [];
    const status = ctx.status || "all";
    if (!["all", "live", "scheduled"].includes(status)) return [];
    const date = ctx.date || "all";
    if (date !== "all" && typeof ctx.matchesDate !== "function") return [];
    return games.filter(game =>
      (status === "all" || (status === "live" && game.state === "in") ||
        (status === "scheduled" && game.state === "pre")) &&
      (date === "all" || ctx.matchesDate({ date: game.date }, date)) &&
      matchesQuery(game, ctx.query || ""));
  }

  const stateRank = game => (game.state === "in" ? 0 : 1);
  function sortGames(games) {
    return [...games].sort((a, b) =>
      stateRank(a) - stateRank(b) ||
      String(a.start || a.date).localeCompare(String(b.start || b.date)) ||
      a.away.localeCompare(b.away));
  }

  /* The tag next to each section name, in the same words the league sections use.
     It is worked out only from what the tracker's list shows:
       FEED UNAVAILABLE           the list could not be refreshed
       MONITORING STATUS UNKNOWN  still loading, or the list has not been updated for a long time
       MONITORING                 games in this section are live or scheduled
       OFFSEASON                  nothing live or scheduled, and not in this sport's months
       PAUSED \u00b7 NO GAMES        nothing live or scheduled, during the season
                                  (PAUSED and OFFSEASON also carry "Next game: <date>" when the tracker found one)
     These sections do not check official reports, so the report-based tags
     (WAITING FOR REPORTS, DAILY RECOVERY) never apply. */
  function monthET(nowMs) {
    try {
      return Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "numeric" })
        .format(new Date(nowMs)));
    } catch { return new Date(nowMs).getUTCMonth() + 1; }
  }
  function nowOf(ctx) {
    const given = ctx && ctx.now;
    const ms = given instanceof Date ? given.getTime() : given;
    return Number.isFinite(ms) ? ms : Date.now();
  }
  /* DEC-016: the date of the next game, shown beside a paused or offseason tag.
     The tracker looks for it once a day and saves it per sport (feed.next_games). Only a real date that is
     today or later is used, and a sport the tracker could not look up simply has none. */
  function etDay(nowMs) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(new Date(nowMs));
      const get = kind => parts.find(part => part.type === kind).value;
      return get("year") + "-" + get("month") + "-" + get("day");
    } catch { return new Date(nowMs).toISOString().slice(0, 10); }
  }
  function realDay(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split("-").map(Number), check = new Date(Date.UTC(y, m - 1, d, 12));
    return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d ? value : null;
  }
  function nextGameText(section, feed, nowMs) {
    const saved = feed && feed.next_games && typeof feed.next_games === "object" ? feed.next_games : {};
    const today = etDay(nowMs);
    const days = section.groups.map(group => {
      const entry = saved[group.sport];
      return entry && typeof entry === "object" ? realDay(entry.date) : null;
    }).filter(day => day && day >= today).sort();
    if (!days.length) return "";
    const [y, m, d] = days[0].split("-").map(Number);
    const options = { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" };
    if (y !== Number(today.slice(0, 4))) options.year = "numeric";
    return "Next game: " + new Intl.DateTimeFormat("en-US", options).format(new Date(Date.UTC(y, m - 1, d, 12)));
  }
  function sectionStatus(section, games, model, nowMs) {
    if (model.error) return { label: "FEED UNAVAILABLE", style: "error", note: "" };
    if (!model.loaded) return { label: "MONITORING STATUS UNKNOWN", style: "", note: "" };
    // The tracker names any sport it could not update this time (hockey is optional there).
    const down = Array.isArray(model.feed && model.feed.unavailable_sports) ? model.feed.unavailable_sports : [];
    if (section.groups.some(group => down.includes(group.sport))) {
      return { label: "FEED UNAVAILABLE", style: "error",
        note: "This sport could not be updated recently, so these games may be out of date." };
    }
    const updated = Date.parse(model.feed && model.feed.updated_at);
    if (!Number.isFinite(updated) || nowMs - updated > STALE_AFTER_MS) {
      return { label: "MONITORING STATUS UNKNOWN", style: "",
        note: "The game list has not been updated recently, so these games may be out of date." };
    }
    if (games.some(game => game.state === "in" || game.state === "pre")) {
      return { label: "MONITORING", style: "active", note: "" };
    }
    if (!section.months.includes(monthET(nowMs))) {
      return { label: "OFFSEASON", style: "offseason", next: nextGameText(section, model.feed, nowMs),
        note: "This section is in its offseason. Games are listed again when they are scheduled." };
    }
    return { label: "PAUSED \u00b7 NO GAMES", style: "offseason", next: nextGameText(section, model.feed, nowMs),
      note: "No games in this section are live or scheduled right now. The list updates when games are added." };
  }

  /* Everything the page needs to draw, as plain data (no DOM). */
  function buildView(model, ctx) {
    const league = ctx.league || "all";
    const nowMs = nowOf(ctx);
    const sections = [];
    for (const section of SECTIONS) {
      const mine = model.games.filter(game => game.sectionId === section.id);
      const shown = selectGames(mine, ctx);
      sections.push({
        id: section.id,
        siteBox: section.siteBox === true,
        status: sectionStatus(section, mine, model, nowMs),
        visible: league === "all" || league === section.id,
        total: mine.length,
        shown: shown.length,
        groups: section.groups.map(group => ({
          key: section.id + "|" + group.sport,
          sport: group.sport,
          label: group.label,
          total: mine.filter(game => game.sport === group.sport).length,
          games: sortGames(shown.filter(game => game.sport === group.sport)),
        })),
      });
    }
    return {
      sections,
      combined: sortGames(sections.filter(s => s.visible).flatMap(s => s.groups.flatMap(g => g.games))),
    };
  }

  /* ---- drawing ---- */
  function make(doc, tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function anchor(doc, label, url) {
    const a = make(doc, "a", "", label);
    a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  }
  function startTime(game, zone) {
    if (!game.start) return "";
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: zone || "America/New_York", month: "short", day: "numeric",
        hour: "numeric", minute: "2-digit", timeZoneName: "short",
      }).format(new Date(game.start));
    } catch { return ""; }
  }

  // Colour class for a game's status tag (DEC-014); same colours as the league cards. Display only.
  const GAME_PILL_CLASSES = Object.freeze({ in: "game-live", pre: "game-scheduled", post: "game-final" });
  function gamePillClass(state, exceptional) {
    if (exceptional === true) return "game-exception";
    return Object.prototype.hasOwnProperty.call(GAME_PILL_CLASSES, state) ? GAME_PILL_CLASSES[state] : "";
  }

  // What a card says when it has no link. Hockey: the box score comes later, from another site.
  function noLinkText(game) {
    if (!game.siteBox) return "No game link available yet";
    return game.state === "post" ? "No box score link available yet" : "Box score link appears after the game, if one is posted";
  }

  function card(doc, game, ctx) {
    const c = make(doc, "article", "game");
    const match = make(doc, "div", "game-match"), status = make(doc, "div", "game-status");
    const links = make(doc, "div", "game-reports");
    match.append(make(doc, "span", "pill", game.sectionId));
    if (game.groupLabel) match.append(make(doc, "span", "pill competition-type", game.groupLabel));
    if (game.playoff) match.append(make(doc, "span", "pill competition-type playoff-tag", game.playoff));
    // Small team logos, when the page provides them. A missing logo or any problem here changes nothing else.
    try {
      const logoRow = ctx.logos && typeof ctx.logos.collegeRow === "function"
        ? ctx.logos.collegeRow(doc, game.awayId, game.away, game.homeId, game.home) : null;
      if (logoRow) match.append(logoRow);
    } catch (error) { /* the card is drawn without logos */ }
    match.append(make(doc, "p", "label", game.away + " @ " + game.home));
    match.append(make(doc, "p", "muted", game.date));
    const time = startTime(game, ctx.timeZone);
    if (time) match.append(make(doc, "p", "muted", time));
    if (game.neutral) match.append(make(doc, "p", "muted", "Neutral site"));
    status.append(make(doc, "span", ("pill " + gamePillClass(game.state, game.exceptional)).trim(), game.statusText));
    if (game.awayScore != null && game.homeScore != null) {
      status.append(make(doc, "p", "status", game.away + " " + game.awayScore + " \u2014 " + game.home + " " + game.homeScore));
    }
    links.append(make(doc, "p", "muted", "Not an official league report"));
    for (const link of game.links) links.append(anchor(doc, link.label, link.url));
    if (!game.links.length) links.append(make(doc, "p", "muted", noLinkText(game)));
    c.append(match, status, links);
    return c;
  }

  // "A, B, C, D and E" for the warning that names every section.
  function sectionNames() {
    const names = SECTIONS.map(section => section.id);
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  const warningText = "This feed could not be refreshed. Previously loaded information, if any, is retained. " +
    "Other leagues continue independently.";

  function sectionNode(doc, view, model, ctx) {
    const searching = Boolean(norm(ctx.query));
    const league = ctx.league || "all";
    const details = make(doc, "details", "league");
    details.open = searching ? view.shown > 0 : league !== "all" || (ctx.openSet && ctx.openSet.has(view.id));
    if (!searching && league === "all" && ctx.openSet) {
      details.addEventListener("toggle", () => {
        if (!details.isConnected) return;
        if (details.open) ctx.openSet.add(view.id); else ctx.openSet.delete(view.id);
      });
    }
    const summary = make(doc, "summary");
    summary.append(make(doc, "span", "league-title", view.id), make(doc, "span", "pill " + view.status.style, view.status.label));
    if (view.status.next) summary.append(make(doc, "span", "muted next-game", view.status.next));
    summary.append(make(doc, "span", "muted", view.total + " games"));
    details.append(summary);
    const content = make(doc, "div", "league-content");
    content.append(make(doc, "p", "muted", (view.siteBox ?
      "Game list. A finished game links to its box score on collegehockeyinc.com once that site has posted it. Before then there is no link. " :
      "Game list with a link to each game's page. ") +
      "These sections do not check official reports and are not counted in the totals above."));
    if (model.feed && model.feed.updated_at) {
      content.append(make(doc, "p", "muted", "Last feed update: " + new Date(model.feed.updated_at).toLocaleString()));
    }
    if (model.error) content.append(make(doc, "p", "warning", warningText));
    else if (view.status.note) content.append(make(doc, "p", "muted", view.status.note));
    if (model.skipped > 0) {
      content.append(make(doc, "p", "muted", model.skipped + (model.skipped === 1 ? " game was" : " games were") +
        " left out because the record was incomplete."));
    }
    if (!model.loaded && !model.error) content.append(make(doc, "p", "muted", "Loading the game list\u2026"));
    else if (!view.shown) {
      content.append(make(doc, "p", "empty", view.total ? "No games match the current filters." :
        "No games listed in the current window."));
    }
    // A search or a filter opens every group that has matches. Otherwise a group is
    // open when it is short, unless the person has opened or closed it themselves.
    const explicit = searching || filtersActive(ctx);
    for (const group of view.groups) {
      if (!group.games.length) continue;
      if (view.groups.length === 1) {          // men's or women's basketball: the games sit directly in the section
        const cards = make(doc, "div", "cards");
        for (const game of group.games) cards.append(card(doc, game, ctx));
        content.append(cards);
        continue;
      }
      const box = make(doc, "details", "link-group");
      const remembered = groupMemory.get(group.key);
      box.open = explicit || (remembered != null ? remembered : group.games.length <= AUTO_OPEN_AT_MOST);
      const title = make(doc, "summary", "", group.label + " (" + group.games.length + ")");
      title.addEventListener("click", () => groupMemory.set(group.key, !box.open));
      box.append(title);
      const cards = make(doc, "div", "cards");
      for (const game of group.games) cards.append(card(doc, game, ctx));
      box.append(cards);
      content.append(box);
    }
    details.append(content);
    return details;
  }

  /* Add the two sections (and, in the combined view, their game cards) to the
     board. Everything is built first and attached last, so a problem partway never
     leaves half a section on the page. */
  function render(sectionsEl, combinedEl, ctx, model = state, doc = document) {
    const view = buildView(model, ctx);
    const sectionNodes = [], combinedNodes = [];
    if (ctx.view === "combined") {
      if (model.error) combinedNodes.push(make(doc, "p", "warning", sectionNames() + ": " + warningText));
      for (const game of view.combined) combinedNodes.push(card(doc, game, ctx));
    } else {
      for (const section of view.sections) {
        if (section.visible) sectionNodes.push(sectionNode(doc, section, model, ctx));
      }
    }
    sectionsEl.append(...sectionNodes);
    combinedEl.append(...combinedNodes);
  }

  /* Load the tracker's list. Never throws: on any failure the last good list is kept
     and the error flag tells the page to say so. */
  async function fetchFeed(options = {}, model = state) {
    const read = options.readJson || (typeof MegaFeeds !== "undefined" ? MegaFeeds.readJson : null);
    const urls = options.urls || feedUrls();
    for (const url of urls) {
      try {
        const feed = validateFeed(await read(url));
        const { games, skipped } = readGames(feed);
        Object.assign(model, { feed, games, skipped, error: false, loaded: true });
        return true;
      } catch { /* try the next address */ }
    }
    model.error = true;
    return false;
  }

  return {
    SECTIONS, TRACKER_PAGE, state, validateFeed, readGames, safeEspnUrl, espnLinks,
    matchesQuery, selectGames, buildView, render, fetchFeed, filtersActive, sectionStatus, sectionNames,
  };
})();

if (typeof module === "object" && module.exports) module.exports = MegaNcaa;
