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
  var SQUAD_MAX = 20;
  var POSITIONS = ["GK", "DEF", "MID", "FWD"];
  var XI_SHAPE = { GK: 1, DEF: 4, MID: 3, FWD: 3 }; // 4-3-3
  var SQUAD_SHAPE = { GK: 2, DEF: 6, MID: 6, FWD: 4 };
  var FACILITIES = {
    training: { label: "Training Ground", desc: "Players gain XP faster and develop more each summer." },
    medical:  { label: "Medical Centre",  desc: "Fewer injuries and quicker recoveries." },
    stadium:  { label: "Stadium",         desc: "Extra coaching credits from every home match (+1 CC per 2 levels)." },
    scouting: { label: "Scouting Network", desc: "Better players appear on the transfer list and in youth intakes." }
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
    youthPot:    function (l) { return 18 + 2 * l; }
  };
  function facEffect(key, l) {
    if (key === "training") return "Level-up every " + FAC.xpNeed(l) + " XP · up to +" + Math.floor(FAC.summerBoost(l)) + " extra growth each summer";
    if (key === "medical") return "Injury risk " + Math.round(FAC.injuryMult(l) * 100) + "% · heal " + FAC.recovery(l) + " game" + (FAC.recovery(l) > 1 ? "s" : "") + " per round";
    if (key === "stadium") return "+" + FAC.homeCC(l) + " CC per home match";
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
      id: G ? G.nextId++ : 0, name: genName(), pos: pos, ovr: ovr, pot: clamp(ovr + growth, ovr, 97),
      age: age, contract: randi(1, 4), xp: 0, goals: 0, apps: 0, injured: 0, seasonGoals: 0
    };
  }

  function genSquad(G, club) {
    var squad = [];
    var mid = (club.att + club.def) / 2;
    var centre = { GK: club.def, DEF: club.def, MID: mid, FWD: club.att };
    POSITIONS.forEach(function (pos) {
      for (var i = 0; i < SQUAD_SHAPE[pos]; i++) {
        var starter = i < XI_SHAPE[pos];
        var o = centre[pos] + (starter ? gauss() * 3.5 : -6 + gauss() * 4);
        squad.push(genPlayer(G, pos, o));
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

  // ---------- squad / team strength ----------
  function bestXI(squad) {
    var avail = squad.filter(function (p) { return p.injured <= 0; }).slice().sort(function (a, b) { return b.ovr - a.ovr; });
    var xi = { GK: [], DEF: [], MID: [], FWD: [] }, used = {};
    POSITIONS.forEach(function (pos) {
      avail.forEach(function (p) { if (p.pos === pos && xi[pos].length < XI_SHAPE[pos]) { xi[pos].push(p); used[p.id] = 1; } });
    });
    // Fill gaps with out-of-position players (they play 8 points worse).
    POSITIONS.forEach(function (pos) {
      while (xi[pos].length < XI_SHAPE[pos]) {
        var cand = avail.filter(function (p) { return !used[p.id] && p.pos !== "GK"; })[0] || avail.filter(function (p) { return !used[p.id]; })[0];
        if (!cand) { xi[pos].push({ id: -1, name: "Youth Player", pos: pos, ovr: 45, eff: 45, ghost: true }); continue; }
        used[cand.id] = 1;
        xi[pos].push(cand);
        cand.oop = pos;
      }
    });
    POSITIONS.forEach(function (pos) { xi[pos].forEach(function (p) { p.eff = p.oop === pos ? p.ovr - 8 : p.ovr; }); });
    avail.forEach(function (p) { if (!used[p.id]) delete p.oop; });
    return xi;
  }
  function avg(list) { return list.reduce(function (s, p) { return s + p.eff; }, 0) / list.length; }

  function squadStrength(squad, morale) {
    var xi = bestXI(squad);
    var gk = avg(xi.GK), de = avg(xi.DEF), mi = avg(xi.MID), fw = avg(xi.FWD);
    var mod = ((morale == null ? 60 : morale) - 60) / 12; // about ±4
    return {
      att: 0.55 * fw + 0.35 * mi + 0.10 * de + mod,
      def: 0.45 * de + 0.25 * gk + 0.30 * mi + mod,
      xi: xi
    };
  }

  function clubById(G, id) { for (var i = 0; i < G.clubs.length; i++) if (G.clubs[i].id === id) return G.clubs[i]; }

  function strength(G, id) {
    if (id === G.clubId) { var s = squadStrength(G.squad, G.morale); return { att: s.att, def: s.def }; }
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

  function pickScorer(G) {
    var xi = bestXI(G.squad), pool = [];
    var w = { FWD: 6, MID: 2.5, DEF: 0.8, GK: 0 };
    POSITIONS.forEach(function (pos) { xi[pos].forEach(function (p) { if (!p.ghost) pool.push({ p: p, w: w[pos] * Math.max(1, p.ovr - 50) }); }); });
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
      version: 4, allTime: {}, season: 2026, round: 0, clubId: clubId, difficulty: difficulty || "normal",
      nextId: 1, cc: 6, morale: 65, history: [], news: [], formMod: {},
      facilities: { training: 1, medical: 1, stadium: 1, scouting: 1 }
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
    G.version = 4;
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
    for (var i = 0; i < nU; i++) events.push({ min: freeMin(), side: "U", p: Math.min(0.85, lu / nU) });
    for (var j = 0; j < nO; j++) events.push({ min: freeMin(), side: "O", p: Math.min(0.85, lo / nO) });
    events.sort(function (a, b) { return a.min - b.min; });
    var opp = clubById(G, home ? m.a : m.h);
    return {
      fixture: m, home: home, opp: opp, user: clubById(G, G.clubId), events: events, idx: 0,
      us: 0, them: 0, scorers: [], log: [], lu: lu, lo: lo,
      oppDef: strength(G, opp.id).def, oppAtt: strength(G, opp.id).att, diff: DIFF[G.difficulty]
    };
  }

  function resolveOppAttack(G, M, ev) {
    var gk = bestXI(G.squad).GK[0];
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

    var xi = bestXI(G.squad), starters = [];
    POSITIONS.forEach(function (pos) { xi[pos].forEach(function (p) { if (!p.ghost) starters.push(p); }); });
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
      if (Math.random() < injChance) { p.injured = randi(1, 6); rep.injuries.push(shortName(p.name) + " injured (" + p.injured + " games)"); }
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
      if (p.contract <= 1) { markLeft(G, p, "Left (free)"); departed.push(shortName(p.name) + " (" + p.pos + ", " + p.ovr + ")"); return false; }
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
    for (var i = 0; i < 2 && G.squad.length < SQUAD_MAX; i++) {
      var y = genPlayer(G, pick(["DEF", "MID", "FWD", "MID", "FWD"]), rand(55, FAC.youthTop(G.facilities.scouting)), randi(17, 18));
      y.pot = clamp(y.ovr + randi(10, FAC.youthPot(G.facilities.scouting)), y.ovr, 96);
      y.contract = 3; G.squad.push(y); youth.push(y.name + " (" + y.pos + ", " + y.ovr + ", pot " + y.pot + ")");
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
    var newRank = rankOfClub(G.clubs.map(function (c) { if (c.id !== G.clubId) return c; var s = squadStrength(G.squad, 60); return { id: c.id, att: s.att, def: s.def }; }), G.clubId);
    var lastObjective = G.objective;
    G.objective = objectiveFor(newRank);
    startSeason(G);
    return { rec: rec, sacked: sacked, bonus: bonus, departed: departed, changes: changes, retired: retired, youth: youth, lastObjective: lastObjective };
  }

  return {
    ROUNDS: ROUNDS, SQUAD_MAX: SQUAD_MAX, POSITIONS: POSITIONS, FACILITIES: FACILITIES, FAC_MAX: FAC_MAX, FAC: FAC, facEffect: facEffect,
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
