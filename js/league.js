// Retro Prem — league, squad and simulation engine (no DOM; also runs in Node for testing).
var L = (function () {
  "use strict";

  // ---------- random helpers ----------
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function gauss() { var u = 1 - Math.random(), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function poisson(lambda) { var l = Math.exp(-lambda), k = 0, p = 1; do { k++; p *= Math.random(); } while (p > l); return k - 1; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ---------- constants ----------
  var ROUNDS = 38;
  var SQUAD_MAX = 24;
  var POSITIONS = ["GK", "DEF", "MID", "FWD"];
  var SQUAD_SHAPE = { GK: 2, DEF: 6, MID: 6, FWD: 4 };

  // ---------- positions (roles) and formations ----------
  // Every role belongs to one of the 4 groups. aw/dw = how much the role counts towards attack/defence.
  var ROLES = {
    GK: { group: "GK",  aw: 0,   dw: 3,   name: "Goalkeeper" },
    CB: { group: "DEF", aw: 0.2, dw: 2,   name: "Centre-back" },
    LB: { group: "DEF", aw: 0.6, dw: 1.4, name: "Left-back" },
    RB: { group: "DEF", aw: 0.6, dw: 1.4, name: "Right-back" },
    DM: { group: "MID", aw: 0.5, dw: 1.5, name: "Defensive mid" },
    CM: { group: "MID", aw: 1,   dw: 1,   name: "Central mid" },
    AM: { group: "MID", aw: 1.6, dw: 0.4, name: "Attacking mid" },
    LM: { group: "MID", aw: 1.2, dw: 0.7, name: "Left mid" },
    RM: { group: "MID", aw: 1.2, dw: 0.7, name: "Right mid" },
    LW: { group: "FWD", aw: 1.7, dw: 0.3, name: "Left winger" },
    RW: { group: "FWD", aw: 1.7, dw: 0.3, name: "Right winger" },
    ST: { group: "FWD", aw: 2.2, dw: 0.2, name: "Striker" }
  };
  var ROLE_ORDER = ["GK", "CB", "LB", "RB", "DM", "CM", "AM", "LM", "RM", "LW", "RW", "ST"];
  var NEAR = { "LB-RB": 1, "LW-RW": 1, "LM-RM": 1, "LM-LW": 1, "RM-RW": 1, "CM-DM": 1, "AM-CM": 1, "AM-ST": 1, "LW-ST": 1, "RW-ST": 1,
               "LB-LM": 1, "RB-RM": 1, "AM-LW": 1, "AM-RW": 1, "CB-DM": 1, "CM-LM": 1, "CM-RM": 1 };
  // Rating penalty for playing `role` in a `slot` position.
  function familiarity(role, slot) {
    if (role === slot) return 0;
    if (role === "GK" || slot === "GK") return -25;
    if (NEAR[role + "-" + slot] || NEAR[slot + "-" + role]) return -2;
    return ROLES[role].group === ROLES[slot].group ? -4 : -9;
  }
  // Slots are listed back to front, left to right. att/def = tactical modifier for the formation.
  var FORMATIONS = {
    "4-3-3":   { slots: ["GK", "LB", "CB", "CB", "RB", "DM", "CM", "CM", "LW", "ST", "RW"], att: 1,   def: -1,   desc: "Attacking width, three up front." },
    "4-4-2":   { slots: ["GK", "LB", "CB", "CB", "RB", "LM", "CM", "CM", "RM", "ST", "ST"], att: 0,   def: 0,    desc: "Balanced classic." },
    "4-2-3-1": { slots: ["GK", "LB", "CB", "CB", "RB", "DM", "DM", "LW", "AM", "RW", "ST"], att: 0.5, def: -0.3, desc: "Solid base with a No.10." },
    "4-5-1":   { slots: ["GK", "LB", "CB", "CB", "RB", "DM", "LM", "CM", "CM", "RM", "ST"], att: -1,  def: 1,    desc: "Crowd midfield, hard to break down." },
    "3-5-2":   { slots: ["GK", "CB", "CB", "CB", "DM", "LM", "CM", "CM", "RM", "ST", "ST"], att: 0.8, def: -0.8, desc: "Wing-backs and a strike pair." },
    "3-4-3":   { slots: ["GK", "CB", "CB", "CB", "LM", "CM", "CM", "RM", "LW", "ST", "RW"], att: 2,   def: -2.5, desc: "All-out attack." },
    "5-3-2":   { slots: ["GK", "LB", "CB", "CB", "CB", "RB", "CM", "DM", "CM", "ST", "ST"], att: -1.5, def: 1.8, desc: "Park the bus." }
  };
  var ROLE_SEQ = { GK: ["GK", "GK"], DEF: ["CB", "CB", "LB", "RB", "CB", "LB"], MID: ["CM", "DM", "CM", "AM", "LM", "RM"], FWD: ["ST", "LW", "RW", "ST"] };
  function randomRole(pos) {
    if (pos === "GK") return "GK";
    if (pos === "DEF") return pick(["CB", "CB", "LB", "RB"]);
    if (pos === "MID") return pick(["DM", "CM", "CM", "AM", "LM", "RM"]);
    return pick(["ST", "ST", "LW", "RW"]);
  }
  var FACILITIES = {
    training: { label: "Training Ground", desc: "Players gain XP faster and develop more each summer." },
    medical:  { label: "Medical Centre",  desc: "Fewer injuries and quicker recoveries." },
    stadium:  { label: "Stadium",         desc: "Extra coaching credits from every home match (+1 CC per 2 levels)." },
    scouting: { label: "Scouting Network", desc: "Better players appear on the transfer list and in youth intakes." },
    academy:  { label: "Youth Academy",   desc: "More and better youth players come through every summer." },
    sportsci: { label: "Sports Science",  desc: "Older players decline more slowly and injuries are shorter." },
    analysis: { label: "Analysis Room",   desc: "More attacking chances per match and more time on each attack." },
    fitness:  { label: "Fitness Centre",  desc: "Your players run faster in matches and the team plays with more intensity." },
    finishing: { label: "Shooting Academy", desc: "More accurate shots and better conversion of chances." },
    gkcoach:  { label: "Goalkeeping School", desc: "Opponents convert fewer of their chances." },
    recruitment: { label: "Recruitment Office", desc: "Cheaper signings and better prices when you sell." },
    commercial: { label: "Commercial Department", desc: "Earn coaching credits from every match, home or away." },
    fanzone:  { label: "Supporters' Club", desc: "Fans grow faster, never drop as low, and pay out more at home." },
    media:    { label: "Media Centre",    desc: "Press conferences have bigger effects and earn credits." }
  };
  var FAC_GROUPS = [
    { label: "PLAYER DEVELOPMENT", keys: ["training", "academy", "sportsci", "medical"] },
    { label: "MATCHDAY PERFORMANCE", keys: ["analysis", "fitness", "finishing", "gkcoach"] },
    { label: "RECRUITMENT", keys: ["scouting", "recruitment"] },
    { label: "CLUB & FANS", keys: ["stadium", "commercial", "fanzone", "media"] }
  ];
  var FAC_KEYS = Object.keys(FACILITIES);
  function fac(G, k) { return (G.facilities && G.facilities[k]) || 1; }
  var FAC_MAX = 20;
  // Facility effects by level (1..FAC_MAX). Every level helps; none of these break at the cap.
  // Levels 1-10 are the standard tiers; 11-20 are elite tiers that keep improving with diminishing returns.
  function tier(l, base, eliteStep, cap) { var v = l <= 10 ? base(l) : base(10) + eliteStep * (l - 10); return cap == null ? v : Math.min(cap, v); }
  var FAC = {
    xpNeed:      function (l) { return Math.max(3, 13 - l); },              // XP per level-up
    xpBonus:     function (l) { return Math.floor(Math.max(0, l - 10) / 3); }, // elite training: + XP per match
    summerBoost: function (l) { return tier(l, function (x) { return x * 0.6; }, 0.3); },
    injuryMult:  function (l) { return l <= 10 ? Math.max(0.1, 1.1 - 0.1 * l) : Math.max(0.02, 0.1 - 0.008 * (l - 10)); },
    recovery:    function (l) { return 1 + Math.floor(l / 3); },             // games healed per round
    homeCC:      function (l) { return l <= 10 ? Math.floor(l / 2) : 5 + Math.floor((l - 10) / 3); },
    listSize:    function (l) { return Math.min(20, 5 + l); },
    starChance:  function (l) { return l <= 10 ? Math.min(0.7, 0.12 + 0.06 * l) : Math.min(0.9, 0.7 + 0.02 * (l - 10)); },
    starTop:     function (l) { return Math.min(97, 89 + 0.8 * l); },
    normalTop:   function (l) { return l <= 10 ? Math.min(92, 78 + 1.5 * l) : Math.min(95, 92 + 0.3 * (l - 10)); },
    youthTop:    function (l) { return l <= 10 ? Math.min(80, 64 + 1.6 * l) : 80 + 0.6 * (l - 10); },
    youthPot:    function (l) { return 18 + 2 * l; },
    youthCount:  function (l) { return Math.min(6, 1 + Math.ceil(l / 3)); },  // academy
    youthBoost:  function (l) { return Math.min(8, l * 0.6); },              // academy: + OVR for intake
    youthPotBoost: function (l) { return Math.round(l * 1.5); },            // academy: + potential
    declineCut:  function (l) { return Math.floor(l / 3); },                 // sports science
    injuryMax:   function (l) { return Math.max(1, 6 - Math.floor(l / 2)); },// sports science: longest injury
    extraAttacks: function (l) { return l <= 10 ? Math.floor(l / 4) : 2 + Math.floor((l - 10) / 5); },
    clockBonus:  function (l) { return tier(l, function (x) { return 0.5 * (x - 1); }, 0.3); },
    speed:       function (l) { return tier(l, function (x) { return 0.015 * (x - 1); }, 0.008); },
    intensity:   function (l) { return 0.1 * (l - 1); },                     // fitness: + team ATT/DEF
    conversion:  function (l) { return tier(l, function (x) { return 0.02 * (x - 1); }, 0.012); },
    shotSkill:   function (l) { return tier(l, function (x) { return 0.03 * (x - 1); }, 0.013); },
    concede:     function (l) { return tier(l, function (x) { return 0.02 * (x - 1); }, 0.012); },
    discount:    function (l) { return tier(l, function (x) { return 0.04 * (x - 1); }, 0.014); },
    sellBonus:   function (l) { return 0.05 * (l - 1); },                    // recruitment: + sale price
    matchCC:     function (l) { return l <= 10 ? Math.floor(l / 3) : 3 + Math.floor((l - 10) / 4); },
    fanFloor:    function (l) { return Math.min(60, 5 + 3 * (l - 1)); },     // supporters: fans never drop below
    fanGain:     function (l) { return 1 + 0.1 * (l - 1); },                 // supporters: x fan gains
    fanCC:       function (l) { return 1 + Math.floor(l / 4); },             // supporters: CC per home match when fans >= 70
    pressMult:   function (l) { return 1 + 0.1 * (l - 1); },                 // media: x press effects
    pressCC:     function (l) { return Math.floor(l / 4); },                 // media: CC per press conference
    pressChance: function (l) { return Math.min(0.8, 0.45 + 0.03 * (l - 1)); }
  };
  function facEffect(key, l) {
    if (key === "training") return "Level-up every " + FAC.xpNeed(l) + " XP" + (FAC.xpBonus(l) ? " · +" + FAC.xpBonus(l) + " XP per match" : "") + " · up to +" + Math.floor(FAC.summerBoost(l)) + " extra growth each summer";
    if (key === "medical") return "Injury risk " + Math.round(FAC.injuryMult(l) * 100) + "% · heal " + FAC.recovery(l) + " game" + (FAC.recovery(l) > 1 ? "s" : "") + " per round";
    if (key === "stadium") return "+" + FAC.homeCC(l) + " CC per home match";
    if (key === "academy") return FAC.youthCount(l) + " youth players per summer · +" + Math.round(FAC.youthBoost(l)) + " OVR, +" + FAC.youthPotBoost(l) + " potential";
    if (key === "sportsci") return "Age decline reduced by " + FAC.declineCut(l) + " · injuries last at most " + FAC.injuryMax(l) + " games";
    if (key === "fitness") return "+" + Math.round(FAC.speed(l) * 100) + "% sprint speed in attacks · +" + FAC.intensity(l).toFixed(1) + " ATT/DEF";
    if (key === "finishing") return "+" + Math.round(FAC.conversion(l) * 100) + "% chance conversion · " + Math.round(FAC.shotSkill(l) * 100) + "% tighter shots";
    if (key === "gkcoach") return "Opponents convert " + Math.round(FAC.concede(l) * 100) + "% fewer chances";
    if (key === "recruitment") return Math.round(FAC.discount(l) * 100) + "% off signings · +" + Math.round(FAC.sellBonus(l) * 100) + "% sale prices";
    if (key === "commercial") return "+" + FAC.matchCC(l) + " CC every match";
    if (key === "fanzone") return "Fans never below " + FAC.fanFloor(l) + " · fan gains x" + FAC.fanGain(l).toFixed(1) + " · +" + FAC.fanCC(l) + " CC per home match with 70+ fans";
    if (key === "media") return "Press effects x" + FAC.pressMult(l).toFixed(1) + " · +" + FAC.pressCC(l) + " CC per press conference · " + Math.round(FAC.pressChance(l) * 100) + "% press chance";
    if (key === "analysis") return "+" + FAC.extraAttacks(l) + " attack" + (FAC.extraAttacks(l) === 1 ? "" : "s") + " per match · +" + FAC.clockBonus(l) + "s per attack";
    return FAC.listSize(l) + " players listed · " + Math.round(FAC.starChance(l) * 100) + "% star chance (up to " + Math.round(FAC.starTop(l)) + " OVR) · youth up to " + Math.round(FAC.youthTop(l)) + " OVR";
  }

  // One-off specialist upgrades. Each needs its facility at a minimum level.
  var PERKS = [
    { key: "t_video",     fac: "training",   req: 4, cost: 20, label: "Video Analysis Suite",       desc: "Starters earn +1 extra XP every match." },
    { key: "t_altitude",  fac: "training",   req: 8, cost: 35, label: "Altitude Chamber",           desc: "Players aged 23 or under grow +1 extra each summer." },
    { key: "m_cryo",      fac: "medical",    req: 4, cost: 18, label: "Cryotherapy Unit",           desc: "Every injury lasts 1 game less." },
    { key: "m_prevent",   fac: "medical",    req: 8, cost: 30, label: "Injury-Prevention Programme", desc: "-30% injury chance." },
    { key: "s_boxes",     fac: "stadium",    req: 4, cost: 20, label: "Hospitality Boxes",          desc: "+1 CC from every home match." },
    { key: "s_standing",  fac: "stadium",    req: 8, cost: 35, label: "Safe-Standing End",          desc: "Fortress: +6% scoring and -4% conceding at home." },
    { key: "sc_global",   fac: "scouting",   req: 4, cost: 18, label: "Global Scouting Network",    desc: "+2 players on every transfer list." },
    { key: "sc_data",     fac: "scouting",   req: 8, cost: 30, label: "Data-Led Recruitment",       desc: "Every transfer list includes at least one star." },
    { key: "a_cat1",      fac: "academy",    req: 5, cost: 25, label: "Category One Status",        desc: "+1 youth player every summer." },
    { key: "a_elite",     fac: "academy",    req: 8, cost: 30, label: "Elite Youth Coaches",        desc: "+4 potential for every youth player." },
    { key: "ss_gps",      fac: "sportsci",   req: 4, cost: 18, label: "GPS Load Monitoring",        desc: "-15% injury chance; 30+ year-olds decline 1 less each summer." },
    { key: "ss_recovery", fac: "sportsci",   req: 8, cost: 30, label: "Recovery Centre",            desc: "Defeats cost half the morale, and morale never drops below 40." },
    { key: "an_setpiece", fac: "analysis",   req: 4, cost: 22, label: "Set-Piece Analyst",          desc: "+1 attacking chance in every match." },
    { key: "an_oppo",     fac: "analysis",   req: 8, cost: 35, label: "Opposition Scouting Unit",   desc: "Opponents get 1 fewer chance in every match." },
    { key: "f_press",     fac: "fitness",    req: 5, cost: 25, label: "High-Press Conditioning",    desc: "Defenders are 6% slower against you; +0.5 ATT." },
    { key: "fi_special",  fac: "finishing",  req: 5, cost: 25, label: "Finishing Specialist",       desc: "+5% conversion and keepers save 5% less in your attacks." },
    { key: "g_drills",    fac: "gkcoach",    req: 5, cost: 20, label: "Penalty-Box Drills",         desc: "Opponents convert a further 5% fewer chances." },
    { key: "r_loyalty",   fac: "recruitment", req: 5, cost: 20, label: "Loyalty Clauses",           desc: "Contract renewals cost 30% less." },
    { key: "c_sponsor",   fac: "commercial", req: 5, cost: 25, label: "Shirt Sponsorship Deal",     desc: "+1 CC for every win." },
    { key: "fz_ultras",   fac: "fanzone",    req: 5, cost: 25, label: "Ultras Section",             desc: "Home opponents get 1 fewer chance." },
    { key: "md_tv",       fac: "media",      req: 5, cost: 20, label: "Club TV Channel",            desc: "A press conference after every match and +2 CC each." },
    // Elite projects (generic effects in `e`)
    { key: "x_psych",    fac: "training",   req: 12, cost: 45,  label: "Sports Psychology Unit",   desc: "+1 XP per match for every starter.", e: { xp: 1 } },
    { key: "x_perflab",  fac: "training",   req: 18, cost: 90,  label: "Elite Performance Lab",    desc: "+1 extra summer growth; +0.3 ATT and DEF.", e: { growth: 1, att: 0.3, def: 0.3 } },
    { key: "x_hyper",    fac: "medical",    req: 12, cost: 40,  label: "Hyperbaric Chamber",       desc: "-20% injury chance.", e: { injCut: 0.2 } },
    { key: "x_hospital", fac: "medical",    req: 18, cost: 80,  label: "Private Hospital Wing",    desc: "-30% injury chance; +0.3 DEF.", e: { injCut: 0.3, def: 0.3 } },
    { key: "x_expand",   fac: "stadium",    req: 12, cost: 50,  label: "Stadium Expansion",        desc: "+2 CC per home match.", e: { ccHome: 2 } },
    { key: "x_roof",     fac: "stadium",    req: 18, cost: 90,  label: "Retractable Roof",         desc: "+2 CC per home match; +0.3 ATT.", e: { ccHome: 2, att: 0.3 } },
    { key: "x_database", fac: "scouting",   req: 12, cost: 40,  label: "Worldwide Player Database", desc: "-5% on all signings.", e: { discount: 0.05 } },
    { key: "x_agents",   fac: "scouting",   req: 18, cost: 80,  label: "Super-Agent Contacts",     desc: "-10% on all signings.", e: { discount: 0.1 } },
    { key: "x_residence", fac: "academy",   req: 12, cost: 45,  label: "Academy Residence",        desc: "+1 youth player every summer.", e: { youth: 1 } },
    { key: "x_partners", fac: "academy",    req: 18, cost: 80,  label: "Global Youth Partnerships", desc: "+5 potential for every youth player.", e: { youthPot: 5 } },
    { key: "x_sleep",    fac: "sportsci",   req: 12, cost: 40,  label: "Sleep & Nutrition Lab",    desc: "-10% injury chance; +1 morale after every win.", e: { injCut: 0.1, morale: 1 } },
    { key: "x_longevity", fac: "sportsci",  req: 18, cost: 80,  label: "Longevity Programme",      desc: "Players decline 1 less every summer.", e: { decline: 1 } },
    { key: "x_aiengine", fac: "analysis",   req: 12, cost: 55,  label: "AI Match Engine",          desc: "+1 attacking chance in every match.", e: { attacks: 1 } },
    { key: "x_warroom",  fac: "analysis",   req: 18, cost: 95,  label: "Tactical War Room",        desc: "Opponents get 1 fewer chance in every match.", e: { oppMinus: 1 } },
    { key: "x_altcamp",  fac: "fitness",    req: 12, cost: 45,  label: "Altitude Training Camp",   desc: "+0.4 ATT and DEF.", e: { att: 0.4, def: 0.4 } },
    { key: "x_sprint",   fac: "fitness",    req: 18, cost: 80,  label: "Sprint Lab",               desc: "+6% sprint speed in attacks; +0.4 ATT.", e: { speed: 0.06, att: 0.4 } },
    { key: "x_robots",   fac: "finishing",  req: 12, cost: 45,  label: "Shooting Robots",          desc: "+4% chance conversion.", e: { conv: 0.04 } },
    { key: "x_master",   fac: "finishing",  req: 18, cost: 85,  label: "Striker Masterclasses",    desc: "+6% chance conversion.", e: { conv: 0.06 } },
    { key: "x_reflex",   fac: "gkcoach",    req: 12, cost: 45,  label: "Reflex Lab",               desc: "Opponents convert 4% fewer chances.", e: { concede: 0.04 } },
    { key: "x_pens",     fac: "gkcoach",    req: 18, cost: 85,  label: "Penalty-Save Studies",     desc: "Opponents convert 6% fewer chances.", e: { concede: 0.06 } },
    { key: "x_dof",      fac: "recruitment", req: 12, cost: 45, label: "Director of Football",     desc: "-8% on signings; +10% sale prices.", e: { discount: 0.08, sell: 0.1 } },
    { key: "x_sellon",   fac: "recruitment", req: 18, cost: 70, label: "Sell-On Clauses",          desc: "+30% sale prices.", e: { sell: 0.3 } },
    { key: "x_tour",     fac: "commercial", req: 12, cost: 55,  label: "Global Pre-Season Tour",   desc: "+1 CC every match.", e: { cc: 1 } },
    { key: "x_naming",   fac: "commercial", req: 18, cost: 100, label: "Stadium Naming Rights",    desc: "+2 CC every match.", e: { cc: 2 } },
    { key: "x_village",  fac: "fanzone",    req: 12, cost: 40,  label: "Fan Village",              desc: "+1 CC per home match; fans never below +10.", e: { ccHome: 1, fans: 10 } },
    { key: "x_waitlist", fac: "fanzone",    req: 18, cost: 75,  label: "Season-Ticket Waiting List", desc: "+2 CC per home match; fans never below +10.", e: { ccHome: 2, fans: 10 } },
    { key: "x_doc",      fac: "media",      req: 12, cost: 45,  label: "Documentary Series",       desc: "+1 CC for every win.", e: { ccWin: 1 } },
    { key: "x_stream",   fac: "media",      req: 18, cost: 85,  label: "Global Streaming Deal",    desc: "+1 CC every match and +1 per win.", e: { cc: 1, ccWin: 1 } }
  ];
  function pe(G, field) {
    var t = 0;
    PERKS.forEach(function (pk) { if (pk.e && pk.e[field] && G.perks && G.perks[pk.key]) t += pk.e[field]; });
    return t;
  }

  // ---------- manager skills ----------
  var MGR_MAX = 10;
  var MANAGER_SKILLS = [
    { key: "tactics",     label: "Tactics",           desc: "+0.3 ATT and DEF per level." },
    { key: "motivation",  label: "Motivation",        desc: "+1 morale after wins per level; defeats hurt less." },
    { key: "negotiation", label: "Negotiation",       desc: "-3% on signings and contract renewals per level." },
    { key: "youthdev",    label: "Youth Development", desc: "Players 21 or under get +1 XP per match every 3 levels; youth intake +1 potential per level." },
    { key: "manman",      label: "Man-Management",    desc: "+1 CC per win every 3 levels; +2% sale prices per level." },
    { key: "setpieces",   label: "Set-Piece Coaching", desc: "+1% chance conversion per level; +1 attack per match at levels 5 and 10." }
  ];
  function mgr(G, k) { return (G.manager && G.manager[k]) || 0; }
  function mgrCost(G, k) { return (mgr(G, k) + 1) * 8; }
  function mgrUpgrade(G, k) {
    if (mgr(G, k) >= MGR_MAX) return "Already at max level.";
    var c = mgrCost(G, k); if (G.cc < c) return "Not enough CC (" + c + ").";
    G.cc -= c; G.manager = G.manager || {}; G.manager[k] = mgr(G, k) + 1; return null;
  }
  function managerRating(G) { var t = 0; MANAGER_SKILLS.forEach(function (sk) { t += mgr(G, sk.key); }); return t; }

  // ---------- player traits ----------
  var MAX_TRAITS = 3;
  var TRAITS = {
    speedster:   { label: "Speedster",            icon: "»", cost: 8,  desc: "+8% sprint speed in your attacks; +1 rating on the wings or up front." },
    clinical:    { label: "Clinical Finisher",    icon: "◎", cost: 12, desc: "Scores far more often, shoots more accurately, +1.5% team conversion while starting." },
    playmaker:   { label: "Playmaker",            icon: "✦", cost: 10, desc: "+0.4 team ATT while starting; more accurate passes." },
    rock:        { label: "Rock",                 icon: "■", cost: 10, desc: "+0.4 team DEF while starting." },
    engine:      { label: "Engine",               icon: "⚙", cost: 6,  gkOk: true, desc: "+1 rating in any position and +1 XP per match." },
    leader:      { label: "Leader",               icon: "♛", cost: 9,  gkOk: true, desc: "While starting: +2 morale after wins, defeats cost 2 less." },
    ironman:     { label: "Iron Man",             icon: "♥", cost: 7,  gkOk: true, desc: "Never gets injured." },
    versatile:   { label: "Versatile",            icon: "↔", cost: 8,  desc: "No penalty for playing out of position (outfield)." },
    shotstopper: { label: "Shot-Stopper",         icon: "✋", cost: 12, gkOnly: true, desc: "Goalkeeper: opponents convert 5% fewer chances while he starts." },
    setpiece:    { label: "Set-Piece Specialist", icon: "⚑", cost: 10, desc: "+1 attacking chance per match while starting (one per team)." }
  };
  function hasT(p, k) { return !!(p && p.traits && p.traits.indexOf(k) >= 0); }
  function traitCost(p, k) { return Math.round(TRAITS[k].cost * (1 + 0.5 * ((p.traits || []).length))); }
  function traitBlocked(G, p, k) {
    var t = TRAITS[k], gk = (p.role || p.pos) === "GK";
    if (hasT(p, k)) return "Already has this trait.";
    if ((p.traits || []).length >= MAX_TRAITS) return "Maximum " + MAX_TRAITS + " traits.";
    if (t.gkOnly && !gk) return "Goalkeepers only.";
    if (gk && !t.gkOk && !t.gkOnly) return "Not for goalkeepers.";
    if (G.cc < traitCost(p, k)) return "Not enough CC (" + traitCost(p, k) + ").";
    return null;
  }
  function learnTrait(G, id, k) {
    var p = G.squad.filter(function (x) { return x.id === id; })[0]; if (!p) return "Player not found.";
    var err = traitBlocked(G, p, k); if (err) return err;
    G.cc -= traitCost(p, k); p.traits = (p.traits || []).concat([k]); return null;
  }
  function xiTraitCount(slots, k) { return slots.filter(function (sl) { return hasT(sl.p, k); }).length; }
  function perk(G, key) { return !!(G.perks && G.perks[key]); }
  function perkBlocked(G, key) {
    var pk = PERKS.filter(function (x) { return x.key === key; })[0];
    if (!pk) return "Unknown upgrade.";
    if (perk(G, key)) return "Already built.";
    if (fac(G, pk.fac) < pk.req) return "Needs " + FACILITIES[pk.fac].label + " level " + pk.req + ".";
    if (G.cc < pk.cost) return "Not enough CC (" + pk.cost + ").";
    return null;
  }
  function buyPerk(G, key) {
    var err = perkBlocked(G, key); if (err) return err;
    var pk = PERKS.filter(function (x) { return x.key === key; })[0];
    G.cc -= pk.cost; G.perks = G.perks || {}; G.perks[key] = true; return null;
  }

  // Goals model. Calibrated so a 38-game season gives realistic points spreads (see test/sim.js).
  var BASE_GOALS = 1.33, RATING_K = 0.034, HOME_ADV = 1.12, AWAY_ADV = 0.90;

  function expectedGoals(att, def, home) {
    return BASE_GOALS * Math.exp((att - def) * RATING_K) * (home ? HOME_ADV : AWAY_ADV);
  }

  // ---------- players ----------
  function genName() { return pick(FIRST_NAMES) + " " + pick(LAST_NAMES); }
  function shortName(n) { var p = n.split(" "); return p.length > 1 ? p[0][0] + ". " + p.slice(1).join(" ") : n; }

  function costFor(ovr, age) {
    var c = Math.pow(Math.max(0, ovr - 58) / 5, 1.6) + 1;
    if (age <= 22) c *= 1.15; else if (age >= 31) c *= 0.7;
    return Math.max(1, Math.round(c));
  }
  function stars(ovr) { return clamp(Math.round(((ovr - 58) / 6.5) * 2) / 2, 0.5, 5); }

  function genPlayer(G, pos, ovr, age) {
    ovr = clamp(Math.round(ovr), 45, 97);
    age = age || randi(19, 33);
    var growth = age <= 20 ? randi(6, 18) : age <= 23 ? randi(2, 10) : age <= 26 ? randi(0, 4) : 0;
    return {
      id: G ? G.nextId++ : 0, name: genName(), pos: pos, role: randomRole(pos), ovr: ovr, pot: clamp(ovr + growth, ovr, 97),
      age: age, contract: randi(1, 4), xp: 0, goals: 0, apps: 0, injured: 0, seasonGoals: 0
    };
  }

  function genSquad(G, club) {
    var squad = [];
    var mid = (club.att + club.def) / 2;
    var centre = { GK: club.def, DEF: club.def, MID: mid, FWD: club.att };
    POSITIONS.forEach(function (pos) {
      for (var i = 0; i < SQUAD_SHAPE[pos]; i++) {
        var starter = i < { GK: 1, DEF: 4, MID: 3, FWD: 3 }[pos];
        var o = centre[pos] + (starter ? gauss() * 3.5 : -6 + gauss() * 4);
        var pl = genPlayer(G, pos, o); pl.role = ROLE_SEQ[pos][i] || randomRole(pos);
        squad.push(pl);
      }
    });
    // Each squad has one marquee player a few points above the club level.
    var att = squad.filter(function (p) { return p.pos === "FWD" || p.pos === "MID"; });
    var star = att.reduce(function (b, p) { return p.ovr > b.ovr ? p : b; });
    star.ovr = clamp(star.ovr + 3, 45, 97); star.pot = Math.max(star.pot, star.ovr);
    // Nudge squad so its computed strength matches the club's real-world rating.
    for (var iter = 0; iter < 6; iter++) {
      var s = squadStrength(squad, 60);
      var dA = club.att - s.att, dD = club.def - s.def;
      squad.forEach(function (p) {
        var d = p.pos === "FWD" ? dA : p.pos === "MID" ? (dA + dD) / 2 : dD;
        p.ovr = clamp(Math.round(p.ovr + d), 45, 97); p.pot = Math.max(p.pot, p.ovr);
      });
    }
    return squad;
  }

  // ---------- line-up / team strength ----------
  // lu = { formation, picks: [playerId per slot], auto }. Missing/injured picks are filled with the best option.
  // A player's rating in a given slot, including out-of-position penalty and traits.
  var WIDE_OR_FRONT = { LW: 1, RW: 1, ST: 1, LM: 1, RM: 1 };
  function slotEff(p, slot) {
    var role = p.role || randomRole(p.pos), fam = familiarity(role, slot);
    if (hasT(p, "versatile") && role !== "GK" && slot !== "GK") fam = 0;
    return p.ovr + fam + (hasT(p, "engine") ? 1 : 0) + (hasT(p, "speedster") && WIDE_OR_FRONT[slot] ? 1 : 0);
  }
  function defaultLineup() { return { formation: "4-3-3", picks: [], auto: true }; }
  function resolveLineup(squad, lu) {
    lu = lu || defaultLineup();
    var f = FORMATIONS[lu.formation] || FORMATIONS["4-3-3"];
    var avail = squad.filter(function (p) { return p.injured <= 0; });
    var byId = {}; avail.forEach(function (p) { byId[p.id] = p; });
    var slots = f.slots.map(function (r) { return { role: r, group: ROLES[r].group, p: null }; }), used = {};
    if (!lu.auto && lu.picks) slots.forEach(function (sl, i) {
      var p = byId[lu.picks[i]];
      if (p && !used[p.id]) { sl.p = p; used[p.id] = 1; }
    });
    // Fill empty slots: best (slot, player) pairs first.
    var pairs = [];
    slots.forEach(function (sl, i) { if (!sl.p) avail.forEach(function (p) { if (!used[p.id]) pairs.push({ i: i, p: p, e: slotEff(p, sl.role) }); }); });
    pairs.sort(function (a, b) { return b.e - a.e; });
    pairs.forEach(function (x) { if (!slots[x.i].p && !used[x.p.id]) { slots[x.i].p = x.p; used[x.p.id] = 1; } });
    slots.forEach(function (sl) {
      if (!sl.p) sl.p = { id: -1, name: "Youth Player", pos: sl.group, role: sl.role, ovr: 45, ghost: true };
      sl.eff = sl.p.ghost ? 45 : slotEff(sl.p, sl.role);
      sl.p.eff = sl.eff; sl.p.slotRole = sl.role;
    });
    squad.forEach(function (p) { if (!used[p.id]) { delete p.slotRole; delete p.eff; } });
    return { formation: lu.formation in FORMATIONS ? lu.formation : "4-3-3", slots: slots };
  }
  // Backwards-compatible view: players grouped by the group of the slot they play in.
  function bestXI(squad, lu) {
    var res = resolveLineup(squad, lu), xi = { GK: [], DEF: [], MID: [], FWD: [], slots: res.slots, formation: res.formation };
    res.slots.forEach(function (sl) { xi[sl.group].push(sl.p); });
    return xi;
  }

  function squadStrength(squad, morale, lu) {
    var res = resolveLineup(squad, lu), f = FORMATIONS[res.formation];
    var an = 0, ad = 0, dn = 0, dd = 0;
    res.slots.forEach(function (sl) { var r = ROLES[sl.role]; an += sl.eff * r.aw; ad += r.aw; dn += sl.eff * r.dw; dd += r.dw; });
    var mod = ((morale == null ? 60 : morale) - 60) / 12; // about ±4
    var xi = bestXI(squad, lu);
    var tA = 0.4 * xiTraitCount(res.slots, "playmaker"), tD = 0.4 * xiTraitCount(res.slots, "rock");
    return { att: an / ad + f.att + mod + tA, def: dn / dd + f.def + mod + tD, xi: xi, slots: res.slots, formation: res.formation };
  }

  function clubById(G, id) { for (var i = 0; i < G.clubs.length; i++) if (G.clubs[i].id === id) return G.clubs[i]; }

  function strength(G, id) {
    if (id === G.clubId) {
      var s = squadStrength(G.squad, G.morale, G.lineup), fb = FAC.intensity(fac(G, "fitness")) + 0.3 * mgr(G, "tactics");
      return { att: s.att + fb + (perk(G, "f_press") ? 0.5 : 0) + pe(G, "att"), def: s.def + fb + pe(G, "def") };
    }
    var c = clubById(G, id), f = G.formMod[id] || 0;
    return { att: c.att + f, def: c.def + f };
  }

  function lambdas(G, homeId, awayId) {
    var h = strength(G, homeId), a = strength(G, awayId);
    return { home: expectedGoals(h.att, a.def, true), away: expectedGoals(a.att, h.def, false) };
  }

  // ---------- fixtures & table ----------
  function buildFixtures(ids) {
    var teams = shuffle(ids.slice()), n = teams.length, half = [];
    for (var r = 0; r < n - 1; r++) {
      var round = [];
      for (var i = 0; i < n / 2; i++) {
        var t1 = teams[i], t2 = teams[n - 1 - i];
        // alternate home/away so nobody gets long home or away runs
        var homeFirst = (i === 0) ? (r % 2 === 0) : ((i + r) % 2 === 0);
        round.push(homeFirst ? { h: t1, a: t2 } : { h: t2, a: t1 });
      }
      half.push(round);
      teams.splice(1, 0, teams.pop()); // rotate (first team fixed)
    }
    var second = half.map(function (round) { return round.map(function (m) { return { h: m.a, a: m.h }; }); });
    return half.concat(shuffle(second)).map(function (round) {
      return round.map(function (m) { return { h: m.h, a: m.a, hg: null, ag: null, played: false, scorers: [] }; });
    });
  }

  function emptyTable(ids) {
    var t = {};
    ids.forEach(function (id) { t[id] = { id: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }; });
    return t;
  }

  function applyResult(G, m) {
    var h = G.table[m.h], a = G.table[m.a];
    h.p++; a.p++; h.gf += m.hg; h.ga += m.ag; a.gf += m.ag; a.ga += m.hg;
    if (m.hg > m.ag) { h.w++; a.l++; h.pts += 3; h.form.push("W"); a.form.push("L"); }
    else if (m.hg < m.ag) { a.w++; h.l++; a.pts += 3; h.form.push("L"); a.form.push("W"); }
    else { h.d++; a.d++; h.pts++; a.pts++; h.form.push("D"); a.form.push("D"); }
    if (h.form.length > 5) h.form.shift();
    if (a.form.length > 5) a.form.shift();
    m.played = true;
  }

  function sortedTable(G) {
    return Object.keys(G.table).map(function (k) { return G.table[k]; }).sort(function (x, y) {
      return (y.pts - x.pts) || ((y.gf - y.ga) - (x.gf - x.ga)) || (y.gf - x.gf) || (x.id < y.id ? -1 : 1);
    });
  }
  function position(G, id) { var t = sortedTable(G); for (var i = 0; i < t.length; i++) if (t[i].id === id) return i + 1; }

  function simMatch(G, m) {
    var l = lambdas(G, m.h, m.a);
    m.hg = poisson(l.home); m.ag = poisson(l.away);
    m.scorers = [];
    for (var i = 0; i < m.hg; i++) m.scorers.push({ side: "h", min: randi(1, 90), name: aiScorer(G, m.h) });
    for (var j = 0; j < m.ag; j++) m.scorers.push({ side: "a", min: randi(1, 90), name: aiScorer(G, m.a) });
    m.scorers.sort(function (x, y) { return x.min - y.min; });
    applyResult(G, m);
  }

  function aiScorer(G, id) {
    if (id === G.clubId) return pickScorer(G).name;
    var c = clubById(G, id);
    var r = Math.random();
    return r < 0.45 ? c.stars[0] : r < 0.7 ? c.stars[1] : r < 0.85 ? c.stars[2] : "OG / Other";
  }

  var SCORE_W = { ST: 6, LW: 4.5, RW: 4.5, AM: 3.5, LM: 2.5, RM: 2.5, CM: 1.8, DM: 1, LB: 0.8, RB: 0.8, CB: 0.7, GK: 0 };
  function pickScorer(G) {
    var res = resolveLineup(G.squad, G.lineup), pool = [];
    res.slots.forEach(function (sl) { if (!sl.p.ghost && SCORE_W[sl.role]) pool.push({ p: sl.p, w: SCORE_W[sl.role] * Math.max(1, sl.eff - 50) * (hasT(sl.p, "clinical") ? 1.6 : 1) }); });
    var total = pool.reduce(function (s, x) { return s + x.w; }, 0), r = Math.random() * total;
    for (var i = 0; i < pool.length; i++) { r -= pool[i].w; if (r <= 0) return pool[i].p; }
    return pool[0].p;
  }

  // ---------- game lifecycle ----------
  function rankOfClub(clubs, id) {
    var s = clubs.slice().sort(function (a, b) { return (b.att + b.def) - (a.att + a.def); });
    for (var i = 0; i < s.length; i++) if (s[i].id === id) return i + 1;
  }
  function objectiveFor(rank) {
    if (rank <= 2) return { pos: 1, text: "Win the Premier League" };
    if (rank <= 5) return { pos: 4, text: "Finish in the top four" };
    if (rank <= 9) return { pos: 8, text: "Finish in the top eight" };
    if (rank <= 14) return { pos: 12, text: "Finish in the top half or close" };
    return { pos: 17, text: "Avoid relegation" };
  }

  function newGame(clubId, difficulty) {
    var G = {
      version: 8, manager: {}, allTime: {}, lineup: defaultLineup(), boost: { attacks: 0, oppMinus: 0 }, shopUsed: {}, season: 2026, round: 0, clubId: clubId, difficulty: difficulty || "normal",
      nextId: 1, cc: 6, morale: 65, history: [], news: [], formMod: {},
      facilities: {}, perks: {}
    };
    FAC_KEYS.forEach(function (k) { G.facilities[k] = 1; });
    G.clubs = CLUBS.map(function (c) { return JSON.parse(JSON.stringify(c)); });
    G.clubs.forEach(function (c) { c.stars = [genName(), genName(), genName()]; });
    var club = clubById(G, clubId);
    G.fans = club.fans;
    G.squad = genSquad(G, club);
    G.objective = objectiveFor(rankOfClub(G.clubs, clubId));
    startSeason(G);
    return G;
  }

  function startSeason(G) {
    var ids = G.clubs.map(function (c) { return c.id; });
    G.round = 0;
    G.fixtures = buildFixtures(ids);
    G.table = emptyTable(ids);
    G.formMod = {};
    G.squad.forEach(function (p) { p.seasonGoals = 0; p.seasonApps = 0; });
    refreshMarket(G);
    G.seasonOver = false;
  }

  // Contracts: no wages. Every player has a contract (years left). In a player's final year you can
  // renew for coaching credits; unrenewed players leave on a free at the end of the season.
  function renewCost(p, G) { return Math.max(1, Math.round(costFor(p.ovr, p.age) * 0.5 * (G && perk(G, "r_loyalty") ? 0.7 : 1) * (G ? 1 - 0.03 * mgr(G, "negotiation") : 1))); }
  function renewYears(p) { return p.age >= 31 ? 2 : 3; }
  function renew(G, id) {
    var p = G.squad.filter(function (x) { return x.id === id; })[0];
    if (!p) return "Player not found.";
    if (p.contract > 1) return "Only players in the final year of their contract can be renewed.";
    var c = renewCost(p, G); if (G.cc < c) return "Not enough coaching credits (" + c + " CC needed).";
    G.cc -= c; p.contract += renewYears(p); G.morale = clamp(G.morale + 1, 5, 100);
    return null;
  }
  function expiring(G) { return G.squad.filter(function (p) { return p.contract <= 1; }); }

  // All-time club records: every player who has played for you in this save,
  // kept after they are sold, released or retire.
  function syncAllTime(G) {
    G.allTime = G.allTime || {};
    G.squad.forEach(function (p) {
      if (!(p.apps > 0) && !(p.goals > 0)) return;
      var r = G.allTime[p.id] || (G.allTime[p.id] = { name: p.name, pos: p.pos });
      r.name = p.name; r.pos = p.pos; r.apps = p.apps || 0; r.goals = p.goals || 0; r.status = "Current";
    });
  }
  function markLeft(G, p, status) {
    syncAllTime(G);
    var r = G.allTime[p.id]; if (r) r.status = status;
  }
  function allTimeList(G, key) {
    syncAllTime(G);
    return Object.keys(G.allTime).map(function (k) { return G.allTime[k]; })
      .sort(function (a, b) { return (b[key] - a[key]) || (key === "goals" ? a.apps - b.apps : b.goals - a.goals); });
  }

  // Upgrade older saves step by step.
  function migrate(G) {
    var v = G.version || 1;
    if (v < 3) { // wage system removed, contracts added
      G.squad.concat(G.market || []).forEach(function (p) { delete p.wage; if (p.contract == null) p.contract = randi(1, 4); });
      delete G.wageBase;
    }
    if (v < 4) { G.allTime = G.allTime || {}; syncAllTime(G); } // all-time stats, backfilled from the current squad
    if (v < 5) { // specific positions, line-ups, club shop, new facilities
      POSITIONS.forEach(function (pos) {
        G.squad.filter(function (p) { return p.pos === pos && !p.role; }).sort(function (a, b) { return b.ovr - a.ovr; })
          .forEach(function (p, i) { p.role = ROLE_SEQ[pos][i] || randomRole(pos); });
      });
      (G.market || []).forEach(function (p) { if (!p.role) p.role = randomRole(p.pos); });
      G.lineup = G.lineup || defaultLineup();
      G.boost = G.boost || { attacks: 0, oppMinus: 0 };
      G.shopUsed = G.shopUsed || {};
      ["academy", "sportsci", "analysis"].forEach(function (k) { if (!G.facilities[k]) G.facilities[k] = 1; });
    }
    if (v < 6) { // more facilities + specialist upgrades
      FAC_KEYS.forEach(function (k) { if (!G.facilities[k]) G.facilities[k] = 1; });
      G.perks = G.perks || {};
    }
    if (v < 7) { G.manager = G.manager || {}; G.squad.forEach(function (p) { p.traits = p.traits || []; }); }
    if (v < 8) G.squad.forEach(function (p) { if (p.peak == null) p.peak = p.age >= 30 ? Math.max(p.ovr, p.pot) : p.ovr; }); // career-best rating for form-based retirement
    G.version = 8;
    return G;
  }

  function costFactor(G) { return Math.max(0.3, 1 - FAC.discount(fac(G, "recruitment")) - pe(G, "discount") - 0.03 * mgr(G, "negotiation")); }
  function signCost(G, p) { return Math.max(1, Math.round(costFor(p.ovr, p.age) * costFactor(G))); }
  function refreshMarket(G) {
    var sc = G.facilities.scouting, list = [];
    var n = FAC.listSize(sc) + (perk(G, "sc_global") ? 2 : 0);
    for (var i = 0; i < n; i++) {
      var pos = pick(["GK", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]);
      var top = Math.random() < FAC.starChance(sc);          // marquee "star" player
      var o = top ? rand(84, FAC.starTop(sc)) : rand(64, FAC.normalTop(sc));
      var p = genPlayer(G, pos, o, top ? randi(22, 31) : randi(18, 33));
      p.cost = signCost(G, p); p.contract = randi(2, 4);
      list.push(p);
    }
    if (perk(G, "sc_data") && !list.some(function (p) { return p.ovr >= 85; })) {
      var st = genPlayer(G, pick(["DEF", "MID", "FWD"]), rand(85, Math.max(86, FAC.starTop(sc))), randi(22, 30));
      st.cost = signCost(G, st); st.contract = randi(2, 4); list.push(st);
    }
    G.market = list.sort(function (a, b) { return b.ovr - a.ovr; });
  }

  function userFixture(G) {
    if (G.round >= ROUNDS) return null;
    var round = G.fixtures[G.round];
    for (var i = 0; i < round.length; i++) if (round[i].h === G.clubId || round[i].a === G.clubId) return round[i];
  }

  // Build the event script for the user's match. Your attacks are playable;
  // opponent attacks are resolved by the simulation.
  var DIFF = { easy: { opp: 0.82, def: 0.85 }, normal: { opp: 1.0, def: 1.0 }, hard: { opp: 1.15, def: 1.15 } };

  function prepareMatch(G) {
    var m = userFixture(G), home = m.h === G.clubId;
    var l = lambdas(G, m.h, m.a);
    var lu = home ? l.home : l.away, lo = (home ? l.away : l.home) * DIFF[G.difficulty].opp;
    if (home && perk(G, "s_standing")) { lu *= 1.06; lo *= 0.96; }
    var nU = clamp(Math.round(2.2 + lu * 1.9), 3, 8);
    var nO = clamp(Math.round(2 + lo * 1.8), 2, 8);
    var events = [], mins = {};
    function freeMin() { var t; do { t = randi(2, 89); } while (mins[t]); mins[t] = 1; return t; }
    var xiSlots = resolveLineup(G.squad, G.lineup).slots;
    var gkSlot = xiSlots.filter(function (sl) { return sl.role === "GK"; })[0];
    var convBonus = FAC.conversion(fac(G, "finishing")) + (perk(G, "fi_special") ? 0.05 : 0) + pe(G, "conv") + 0.01 * mgr(G, "setpieces") + 0.015 * xiTraitCount(xiSlots, "clinical");
    var concBonus = FAC.concede(fac(G, "gkcoach")) + (perk(G, "g_drills") ? 0.05 : 0) + pe(G, "concede") + (gkSlot && hasT(gkSlot.p, "shotstopper") ? 0.05 : 0);
    var pU = Math.min(0.85, lu / nU * (1 + convBonus));
    var pO = Math.min(0.85, lo / nO * Math.max(0.4, 1 - concBonus));
    // Extra chances (Analysis Room, set-piece coach) keep the same quality per attack; opposition analysis removes theirs.
    G.boost = G.boost || { attacks: 0, oppMinus: 0 };
    nU += FAC.extraAttacks(fac(G, "analysis")) + G.boost.attacks + (perk(G, "an_setpiece") ? 1 : 0) + pe(G, "attacks") +
      (mgr(G, "setpieces") >= 5 ? 1 : 0) + (mgr(G, "setpieces") >= 10 ? 1 : 0) + (xiTraitCount(xiSlots, "setpiece") ? 1 : 0);
    nO = Math.max(1, nO - G.boost.oppMinus - (perk(G, "an_oppo") ? 1 : 0) - (home && perk(G, "fz_ultras") ? 1 : 0) - pe(G, "oppMinus"));
    G.boost = { attacks: 0, oppMinus: 0 };
    for (var i = 0; i < nU; i++) events.push({ min: freeMin(), side: "U", p: pU });
    for (var j = 0; j < nO; j++) events.push({ min: freeMin(), side: "O", p: pO });
    events.sort(function (a, b) { return a.min - b.min; });
    var opp = clubById(G, home ? m.a : m.h);
    return {
      fixture: m, home: home, opp: opp, user: clubById(G, G.clubId), events: events, idx: 0,
      us: 0, them: 0, scorers: [], log: [], lu: lu, lo: lo,
      oppDef: strength(G, opp.id).def, oppAtt: strength(G, opp.id).att, diff: DIFF[G.difficulty]
    };
  }

  function resolveOppAttack(G, M, ev) {
    var gk = bestXI(G.squad, G.lineup).GK[0];
    var goal = Math.random() < ev.p;
    var outcomes = goal ? ["GOAL"] : ["saved by " + shortName(gk.name), "blocked", "wide", "over the bar", "hits the post", "cleared off the line", "offside"];
    var res = pick(outcomes);
    var name = aiScorer(G, M.opp.id);
    if (goal) { M.them++; M.scorers.push({ side: "O", min: ev.min, name: name }); }
    var txt = goal ? "GOAL! " + shortName(name) + " scores for " + M.opp.name : shortName(name) + " shoots… " + res;
    M.log.push({ min: ev.min, side: "O", text: txt, goal: goal });
    return { goal: goal, text: txt, name: name };
  }

  function recordUserGoal(G, M, ev, player, how) {
    M.us++;
    player.goals = (player.goals || 0) + 1; player.seasonGoals = (player.seasonGoals || 0) + 1; player.xp += 3;
    M.scorers.push({ side: "U", min: ev.min, name: player.name });
    M.log.push({ min: ev.min, side: "U", text: "GOAL! " + shortName(player.name) + (how ? " " + how : ""), goal: true });
  }

  function simUserAttack(G, M, ev) {
    if (Math.random() < ev.p) { recordUserGoal(G, M, ev, pickScorer(G), "(sim)"); return true; }
    M.log.push({ min: ev.min, side: "U", text: shortName(pickScorer(G).name) + " shoots… " + pick(["saved", "wide", "blocked", "over"]) });
    return false;
  }

  // Finish the user's match: write result, sim the rest of the round, apply consequences.
  function finishMatch(G, M) {
    var m = M.fixture;
    m.hg = M.home ? M.us : M.them; m.ag = M.home ? M.them : M.us;
    m.scorers = M.scorers.map(function (s) { return { side: (s.side === "U") === M.home ? "h" : "a", min: s.min, name: s.name }; });
    applyResult(G, m);
    G.fixtures[G.round].forEach(function (x) { if (!x.played) simMatch(G, x); });
    var res = M.us > M.them ? "W" : M.us < M.them ? "L" : "D";
    var report = afterMatch(G, res, M.home);
    syncAllTime(G);
    report.result = res; report.us = M.us; report.them = M.them; report.opp = M.opp; report.home = M.home;
    report.roundResults = G.fixtures[G.round];
    report.round = G.round + 1;
    G.round++;
    if (G.round % 1 === 0) driftForm(G);
    refreshMarket(G);
    if (G.round >= ROUNDS) G.seasonOver = true;
    G.lastReport = report;
    return report;
  }

  function driftForm(G) {
    G.clubs.forEach(function (c) { G.formMod[c.id] = clamp((G.formMod[c.id] || 0) * 0.85 + gauss() * 0.8, -3, 3); });
  }

  function afterMatch(G, res, home) {
    var rep = { ccEarned: 0, injuries: [], levelUps: [], notes: [] };
    var ccGain = res === "W" ? 3 : res === "D" ? 1 : 0;
    if (home && G.fans >= 70) ccGain += FAC.fanCC(fac(G, "fanzone"));
    if (home) ccGain += FAC.homeCC(G.facilities.stadium) + (perk(G, "s_boxes") ? 1 : 0);
    ccGain += FAC.matchCC(fac(G, "commercial")) + pe(G, "cc") + (home ? pe(G, "ccHome") : 0);
    if (res === "W") ccGain += (perk(G, "c_sponsor") ? 1 : 0) + pe(G, "ccWin") + Math.floor(mgr(G, "manman") / 3);
    G.cc = Math.max(0, G.cc + ccGain); rep.ccEarned = ccGain;
    var xiNow = resolveLineup(G.squad, G.lineup).slots, leaders = xiTraitCount(xiNow, "leader");
    var mLoss = Math.min(0, (perk(G, "ss_recovery") ? -3 : -7) + 0.4 * mgr(G, "motivation") + 2 * leaders);
    var mWin = 6 + mgr(G, "motivation") + 2 * leaders + pe(G, "morale");
    G.morale = clamp(G.morale + (res === "W" ? mWin : res === "D" ? 0 : mLoss), perk(G, "ss_recovery") ? 40 : 5, 100);
    var fGain = res === "W" ? 2 * FAC.fanGain(fac(G, "fanzone")) : res === "D" ? 0 : -3;
    G.fans = clamp(G.fans + fGain, Math.min(G.fans, FAC.fanFloor(fac(G, "fanzone")) + pe(G, "fans")), 100);

    var starters = resolveLineup(G.squad, G.lineup).slots.map(function (sl) { return sl.p; }).filter(function (p) { return !p.ghost; });
    // recovery
    G.squad.forEach(function (p) { if (p.injured > 0) { p.injured -= FAC.recovery(G.facilities.medical); if (p.injured <= 0) { p.injured = 0; rep.notes.push(shortName(p.name) + " is back from injury."); } } });
    // XP & development
    var need = FAC.xpNeed(G.facilities.training);
    starters.forEach(function (p) {
      p.apps = (p.apps || 0) + 1; p.seasonApps = (p.seasonApps || 0) + 1; p.xp += 1 + (res === "W" ? 1 : 0) + (perk(G, "t_video") ? 1 : 0) + FAC.xpBonus(G.facilities.training) + pe(G, "xp") +
        (hasT(p, "engine") ? 1 : 0) + (p.age <= 21 ? Math.floor(mgr(G, "youthdev") / 3) : 0);
      if (p.xp >= need) {
        p.xp -= need;
        if (p.ovr < p.pot) { p.ovr++; rep.levelUps.push(shortName(p.name) + " improved to " + p.ovr); }
      }
    });
    // injuries
    var injChance = 0.022 * FAC.injuryMult(G.facilities.medical) * (perk(G, "m_prevent") ? 0.7 : 1) * (perk(G, "ss_gps") ? 0.85 : 1) * Math.max(0, 1 - pe(G, "injCut"));
    starters.forEach(function (p) {
      if (!hasT(p, "ironman") && Math.random() < injChance) { p.injured = Math.max(1, randi(1, FAC.injuryMax(fac(G, "sportsci"))) - (perk(G, "m_cryo") ? 1 : 0)); rep.injuries.push(shortName(p.name) + " injured (" + p.injured + " games)"); }
    });
    return rep;
  }

  function applyPress(G, ans) {
    var m = FAC.pressMult(fac(G, "media"));
    var eff = { morale: Math.round((ans.morale || 0) * 2 * m), fans: Math.round((ans.fans || 0) * 2 * m), cc: (ans.cc || 0) + FAC.pressCC(fac(G, "media")) + (perk(G, "md_tv") ? 2 : 0) };
    G.morale = clamp(G.morale + eff.morale, 5, 100);
    G.fans = clamp(G.fans + eff.fans, 5, 100);
    G.cc = Math.max(0, G.cc + eff.cc);
    return eff;
  }
  function pressChance(G) { return perk(G, "md_tv") ? 1 : FAC.pressChance(fac(G, "media")); }

  // ---------- transfers & facilities ----------
  function canSign(G, p) {
    if (G.squad.length >= SQUAD_MAX) return "Squad is full (" + SQUAD_MAX + "). Sell someone first.";
    if (G.cc < p.cost) return "Not enough coaching credits.";
    return null;
  }
  function sign(G, id) {
    var p = G.market.filter(function (x) { return x.id === id; })[0];
    var err = p && canSign(G, p); if (!p || err) return err || "Player gone";
    G.cc -= p.cost; delete p.cost; p.xp = 0; p.goals = 0; p.apps = 0; p.seasonGoals = 0; p.seasonApps = 0;
    G.squad.push(p);
    G.market = G.market.filter(function (x) { return x.id !== id; });
    G.morale = clamp(G.morale + 3, 5, 100);
    return null;
  }
  function sellValue(p, G) { return Math.floor(costFor(p.ovr, p.age) / 3 * (1 + (G ? FAC.sellBonus(fac(G, "recruitment")) + pe(G, "sell") + 0.02 * mgr(G, "manman") : 0))); }
  function sell(G, id) {
    if (G.squad.length <= 14) return "You need at least 14 players.";
    var p = G.squad.filter(function (x) { return x.id === id; })[0];
    if (p.pos === "GK" && G.squad.filter(function (x) { return x.pos === "GK"; }).length <= 1) return "You need a goalkeeper.";
    G.cc += sellValue(p, G);
    markLeft(G, p, "Sold");
    G.squad = G.squad.filter(function (x) { return x.id !== id; });
    return null;
  }
  function upgradeCost(G, key) { var l = G.facilities[key]; return l < 10 ? l * 6 : l * 8; } // elite tiers cost more
  function upgrade(G, key) {
    if (G.facilities[key] >= FAC_MAX) return "Already at max level.";
    var c = upgradeCost(G, key); if (G.cc < c) return "Not enough coaching credits.";
    G.cc -= c; G.facilities[key]++; return null;
  }

  function genYouth(G, bonus) {
    var ac = G.facilities.academy || 1, sc = G.facilities.scouting;
    var y = genPlayer(G, pick(["DEF", "MID", "FWD", "MID", "FWD", "DEF"]), rand(55, FAC.youthTop(sc)) + FAC.youthBoost(ac) + (bonus || 0), randi(17, 18));
    y.pot = clamp(y.ovr + randi(10, FAC.youthPot(sc)) + FAC.youthPotBoost(ac) + (bonus || 0) + (perk(G, "a_elite") ? 4 : 0) + pe(G, "youthPot") + mgr(G, "youthdev"), y.ovr, 97);
    y.contract = 3;
    return y;
  }

  // ---------- spending: player development ----------
  function findP(G, id) { return G.squad.filter(function (x) { return x.id === id; })[0]; }
  function roundKey(G) { return G.season + ":" + G.round; }
  function trainCost(p) { return 2 + Math.max(0, Math.floor((p.ovr - 60) / 4)); }
  function mentorCost(p) { return 6 + Math.floor(Math.max(0, p.pot - 70) / 2); }
  function healCost(p) { return 2 * p.injured; }
  function retrainCost(p, role) { return ROLES[role].group === ROLES[p.role].group ? 5 : 10; }
  var PLAYER_ACTIONS = {
    train: function (G, p) {
      if (p.ovr >= p.pot) return "Already at full potential — try an elite mentor.";
      if (p.trainedAt === roundKey(G)) return "Already had private coaching this round.";
      var c = trainCost(p); if (G.cc < c) return "Not enough CC (" + c + ").";
      G.cc -= c; p.ovr++; p.trainedAt = roundKey(G); return null;
    },
    mentor: function (G, p) {
      if (p.pot >= 97) return "Potential is already maxed.";
      if (p.mentorSeason === G.season) return "Already had an elite mentor this season.";
      var c = mentorCost(p); if (G.cc < c) return "Not enough CC (" + c + ").";
      G.cc -= c; p.pot = Math.min(97, p.pot + 3); p.mentorSeason = G.season; return null;
    },
    heal: function (G, p) {
      if (!(p.injured > 0)) return "Not injured.";
      var c = healCost(p); if (G.cc < c) return "Not enough CC (" + c + ").";
      G.cc -= c; p.injured = 0; return null;
    }
  };
  function playerAction(G, id, key) { var p = findP(G, id); return p ? PLAYER_ACTIONS[key](G, p) : "Player not found."; }
  function retrain(G, id, role) {
    var p = findP(G, id); if (!p) return "Player not found.";
    if (!ROLES[role] || role === p.role) return "Pick a new position.";
    if ((role === "GK") !== (p.role === "GK")) return "Goalkeepers can't be retrained to outfield positions (or vice versa).";
    var c = retrainCost(p, role); if (G.cc < c) return "Not enough CC (" + c + ").";
    G.cc -= c; p.role = role; p.pos = ROLES[role].group; return null;
  }

  // ---------- spending: club shop ----------
  var SHOP = [
    { key: "bonding",  label: "Team bonding trip",      cost: 5,  once: true, desc: "+20 morale." },
    { key: "festival", label: "Fan festival",           cost: 4,  once: true, desc: "+15 fans." },
    { key: "camp",     label: "Squad training camp",    cost: 8,  once: true, desc: "+3 XP for every player in the squad." },
    { key: "setpiece", label: "Set-piece coach",        cost: 6,  desc: "+1 attacking chance in your next match (max 2 stacked)." },
    { key: "oppo",     label: "Opposition analysis",    cost: 6,  desc: "Next opponent gets 1 fewer chance (max 2 stacked)." },
    { key: "rescout",  label: "Re-scout transfer list", cost: 3,  desc: "Replace the transfer list with new players." },
    { key: "starhunt", label: "Star hunt",              cost: 10, desc: "New transfer list with a guaranteed 4-5★ star." },
    { key: "wonderkid", label: "Wonderkid search",      cost: 9,  desc: "Sign a 17-year-old prospect with high potential straight into the squad." }
  ];
  function shopItem(key) { return SHOP.filter(function (x) { return x.key === key; })[0]; }
  function shopBlocked(G, key) {
    var it = shopItem(key); G.shopUsed = G.shopUsed || {}; G.boost = G.boost || { attacks: 0, oppMinus: 0 };
    if (G.seasonOver) return "The season is over.";
    if (it.once && G.shopUsed[key] === roundKey(G)) return "Already done this round.";
    if (key === "setpiece" && G.boost.attacks >= 2) return "Already at the maximum for the next match.";
    if (key === "oppo" && G.boost.oppMinus >= 2) return "Already at the maximum for the next match.";
    if (key === "wonderkid" && G.squad.length >= SQUAD_MAX) return "Squad is full.";
    if (G.cc < it.cost) return "Not enough CC (" + it.cost + ").";
    return null;
  }
  function buy(G, key) {
    var err = shopBlocked(G, key); if (err) return { err: err };
    var it = shopItem(key), msg = it.label + " done.";
    G.cc -= it.cost; if (it.once) G.shopUsed[key] = roundKey(G);
    if (key === "bonding") G.morale = clamp(G.morale + 20, 5, 100);
    if (key === "festival") G.fans = clamp(G.fans + 15, 5, 100);
    if (key === "camp") {
      var need = FAC.xpNeed(G.facilities.training), ups = 0;
      G.squad.forEach(function (p) { p.xp += 3; while (p.xp >= need) { p.xp -= need; if (p.ovr < p.pot) { p.ovr++; ups++; } } });
      msg = "Training camp done: " + ups + " player" + (ups === 1 ? "" : "s") + " improved.";
    }
    if (key === "setpiece") G.boost.attacks++;
    if (key === "oppo") G.boost.oppMinus++;
    if (key === "rescout") refreshMarket(G);
    if (key === "starhunt") {
      refreshMarket(G);
      var pos = pick(["DEF", "MID", "FWD", "FWD"]), st = genPlayer(G, pos, rand(86, Math.max(88, FAC.starTop(G.facilities.scouting) + 1)), randi(21, 29));
      st.cost = signCost(G, st); st.contract = randi(3, 4);
      G.market.unshift(st); msg = "Star found: " + st.name + " (" + st.role + ", " + st.ovr + ")";
    }
    if (key === "wonderkid") {
      var y = genYouth(G, 4); y.pot = clamp(Math.max(y.pot, y.ovr + 22), y.ovr, 97);
      G.squad.push(y); msg = "Signed " + y.name + " (" + y.role + ", " + y.ovr + ", potential " + y.pot + ")";
    }
    return { msg: msg };
  }

  // ---------- line-up editing ----------
  function setFormation(G, f) {
    if (!FORMATIONS[f]) return;
    var auto = !G.lineup || G.lineup.auto;
    G.lineup = { formation: f, picks: [], auto: true };
    if (!auto) G.lineup = { formation: f, picks: resolveLineup(G.squad, G.lineup).slots.map(function (sl) { return sl.p.id; }), auto: false };
  }
  function setPick(G, slot, id) {
    var cur = resolveLineup(G.squad, G.lineup).slots.map(function (sl) { return sl.p.id; });
    var j = cur.indexOf(id);
    if (j >= 0) cur[j] = cur[slot];
    cur[slot] = id;
    G.lineup = { formation: G.lineup.formation, picks: cur, auto: false };
  }
  function setAuto(G) { G.lineup = { formation: G.lineup.formation, picks: [], auto: true }; }

  // ---------- retirement ----------
  // Nobody retires before 35. From 35 it depends on form: how far a player has fallen from his peak,
  // how much he played last season and whether he is still elite. Top players can go on into their late 30s.
  function retireChance(p) {
    if (p.age < 35) return 0;
    var peak = Math.max(p.peak || p.ovr, p.ovr), apps = (p.seasonApps || 0) / ROUNDS;
    var c = 0.06 + (p.age - 35) * 0.07          // age pressure
      + Math.max(0, peak - p.ovr) * 0.025       // decline from his best
      + Math.max(0, 0.5 - apps) * 0.5           // barely playing
      - Math.max(0, p.ovr - 78) * 0.025;        // still good enough to play at the top
    if (p.age >= 40) c += (p.age - 39) * 0.2;   // the body gives out eventually
    return clamp(c, 0.02, 0.97);
  }

  // ---------- season end ----------
  function endSeason(G) {
    var table = sortedTable(G), pos = position(G, G.clubId);
    var top = G.squad.slice().sort(function (a, b) { return (b.seasonGoals || 0) - (a.seasonGoals || 0); })[0];
    var rec = { season: G.season, pos: pos, pts: G.table[G.clubId].pts, champion: table[0].id, relegated: table.slice(17).map(function (t) { return t.id; }), topScorer: top ? top.name + " (" + (top.seasonGoals || 0) + ")" : "-" };
    G.history.push(rec);
    var sacked = G.objective.pos === 17 ? pos >= 18 : pos > G.objective.pos + 5;
    var bonus = pos === 1 ? 20 : pos <= 4 ? 10 : pos <= G.objective.pos ? 6 : 2;
    G.cc += bonus;
    // Contracts: unrenewed players in their final year leave; everyone else's deal runs down a year.
    var departed = [];
    G.squad = G.squad.filter(function (p) {
      if (p.contract <= 1) { markLeft(G, p, "Left (free)"); departed.push(shortName(p.name) + " (" + (p.role || p.pos) + ", " + p.ovr + ")"); return false; }
      p.contract--; return true;
    });
    // Ageing, development and retirements
    var changes = [], retired = [];
    G.squad.forEach(function (p) {
      p.peak = Math.max(p.peak || p.ovr, p.ovr);
      p.age++;
      var d;
      if (p.age <= 21) d = randi(1, 5); else if (p.age <= 25) d = randi(0, 3); else if (p.age <= 29) d = randi(-1, 1);
      else if (p.age <= 32) d = randi(-3, 0); else d = randi(-5, -1);
      if (d > 0) d += Math.floor(Math.random() * FAC.summerBoost(G.facilities.training));
      if (p.age <= 23 && perk(G, "t_altitude")) d += 1;
      if (d >= 0 && p.ovr < p.pot) d += pe(G, "growth");
      if (d < 0) d = Math.min(0, d + FAC.declineCut(fac(G, "sportsci")) + (p.age >= 30 && perk(G, "ss_gps") ? 1 : 0) + pe(G, "decline"));
      var before = p.ovr;
      p.ovr = d > 0 ? Math.min(p.pot, p.ovr + d) : clamp(p.ovr + d, 40, 97);
      if (p.ovr !== before) changes.push(shortName(p.name) + " " + before + " > " + p.ovr);
      p.peak = Math.max(p.peak, p.ovr);
      p.injured = 0; p.xp = 0;
    });
    G.squad = G.squad.filter(function (p) {
      if (Math.random() < retireChance(p)) { markLeft(G, p, "Retired"); retired.push(shortName(p.name) + " (age " + p.age + ", " + p.ovr + " OVR)"); return false; }
      return true;
    });
    // Youth intake
    var youth = [];
    var ac = G.facilities.academy || 1;
    for (var i = 0; i < FAC.youthCount(ac) + (perk(G, "a_cat1") ? 1 : 0) + pe(G, "youth") && G.squad.length < SQUAD_MAX; i++) {
      var y = genYouth(G);
      G.squad.push(y); youth.push(y.name + " (" + y.role + ", " + y.ovr + ", pot " + y.pot + ")");
    }
    // Make sure there are enough keepers / players
    while (G.squad.filter(function (p) { return p.pos === "GK"; }).length < 2) G.squad.push(genPlayer(G, "GK", rand(60, 70), randi(20, 30)));
    while (G.squad.length < 14) G.squad.push(genPlayer(G, pick(["DEF", "MID", "FWD"]), rand(60, 70)));
    // AI clubs drift: final position nudges ratings slightly, plus random change
    table.forEach(function (t, i) {
      if (t.id === G.clubId) return;
      var c = clubById(G, t.id), d = (10.5 - (i + 1)) * 0.12 + gauss() * 1.2;
      c.att = clamp(Math.round(c.att + d), 62, 93); c.def = clamp(Math.round(c.def + d), 62, 93);
      c.stars = [Math.random() < 0.8 ? c.stars[0] : genName(), Math.random() < 0.7 ? c.stars[1] : genName(), genName()];
    });
    G.morale = clamp(G.morale * 0.5 + 35, 30, 80);
    G.season++;
    var newRank = rankOfClub(G.clubs.map(function (c) { if (c.id !== G.clubId) return c; var s = squadStrength(G.squad, 60, G.lineup); return { id: c.id, att: s.att, def: s.def }; }), G.clubId);
    var lastObjective = G.objective;
    G.objective = objectiveFor(newRank);
    startSeason(G);
    return { rec: rec, sacked: sacked, bonus: bonus, departed: departed, changes: changes, retired: retired, youth: youth, lastObjective: lastObjective };
  }

  return {
    retireChance: retireChance, MANAGER_SKILLS: MANAGER_SKILLS, MGR_MAX: MGR_MAX, mgr: mgr, mgrCost: mgrCost, mgrUpgrade: mgrUpgrade, managerRating: managerRating,
    TRAITS: TRAITS, MAX_TRAITS: MAX_TRAITS, hasT: hasT, traitCost: traitCost, traitBlocked: traitBlocked, learnTrait: learnTrait, slotEff: slotEff, pe: pe,
    FAC_GROUPS: FAC_GROUPS, PERKS: PERKS, perk: perk, perkBlocked: perkBlocked, buyPerk: buyPerk, pressChance: pressChance, signCost: signCost,
    ROUNDS: ROUNDS, SQUAD_MAX: SQUAD_MAX, POSITIONS: POSITIONS, ROLES: ROLES, ROLE_ORDER: ROLE_ORDER, FORMATIONS: FORMATIONS, familiarity: familiarity,
    resolveLineup: resolveLineup, setFormation: setFormation, setPick: setPick, setAuto: setAuto,
    SHOP: SHOP, shopBlocked: shopBlocked, buy: buy, playerAction: playerAction, retrain: retrain,
    trainCost: trainCost, mentorCost: mentorCost, healCost: healCost, retrainCost: retrainCost, FACILITIES: FACILITIES, FAC_MAX: FAC_MAX, FAC: FAC, facEffect: facEffect,
    rand: rand, randi: randi, pick: pick, clamp: clamp, shortName: shortName, stars: stars,
    newGame: newGame, clubById: clubById, strength: strength, squadStrength: squadStrength, bestXI: bestXI,
    sortedTable: sortedTable, position: position, userFixture: userFixture, lambdas: lambdas,
    prepareMatch: prepareMatch, resolveOppAttack: resolveOppAttack, simUserAttack: simUserAttack,
    recordUserGoal: recordUserGoal, finishMatch: finishMatch, applyPress: applyPress,
    renew: renew, allTimeList: allTimeList, renewCost: renewCost, renewYears: renewYears, expiring: expiring, migrate: migrate, canSign: canSign, sign: sign, sell: sell, sellValue: sellValue,
    upgrade: upgrade, upgradeCost: upgradeCost, endSeason: endSeason, simMatch: simMatch,
    expectedGoals: expectedGoals, costFor: costFor
  };
})();
if (typeof module !== "undefined") module.exports = L;
