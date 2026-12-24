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
function matchesCompetition(g,l,event,filter){const label=competitionLabel(g,l,event);return filter==="all"||(filter==="unknown"?!label:label===filter||(filter==="Playoffs"&&["Wild Card","Division Series","League Championship Series","World Series"].includes(label)))}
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
/* DEC-016: the date of the next game, shown beside a paused league's status tag.
   It comes only from the league's own list of upcoming game days (the same list that decides when monitoring wakes up).
   Anything that is not a real YYYY-MM-DD date is ignored, and a day before today is never shown. */
function isoDayOrNull(value){
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
 const [y,m,d]=value.split("-").map(Number),check=new Date(Date.UTC(y,m-1,d,12));
 return check.getUTCFullYear()===y&&check.getUTCMonth()===m-1&&check.getUTCDate()===d?value:null;
}
function nextGameDay(days,now=new Date()){
 if(!Array.isArray(days))return null;
 const today=dateOffsetET(0,now);
 return days.map(isoDayOrNull).filter(day=>day&&day>=today).sort()[0]||null;
}
function nextGameText(day,now=new Date()){
 const iso=isoDayOrNull(day);
 if(!iso)return "";
 const [y,m,d]=iso.split("-").map(Number),thisYear=Number(dateOffsetET(0,now).slice(0,4));
 const opts={timeZone:"UTC",weekday:"short",month:"short",day:"numeric"};
 if(y!==thisYear)opts.year="numeric";
 return "Next game: "+new Intl.DateTimeFormat("en-US",opts).format(new Date(Date.UTC(y,m-1,d,12)));
}
if(typeof module==="object"&&module.exports)module.exports={exactContextEvent,dateOffsetET,matchesDate,matchesRole,verifiedScore,periodRows,isoDayOrNull,nextGameDay,nextGameText};
