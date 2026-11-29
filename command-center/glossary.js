/* Curated official-report terminology; no runtime source requests. */
(function(root){
const data={
  "NFL": {
    "sources": [
      [
        "NFL example gamebook",
        "https://static.www.nfl.com/image/upload/v1795382014/gamecenter/ab999586-4feb-11f1-abca-2c54536568a9.pdf"
      ]
    ],
    "note": "Use the full-game rather than first-half summary for full-game totals. Regular defensive, special-teams and miscellaneous tackle credits are separate. Sack losses reduce team net passing yards, not individual gross passing yards.",
    "terms": [
      {
        "abbr": "ATT",
        "name": "Attempts",
        "definition": "Passes attempted; in rushing, carries instead.",
        "section": "Passing"
      },
      {
        "abbr": "CMP",
        "name": "Completions",
        "definition": "Successful passes.",
        "section": "Passing"
      },
      {
        "abbr": "YDS",
        "name": "Yards",
        "definition": "Passing yardage credited to the passer.",
        "section": "Passing"
      },
      {
        "abbr": "SK/YD",
        "name": "Sacks and yards",
        "definition": "Sacks taken and yards lost.",
        "section": "Passing"
      },
      {
        "abbr": "TD",
        "name": "Touchdowns",
        "definition": "Passing touchdowns credited.",
        "section": "Passing"
      },
      {
        "abbr": "LG",
        "name": "Longest",
        "definition": "Longest completion.",
        "section": "Passing"
      },
      {
        "abbr": "IN / INT",
        "name": "Interceptions",
        "definition": "Passes intercepted by opponents.",
        "section": "Passing"
      },
      {
        "abbr": "RT",
        "name": "Passer rating",
        "definition": "Measure of passing efficiency.",
        "section": "Passing"
      },
      {
        "abbr": "ATT",
        "name": "Attempts",
        "definition": "Credited rushing carries.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "TAR",
        "name": "Targets",
        "definition": "Passes directed toward a receiver.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "REC",
        "name": "Receptions",
        "definition": "Credited catches.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "YDS",
        "name": "Yards",
        "definition": "Rushing or receiving yardage according to section.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "AVG",
        "name": "Average",
        "definition": "Yards per carry or catch.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "LG",
        "name": "Longest",
        "definition": "Longest run or catch.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "TD",
        "name": "Touchdowns",
        "definition": "Rushing or receiving touchdowns.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "FUM",
        "name": "Fumbles",
        "definition": "Credited fumbles, whether recovered or lost.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "LOST",
        "name": "Fumbles lost",
        "definition": "Fumbles recovered by opponents.",
        "section": "Rushing and receiving"
      },
      {
        "abbr": "TKL",
        "name": "Solo tackles",
        "definition": "Individually credited tackles.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "AST",
        "name": "Assisted tackles",
        "definition": "Credited tackle assists.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "COMB",
        "name": "Combined tackles",
        "definition": "Solo tackles plus assists in that section.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "SK / YDS",
        "name": "Sacks and yards",
        "definition": "Defensive sack credit and associated lost yardage; shared sacks may be fractional.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "TFL",
        "name": "Tackles for loss",
        "definition": "Credited tackles resulting in a loss.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "QH / Q",
        "name": "Quarterback hits",
        "definition": "Credited hits on the passer; Q appears in some columns.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "IN",
        "name": "Interceptions",
        "definition": "Opponent passes intercepted.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "PD",
        "name": "Pass defense",
        "definition": "Credited pass defenses.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "FF",
        "name": "Forced fumbles",
        "definition": "Fumbles caused by the defender.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "FR",
        "name": "Fumble recoveries",
        "definition": "Credited recoveries.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "BL",
        "name": "Blocks",
        "definition": "Blocked kicks in special-teams statistics.",
        "section": "Final Defensive Statistics"
      },
      {
        "abbr": "Time Recd",
        "name": "Possession start",
        "definition": "Game-clock time possession began.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Time Lost",
        "name": "Possession end",
        "definition": "Game-clock time possession ended.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Time Poss",
        "name": "Possession duration",
        "definition": "Elapsed game-clock time of the drive.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Drive Began",
        "name": "Starting field position",
        "definition": "Yard line where possession started.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "# Play",
        "name": "Plays",
        "definition": "Number of plays credited to the drive.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Yds Gain",
        "name": "Play yardage",
        "definition": "Yards gained on plays.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Yds Pen",
        "name": "Penalty yardage",
        "definition": "Signed penalty adjustment.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Net Yds",
        "name": "Net drive yardage",
        "definition": "Play yardage plus penalty adjustment.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Last Scrm",
        "name": "Last line of scrimmage",
        "definition": "Field position of the final scrimmage play.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "How Ball Obtained",
        "name": "Possession origin",
        "definition": "How possession was acquired.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "How Given Up",
        "name": "Drive result",
        "definition": "How possession ended.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Downs",
        "name": "Turnover on downs",
        "definition": "Possession changes after unsuccessful fourth down.",
        "section": "Ball Possession and Drive Chart"
      },
      {
        "abbr": "Gross passing yards",
        "name": "Gross passing",
        "definition": "Passing yardage before sack losses.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "Net passing yards",
        "name": "Net passing",
        "definition": "Team gross passing less sack losses.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "TOP",
        "name": "Time of possession",
        "definition": "Time a team controlled the ball.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "Red zone",
        "name": "Red zone",
        "definition": "Area within opponent’s 20-yard line.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "Goal to go",
        "name": "Goal-to-go",
        "definition": "Goal line is the line to gain.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "No Play",
        "name": "Nullified play",
        "definition": "Play not counted under applicable rules.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "TD",
        "name": "Touchdown",
        "definition": "Six-point scoring play.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "FG",
        "name": "Field goal",
        "definition": "Three-point kick.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "XP / PAT",
        "name": "Extra point",
        "definition": "Kick attempt after touchdown.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "2PT",
        "name": "Two-point conversion",
        "definition": "Two-point try after touchdown.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "Safety",
        "name": "Safety",
        "definition": "Generally two points awarded to opposing team under safety rules.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "P",
        "name": "Punt / punter",
        "definition": "Kick or lineup position depending on context.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "KR",
        "name": "Kickoff return",
        "definition": "Return of a kickoff.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "PR",
        "name": "Punt return",
        "definition": "Return of a punt.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "TB",
        "name": "Touchback",
        "definition": "Play result; may also identify Tampa Bay in a matchup.",
        "section": "Team statistics / scoring / play-by-play"
      },
      {
        "abbr": "OT",
        "name": "Overtime",
        "definition": "Extra period after regulation.",
        "section": "Team statistics / scoring / play-by-play"
      }
    ]
  },
  "NBA": {
    "sources": [
      [
        "NBA example gamebook",
        "https://statsdmz.nba.com/pdfs/20251123/20251123_MIAPHI_book.pdf"
      ],
      [
        "NBA official glossary",
        "https://www.nba.com/stats/help/glossary"
      ]
    ],
    "note": "Regulation is 48 minutes (12-minute quarters). Zero points does not mean DNP. Team rebounds are not player rebounds; quarter statistics differ from cumulative totals.",
    "terms": [
      {
        "abbr": "POS",
        "name": "Position",
        "definition": "Listed playing position.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "MIN",
        "name": "Minutes",
        "definition": "Playing time in minutes and seconds.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FG / FGM",
        "name": "Field goals made",
        "definition": "Made two- and three-point baskets, excluding free throws.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FGA",
        "name": "Field goals attempted",
        "definition": "Attempted two- and three-point baskets.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "3P / 3PM",
        "name": "Three-pointers made",
        "definition": "Made three-point field goals.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "3PA",
        "name": "Three-pointers attempted",
        "definition": "Attempted three-point field goals.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FT / FTM",
        "name": "Free throws made",
        "definition": "Successful free throws.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FTA",
        "name": "Free throws attempted",
        "definition": "Attempted free throws.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "OR / OREB",
        "name": "Offensive rebounds",
        "definition": "Credited rebounds at offensive end.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "DR / DREB",
        "name": "Defensive rebounds",
        "definition": "Credited rebounds at defensive end.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "TOT / REB",
        "name": "Total rebounds",
        "definition": "Offensive plus defensive individual rebounds.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "A / AST",
        "name": "Assists",
        "definition": "Credited passes directly leading to made baskets.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "PF",
        "name": "Personal fouls",
        "definition": "Personal fouls charged.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "ST / STL",
        "name": "Steals",
        "definition": "Credited steals.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "TO / TOV",
        "name": "Turnovers",
        "definition": "Credited losses of possession.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "BS / BLK",
        "name": "Blocked shots",
        "definition": "Credited blocks of opposing field-goal attempts.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "+/-",
        "name": "Plus/minus",
        "definition": "Team scoring differential while player is on court.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "PTS",
        "name": "Points",
        "definition": "Points credited to player.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "DNP",
        "name": "Did not play",
        "definition": "Player did not participate.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "DND",
        "name": "Did not dress",
        "definition": "Player did not dress for game.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Inactive",
        "name": "Inactive",
        "definition": "Player listed inactive.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Coach’s Decision",
        "name": "Coach’s decision",
        "definition": "Listed reason for not playing.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "TM REB",
        "name": "Team rebounds",
        "definition": "Rebounds recorded to team rather than an individual.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "TOT TO",
        "name": "Total turnovers",
        "definition": "Team total including applicable team turnovers.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "TM FGA",
        "name": "Team field-goal attempts",
        "definition": "Attempts attributed to team separately from players.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Points in the Paint",
        "name": "Paint points",
        "definition": "Points on field goals in designated paint area.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "2nd Chance Points",
        "name": "Second chance points",
        "definition": "Points credited on additional chances after offensive rebounds.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Fast Break Points",
        "name": "Fast break points",
        "definition": "Points credited to fast-break situations.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Biggest Lead",
        "name": "Biggest lead",
        "definition": "Largest advantage held.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Lead Changes",
        "name": "Lead changes",
        "definition": "Times lead changes from one team to other.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Times Tied",
        "name": "Times tied",
        "definition": "Times score became tied.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Q1–Q4",
        "name": "Quarters",
        "definition": "First through fourth periods.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "OT",
        "name": "Overtime",
        "definition": "Extra period after regulation.",
        "section": "Final Box — participation and team statistics"
      }
    ]
  },
  "WNBA": {
    "sources": [
      [
        "WNBA example gamebook",
        "https://cdn.wnba.com/sites/1611661319/2025/09/20250914_SEALVA_book-FINAL.pdf"
      ],
      [
        "WNBA statistics FAQ",
        "https://stats.wnba.com/help/faq/"
      ]
    ],
    "note": "Regulation is 40 minutes (10-minute quarters). Zero points does not mean DNP. Team rebounds are separate from player rebounds. The WNBA sample confirms the same core box-score abbreviations as NBA.",
    "terms": [
      {
        "abbr": "POS",
        "name": "Position",
        "definition": "Listed playing position.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "MIN",
        "name": "Minutes",
        "definition": "Playing time in minutes and seconds.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FG / FGM",
        "name": "Field goals made",
        "definition": "Made two- and three-point baskets, excluding free throws.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FGA",
        "name": "Field goals attempted",
        "definition": "Attempted two- and three-point baskets.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "3P / 3PM",
        "name": "Three-pointers made",
        "definition": "Made three-point field goals.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "3PA",
        "name": "Three-pointers attempted",
        "definition": "Attempted three-point field goals.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FT / FTM",
        "name": "Free throws made",
        "definition": "Successful free throws.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "FTA",
        "name": "Free throws attempted",
        "definition": "Attempted free throws.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "OR / OREB",
        "name": "Offensive rebounds",
        "definition": "Credited rebounds at offensive end.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "DR / DREB",
        "name": "Defensive rebounds",
        "definition": "Credited rebounds at defensive end.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "TOT / REB",
        "name": "Total rebounds",
        "definition": "Offensive plus defensive individual rebounds.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "A / AST",
        "name": "Assists",
        "definition": "Credited passes directly leading to made baskets.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "PF",
        "name": "Personal fouls",
        "definition": "Personal fouls charged.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "ST / STL",
        "name": "Steals",
        "definition": "Credited steals.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "TO / TOV",
        "name": "Turnovers",
        "definition": "Credited losses of possession.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "BS / BLK",
        "name": "Blocked shots",
        "definition": "Credited blocks of opposing field-goal attempts.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "+/-",
        "name": "Plus/minus",
        "definition": "Team scoring differential while player is on court.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "PTS",
        "name": "Points",
        "definition": "Points credited to player.",
        "section": "Final Box — individual statistics"
      },
      {
        "abbr": "DNP",
        "name": "Did not play",
        "definition": "Player did not participate.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "DND",
        "name": "Did not dress",
        "definition": "Player did not dress for game.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Inactive",
        "name": "Inactive",
        "definition": "Player listed inactive.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Coach’s Decision",
        "name": "Coach’s decision",
        "definition": "Listed reason for not playing.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "TM REB",
        "name": "Team rebounds",
        "definition": "Rebounds recorded to team rather than an individual.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "TOT TO",
        "name": "Total turnovers",
        "definition": "Team total including applicable team turnovers.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Points in the Paint",
        "name": "Paint points",
        "definition": "Points on field goals in designated paint area.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "2nd Chance Points",
        "name": "Second chance points",
        "definition": "Points credited on additional chances after offensive rebounds.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Fast Break Points",
        "name": "Fast break points",
        "definition": "Points credited to fast-break situations.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Biggest Lead",
        "name": "Biggest lead",
        "definition": "Largest advantage held.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Lead Changes",
        "name": "Lead changes",
        "definition": "Times lead changes from one team to other.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Times Tied",
        "name": "Times tied",
        "definition": "Times score became tied.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "Q1–Q4",
        "name": "Quarters",
        "definition": "First through fourth periods.",
        "section": "Final Box — participation and team statistics"
      },
      {
        "abbr": "OT",
        "name": "Overtime",
        "definition": "Extra period after regulation.",
        "section": "Final Box — participation and team statistics"
      }
    ]
  },
  "NHL": {
    "sources": [
      [
        "Game Summary example",
        "https://www.nhl.com/scores/htmlreports/20262027/GS020373.HTM"
      ],
      [
        "Event Summary example",
        "https://www.nhl.com/scores/htmlreports/20262027/ES020373.HTM"
      ]
    ],
    "note": "Event Summary contains player shots, hits, blocks, faceoffs and ice time. Game Summary contains scoring and penalties. A/B and BS are opposites in perspective; missed and blocked attempts are not shots on goal. Shootout attempts do not count as ordinary individual goals or shots.",
    "terms": [
      {
        "abbr": "G",
        "name": "Goals",
        "definition": "Goals credited to player.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "A",
        "name": "Assists",
        "definition": "Assists credited on goals.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "P",
        "name": "Points",
        "definition": "Goals plus assists.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "+/-",
        "name": "Plus/minus",
        "definition": "Goal differential under official plus/minus rules.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "PN",
        "name": "Penalties",
        "definition": "Number of penalties assessed.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "PIM",
        "name": "Penalty minutes",
        "definition": "Minutes assessed for penalties.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "TOI",
        "name": "Time on ice",
        "definition": "Total playing time.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "SHF",
        "name": "Shifts",
        "definition": "Number of shifts played.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "AVG",
        "name": "Average shift",
        "definition": "Average time per shift.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "S / SOG",
        "name": "Shots on goal",
        "definition": "Shots credited on target.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "A/B",
        "name": "Attempts blocked",
        "definition": "Player’s own shot attempts blocked by opponents.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "MS",
        "name": "Missed shots",
        "definition": "Shot attempts missing the net.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "HT",
        "name": "Hits",
        "definition": "Credited body checks.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "GV",
        "name": "Giveaways",
        "definition": "Credited losses of puck possession.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "TK",
        "name": "Takeaways",
        "definition": "Credited puck takeaways.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "BS",
        "name": "Blocked shots",
        "definition": "Opposing shot attempts blocked by the player.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "FW",
        "name": "Faceoffs won",
        "definition": "Credited faceoff wins.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "FL",
        "name": "Faceoffs lost",
        "definition": "Credited faceoff losses.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "F%",
        "name": "Faceoff percentage",
        "definition": "Wins divided by faceoffs taken.",
        "section": "Event Summary — team/player statistics"
      },
      {
        "abbr": "EV",
        "name": "Even strength",
        "definition": "Strength category for play or goal.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "PP",
        "name": "Power play",
        "definition": "Manpower advantage due to penalties.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "SH",
        "name": "Short-handed",
        "definition": "Manpower disadvantage due to penalties.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "EN",
        "name": "Empty net",
        "definition": "Goal scored with opponent’s net unguarded.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "EV-EN",
        "name": "Even-strength empty-net",
        "definition": "Empty-net goal classified as even strength.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Str",
        "name": "Strength",
        "definition": "Strength situation of a scoring play.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Per",
        "name": "Period",
        "definition": "Game period.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "5v5",
        "name": "Five on five",
        "definition": "Five skaters on each side.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "5v4",
        "name": "Five on four",
        "definition": "Five skaters against four.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "OT",
        "name": "Overtime",
        "definition": "Play beyond regulation.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "SO",
        "name": "Shootout",
        "definition": "Tiebreaking attempts; not ordinary individual goals or shots.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Minor",
        "name": "Minor penalty",
        "definition": "Usually two minutes.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Double minor",
        "name": "Double minor penalty",
        "definition": "Usually four minutes.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Major",
        "name": "Major penalty",
        "definition": "Usually five minutes.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Misconduct",
        "name": "Misconduct penalty",
        "definition": "Usually ten minutes.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Delayed penalty",
        "name": "Delayed penalty",
        "definition": "Penalty signaled before stoppage.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "Coincidental penalties",
        "name": "Coincidental penalties",
        "definition": "Opposing penalties at same stoppage subject to strength rules.",
        "section": "Game Summary — scoring and penalties"
      },
      {
        "abbr": "SA",
        "name": "Shots against",
        "definition": "Shots on goal faced.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "GA",
        "name": "Goals against",
        "definition": "Goals charged to goaltender.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "SV",
        "name": "Saves",
        "definition": "Shots on goal stopped.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "SV%",
        "name": "Save percentage",
        "definition": "Saves divided by shots faced.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "GAA",
        "name": "Goals-against average",
        "definition": "Goals allowed per 60 minutes.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "SHO",
        "name": "Shutout",
        "definition": "Qualifying game with no goals allowed.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "DEC",
        "name": "Decision",
        "definition": "Goaltender win or loss decision.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "PPG",
        "name": "Power-play goal",
        "definition": "Goal credited on power play.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "SHG",
        "name": "Short-handed goal",
        "definition": "Goal credited while short-handed.",
        "section": "Related goaltending and scoring terminology"
      },
      {
        "abbr": "GWG",
        "name": "Game-winning goal",
        "definition": "Goal credited as winner under league scoring rules.",
        "section": "Related goaltending and scoring terminology"
      }
    ]
  },
  "MLB": {
    "sources": [
      [
        "Gameday box score example",
        "https://www.mlb.com/gameday/astros-vs-rangers/2025/09/07/776418/final/box"
      ],
      [
        "MLB official glossary",
        "https://www.mlb.com/glossary"
      ],
      [
        "Innings pitched",
        "https://www.mlb.com/glossary/standard-stats/innings-pitched"
      ],
      [
        "Plate appearances",
        "https://www.mlb.com/glossary/standard-stats/plate-appearance"
      ],
      [
        "At-bats",
        "https://www.mlb.com/glossary/standard-stats/at-bat"
      ],
      [
        "Total bases",
        "https://www.mlb.com/glossary/standard-stats/total-bases"
      ],
      [
        "Blown save",
        "https://www.mlb.com/glossary/standard-stats/blown-save"
      ]
    ],
    "note": "A walk generally counts as PA but not AB or TB. Innings notation .1 and .2 represents one and two outs. Gameday AVG, OPS and ERA often show season-to-date values, not rates calculated solely from that game. Core box headings were checked in indexed official Gameday content; full dynamic play-by-play was not retrievable. Related terms use standard scoring terminology and official glossary references.",
    "terms": [
      {
        "abbr": "PA",
        "name": "Plate appearances",
        "definition": "Completed batting turns; some interrupted turns do not count.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "AB",
        "name": "At-bats",
        "definition": "Qualifying batting turns; excludes walks and certain other outcomes.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "R",
        "name": "Runs",
        "definition": "Times player scores.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "H",
        "name": "Hits",
        "definition": "Credited base hits.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "1B",
        "name": "Single",
        "definition": "One-base hit.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "2B",
        "name": "Double",
        "definition": "Two-base hit; also second baseman in position context.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "3B",
        "name": "Triple",
        "definition": "Three-base hit; also third baseman in position context.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "HR",
        "name": "Home run",
        "definition": "Credited home run.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "RBI",
        "name": "Runs batted in",
        "definition": "Runs credited to batter under scoring rules.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "BB",
        "name": "Walk",
        "definition": "Base on balls.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "IBB",
        "name": "Intentional walk",
        "definition": "Intentional base on balls.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "SO / K",
        "name": "Strikeouts",
        "definition": "Credited batting strikeouts.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "HBP",
        "name": "Hit by pitch",
        "definition": "Batter awarded first base after being hit, subject to rules.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "SB",
        "name": "Stolen bases",
        "definition": "Credited successful steals.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "CS",
        "name": "Caught stealing",
        "definition": "Credited unsuccessful steals.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "TB",
        "name": "Total bases",
        "definition": "Bases from hits: 1, 2, 3 or 4 by hit type.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "LOB",
        "name": "Left on base",
        "definition": "Runners left on base; player and team figures differ.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "SF",
        "name": "Sacrifice fly",
        "definition": "Qualifying sacrifice fly.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "SH / SAC",
        "name": "Sacrifice hit",
        "definition": "Qualifying sacrifice bunt.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "GIDP",
        "name": "Grounded into double play",
        "definition": "Credited ground-ball double play.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "AVG / BA",
        "name": "Batting average",
        "definition": "Hits divided by at-bats.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "OBP",
        "name": "On-base percentage",
        "definition": "Qualifying times on base divided by qualifying opportunities.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "SLG",
        "name": "Slugging percentage",
        "definition": "Total bases divided by at-bats.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "OPS",
        "name": "On-base plus slugging",
        "definition": "OBP plus SLG.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "RISP",
        "name": "Runners in scoring position",
        "definition": "Runners on second or third.",
        "section": "Gameday box score — batting and related stats"
      },
      {
        "abbr": "IP",
        "name": "Innings pitched",
        "definition": "Outs credited divided into innings: 5.1 means 5 innings and 1 out, not 5.1 decimal innings.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "H",
        "name": "Hits allowed",
        "definition": "Hits surrendered.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "R",
        "name": "Runs allowed",
        "definition": "Runs charged to pitcher.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "ER",
        "name": "Earned runs",
        "definition": "Runs classified as earned.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "BB",
        "name": "Walks",
        "definition": "Bases on balls issued.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "SO / K",
        "name": "Strikeouts",
        "definition": "Batters struck out.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "HR",
        "name": "Home runs allowed",
        "definition": "Home runs surrendered.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "BF",
        "name": "Batters faced",
        "definition": "Batters faced by pitcher.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "NP",
        "name": "Number of pitches",
        "definition": "Pitch count.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "P-S",
        "name": "Pitches-strikes",
        "definition": "Total pitches and strikes.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "WP",
        "name": "Wild pitch",
        "definition": "Credited wild pitch.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "BK",
        "name": "Balk",
        "definition": "Balk charged to pitcher.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "W",
        "name": "Win",
        "definition": "Winning pitcher decision.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "L",
        "name": "Loss",
        "definition": "Losing pitcher decision.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "SV / S",
        "name": "Save",
        "definition": "Qualifying relief finish.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "BS",
        "name": "Blown save",
        "definition": "Reliever allows tying run in save situation.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "HLD / H",
        "name": "Hold",
        "definition": "Qualifying relief appearance preserving a lead; H may mean hits elsewhere.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "ERA",
        "name": "Earned run average",
        "definition": "Earned runs per nine innings.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "WHIP",
        "name": "Walks and hits per inning pitched",
        "definition": "Walks plus hits divided by innings pitched.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "CG",
        "name": "Complete game",
        "definition": "Game completed by starting pitcher.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "SHO",
        "name": "Shutout",
        "definition": "Qualifying complete game with no runs allowed.",
        "section": "Gameday box score — pitching and related stats"
      },
      {
        "abbr": "E",
        "name": "Error",
        "definition": "Fielding misplay charged by scorer.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "PO",
        "name": "Putout",
        "definition": "Out credited to fielder completing it.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "A",
        "name": "Assist",
        "definition": "Fielding assist.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "DP",
        "name": "Double play",
        "definition": "Two outs on one continuous play.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "TP",
        "name": "Triple play",
        "definition": "Three outs on one continuous play.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "PB",
        "name": "Passed ball",
        "definition": "Catcher charged with allowing advance on a pitch that should be handled.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "FC",
        "name": "Fielder’s choice",
        "definition": "Fielder chooses to play on another runner; scoring rules determine hit credit.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "FPCT",
        "name": "Fielding percentage",
        "definition": "Putouts plus assists divided by chances.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Top",
        "name": "Top of inning",
        "definition": "Visiting team bats.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Bottom",
        "name": "Bottom of inning",
        "definition": "Home team bats.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Count",
        "name": "Balls and strikes",
        "definition": "Current batter count.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "PH",
        "name": "Pinch hitter",
        "definition": "Substitute batter.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "PR",
        "name": "Pinch runner",
        "definition": "Substitute runner.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "DH",
        "name": "Designated hitter",
        "definition": "Designated batting role.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Force out",
        "name": "Force out",
        "definition": "Out on runner required to advance.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Tag out",
        "name": "Tag out",
        "definition": "Out by legal tag.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Walk-off",
        "name": "Walk-off",
        "definition": "Home-team scoring play ending game.",
        "section": "Fielding and play-by-play terminology"
      },
      {
        "abbr": "Extra innings",
        "name": "Extra innings",
        "definition": "Play beyond scheduled regulation innings.",
        "section": "Fielding and play-by-play terminology"
      }
    ]
  }
};

// Approved agent reference expansions; source rulebooks and existing report examples.
data.NFL.sources.push(["Official rules","https://operations.nfl.com/rules-officiating/2026-nfl-rulebook"]);
data.NFL.terms.push(...[
  {
    "abbr": "Tackles",
    "name": "Solo versus combined tackles",
    "definition": "A solo tackle credits one defender; combined tackles include solo and assisted tackles. Use the final defensive statistics, not a count of play descriptions.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "Pass yards",
    "name": "Passing versus receiving yards",
    "definition": "Passing yards credit the passer; receiving yards credit the receiver. Team net passing yards subtract sack yards; do not equate them with the quarterback's individual passing yards.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "CMP%",
    "name": "Completion percentage calculation",
    "definition": "Completions divided by pass attempts, multiplied by 100. Undefined when there are no attempts.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "Rating",
    "name": "NFL passer rating calculation",
    "definition": "Compute four components: (CMP/ATT − .3) × 5, (YDS/ATT − 3) × .25, TD/ATT × 20, and 2.375 − INT/ATT × 25. Clamp each to 0–2.375, sum, divide by six and multiply by 100. No rating with zero attempts.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "Find stats",
    "name": "Reading the NFL gamebook",
    "definition": "Start with scoring summary for points; use individual statistics for passing/rushing/receiving, final defensive statistics for tackles, and play-by-play for chronology. Search within the PDF for the player's name or section heading.",
    "section": "Gamebook navigation"
  },
  {
    "abbr": "Q1–Q4",
    "name": "Game structure",
    "definition": "Four 15-minute regulation quarters, two halves; overtime follows the applicable regular-season or postseason rule. Check the season rulebook for possession and timing details.",
    "section": "Game structure"
  },
  {
    "abbr": "Sacks",
    "name": "Cross-league terminology",
    "definition": "An NFL sack is a quarterback brought down behind the line on a passing play; not a baseball strikeout or basketball block.",
    "section": "Cross-sport distinctions"
  }
]);
data.NBA.sources.push(["Official rules","https://official.nba.com/rulebook"]);
data.NBA.terms.push(...[
  {
    "abbr": "FGM / FGA",
    "name": "Made versus attempted field goals",
    "definition": "Made field goals are successful two- and three-point field goals; attempts include misses. Free throws are separate.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "REB",
    "name": "Offensive versus defensive rebounds",
    "definition": "Total rebounds combine offensive and defensive rebounds. Team rebounds can be listed separately from individual player rebounds.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "FG%",
    "name": "Field goal percentage calculation",
    "definition": "FGM ÷ FGA × 100. Use the same convention for three-point and free-throw percentage; no attempts means no defined percentage.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "PTS",
    "name": "Points calculation",
    "definition": "2 × two-point makes + 3 × three-point makes + made free throws. If using total FGM, calculate 2 × FGM + 3PM + FTM.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "Find stats",
    "name": "Reading the NBA gamebook",
    "definition": "Look for individual player statistics, team totals, scoring by period and play-by-play. Review participation notation separately from zero-valued statistics.",
    "section": "Gamebook navigation"
  },
  {
    "abbr": "Q1–Q4",
    "name": "Game structure",
    "definition": "Four 12-minute regulation quarters, with five-minute overtime periods as necessary.",
    "section": "Game structure"
  },
  {
    "abbr": "AST",
    "name": "Cross-league assists",
    "definition": "NBA assists credit passes leading directly to a made field goal; NHL assists relate to goals and MLB assists to fielding plays.",
    "section": "Cross-sport distinctions"
  }
]);
data.WNBA.sources.push(["Official rules","https://www.wnba.com/wnba-rule-book"]);
data.WNBA.terms.push(...[
  {
    "abbr": "FGM / FGA",
    "name": "Made versus attempted field goals",
    "definition": "Field goal makes include successful two- and three-point attempts, not free throws.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "DNP",
    "name": "Did not play versus zero statistics",
    "definition": "A player who did not participate is not interchangeable with a player who entered the game and recorded zero in a statistic.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "FG%",
    "name": "Field goal percentage calculation",
    "definition": "Made field goals divided by attempts, multiplied by 100; no attempts means the percentage is undefined.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "PTS",
    "name": "Points calculation",
    "definition": "2 × FGM + 3PM + FTM, because total field goals already include three-point makes.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "Find stats",
    "name": "Reading the WNBA gamebook",
    "definition": "Use individual player statistics and team totals, then scoring by quarter or play-by-play for event timing. Check participation and official scorer notes.",
    "section": "Gamebook navigation"
  },
  {
    "abbr": "Q1–Q4",
    "name": "Game structure",
    "definition": "Four 10-minute regulation quarters, with five-minute overtime periods as necessary.",
    "section": "Game structure"
  },
  {
    "abbr": "BLK",
    "name": "Cross-league blocks",
    "definition": "Basketball blocked shots are defensive deflections of field-goal attempts; NHL blocked shots are not the same as saves or shots on goal.",
    "section": "Cross-sport distinctions"
  }
]);
data.NHL.sources.push(["Official rules","https://www.nhl.com/info/frequently-asked-questions"]);
data.NHL.terms.push(...[
  {
    "abbr": "SOG / SAT",
    "name": "Shots on goal versus shot attempts",
    "definition": "Shots on goal include goals and shots stopped by a goaltender. Missed or blocked attempts are not shots on goal.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "SV / BS",
    "name": "Saves versus blocked shots",
    "definition": "A save is credited to a goaltender; a skater's blocked shot prevents a shot attempt from reaching the net.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "SV%",
    "name": "Save percentage calculation",
    "definition": "Saves divided by shots on goal faced; multiply by 100 for a percentage. Use official goalie totals, excluding shootout attempts.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "S%",
    "name": "Shooting percentage calculation",
    "definition": "Goals divided by shots on goal multiplied by 100; undefined with no shots on goal.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "GS / ES",
    "name": "Reading NHL reports",
    "definition": "Game Summary provides scoring, penalties and goalie/team summaries. Event Summary provides individual skater totals such as shots, hits, blocks and time on ice.",
    "section": "Gamebook navigation"
  },
  {
    "abbr": "P1–P3",
    "name": "Game structure",
    "definition": "Three 20-minute regulation periods. Regular-season overtime and shootouts differ from playoff sudden-death overtime; see the season's rulebook.",
    "section": "Game structure"
  },
  {
    "abbr": "A",
    "name": "Cross-league assists",
    "definition": "Hockey assists credit qualifying players involved in a goal; basketball and baseball use different scoring definitions.",
    "section": "Cross-sport distinctions"
  }
]);
data.MLB.sources.push(["Official rules","https://www.mlb.com/glossary/rules"]);
data.MLB.terms.push(...[
  {
    "abbr": "H / TB",
    "name": "Hits versus total bases",
    "definition": "Hits count successful hits; total bases weight singles, doubles, triples and home runs. Walks and stolen bases do not add total bases.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "AB / PA",
    "name": "At-bats versus plate appearances",
    "definition": "Plate appearances include completed turns batting that may not count as at-bats, such as walks and certain sacrifices.",
    "section": "Commonly confused statistics"
  },
  {
    "abbr": "AVG / SLG",
    "name": "Batting average and slugging calculation",
    "definition": "AVG = hits ÷ at-bats; SLG = total bases ÷ at-bats. TB = singles + 2×doubles + 3×triples + 4×home runs.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "ERA / IP",
    "name": "Earned run average calculation",
    "definition": "ERA = earned runs × 9 ÷ innings pitched. Convert innings notation .1 and .2 into one-third and two-thirds of an inning, not decimal tenths.",
    "section": "Statistical calculations"
  },
  {
    "abbr": "Find stats",
    "name": "Reading MLB Gameday",
    "definition": "Use Box Score for batting and pitching totals; use Play-by-Play to investigate each plate appearance, pitching change and scoring event. Check the game number in a doubleheader.",
    "section": "Gamebook navigation"
  },
  {
    "abbr": "Innings",
    "name": "Game structure",
    "definition": "Regulation is normally nine innings; teams alternate top and bottom halves. Ties can require extra innings and certain games end early or are suspended. Consult the rules for the applicable game.",
    "section": "Game structure"
  },
  {
    "abbr": "BS",
    "name": "Cross-league abbreviation",
    "definition": "In baseball BS means blown save; in an NHL report BS can mean blocked shots. Always interpret the abbreviation in its league and report section.",
    "section": "Cross-sport distinctions"
  }
]);
function search(league,query){const q=String(query||'').trim().toLowerCase();return Object.entries(data).filter(([l])=>league==='all'||l===league).flatMap(([l,v])=>v.terms.filter(t=>[t.abbr,t.name,t.definition,t.section].some(s=>s.toLowerCase().includes(q))).map(t=>({...t,league:l})));}
const api={data,search};if(typeof module==='object'&&module.exports)module.exports=api;else root.MegaGlossary=api;
})(typeof globalThis==='object'?globalThis:this);
