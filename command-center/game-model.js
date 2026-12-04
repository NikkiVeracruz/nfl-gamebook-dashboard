/* Game state shared by the current and archive views. */
function normalize(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchesTeam(part, team) {
  const query = normalize(part);
  if (!query || !team) return false;
  return [team.displayName, team.shortDisplayName, team.name, team.abbreviation, team.location].some(value => {
    const token = normalize(value);
    return token && (query.includes(token) || token.includes(query));
  });
}

function matchesEvent(game, event) {
  if (game.id && String(game.id) === String(event.id)) return true;
  const teams = event.competitions?.[0]?.competitors || [];
  const away = teams.find(side => side.homeAway === "away")?.team;
  const home = teams.find(side => side.homeAway === "home")?.team;
  let pair = (game.label || "").split(/\s+@\s+|\s+at\s+/i);
  if (pair.length !== 2 && game.slug) {
    pair = game.slug.split("-at-").map(value => value.replace(/-/g, " "));
  }
  return pair.length >= 2 && matchesTeam(pair[0], away) && matchesTeam(pair[1], home);
}

function scoreboardState(game, league, events) {
  const candidates = events.filter(event => {
    if (typeof event?.date !== "string" || !matchesEvent(game, event)) return false;
    const start = new Date(event.date);
    return Number.isFinite(start.getTime()) &&
      (dateOffsetET(0, start) === game.date || event.date.slice(0, 10) === game.date);
  });
  const exact = candidates.filter(event => exactContextEvent(game, league, event));
  const needsExact = ["NBA", "WNBA"].includes(league) || game.scoreboard_id ||
    game.doubleheader === true || (game.start_time && ["NHL", "MLB"].includes(league));
  let event = null;
  if (exact.length === 1) event = exact[0];
  else if (!exact.length && !needsExact && candidates.length === 1) event = candidates[0];

  const type = event?.status?.type;
  const exceptional = exceptionalStatus(type?.name) || exceptionalStatus(type?.description) ||
    exceptionalStatus(game.status) || exceptionalStatus(game.exceptional_status);
  const feedStates = { FINAL: "post", OFF: "post", LIVE: "in", FUT: "pre", SCHEDULED: "pre" };
  let st = type?.state || feedStates[String(game.status || "").toUpperCase()] || "unknown";
  if (exceptional && exceptional !== "Rescheduled") st = "exception";
  return { st, event, exceptional };
}

function interpretGame(game, league, events = []) {
  const { st, event, exceptional } = scoreboardState(game, league, events);
  const report = MegaReports.assess(game, league);
  const categories = { post: "final", in: "live", pre: "scheduled" };
  const labels = { post: "Final", in: "Live", pre: "Scheduled" };
  const text = st === "exception" ? exceptional :
    event?.status?.type?.shortDetail || labels[st] || String(game.status || "Status unknown");
  return {
    st, event, text, report,
    category: categories[st] || "unknown",
    competition: competitionLabel(game, league, event),
    available: report.category === "verified",
  };
}

function competitionMatches(label, filter) {
  if (filter === "all") return true;
  if (filter === "unknown") return !label;
  if (label === filter) return true;
  return filter === "Playoffs" &&
    ["Wild Card", "Division Series", "League Championship Series", "World Series"].includes(label);
}

function competitionLabel(g,l,event){
 const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)?obj[key]:null;
 const labels={regular_season:"Regular season",preseason:"Preseason",playoffs:"Playoffs",postseason:"Playoffs",all_star:"All-Star",nba_all_star:"All-Star",wnba_all_star:"All-Star",nba_cup:"NBA Cup",commissioners_cup:"Commissioner's Cup",spring_training:"Spring training",wild_card:"Wild Card",division_series:"Division Series",league_championship:"League Championship Series",world_series:"World Series",exhibition:"Exhibition",nhl_preseason:"Preseason",nhl_regular_season:"Regular season",nhl_playoffs:"Playoffs",nhl_all_star:"All-Star"};
 if(l==="NFL"){const m=String(g.slug||"").match(/^.+-at-.+-\d{4}-(pre|reg|post)-\d+$/i);return m?own({pre:"Preseason",reg:"Regular season",post:"Playoffs"},m[1].toLowerCase()):null;}
 if(l==="NHL"){const id=String(g.id||"");return /^\d{10}$/.test(id)?own({"01":"Preseason","02":"Regular season","03":"Playoffs","04":"All-Star"},id.slice(4,6)):null;}
 if(l==="MLB"){return own({S:"Spring training",R:"Regular season",F:"Wild Card",D:"Division Series",L:"League Championship Series",W:"World Series",A:"All-Star",E:"Exhibition"},String(g.game_type||"").toUpperCase())||own(labels,g.competition);}
 if(l!=="NBA"&&l!=="WNBA")return null;
 const known=own(labels,g.competition);if(known)return known;
 // ESPN event IDs must match exactly; no fuzzy team/date match for classification.
 if(!g.id||String(g.id)!==String(event?.id))return null;
 const notes=(event.competitions||[]).flatMap(c=>Array.isArray(c.notes)?c.notes:[]).map(n=>String(n.headline||""));
 if(l==="NBA"&&notes.some(n=>/\b(?:NBA Cup|Emirates NBA Cup|In-Season Tournament)\b/i.test(n)))return "NBA Cup";
 if(l==="WNBA"&&notes.some(n=>/\bCommissioner['’]s Cup\b/i.test(n)))return "Commissioner's Cup";
 if(notes.some(n=>/\bAll-Star\b/i.test(n)))return "All-Star";
 const type=event.season?.type;
 return own({"1":"Preseason","2":"Regular season","3":"Playoffs"},String(type));
}
function exceptionalStatus(value){
 const s=String(value||"").toLowerCase();
 if(/\b(?:cancelled|canceled|cancel)\b/.test(s.replace(/_/g," ")))return "Cancelled";
 if(/\bpostpon(?:ed|ement)\b/.test(s.replace(/_/g," ")))return "Postponed";
 if(/\bsuspend(?:ed|sion)\b/.test(s.replace(/_/g," ")))return "Suspended";
 if(/\bdelay(?:ed)?\b/.test(s.replace(/_/g," ")))return "Delayed";
 if(/\brescheduled\b/.test(s.replace(/_/g," ")))return "Rescheduled";
 return null;
}
function contextLabels(g,l,event){
 // Never associate context with a fuzzy or ambiguous event. NFL metadata is
 // persisted by its independently reconciled schedule producer.
 const e=g.id&&String(g.id)===String(event?.id)&&["NBA","WNBA"].includes(l)?event:null;
 const typ=e?.status?.type||{};
 const completed=typ.completed===true||/^(final|off|game over)$/i.test(String(g.status||""));
 const labels=[];
 const exceptional=exceptionalStatus(typ.name)||exceptionalStatus(typ.description)||exceptionalStatus(typ.shortDetail)||exceptionalStatus(g.exceptional_status)||exceptionalStatus(g.status);
 if(exceptional)labels.push(exceptional);
 const integer=x=>Number.isInteger(x)&&x>0&&x<=99?x:null;
 const period=integer(g.final_period)||integer(completed?e?.status?.period:null);
 if(completed&&!exceptional){
   const ending=String(g.finish_type||"").toUpperCase();
   if(l==="NHL"&&ending==="SO")labels.push("Shootout");
   else if(l==="NHL"&&ending==="OT")labels.push(period>4?(period-3)+"OT":"OT");
   else if(["NFL","NBA","WNBA"].includes(l)&&period>4)labels.push(period===5?"OT":(period-4)+"OT");
   else if(l==="MLB"&&integer(g.final_inning)&&integer(g.scheduled_innings)&&g.final_inning>g.scheduled_innings)labels.push(g.final_inning+" innings");
 }
 if(l==="MLB"&&g.doubleheader===true&&[1,2].includes(g.game_number))labels.push("Game "+g.game_number);
 const competition=competitionLabel(g,l,e);
 const playoff=competition==="Playoffs"||["Wild Card","Division Series","League Championship Series","World Series"].includes(competition);
 if(playoff){
   let round=null,number=null;
   if(l==="NFL"){
     const m=String(g.playoff_note||"").match(/\b(Wild Card|Divisional Round|Divisional Playoffs|Conference Championships?|AFC Championship|NFC Championship|Super Bowl)\b/i);
     round=m?.[1]||null;
   }else if(l==="NHL"){
     const id=String(g.id||"");
     if(/^\d{4}030[1-4]\d[1-7]$/.test(id)){
       round=({1:"First Round",2:"Second Round",3:"Conference Finals",4:"Stanley Cup Final"})[id[7]];
       number=Number(id[9]);
     }
   }else{
     const notes=[g.playoff_note,...(e?.competitions||[]).flatMap(c=>Array.isArray(c.notes)?c.notes.map(n=>n?.headline):[])].filter(x=>typeof x==="string");
     for(const note of notes){
       const m=note.match(/\b(first round|second round|conference semifinals|conference semi-finals|conference finals|semifinals|semi-finals|quarterfinals|quarter-finals|NBA Finals|WNBA Finals|Finals|Wild Card(?: Series)?|Division Series|League Championship Series|World Series|ALCS|NLCS|ALDS|NLDS)\b/i);
       if(m&&!round)round=m[1];
       const n=note.match(/\bGame ([1-7])\b/i);
       if(n&&!number)number=Number(n[1]);
     }
     if(l==="MLB")round=null; // already shown by competition indicator
   }
   if(round||number)labels.push([round,number?"Game "+number:null].filter(Boolean).join(" · "));
 }
 return labels;
}
