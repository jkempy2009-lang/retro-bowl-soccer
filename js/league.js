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
    analysis: { label: "Analysis Room",   desc: "More attacking chances per match and more time on each attack." }
  };
  var FAC_MAX = 10;
  // Facility effects by level (1..FAC_MAX). Every level helps; none of these break at the cap.
  var FAC = {
    xpNeed:      function (l) { return Math.max(3, 13 - l); },              // XP per level-up
    summerBoost: function (l) { return l * 0.6; },                          // extra development for growing players
    injuryMult:  function (l) { return Math.max(0.1, 1.1 - 0.1 * l); },      // x base injury chance
    recovery:    function (l) { return 1 + Math.floor(l / 3); },             // games healed per round
    homeCC:      function (l) { return Math.floor(l / 2); },                 // CC per home match
    listSize:    function (l) { return Math.min(14, 5 + l); },
    starChance:  function (l) { return Math.min(0.7, 0.12 + 0.06 * l); },
    starTop:     function (l) { return Math.min(97, 89 + 0.8 * l); },
    normalTop:   function (l) { return Math.min(92, 78 + 1.5 * l); },
    youthTop:    function (l) { return Math.min(80, 64 + 1.6 * l); },
    youthPot:    function (l) { return 18 + 2 * l; },
    youthCount:  function (l) { return 1 + Math.ceil(l / 3); },              // academy
    youthBoost:  function (l) { return l * 0.6; },                           // academy: + OVR for intake
    youthPotBoost: function (l) { return Math.round(l * 1.5); },            // academy: + potential
    declineCut:  function (l) { return Math.floor(l / 3); },                 // sports science
    injuryMax:   function (l) { return Math.max(1, 6 - Math.floor(l / 2)); },// sports science: longest injury
    extraAttacks: function (l) { return Math.floor(l / 4); },               // analysis
    clockBonus:  function (l) { return 0.5 * (l - 1); }                      // analysis: seconds per attack
  };
  function facEffect(key, l) {
    if (key === "training") return "Level-up every " + FAC.xpNeed(l) + " XP · up to +" + Math.floor(FAC.summerBoost(l)) + " extra growth each summer";
    if (key === "medical") return "Injury risk " + Math.round(FAC.injuryMult(l) * 100) + "% · heal " + FAC.recovery(l) + " game" + (FAC.recovery(l) > 1 ? "s" : "") + " per round";
    if (key === "stadium") return "+" + FAC.homeCC(l) + " CC per home match";
    if (key === "academy") return FAC.youthCount(l) + " youth players per summer · +" + Math.round(FAC.youthBoost(l)) + " OVR, +" + FAC.youthPotBoost(l) + " potential";
    if (key === "sportsci") return "Age decline reduced by " + FAC.declineCut(l) + " · injuries last at most " + FAC.injuryMax(l) + " games";
    if (key === "analysis") return "+" + FAC.extraAttacks(l) + " attack" + (FAC.extraAttacks(l) === 1 ? "" : "s") + " per match · +" + FAC.clockBonus(l) + "s per attack";
    return FAC.listSize(l) + " players listed · " + Math.round(FAC.starChance(l) * 100) + "% star chance (up to " + Math.round(FAC.starTop(l)) + " OVR) · youth up to " + Math.round(FAC.youthTop(l)) + " OVR";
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
    slots.forEach(function (sl, i) { if (!sl.p) avail.forEach(function (p) { if (!used[p.id]) pairs.push({ i: i, p: p, e: p.ovr + familiarity(p.role || randomRole(p.pos), sl.role) }); }); });
    pairs.sort(function (a, b) { return b.e - a.e; });
    pairs.forEach(function (x) { if (!slots[x.i].p && !used[x.p.id]) { slots[x.i].p = x.p; used[x.p.id] = 1; } });
    slots.forEach(function (sl) {
      if (!sl.p) sl.p = { id: -1, name: "Youth Player", pos: sl.group, role: sl.role, ovr: 45, ghost: true };
      sl.eff = sl.p.ovr + familiarity(sl.p.role || sl.role, sl.role);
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
    return { att: an / ad + f.att + mod, def: dn / dd + f.def + mod, xi: xi, slots: res.slots, formation: res.formation };
  }

  function clubById(G, id) { for (var i = 0; i < G.clubs.length; i++) if (G.clubs[i].id === id) return G.clubs[i]; }

  function strength(G, id) {
    if (id === G.clubId) { var s = squadStrength(G.squad, G.morale, G.lineup); return { att: s.att, def: s.def }; }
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
    res.slots.forEach(function (sl) { if (!sl.p.ghost && SCORE_W[sl.role]) pool.push({ p: sl.p, w: SCORE_W[sl.role] * Math.max(1, sl.eff - 50) }); });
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
      version: 5, allTime: {}, lineup: defaultLineup(), boost: { attacks: 0, oppMinus: 0 }, shopUsed: {}, season: 2026, round: 0, clubId: clubId, difficulty: difficulty || "normal",
      nextId: 1, cc: 6, morale: 65, history: [], news: [], formMod: {},
      facilities: { training: 1, medical: 1, stadium: 1, scouting: 1, academy: 1, sportsci: 1, analysis: 1 }
    };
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
  function renewCost(p) { return Math.max(1, Math.round(costFor(p.ovr, p.age) * 0.5)); }
  function renewYears(p) { return p.age >= 31 ? 2 : 3; }
  function renew(G, id) {
    var p = G.squad.filter(function (x) { return x.id === id; })[0];
    if (!p) return "Player not found.";
    if (p.contract > 1) return "Only players in the final year of their contract can be renewed.";
    var c = renewCost(p); if (G.cc < c) return "Not enough coaching credits (" + c + " CC needed).";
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
    G.version = 5;
    return G;
  }

  function refreshMarket(G) {
    var sc = G.facilities.scouting, list = [];
    var n = FAC.listSize(sc);
    for (var i = 0; i < n; i++) {
      var pos = pick(["GK", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD"]);
      var top = Math.random() < FAC.starChance(sc);          // marquee "star" player
      var o = top ? rand(84, FAC.starTop(sc)) : rand(64, FAC.normalTop(sc));
      var p = genPlayer(G, pos, o, top ? randi(22, 31) : randi(18, 33));
      p.cost = costFor(p.ovr, p.age); p.contract = randi(2, 4);
      list.push(p);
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
    var nU = clamp(Math.round(2.2 + lu * 1.9), 3, 8);
    var nO = clamp(Math.round(2 + lo * 1.8), 2, 8);
    var events = [], mins = {};
    function freeMin() { var t; do { t = randi(2, 89); } while (mins[t]); mins[t] = 1; return t; }
    var pU = Math.min(0.85, lu / nU), pO = Math.min(0.85, lo / nO);
    // Extra chances (Analysis Room, set-piece coach) keep the same quality per attack; opposition analysis removes theirs.
    G.boost = G.boost || { attacks: 0, oppMinus: 0 };
    nU += FAC.extraAttacks(G.facilities.analysis || 1) + G.boost.attacks;
    nO = Math.max(1, nO - G.boost.oppMinus);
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
    if (home && G.fans >= 70) ccGain += 1;
    if (home) ccGain += FAC.homeCC(G.facilities.stadium);
    G.cc = Math.max(0, G.cc + ccGain); rep.ccEarned = ccGain;
    G.morale = clamp(G.morale + (res === "W" ? 6 : res === "D" ? 0 : -7), 5, 100);
    G.fans = clamp(G.fans + (res === "W" ? 2 : res === "D" ? 0 : -3), 5, 100);

    var starters = resolveLineup(G.squad, G.lineup).slots.map(function (sl) { return sl.p; }).filter(function (p) { return !p.ghost; });
    // recovery
    G.squad.forEach(function (p) { if (p.injured > 0) { p.injured -= FAC.recovery(G.facilities.medical); if (p.injured <= 0) { p.injured = 0; rep.notes.push(shortName(p.name) + " is back from injury."); } } });
    // XP & development
    var need = FAC.xpNeed(G.facilities.training);
    starters.forEach(function (p) {
      p.apps = (p.apps || 0) + 1; p.seasonApps = (p.seasonApps || 0) + 1; p.xp += 1 + (res === "W" ? 1 : 0);
      if (p.xp >= need) {
        p.xp -= need;
        if (p.ovr < p.pot) { p.ovr++; rep.levelUps.push(shortName(p.name) + " improved to " + p.ovr); }
      }
    });
    // injuries
    var injChance = 0.022 * FAC.injuryMult(G.facilities.medical);
    starters.forEach(function (p) {
      if (Math.random() < injChance) { p.injured = randi(1, FAC.injuryMax(G.facilities.sportsci || 1)); rep.injuries.push(shortName(p.name) + " injured (" + p.injured + " games)"); }
    });
    return rep;
  }

  function applyPress(G, ans) {
    G.morale = clamp(G.morale + (ans.morale || 0) * 2, 5, 100);
    G.fans = clamp(G.fans + (ans.fans || 0) * 2, 5, 100);
    G.cc = Math.max(0, G.cc + (ans.cc || 0));
  }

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
  function sellValue(p) { return Math.floor(costFor(p.ovr, p.age) / 3); }
  function sell(G, id) {
    if (G.squad.length <= 14) return "You need at least 14 players.";
    var p = G.squad.filter(function (x) { return x.id === id; })[0];
    if (p.pos === "GK" && G.squad.filter(function (x) { return x.pos === "GK"; }).length <= 1) return "You need a goalkeeper.";
    G.cc += sellValue(p);
    markLeft(G, p, "Sold");
    G.squad = G.squad.filter(function (x) { return x.id !== id; });
    return null;
  }
  function upgradeCost(G, key) { return G.facilities[key] * 6; }
  function upgrade(G, key) {
    if (G.facilities[key] >= FAC_MAX) return "Already at max level.";
    var c = upgradeCost(G, key); if (G.cc < c) return "Not enough coaching credits.";
    G.cc -= c; G.facilities[key]++; return null;
  }

  function genYouth(G, bonus) {
    var ac = G.facilities.academy || 1, sc = G.facilities.scouting;
    var y = genPlayer(G, pick(["DEF", "MID", "FWD", "MID", "FWD", "DEF"]), rand(55, FAC.youthTop(sc)) + FAC.youthBoost(ac) + (bonus || 0), randi(17, 18));
    y.pot = clamp(y.ovr + randi(10, FAC.youthPot(sc)) + FAC.youthPotBoost(ac) + (bonus || 0), y.ovr, 96);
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
      st.cost = costFor(st.ovr, st.age); st.contract = randi(3, 4);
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
      p.age++;
      var d;
      if (p.age <= 21) d = randi(1, 5); else if (p.age <= 25) d = randi(0, 3); else if (p.age <= 29) d = randi(-1, 1);
      else if (p.age <= 32) d = randi(-3, 0); else d = randi(-5, -1);
      if (d > 0) d += Math.floor(Math.random() * FAC.summerBoost(G.facilities.training));
      if (d < 0) d = Math.min(0, d + FAC.declineCut(G.facilities.sportsci || 1));
      var before = p.ovr;
      p.ovr = d > 0 ? Math.min(p.pot, p.ovr + d) : clamp(p.ovr + d, 40, 97);
      if (p.ovr !== before) changes.push(shortName(p.name) + " " + before + " > " + p.ovr);
      p.injured = 0; p.xp = 0;
    });
    G.squad = G.squad.filter(function (p) {
      if (p.age >= 34 && Math.random() < 0.35 + (p.age - 34) * 0.2) { markLeft(G, p, "Retired"); retired.push(shortName(p.name)); return false; }
      return true;
    });
    // Youth intake
    var youth = [];
    var ac = G.facilities.academy || 1;
    for (var i = 0; i < FAC.youthCount(ac) && G.squad.length < SQUAD_MAX; i++) {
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
