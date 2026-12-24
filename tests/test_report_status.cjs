"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const reports=require("../command-center/report-status.js");

const doc=(kind,id="2026020377") =>
  "https://www.nhl.com/scores/htmlreports/20262027/"+kind+id.slice(4)+".HTM";
const mlb=(id="748123") => ({
  id, status:"Final", box_url:"https://www.mlb.com/gameday/"+id+"/box-score",
  plays_url:"https://www.mlb.com/gameday/"+id+"/play-by-play",
  link_verification:"verified_api"
});

test("all five leagues have only the required official document types",()=>{
  assert.deepEqual(Object.fromEntries(Object.entries(reports.required)
    .map(([league,items])=>[league,items.map(i=>i.label)])),{
      NFL:["Official gamebook PDF"],NBA:["Official gamebook PDF"],
      WNBA:["Official gamebook PDF"],
      NHL:["Game Summary","Event Summary"],
      MLB:["Box score","Play-by-play"]
    });
});

test("NHL: partial Game Summary stays partial, not complete",()=>{
  const partial=reports.assess({id:"2026020377",gs_url:doc("GS")},"NHL");
  assert.equal(partial.category,"partial");
  assert.equal(partial.label,"Partial reports — 1 of 2 available");
  assert.equal(partial.docs[0].state,"Verified");
  assert.equal(partial.docs[1].state,"Awaiting");
  const complete=reports.assess({id:"2026020377",gs_url:doc("GS"),es_url:doc("ES")},"NHL");
  assert.equal(complete.category,"verified");
  assert.equal(complete.label,"All required reports verified — 2 of 2");
  assert.equal(complete.verified,2);
});

test("NHL: no URLs and wrongly associated report IDs are never verified",()=>{
  assert.equal(reports.assess({id:"2026020377"},"NHL").label,"Awaiting reports");
  const wrong=reports.assess({id:"2026020378",gs_url:doc("GS")},"NHL");
  assert.equal(wrong.category,"pending");
  assert.equal(wrong.docs[0].state,"Verification pending");
});

test("MLB: verification needs both links and official API proof",()=>{
  assert.equal(reports.assess(mlb(),"MLB").category,"verified");
  assert.equal(reports.assess({...mlb(),link_verification:undefined},"MLB").category,"pending");
  assert.equal(reports.assess({...mlb(),plays_url:undefined},"MLB").category,"partial");
  assert.equal(reports.assess({...mlb(),plays_url:"https://example.org/played"},"MLB").category,"pending");
  const duplicate={...mlb(),play_url:"https://www.mlb.com/gameday/748123/play-by-play"};
  assert.equal(reports.assess(duplicate,"MLB").docs.length,2);
});

test("NFL: distinguish awaiting gamebook from verified official PDF",()=>{
  const empty=reports.assess({},"NFL");
  assert.equal(empty.category,"waiting");
  assert.equal(empty.label,"Awaiting official gamebook");
  const found=reports.assess({pdf_url:"https://static.www.nfl.com/image/upload/v1795382014/gamecenter/ab999586-4feb-11f1-abca-2c54536568a9.pdf"},"NFL");
  assert.equal(found.category,"verified");
  assert.equal(found.label,"All required reports verified — 1 of 1");
  assert.equal(reports.assess({pdf_url:"https://example.com/fake.pdf"},"NFL").category,"pending");
});

test("NBA and WNBA: accept monitored PDF format; reject guessed/unverified domains",()=>{
  const game={date:"2026-11-22",pdf_url:"https://statsdmz.nba.com/pdfs/20261122/20261122_BOSGSW_book.pdf"};
  assert.equal(reports.assess(game,"NBA").category,"verified");
  assert.equal(reports.assess(game,"WNBA").category,"verified");
  assert.equal(reports.assess({...game,date:"2026-11-23"},"NBA").category,"pending");
  assert.equal(reports.assess({...game,pdf_url:"https://statsdmz.evil.example/pdfs/20261122/20261122_BOSGSW_book.pdf"},"NBA").category,"pending");
  assert.equal(reports.assess({...game,pdf_url:"http://statsdmz.nba.com/test.pdf"},"NBA").category,"waiting");
});

test("Mega Board integrates the status model, counts, filters and existing clocks",()=>{
  const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
  for(const text of [
    'src="./report-status.js"',"interpretGame(g,l,state.scores[l])",'id="partial"',
    'Verified report sets','Partial reports','Final, awaiting reports',
    '<option value="verified">','<option value="partial">','<option value="pending">',
    '<option value="waiting">','<option value="live">','<option value="scheduled">',
    "report.docs","doc.state",
    "const info=statusFor(g,l);const matchesStatus",
    'setInterval(updateClocks,15000);setInterval(refresh,300000)'
  ]) assert.ok(html.includes(text),"Missing report status integration: "+text);
  // DEC-006, DEC-008 and DEC-010: NCAA may appear only as "NCAA Men's Basketball", "NCAA Women's Basketball", "NCAA Football", "NCAA Men's Hockey" and "NCAA Women's Hockey". The allowed
  // wording is read from project/ncaa_scope.py so every automatic check uses one rule.
  const scope=fs.readFileSync(path.join(__dirname,"../project/ncaa_scope.py"),"utf8");
  const allowed=[...scope.matchAll(/^ALLOWED_(?:TEXT|CODE) = \(([^)]*)\)/gm)].flatMap(m=>[...m[1].matchAll(/"([^"]+)"/g)].map(x=>x[1]));
  assert.ok(allowed.includes("NCAA Men's Basketball")&&allowed.includes("NCAA Women's Basketball")&&allowed.includes("NCAA Football")&&allowed.includes("NCAA Men's Hockey")&&allowed.includes("NCAA Women's Hockey"),"Approved NCAA wording not found");
  let rest=html;for(const token of allowed)rest=rest.split(token).join(" ");
  assert.ok(!/ncaa/i.test(rest),"NCAA may appear only as NCAA Men's Basketball, NCAA Women's Basketball, NCAA Football, NCAA Men's Hockey or NCAA Women's Hockey");
});

test("NFL: official extensionless Packers gamebook requires identity proof",()=>{
  const g={pdf_url:"https://static.clubs.nfl.com/image/upload/packers/abc",pdf_verification:"official_club_identity"};
  assert.equal(reports.assess(g,"NFL").category,"verified");
  assert.equal(reports.assess({...g,pdf_verification:undefined},"NFL").category,"pending");
  assert.equal(reports.assess({...g,pdf_url:"https://static.clubs.nfl.com/image/upload/unknown/abc"},"NFL").category,"pending");
});

test("compact rows preserve current and archive information without a display toggle",()=>{
  const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
  const vm=require("node:vm");
  const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  new vm.Script(script);
  const current=script.slice(script.indexOf("function card("),script.indexOf("function filteredGames("));
  const archive=script.slice(script.indexOf("function historyRender("),script.indexOf("function refreshHistoryFilters("));
  for(const part of [current,archive]){
    for(const cls of ["game-match","game-status","game-reports"])
      assert.ok(part.includes(cls), "missing "+cls);
    assert.ok(part.includes("c.append(match,status,reports)"));
    assert.ok(part.includes('a.target="_blank"'));
  }
  assert.ok(current.includes("report.docs"));
  assert.ok(current.includes("doc.state"));
  assert.ok(current.includes("status.append(clock)"));
  assert.ok(current.includes("Game details"));
  assert.ok(archive.includes("found.slice(0,200)"));
  assert.ok(html.includes(".cards{display:grid;grid-template-columns:minmax(0,1fr)"));
  assert.ok(html.includes('id="sectionView"')&&html.includes('id="combinedView"'));
  assert.ok(!html.includes('id="compactView"'));
});

test("archive terminology matches forward-only retention without missing-report filter",()=>{
  const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
  const vm=require("node:vm");
  new vm.Script(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
  for(const wording of ["Game Archive","Archive search","Archived games are stored separately","Verified report sets","Outstanding official reports","Report link unavailable","all required official reports verified"])
    assert.ok(html.includes(wording),wording);
  for(const outdated of ["Historical Archive","Historical records","No report saved","Older missing reports","Complete report sets","game card",'status==="missing"','<option value="missing">'])
    assert.ok(!html.includes(outdated),outdated);
  assert.ok(html.includes('if(status==="available"&&!links.length)continue;'));
  assert.ok(html.includes('id="history-status"'));
  assert.ok(html.includes('found.slice(0,200)'));
});

test("official report glossary has five leagues, sources and searchable distinct meanings",()=>{
 const glossary=require("../command-center/glossary.js");
 assert.deepEqual(Object.keys(glossary.data),["NFL","NBA","WNBA","NHL","MLB"]);
 for(const [league,info] of Object.entries(glossary.data)){
   assert.ok(info.terms.length>=30);
   assert.ok(info.note&&info.sources.length);
   for(const [,url] of info.sources)assert.equal(new URL(url).protocol,"https:");
   for(const term of info.terms)for(const k of ["abbr","name","definition","section"])assert.ok(term[k],league+" "+k);
   assert.equal(glossary.search(league,"").length,info.terms.length);
 }
 assert.ok(glossary.search("MLB","BS").some(t=>t.abbr==="BS"&&t.name==="Blown save"));
 assert.ok(glossary.search("NHL","BS").some(t=>t.abbr==="BS"&&t.name==="Blocked shots"));
 assert.ok(glossary.search("NBA","blocked shots").some(t=>t.abbr==="BS / BLK"));
 assert.ok(glossary.search("NFL","comb").some(t=>t.abbr==="COMB"));
 assert.ok(glossary.search("WNBA","minutes").some(t=>t.abbr==="MIN"));
 assert.deepEqual(glossary.search("all","impossible-glossary-query"),[]);
 const board=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
 const page=fs.readFileSync(path.join(__dirname,"../command-center/glossary.html"),"utf8");
 assert.ok(board.includes('href="./glossary.html"'));
 assert.ok(page.includes('href="./index.html"')&&page.includes('src="./glossary.js"'));
 new (require("node:vm").Script)(page.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
 assert.ok(page.includes("not a sportsbook settlement guide"));
});

test("glossary league disclosures default closed and open for matching searches and league selection",()=>{
 const glossary=require("../command-center/glossary.js");
 const page=fs.readFileSync(path.join(__dirname,"../command-center/glossary.html"),"utf8");
 const vm=require("node:vm");
 function node(tag){return {tag,children:[],value:"",open:false,textContent:"",append(...children){this.children.push(...children)},replaceChildren(){this.children=[]},addEventListener(name,fn){this[name]=fn},focus(){}}}
 const ids=Object.fromEntries(["query","league","count","results","clear"].map(id=>[id,node(id)]));
 ids.league.value="all";
 vm.runInNewContext(page.match(/<script>\s*([\s\S]*?)<\/script>/)[1],{MegaGlossary:glossary,document:{getElementById:id=>ids[id],createElement:node}});
 const rows=()=>ids.results.children;
 assert.equal(rows().length,5);
 assert.ok(rows().every(n=>n.tag==="details"&&!n.open&&n.children[0].tag==="summary"));
 ids.query.value="blown save";ids.query.input();
 assert.equal(rows().length,1);assert.equal(rows()[0].children[0].children[0].textContent,"MLB");assert.ok(rows()[0].open);
 ids.clear.click();assert.equal(rows().length,5);assert.ok(rows().every(n=>!n.open));
 ids.league.value="NHL";ids.league.change();assert.equal(rows().length,1);assert.ok(rows()[0].open);
 ids.query.value="impossible-glossary-query";ids.query.input();assert.equal(rows()[0].tag,"p");
 ids.clear.click();assert.ok(rows().every(n=>!n.open));
});

test("offseason label respects explicit feed status and never conceals active monitoring or errors",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
 const source=html.slice(html.indexOf("function leagueMonitoring("),html.indexOf("function render()"));
 const vm=require("node:vm");
 const monitor=vm.runInNewContext(source+"\nleagueMonitoring",{currentMonthET:()=>11});
 const summer={months:[5,6,7,8,9,10]}, winter={months:[10,11,12,1,2,3,4,5,6]};
 const idle={active:false,pending_recent:0,pending_all:0};
 assert.equal(monitor(summer,{offseason:true,pollInfo:idle}).label,"OFFSEASON");
 assert.equal(monitor(summer,{offseason:true,pollInfo:{...idle,pending_all:1}}).label,"OFFSEASON");
 assert.equal(monitor(summer,{offseason:true,pollInfo:{...idle,active:true,pending_recent:1}}).label,"WAITING FOR REPORTS");
 assert.equal(monitor(summer,{offseason:true,pollInfo:{...idle,active:true}}).label,"MONITORING");
 assert.equal(monitor(summer,{offseason:true,error:true}).label,"FEED UNAVAILABLE");
 assert.equal(monitor(winter,{offseason:false,pollInfo:idle}).label,"PAUSED · NO GAMES");
 assert.equal(monitor(winter,{pollInfo:{...idle,pending_all:1}}).label,"PAUSED · DAILY RECOVERY");
 assert.equal(monitor(summer,{pollInfo:idle}).label,"OFFSEASON");
 assert.equal(monitor(summer,{offseason:false,pollInfo:idle}).label,"PAUSED · NO GAMES");
 assert.equal(monitor(winter,{}).label,"MONITORING STATUS UNKNOWN");
 assert.equal(monitor(summer,{offseason:true}).active,false);
 assert.ok(html.includes("League is in its offseason. Outstanding official reports receive daily recovery checks."));
});

test("competition labels are based on exact game identifiers and explicit source metadata",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
 const vm=require("node:vm");
 const label=vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../command-center/game-model.js"),"utf8")+"\ncompetitionLabel");
 for(const [slug,want] of [["bears-at-lions-2026-reg-12","Regular season"],["bears-at-lions-2026-pre-1","Preseason"],["bears-at-lions-2026-post-1","Playoffs"],["bears-at-lions-2026-other-1",null]])
   assert.equal(label({slug},"NFL"),want);
 for(const [id,want] of [["2026010001","Preseason"],["2026020408","Regular season"],["2026030001","Playoffs"],["2026040001","All-Star"],["2026090001",null]])
   assert.equal(label({id},"NHL"),want);
 for(const [game_type,want] of [["S","Spring training"],["R","Regular season"],["F","Wild Card"],["D","Division Series"],["L","League Championship Series"],["W","World Series"],["A","All-Star"],["E","Exhibition"],["X",null]])
   assert.equal(label({game_type},"MLB"),want);
 const g={id:"123"};
 const e={id:"123",season:{type:2},competitions:[{notes:[{headline:"Emirates NBA Cup - Group Play"}]}]};
 assert.equal(label(g,"NBA",e),"NBA Cup");
 assert.equal(label(g,"NBA",{...e,id:"456"}),null);
 assert.equal(label(g,"NBA"),null);
 assert.equal(label({...g,competition:"nba_cup"},"NBA"),"NBA Cup");
 assert.equal(label({...g,competition:"commissioners_cup"},"WNBA"),"Commissioner's Cup");
 assert.equal(label(g,"WNBA",{...e,competitions:[],season:{type:3}}),"Playoffs");
 assert.equal(label({id:"123",competition:"toString"},"NBA"),null);
 assert.equal(label({date:"2026-11-28"},"MLB"),null);
 assert.ok(html.includes("const competition=info.competition"));
 assert.ok(html.includes("const competition=item.info.competition"));
 assert.ok(html.includes("found.slice(0,200)"));
});

test("game context labels omit unknown or mismatched metadata and distinguish exceptional finals",()=>{
 const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
 const vm=require("node:vm");
 const ctx=vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../command-center/game-model.js"),"utf8")+"\ncontextLabels");
 const check=(g,l,e,want)=>assert.deepEqual(Array.from(ctx(g,l,e)),want);
 check({status:"Final",final_period:6},"NBA",null,["2OT"]);
 check({status:"Final",final_period:5},"NFL",null,["OT"]);
 check({status:"Final",final_period:5},"WNBA",null,["OT"]);
 check({status:"OFF",finish_type:"SO",final_period:5},"NHL",null,["Shootout"]);
 check({status:"OFF",finish_type:"OT",final_period:5},"NHL",null,["2OT"]);
 check({status:"Final",scheduled_innings:7,final_inning:8,doubleheader:true,game_number:2},"MLB",null,["8 innings","Game 2"]);
 check({status:"Final",final_inning:10},"MLB",null,[]);
 check({status:"Postponed",final_period:5},"NBA",null,["Postponed"]);
 check({status:"Suspended"},"MLB",null,["Suspended"]);
 check({status:"Cancelled"},"NFL",null,["Cancelled"]);
 check({status:"Delayed"},"NHL",null,["Delayed"]);
 check({status:"Rescheduled"},"WNBA",null,["Rescheduled"]);
 check({slug:"bears-at-lions-2026-post-1",playoff_note:"Wild Card"},"NFL",null,["Wild Card"]);
 check({id:"2026030415"},"NHL",null,["Stanley Cup Final · Game 5"]);
 check({id:"123",competition:"playoffs",playoff_note:"Conference Finals - Game 4"},"NBA",null,["Conference Finals · Game 4"]);
 check({id:"123",competition:"playoffs",playoff_note:"WNBA Finals - Game 2"},"WNBA",null,["WNBA Finals · Game 2"]);
 check({game_type:"W",playoff_note:"World Series Game 3"},"MLB",null,["Game 3"]);
 check({id:"123"},"NBA",{id:"456",status:{period:5,type:{completed:true}}},[]);
 check({game_number:2},"MLB",null,[]);
 assert.ok(html.includes("appendGameContext(match,g,l,info.event)"));
 assert.ok(html.includes("appendGameContext(match,item.g,item.league,"));
});

test("agent filters, scores and score identity fail closed",()=>{
 const vm=require("node:vm"),src=fs.readFileSync(path.join(__dirname,"../command-center/game-reference.js"),"utf8");
 const ctx=vm.runInNewContext(src+"\n({matchesDate,matchesRole,verifiedScore,periodRows,exactContextEvent})",{MegaSearch:require("../command-center/search.js")});
 const day=new Date("2026-11-29T02:00:00Z");
 assert.equal(ctx.matchesDate({date:"2026-11-28"},"today","","",day),true);
 assert.equal(ctx.matchesDate({date:"2026-11-27"},"week","","",day),true);
 assert.equal(ctx.matchesDate({date:"2026-11-28"},"all","2026-11-29","2026-11-27",day),false);
 assert.equal(ctx.matchesRole({label:"Denver Nuggets @ Boston Celtics"},"NBA","Boston Celtics","home"),true);
 assert.equal(ctx.matchesRole({label:"Denver Nuggets @ Boston Celtics"},"NBA","Boston Celtics","away"),false);
 const g={id:"123",status:"Final",away_score:10,home_score:12,period_scores:{away:[2,2,3,3],home:[3,3,3,3]}};
 assert.equal(ctx.verifiedScore(g,"NBA").away,10);
 assert.equal(ctx.periodRows(g,"NBA").names.length,4);
 assert.equal(ctx.periodRows({...g,home_score:11},"NBA"),null);
 const e={id:"123",status:{type:{state:"post",completed:true,name:"STATUS_FINAL"}},competitions:[{competitors:[{homeAway:"away",score:"11"},{homeAway:"home",score:"12"}]}]};
 assert.equal(ctx.verifiedScore(g,"NBA",e).conflict,true);
 assert.equal(ctx.verifiedScore(g,"NBA",{...e,id:"456"}).away,10);
 assert.equal(ctx.exactContextEvent({id:"123",doubleheader:true},"MLB",e),null);
 const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
 for(const id of ["competitionFilter","sideFilter","dateFilter","timeZone","history-from","history-to","history-competition","history-side","history-date","resetCurrent","resetHistory","history-warning"])assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.includes("gameFeedback(reports,g,l)"));
 assert.ok(html.includes("appendPeriodTable(c,item.g,item.league,ev)"));
 assert.ok(html.includes("historyFeeds[cfg.id]??=[]"));
 new vm.Script(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1]);
});
test("expanded reference includes all six requested guide categories for each league",()=>{
 const glossary=require("../command-center/glossary.js");
 for(const l of Object.keys(glossary.data)){
   const sections=new Set(glossary.data[l].terms.map(t=>t.section));
   for(const section of ["Commonly confused statistics","Statistical calculations","Gamebook navigation","Game structure","Cross-sport distinctions"])assert.ok(sections.has(section),l+" "+section);
   assert.ok(glossary.data[l].sources.some(([name])=>name==="Official rules"));
 }
});

test("current and archive interpretation keep unmatched scoreboards and exceptional status separate",()=>{
  const vm = require("node:vm");
  const source = ["game-reference.js","game-model.js"].map(file =>
    fs.readFileSync(path.join(__dirname,"../command-center",file),"utf8")).join("\n");
  const game = {id:"123",date:"2026-12-03",label:"Denver Nuggets @ Boston Celtics",status:"Postponed"};
  const other = {id:"456",date:"2026-12-03T22:00:00Z",status:{type:{state:"post"}}};
  const exact = {...other,id:"123",status:{type:{state:"post",name:"STATUS_POSTPONED"}}};
  const model = vm.runInNewContext(source+"\ninterpretGame",{MegaReports:reports});
  assert.equal(model(game,"NBA",[null,other]).event,null);
  const info = model(game,"NBA",[exact]);
  assert.equal(info.event,exact);
  assert.equal(info.st,"exception");
  assert.equal(info.text,"Postponed");
});

test("More filters counts only settings that affect matches",()=>{
  const html = fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
  const vm = require("node:vm");
  const count = vm.runInNewContext(
    html.slice(html.indexOf("function updateAdvancedFilterCount("),html.indexOf("function render(){")) +
      "\nupdateAdvancedFilterCount"
  );
  const badge = {};
  const field = (value, needsTeam = false) => ({
    value, dataset: { filterDefault: "all" },
    hasAttribute: name => name === "data-needs-team" && needsTeam,
  });
  const filters = [field("all"), field("home", true)];
  const dates = [{ value: "" }, { value: "" }];
  const panel = {
    querySelector: () => badge,
    querySelectorAll: selector => selector === "[data-filter-default]" ? filters : dates,
  };

  count(panel, false);
  assert.equal(badge.hidden, true);
  count(panel, true);
  assert.equal(badge.textContent, "1 active");
  assert.equal(badge.hidden, false);

  filters[0].value = "Playoffs";
  dates[0].value = "2026-11-22";
  dates[1].value = "2026-12-03";
  count(panel, true);
  assert.equal(badge.textContent, "3 active");
  count(panel, false);
  assert.equal(badge.textContent, "2 active");
  filters[0].value = "all";
  dates[0].value = dates[1].value = "";
  count(panel, false);
  assert.equal(badge.textContent, "");
  assert.equal(badge.hidden, true);

  for(const id of ["current-advanced-filters","archive-advanced-filters"]){
    assert.ok(html.includes('<details class="advanced-filters" id="' + id + '">'));
  }
  assert.match(html, /id="timeZone">/);
});

test("finished games still waiting for a report show the league's usual timing",()=>{
  assert.match(reports.expectedNote("NFL","waiting","post"),/3 to 4 hours after kickoff/);
  for(const league of ["NBA","WNBA","NHL","MLB"])assert.ok(reports.expectedNote(league,"waiting","post"),league);
  assert.ok(reports.expectedNote("NHL","partial","post"));
});

test("no timing note unless the game is over and a report is still missing",()=>{
  for(const state of ["pre","in","exception",undefined])assert.equal(reports.expectedNote("NFL","waiting",state),null);
  for(const category of ["verified","pending"])assert.equal(reports.expectedNote("NFL",category,"post"),null);
  assert.equal(reports.expectedNote("XYZ","waiting","post"),null);
});

test("the board shows the timing note and explains it in the guide",()=>{
  const html=fs.readFileSync(path.join(__dirname,"../command-center/index.html"),"utf8");
  assert.ok(html.includes("MegaReports.expectedNote(l,report.category,info.st)"));
  assert.ok(html.includes("usually posts its gamebook about 3 to 4 hours after kickoff"));
});

// ---- DEC-016: "Next game: <date>" for the five league sections, from each league's own list of upcoming game days ----
{
  const gameRef = require("../command-center/game-reference.js");
  const dec16 = new Date("2026-12-24T17:42:00Z");   // Thursday, 12:42 PM Eastern
  test("next game (leagues): the first game day that is today or later, and nothing for anything else", () => {
    assert.equal(gameRef.nextGameDay(["2026-12-27", "2026-12-26", "2026-12-28"], dec16), "2026-12-26", "list order does not matter");
    assert.equal(gameRef.nextGameDay(["2026-12-23", "2026-12-25"], dec16), "2026-12-25", "yesterday is skipped");
    assert.equal(gameRef.nextGameDay(["2026-12-24", "2026-12-26"], dec16), "2026-12-24", "today counts");
    for (const bad of [undefined, null, "2026-12-26", 5, {}, [], ["bad", 5, null, "2026-02-30", "20261226", "2026-12-26 "]])
      assert.equal(gameRef.nextGameDay(bad, dec16), null, JSON.stringify(bad));
    assert.equal(gameRef.nextGameDay(["bad", "2026-12-26"], dec16), "2026-12-26", "one bad entry does not hide a good one");
  });
  test("next game (leagues): uses the Eastern date, so just after midnight Eastern is already the new day", () => {
    const lateNight = new Date("2026-12-26T03:30:00Z");   // 10:30 PM Dec 25 Eastern
    assert.equal(gameRef.nextGameDay(["2026-12-25", "2026-12-26"], lateNight), "2026-12-25");
    const afterMidnight = new Date("2026-12-26T05:30:00Z"); // 12:30 AM Dec 26 Eastern
    assert.equal(gameRef.nextGameDay(["2026-12-25", "2026-12-26"], afterMidnight), "2026-12-26");
  });
  test("next game (leagues): wording matches the college sections", () => {
    assert.equal(gameRef.nextGameText("2026-12-26", dec16), "Next game: Sat, Dec 26");
    assert.equal(gameRef.nextGameText("2027-01-02", dec16), "Next game: Sat, Jan 2, 2027");
    for (const bad of [null, undefined, "", "soon", "2026-12-26T00:00:00Z", "2026-02-30", 20261226]) assert.equal(gameRef.nextGameText(bad, dec16), "");
  });
  test("next game (leagues): the board reads it from the calendar it already loads and draws it after the status tag", () => {
    const html = fs.readFileSync(path.join(__dirname, "..", "command-center", "index.html"), "utf8");
    assert.ok(html.includes("next_game_day: nextGameDay(days, now)"), "taken from calendar.game_days in fetchPollInfo");
    const summary = html.match(/summary\.append\(node\("span","league-title",cfg\.id\)[\s\S]*?details\.append\(summary\);/)[0];
    const order = ['node("span","pill "+monitor.style,monitor.label)', 'node("span","muted next-game",nextGame)', 'node("span","muted",all.length+" games")'].map(piece => summary.indexOf(piece));
    assert.ok(order.every(i => i >= 0) && order[0] < order[1] && order[1] < order[2], "tag, then next game, then the game count");
    assert.ok(summary.includes("!monitor.active&&!d?.error"), "only when not actively monitoring and the feed is fine");
  });
}
