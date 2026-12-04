/* Supplemental presentation helpers. Missing or conflicting metadata is not guessed. */
function exactContextEvent(g,l,e){
 if(!e)return null;
 if(["NBA","WNBA"].includes(l))return g.id&&String(g.id)===String(e.id)?e:null;
 if(l==="NFL")return g.scoreboard_id&&String(g.scoreboard_id)===String(e.id)?e:null;
 if(!["NHL","MLB"].includes(l)||!g.start_time||!e.date||g.doubleheader===true)return null;
 const a=Date.parse(g.start_time),b=Date.parse(e.date);
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>300000)return null;
 const sides=MegaSearch.readGameTeams(l,g),teams=e.competitions?.[0]?.competitors||[];
 if(sides.length!==2||teams.length!==2)return null;
 const unique=(name)=>MegaSearch.findTeams(l,name,false);
 for(const [i,side] of ["away","home"].entries()){
   const expected=unique(sides[i]),team=teams.find(t=>t.homeAway===side)?.team;
   if(expected.length!==1||!team)return null;
   const actual=unique(team.displayName||team.name||"");
   if(actual.length!==1||actual[0].id!==expected[0].id)return null;
 }
 return e;
}
function dateOffsetET(offset,now=new Date()){const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);const v=k=>Number(p.find(x=>x.type===k).value);const d=new Date(Date.UTC(v("year"),v("month")-1,v("day")+offset));return d.toISOString().slice(0,10)}
function matchesDate(g,choice,from="",to="",now=new Date()){const d=String(g.date||"");if(from&&to&&from>to||from&&d<from||to&&d>to)return false;if(choice==="all")return true;if(choice==="week")return d>=dateOffsetET(-6,now)&&d<=dateOffsetET(0,now);const n={yesterday:-1,today:0,tomorrow:1}[choice];return Number.isInteger(n)&&d===dateOffsetET(n,now)}
function matchesRole(g,l,team,role){if(role==="all"||team==="all")return true;const sides=MegaSearch.readGameTeams(l,g);if(sides.length!==2)return false;const ids=MegaSearch.findTeams(l,team,false).map(t=>t.id),actual=MegaSearch.findTeams(l,sides[role==="home"?1:0],false);return actual.length===1&&ids.includes(actual[0].id)}
function matchesCompetition(label,filter){return filter==="all"||(filter==="unknown"?!label:label===filter||(filter==="Playoffs"&&["Wild Card","Division Series","League Championship Series","World Series"].includes(label)))}
function verifiedScore(g,l,event){
 const e=exactContextEvent(g,l,event),t=e?.status?.type;
 if(!/^(Final(?:\/OT|\/SO)?|OFF|Game Over|Completed Early)$/i.test(String(g.status||""))&&!(t?.completed===true&&t.state==="post"&&/FINAL/.test(t.name||"")))return null;
 const num=x=>(typeof x==="number"||typeof x==="string"&&/^\d+$/.test(x))&&Number.isSafeInteger(Number(x))&&Number(x)>=0?Number(x):null;
 const feed=[num(g.away_score),num(g.home_score)],teams=e?.competitions?.[0]?.competitors||[];
 const other=["away","home"].map(side=>num(teams.find(t=>t.homeAway===side)?.score));
 const complete=a=>a.every(x=>x!==null),otherFinal=t?.completed===true&&t.state==="post"&&/FINAL/.test(t.name||"");
 if(complete(feed)&&otherFinal&&complete(other)&&feed.some((v,i)=>v!==other[i]))return {conflict:true};
 const values=complete(feed)?feed:otherFinal&&complete(other)?other:null;return values?{away:values[0],home:values[1]}:null;
}
function appendScoreContext(target,g,l,event,archive){const score=verifiedScore(g,l,event);if(score?.conflict){console.warn("Conflicting final score sources",l,g.id||g.slug);target.append(node("p","warning","Final score sources disagree — consult official report"));return}if(score&&(archive||!exactContextEvent(g,l,event)))target.append(node("p","status","Final · Away "+score.away+" — Home "+score.home))}
function appendExtraMetadata(match,g,l,event){
 const e=exactContextEvent(g,l,event),comp=e?.competitions?.[0],m=l==="NFL"&&String(g.slug||"").match(/-\d{4}-(pre|reg)-(\d+)$/);
 if(m&&Number(m[2])>0)match.append(node("span","pill competition-type",(m[1]==="pre"?"Preseason week ":"Week ")+Number(m[2])));
 const neutral=g.neutral_site===true||comp?.neutralSite===true;
 if(neutral)match.append(node("span","pill competition-type","Neutral site"));
 if(g.international_game===true)match.append(node("span","pill competition-type","International game"));
 if(neutral||g.international_game===true){const loc=[g.venue_name||comp?.venue?.fullName,g.venue_city||comp?.venue?.address?.city,g.venue_country||comp?.venue?.address?.country].filter(x=>typeof x==="string"&&x.trim()).join(" · ");if(loc)match.append(node("p","muted",loc))}
 if(["NBA Cup","Commissioner's Cup"].includes(competitionLabel(g,l,e))){const notes=[g.tournament_note,...(comp?.notes||[]).map(n=>n?.headline)].filter(x=>typeof x==="string");const stage=notes.map(x=>x.match(/\b(group play|group stage|quarterfinals|quarter-finals|semifinals|semi-finals|championship|finals)\b/i)?.[1]).find(Boolean);if(stage)match.append(node("span","pill competition-type",stage))}
}
function appendStartTime(target,g,l,event){const raw=g.start_time||exactContextEvent(g,l,event)?.date;if(typeof raw!=="string"||!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(raw))return;const d=new Date(raw);if(Number.isFinite(d.getTime()))target.append(node("p","muted",new Intl.DateTimeFormat("en-US",{timeZone:$("timeZone").value,month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"}).format(d)))}
function periodRows(g,l,event){
 const score=verifiedScore(g,l,event);if(!score||score.conflict)return null;
 const ts=exactContextEvent(g,l,event)?.competitions?.[0]?.competitors||[];
 const lines=g.period_scores||Object.fromEntries(["away","home"].map(side=>[side,ts.find(t=>t.homeAway===side)?.linescores?.map(x=>x.value)]));
 if(!Array.isArray(lines.away)||!Array.isArray(lines.home)||lines.away.length!==lines.home.length||!lines.away.length||lines.away.length>30||[...lines.away,...lines.home].some(x=>!Number.isSafeInteger(x)||x<0))return null;
 if(lines.away.reduce((a,b)=>a+b,0)!==score.away||lines.home.reduce((a,b)=>a+b,0)!==score.home||l==="NHL"&&g.finish_type==="SO")return null;
 return {names:lines.away.map((_,i)=>l==="MLB"?String(i+1):l==="NHL"?(i<3?"P"+(i+1):"OT"+(i-2)):(i<4?"Q"+(i+1):"OT"+(i-3))),away:lines.away,home:lines.home};
}
function appendPeriodTable(card,g,l,event){const rows=periodRows(g,l,event);if(!rows)return;const details=node("details","score-breakdown"),wrap=node("div"),table=node("table"),head=node("tr");for(const v of ["Team",...rows.names,"Final"])head.append(node("th","",v));table.append(head);for(const side of ["away","home"]){const tr=node("tr");tr.append(node("th","",side==="away"?"Away":"Home"));for(const v of [...rows[side],rows[side].reduce((a,b)=>a+b,0)])tr.append(node("td","",String(v)));table.append(tr)}wrap.append(table);details.append(node("summary","","Period-by-period scoring"),wrap);card.append(details)}
function highlightLabel(n,g,l,query){const raw=String(g.label||"Game"),q=String(query||"").trim();if(!q)return;let start=raw.toLowerCase().indexOf(q.toLowerCase()),len=q.length;if(start<0)for(const t of MegaSearch.readGameTeams(l,g)){if(!MegaSearch.matchesQuery(l,{label:t+" @ "+t},q))continue;const i=raw.toLowerCase().indexOf(t.toLowerCase());if(i>=0){start=i;len=t.length;break}}if(start>=0&&len)n.replaceChildren(document.createTextNode(raw.slice(0,start)),node("mark","",raw.slice(start,start+len)),document.createTextNode(raw.slice(start+len)))}
function gameFeedback(target,g,l){const button=node("button","secondary game-feedback","Report issue");button.type="button";button.addEventListener("click",()=>{const field=$("suggestion"),prefix="Game: "+l+" · "+String(g.date||"")+" · "+String(g.label||"Game")+" · ID: "+String(g.id||g.slug||"unavailable")+"\nIssue: ";if(!field.value.startsWith(prefix))field.value=(prefix+field.value).slice(0,3000);field.focus();field.scrollIntoView({block:"center"})});target.append(button)}
if(typeof module==="object"&&module.exports)module.exports={exactContextEvent,dateOffsetET,matchesDate,matchesRole,verifiedScore,periodRows};

function normalize(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"")}
function matchesTeam(part,team){const q=normalize(part);if(!q||!team)return false;return [team.displayName,team.shortDisplayName,team.name,team.abbreviation,team.location].some(v=>{const x=normalize(v);return x&&(q.includes(x)||x.includes(q))})}
function matchesEvent(g,event){if(g.id&&String(g.id)===String(event.id))return true;const competitors=event.competitions?.[0]?.competitors||[];const home=competitors.find(x=>x.homeAway==="home")?.team;const away=competitors.find(x=>x.homeAway==="away")?.team;const label=g.label||"";let pair=label.split(/\s+@\s+|\s+at\s+/i);if(pair.length!==2&&g.slug){pair=g.slug.split("-at-").map(x=>x.replace(/-/g," "));}if(pair.length<2)return false;return matchesTeam(pair[0],away)&&matchesTeam(pair[1],home)}
function scoreboardState(g,l,events){const candidates=events.filter(e=>e && typeof e.date==="string" && Number.isFinite(Date.parse(e.date)) && matchesEvent(g,e) && (dateOffsetET(0,new Date(e.date))===g.date || e.date.slice(0,10)===g.date));const exact=candidates.filter(e=>exactContextEvent(g,l,e));const match=exact.length===1?exact[0]:exact.length>1?null:(["NBA","WNBA"].includes(l)||g.scoreboard_id||g.doubleheader===true||g.start_time&&["NHL","MLB"].includes(l))?null:candidates.length===1?candidates[0]:null;const raw=String(g.status||"").toUpperCase();const exception=exceptionalStatus(match?.status?.type?.name)||exceptionalStatus(match?.status?.type?.description)||exceptionalStatus(g.status)||exceptionalStatus(g.exceptional_status);const st=exception&&exception!=="Rescheduled"?"exception":match?.status?.type?.state||(raw==="FINAL"||raw==="OFF"?"post":raw==="LIVE"?"in":raw==="FUT"||raw==="SCHEDULED"?"pre":"unknown");return {st,event:match}}
function interpretGame(g,l,events=[]){const {st,event}=scoreboardState(g,l,events);const report=MegaReports.assess(g,l);const category=st==="post"?"final":st==="in"?"live":st==="pre"?"scheduled":"unknown";let text=st==="post"?"Final":st==="in"?"Live":st==="pre"?"Scheduled":String(g.status||"Status unknown");if(event?.status?.type?.shortDetail)text=event.status.type.shortDetail;if(st==="exception")text=exceptionalStatus(event?.status?.type?.name)||exceptionalStatus(event?.status?.type?.description)||exceptionalStatus(g.status)||exceptionalStatus(g.exceptional_status)||text;return {category,st,event,text,report,competition:competitionLabel(g,l,event),available:report.category==="verified"}}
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
