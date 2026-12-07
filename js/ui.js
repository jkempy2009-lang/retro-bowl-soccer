// Retro Prem — menus, hub screens, saves.
(function () {
  "use strict";
  var SAVE_KEY = "retroprem_save_v1";
  var G = null, tab = "home", diff = "normal", facGroup = 0;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  // ---------- save / load ----------
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G)); } catch (e) {} }
  function load() { try { var s = localStorage.getItem(SAVE_KEY); return s ? L.migrate(JSON.parse(s)) : null; } catch (e) { return null; } }

  function show(id) {
    Array.prototype.forEach.call(document.querySelectorAll(".screen"), function (s) { s.classList.toggle("active", s.id === id); });
    window.scrollTo(0, 0);
  }
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.add("hidden"); }, 2200); }
  function modal(html) { $("modalBox").innerHTML = html; $("modal").classList.remove("hidden"); $("modalBox").scrollTop = 0; }
  function closeModal() { $("modal").classList.add("hidden"); }

  // ---------- helpers ----------
  function crest(c, cls) {
    var k = c.kit, bg = c.stripes ? "repeating-linear-gradient(90deg," + k[0] + " 0 5px," + c.stripes + " 5px 10px)" : "linear-gradient(180deg," + k[0] + " 0 65%," + k[1] + " 65%)";
    return '<span class="crest ' + (cls || "") + '" style="background:' + bg + '"></span>';
  }
  function starHtml(v) {
    var s = "", full = Math.floor(v), half = v - full >= 0.5;
    for (var i = 0; i < 5; i++) s += i < full ? "★" : (i === full && half ? "<span style='opacity:.55'>★</span>" : "<span class='off'>★</span>");
    return '<span class="stars">' + s + "</span>";
  }
  function clubStars(c) { return L.stars((c.att + c.def) / 2); }
  function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function formHtml(f) { return '<span class="form">' + f.map(function (r) { return '<span class="' + r + '">' + r + "</span>"; }).join("") + "</span>"; }
  function club(id) { return L.clubById(G, id); }
  function roleOf(p) { return p.role || p.pos; }
  function traitIcons(p) { return (p.traits || []).map(function (k) { var t = L.TRAITS[k]; return '<span class="trait" title="' + esc(t.label + ": " + t.desc) + '">' + t.icon + "</span>"; }).join(""); }
  function badge(p) { var r = roleOf(p), g = (L.ROLES[r] || { group: p.pos }).group; return '<span class="pos ' + g + '" title="' + esc((L.ROLES[r] || {}).name || r) + '">' + r + "</span>"; }
  function contractCell(p) {
    var yrs = p.contract + (p.contract === 1 ? " yr" : " yrs");
    if (p.contract > 1) return '<td class="num">' + yrs + "</td>";
    return '<td class="num"><span class="bad">EXPIRING</span><br><button class="small gold" data-renew="' + p.id + '">RENEW ' + L.renewCost(p, G) + " CC</button></td>";
  }
  function bar(v, col) { return '<div class="bar"><i style="width:' + v + "%;background:" + col + '"></i></div>'; }

  // ---------- title / pick ----------
  function initTitle() {
    var s = load();
    $("btnContinue").classList.toggle("hidden", !s);
    $("btnContinue").onclick = function () { G = load(); if (G) { show("hub"); renderHub(); } };
    $("btnNew").onclick = function () {
      if (load() && !confirm("Start a new game? Your current save will be overwritten.")) return;
      renderPick(); show("pick");
    };
    $("btnPickBack").onclick = function () { show("title"); };
    Array.prototype.forEach.call(document.querySelectorAll("[data-diff]"), function (b) {
      b.onclick = function () { diff = b.dataset.diff; document.querySelectorAll("[data-diff]").forEach(function (x) { x.classList.toggle("on", x === b); }); };
    });
  }
  function renderPick() {
    var list = CLUBS.slice().sort(function (a, b) { return (b.att + b.def) - (a.att + a.def); });
    $("clubGrid").innerHTML = list.map(function (c) {
      return '<button class="club" data-id="' + c.id + '">' + crest(c) + '<span class="nm">' + esc(c.name) + "<br>" + starHtml(clubStars(c)) +
        '<br><span class="muted">ATT ' + c.att + " · DEF " + c.def + "</span></span></button>";
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll(".club"), function (b) {
      b.onclick = function () {
        G = L.newGame(b.dataset.id, diff); save();
        show("hub"); tab = "home"; renderHub();
        var c = club(G.clubId);
        modal("<h2>WELCOME, BOSS</h2><p>You are the new manager of <b class='gold'>" + esc(c.name) + "</b>.</p><p>The board's objective: <b>" + G.objective.text + "</b>.</p>" +
          "<p class='muted'>Win matches to earn <b class='gold'>Coaching Credits (CC)</b>. Spend them to sign star players and upgrade facilities. Keep morale and the fans happy. 38 rounds, no play-offs — most points wins the league.</p>" +
          "<button class='big' id='mOk'>LET'S GO</button>");
        $("mOk").onclick = closeModal;
      };
    });
  }

  // ---------- hub ----------
  function renderHub() {
    var c = club(G.clubId), pos = L.position(G, G.clubId), st = L.strength(G, G.clubId);
    var played = G.table[G.clubId].p;
    $("hubHead").innerHTML = crest(c) +
      '<div class="ttl">' + esc(c.name).toUpperCase() + '<br><span class="muted">' + G.season + "-" + String(G.season + 1).slice(2) + " · Round " + Math.min(G.round + 1, 38) + "/38 · build v11</span></div>" +
      '<div class="stat">POS<b>' + (played ? ordinal(pos) : "-") + "</b></div>" +
      '<div class="stat">RATING<b>' + starHtml(L.stars((st.att + st.def) / 2)) + "</b></div>" +
      '<div class="stat">CC<b class="gold">' + G.cc + "</b></div>" +
      '<div class="stat">MORALE<b>' + Math.round(G.morale) + "</b>" + bar(G.morale, G.morale > 60 ? "#7CFC00" : G.morale > 35 ? "#f2d024" : "#ff5050") + "</div>" +
      '<div class="stat">FANS<b>' + Math.round(G.fans) + "</b>" + bar(G.fans, G.fans > 60 ? "#7CFC00" : G.fans > 35 ? "#f2d024" : "#ff5050") + "</div>";
    Array.prototype.forEach.call(document.querySelectorAll("#tabs button"), function (b) {
      b.classList.toggle("on", b.dataset.tab === tab);
      b.onclick = function () { tab = b.dataset.tab; renderHub(); };
    });
    var body = $("tabBody");
    body.innerHTML = ({ home: tabHome, lineup: tabLineup, shop: tabShop, manager: tabManager, squad: tabSquad, transfers: tabTransfers, facilities: tabFacilities, table: tabTable, fixtures: tabFixtures, club: tabClub })[tab]();
    bindTab();
  }

  function tabHome() {
    if (G.seasonOver) return '<div class="card"><h3>SEASON COMPLETE</h3><p>All 38 rounds played.</p><button class="big" data-act="endSeason">SEE FINAL STANDINGS</button></div>';
    var f = L.userFixture(G), home = f.h === G.clubId, opp = club(home ? f.a : f.h), me = club(G.clubId);
    var hc = home ? me : opp, ac = home ? opp : me;
    var l = L.lambdas(G, f.h, f.a), pW = winProb(home ? l.home : l.away, home ? l.away : l.home);
    var os = L.strength(G, opp.id), ot = G.table[opp.id];
    var html = '<div class="row"><div class="card"><h3>NEXT MATCH · ROUND ' + (G.round + 1) + "</h3>" +
      '<div class="vs"><div>' + crest(hc) + esc(hc.name) + '</div><div class="gold">VS</div><div>' + crest(ac) + esc(ac.name) + "</div></div>" +
      '<p class="muted" style="text-align:center">' + esc(hc.ground) + " · " + (home ? "HOME" : "AWAY") + "<br>" +
      esc(opp.name) + ": " + (ot.p ? ordinal(L.position(G, opp.id)) + ", " + ot.pts + " pts " + formHtml(ot.form) : "first match") + "<br>" +
      "Opponent ATT " + Math.round(os.att) + " · DEF " + Math.round(os.def) + "<br>Pre-match odds: <span class='good'>W " + pW.w + "%</span> · D " + pW.d + "% · <span class='bad'>L " + pW.l + "%</span></p>" +
      '<button class="big" data-act="play">▶ PLAY MATCH</button>' +
      '<div style="text-align:center"><button class="go" data-act="sim">SIM MATCH</button><button data-act="sim5">SIM 5 ROUNDS</button><button data-act="simAll">SIM TO SEASON END</button></div></div>';
    html += '<div class="card"><h3>BOARD OBJECTIVE</h3><p>' + G.objective.text + "</p>" + miniTable() + "</div></div>";
    var exp = L.expiring(G);
    if (exp.length) html += '<div class="card"><h3>CONTRACTS EXPIRING</h3><p class="muted">' + exp.length + " player" + (exp.length > 1 ? "s are" : " is") +
      " in the final year and will leave at the end of the season unless renewed: " + exp.map(function (p) { return esc(L.shortName(p.name)) + " (" + p.ovr + ", " + L.renewCost(p, G) + " CC)"; }).join(", ") +
      '</p><button class="small" data-tabgo="squad">GO TO SQUAD</button></div>';
    if (G.lastReport) {
      var r = G.lastReport;
      html += '<div class="card"><h3>LAST RESULT · ROUND ' + r.round + "</h3><p>" + resultLine(r) + "</p></div>";
    }
    return html;
  }
  function winProb(a, b) {
    var w = 0, d = 0;
    function pmf(l, k) { var p = Math.exp(-l); for (var i = 1; i <= k; i++) p *= l / i; return p; }
    for (var i = 0; i < 10; i++) for (var j = 0; j < 10; j++) { var p = pmf(a, i) * pmf(b, j); if (i > j) w += p; else if (i === j) d += p; }
    return { w: Math.round(w * 100), d: Math.round(d * 100), l: Math.round((1 - w - d) * 100) };
  }
  function resultLine(r) {
    var cls = r.result === "W" ? "good" : r.result === "L" ? "bad" : "gold";
    return '<b class="' + cls + '">' + ({ W: "WON", D: "DREW", L: "LOST" })[r.result] + " " + r.us + "-" + r.them + "</b> " + (r.home ? "vs " : "at ") + esc(r.opp.name);
  }
  function miniTable() {
    var t = L.sortedTable(G), me = L.position(G, G.clubId) - 1, from = Math.max(0, Math.min(me - 2, 15)), rows = t.slice(from, from + 5);
    return "<table>" + rows.map(function (r, i) {
      return '<tr class="' + (r.id === G.clubId ? "me" : "") + '"><td>' + (from + i + 1) + "</td><td>" + crest(club(r.id), "sm") + esc(club(r.id).name) + '</td><td class="num">' + r.p + '</td><td class="num"><b>' + r.pts + "</b></td></tr>";
    }).join("") + "</table>";
  }

  function tabSquad() {
    var st = L.squadStrength(G.squad, G.morale, G.lineup), xiIds = {}, team = L.strength(G, G.clubId);
    st.slots.forEach(function (sl) { xiIds[sl.p.id] = sl.role; });
    var list = G.squad.slice().sort(function (a, b) { return (L.ROLE_ORDER.indexOf(roleOf(a)) - L.ROLE_ORDER.indexOf(roleOf(b))) || (b.ovr - a.ovr); });
    var need = L.FAC.xpNeed(G.facilities.training);
    var html = '<div class="card"><h3>SQUAD (' + G.squad.length + "/" + L.SQUAD_MAX + ")  ·  ATT " + team.att.toFixed(1) + "  ·  DEF " + team.def.toFixed(1) + "</h3>" +
      '<p class="muted"><span class="xi">●</span> = in your starting XI (set it on the LINEUP tab). Click MANAGE to coach, mentor, heal, retrain or sell a player.<br>Contracts in their final year can be renewed for CC. Unrenewed players leave for free at the end of the season.</p>' +
      "<table><tr><th></th><th>POS</th><th>NAME</th><th>RATING</th><th class='num'>OVR</th><th class='num hide-sm'>POT</th><th class='num'>AGE</th><th class='num hide-sm'>XP</th><th class='num'>GLS</th><th class='num'>CONTRACT</th><th></th></tr>";
    list.forEach(function (p) {
      html += "<tr><td>" + (xiIds[p.id] ? '<span class="xi">●</span>' : "") + "</td><td>" + badge(p) + "</td><td>" + esc(p.name) + " " + traitIcons(p) +
        (p.injured ? ' <span class="inj">✚' + p.injured + "</span>" : "") + (xiIds[p.id] && xiIds[p.id] !== roleOf(p) ? ' <span class="muted">(as ' + xiIds[p.id] + ")</span>" : "") + "</td><td>" + starHtml(L.stars(p.ovr)) + '</td><td class="num">' + p.ovr +
        '</td><td class="num hide-sm">' + p.pot + '</td><td class="num">' + p.age + '</td><td class="num hide-sm">' + p.xp + "/" + need + '</td><td class="num">' + (p.seasonGoals || 0) +
        '</td>' + contractCell(p) + '<td><button class="small" data-manage="' + p.id + '">MANAGE</button></td></tr>';
    });
    return html + "</table></div>";
  }

  function tabTransfers() {
    var html = '<div class="card"><h3>TRANSFER LIST</h3><p class="muted">New players appear every round (more and better with a higher Scouting level). Signing costs Coaching Credits. There are no wages; keep players by renewing their contracts for CC when they reach their final year.<br>' +
      "CC: <b class='gold'>" + G.cc + "</b> · Squad " + G.squad.length + "/" + L.SQUAD_MAX + "</p>" +
      "<table><tr><th>POS</th><th>NAME</th><th>RATING</th><th class='num'>OVR</th><th class='num hide-sm'>POT</th><th class='num'>AGE</th><th class='num'>CONTRACT</th><th class='num'>COST</th><th></th></tr>";
    G.market.forEach(function (p) {
      var err = L.canSign(G, p), star = p.ovr >= 85;
      html += "<tr><td>" + badge(p) + "</td><td>" + (star ? "<b class='gold'>★ " : "") + esc(p.name) + (star ? "</b>" : "") + "</td><td>" + starHtml(L.stars(p.ovr)) +
        '</td><td class="num">' + p.ovr + '</td><td class="num hide-sm">' + p.pot + '</td><td class="num">' + p.age + '</td><td class="num">' + p.contract + " yrs" + '</td><td class="num gold">' + p.cost +
        ' CC</td><td><button class="small go" data-sign="' + p.id + '" ' + (err ? 'title="' + esc(err) + '"' : "") + ">SIGN</button></td></tr>";
    });
    return html + "</table></div>";
  }

  function tabFacilities() {
    var built = L.PERKS.filter(function (pk) { return L.perk(G, pk.key); }).length;
    var total = 0; Object.keys(L.FACILITIES).forEach(function (k) { total += G.facilities[k]; });
    var html = '<div class="card"><h3>FACILITIES · CC: ' + G.cc + "</h3><p class='muted'>" + Object.keys(L.FACILITIES).length + " facilities, each up to level " + L.FAC_MAX +
      " (club total " + total + "/" + Object.keys(L.FACILITIES).length * L.FAC_MAX + "). Levels 11-" + L.FAC_MAX + " are ELITE tiers. Reaching levels 4/5/8/12/18 unlocks one-off SPECIALIST UPGRADES (" + built + "/" + L.PERKS.length + " built).</p>" +
      '<div class="factabs">' + L.FAC_GROUPS.map(function (g, i) { return '<button data-fgroup="' + i + '" class="' + (i === facGroup ? "on" : "") + '">' + g.label + "</button>"; }).join("") + "</div>";
    L.FAC_GROUPS[facGroup].keys.forEach(function (k) {
      var f = L.FACILITIES[k], lv = G.facilities[k], lvl = "";
      for (var i = 1; i <= L.FAC_MAX; i++) lvl += '<i class="' + (i <= lv ? "on" : "") + '"></i>';
      html += '<div class="card"><div class="facility"><div><b>' + f.label + "</b> · LEVEL " + lv + "/" + L.FAC_MAX + '<br><span class="lvl">' + lvl + '</span><br><span class="muted">' + f.desc +
        "<br>Now: <span class='good'>" + L.facEffect(k, lv) + "</span>" + (lv < L.FAC_MAX ? "<br>Next: " + L.facEffect(k, lv + 1) : "") + "</span></div>" +
        (lv < L.FAC_MAX ? '<button class="gold" data-up="' + k + '">UPGRADE ' + L.upgradeCost(G, k) + " CC</button>" : "<span class='good'>MAX</span>") + "</div>";
      L.PERKS.filter(function (pk) { return pk.fac === k; }).forEach(function (pk) {
        var have = L.perk(G, pk.key), err = L.perkBlocked(G, pk.key), locked = lv < pk.req;
        html += '<div class="perk ' + (have ? "have" : locked ? "locked" : "") + '"><div>' + (have ? "✔ " : locked ? "🔒 " : "★ ") + "<b>" + esc(pk.label) + "</b> <span class='muted'>· needs level " + pk.req + "</span><br><span class='muted'>" + esc(pk.desc) + "</span></div>" +
          (have ? "<span class='good'>BUILT</span>" : '<button class="small gold" data-perk="' + pk.key + '"' + (err ? ' disabled title="' + esc(err) + '"' : "") + ">BUILD " + pk.cost + " CC</button>") + "</div>";
      });
      html += "</div>";
    });
    return html + "</div>";
  }

  function tabTable() {
    var t = L.sortedTable(G);
    var html = '<div class="card"><h3>PREMIER LEAGUE TABLE</h3><table><tr><th>#</th><th>CLUB</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num hide-sm">GF</th><th class="num hide-sm">GA</th><th class="num">GD</th><th class="num">PTS</th><th class="hide-sm">FORM</th></tr>';
    t.forEach(function (r, i) {
      var z = i < 4 ? "zone-cl" : i === 4 ? "zone-el" : i >= 17 ? "zone-rel" : "";
      html += '<tr class="' + z + (r.id === G.clubId ? " me" : "") + '"><td>' + (i + 1) + "</td><td>" + crest(club(r.id), "sm") + esc(club(r.id).name) + '</td><td class="num">' + r.p + '</td><td class="num">' + r.w + '</td><td class="num">' + r.d + '</td><td class="num">' + r.l +
        '</td><td class="num hide-sm">' + r.gf + '</td><td class="num hide-sm">' + r.ga + '</td><td class="num">' + (r.gf - r.ga) + '</td><td class="num"><b>' + r.pts + '</b></td><td class="hide-sm">' + formHtml(r.form) + "</td></tr>";
    });
    return html + '</table><p class="muted">Blue: Champions League · Orange: Europa League · Red: relegation. No play-offs — the table after 38 rounds is final.</p></div>';
  }

  function tabFixtures() {
    var html = '<div class="card"><h3>YOUR FIXTURES</h3><table>';
    G.fixtures.forEach(function (round, r) {
      round.forEach(function (m) {
        if (m.h !== G.clubId && m.a !== G.clubId) return;
        var home = m.h === G.clubId, opp = club(home ? m.a : m.h), res = "";
        if (m.played) {
          var us = home ? m.hg : m.ag, them = home ? m.ag : m.hg;
          res = '<b class="' + (us > them ? "good" : us < them ? "bad" : "gold") + '">' + us + "-" + them + "</b>";
        }
        html += '<tr class="' + (r === G.round ? "me" : "") + '"><td>R' + (r + 1) + "</td><td>" + (home ? "H" : "A") + "</td><td>" + crest(opp, "sm") + esc(opp.name) + '</td><td class="num">' + res + "</td></tr>";
      });
    });
    html += "</table></div>";
    if (G.round > 0) {
      html += '<div class="card"><h3>ROUND ' + G.round + " RESULTS</h3>" + roundTable(G.fixtures[G.round - 1]) + "</div>";
    }
    return html;
  }
  function roundTable(round) {
    return "<table>" + round.map(function (m) {
      var mine = m.h === G.clubId || m.a === G.clubId;
      return '<tr class="' + (mine ? "me" : "") + '"><td>' + crest(club(m.h), "sm") + esc(club(m.h).name) + '</td><td class="num"><b>' + m.hg + " - " + m.ag + '</b></td><td>' + crest(club(m.a), "sm") + esc(club(m.a).name) + "</td></tr>";
    }).join("") + "</table>";
  }

  function tabClub() {
    var html = '<div class="row"><div class="card"><h3>CLUB RECORDS</h3>' + (G.history.length ? "<table><tr><th>SEASON</th><th>POS</th><th class='num'>PTS</th><th>CHAMPIONS</th><th class='hide-sm'>TOP SCORER</th></tr>" + G.history.map(function (h) {
      return "<tr><td>" + h.season + "-" + String(h.season + 1).slice(2) + "</td><td>" + ordinal(h.pos) + '</td><td class="num">' + h.pts + "</td><td>" + esc(club(h.champion).name) + '</td><td class="hide-sm">' + esc(h.topScorer) + "</td></tr>";
    }).join("") + "</table>" : "<p class='muted'>No completed seasons yet.</p>") + "</div>";
    html += "</div>" + allTimeCard("goals", "ALL-TIME TOP SCORERS") + allTimeCard("apps", "ALL-TIME MOST APPEARANCES");
    html += '<div class="card"><h3>SETTINGS</h3><p class="muted">Difficulty: ' + G.difficulty.toUpperCase() + "</p>" +
      '<button data-act="difficulty">CHANGE DIFFICULTY</button><button data-act="title">TITLE SCREEN</button><button class="warn" data-act="reset">DELETE SAVE</button></div>';
    return html;
  }

  function allTimeCard(key, title) {
    var list = L.allTimeList(G, key).filter(function (r) { return r[key] > 0; }).slice(0, 15);
    var html = '<div class="card"><h3>' + title + ' <span class="muted">(whole save, incl. players who have left)</span></h3>';
    if (!list.length) return html + "<p class='muted'>No matches played yet.</p></div>";
    html += "<table><tr><th>#</th><th>NAME</th><th>POS</th><th class='num'>" + (key === "goals" ? "GOALS" : "APPS") + "</th><th class='num'>" + (key === "goals" ? "APPS" : "GOALS") +
      "</th><th class='num hide-sm'>G/GAME</th><th>STATUS</th></tr>";
    list.forEach(function (r, i) {
      var cur = r.status === "Current";
      html += '<tr class="' + (cur ? "" : "") + '"><td>' + (i + 1) + "</td><td>" + (cur ? "" : "<span class='muted'>") + esc(r.name) + (cur ? "" : "</span>") + '</td><td><span class="pos ' + r.pos + '">' + r.pos + "</span></td>" +
        '<td class="num"><b>' + r[key] + '</b></td><td class="num">' + r[key === "goals" ? "apps" : "goals"] + '</td><td class="num hide-sm">' + (r.apps ? (r.goals / r.apps).toFixed(2) : "-") +
        "</td><td class='" + (cur ? "good" : "muted") + "'>" + esc(r.status) + "</td></tr>";
    });
    return html + "</table></div>";
  }

  // ---------- LINEUP ----------
  function rowOf(role) { return { ST: 0, LW: 0, RW: 0, AM: 1, LM: 2, CM: 2, RM: 2, DM: 3, LB: 4, CB: 4, RB: 4, GK: 5 }[role]; }
  function tabLineup() {
    var st = L.squadStrength(G.squad, G.morale, G.lineup), f = L.FORMATIONS[st.formation], team = L.strength(G, G.clubId);
    var html = '<div class="card"><h3>FORMATION</h3><div class="formations">' + Object.keys(L.FORMATIONS).map(function (k) {
      var F = L.FORMATIONS[k];
      return '<button data-form="' + k + '" class="' + (k === st.formation ? "on" : "") + '" title="' + esc(F.desc) + '">' + k + '<br><span class="muted">ATT ' + (F.att >= 0 ? "+" : "") + F.att + " · DEF " + (F.def >= 0 ? "+" : "") + F.def + "</span></button>";
    }).join("") + "</div><p class='muted'>" + esc(f.desc) + "</p>" +
      "<p>Team: <b>ATT " + team.att.toFixed(1) + "</b> · <b>DEF " + team.def.toFixed(1) + "</b> <span class='muted'>(incl. facilities, upgrades, manager)</span> · " +
      (G.lineup.auto ? "<span class='good'>AUTO-PICK ON</span> (best XI chosen every match)" : "<span class='gold'>MANUAL</span> (injured players are covered automatically)") +
      ' <button class="small" data-act="autoxi">AUTO-PICK BEST XI</button></p></div>';
    // pitch
    var rows = [[], [], [], [], [], []];
    st.slots.forEach(function (sl, i) { rows[rowOf(sl.role)].push({ sl: sl, i: i }); });
    html += '<div class="pitch">';
    rows.forEach(function (row) {
      if (!row.length) return;
      html += '<div class="prow">' + row.map(function (x) {
        var sl = x.sl, pen = L.familiarity(roleOf(sl.p), sl.role);
        var opts = G.squad.slice().map(function (p) { return { p: p, e: L.slotEff(p, sl.role) }; })
          .sort(function (a, b) { return b.e - a.e; })
          .map(function (o) {
            return '<option value="' + o.p.id + '"' + (o.p.id === sl.p.id ? " selected" : "") + (o.p.injured ? " disabled" : "") + ">" +
              esc(L.shortName(o.p.name)) + " (" + roleOf(o.p) + ") " + o.e + (o.p.injured ? " ✚inj" : "") + "</option>";
          }).join("");
        return '<div class="slot"><div class="srole">' + sl.role + '</div><div class="seff ' + (pen < -3 ? "bad" : pen < 0 ? "gold" : "good") + '">' + sl.eff + "</div>" +
          '<select data-slot="' + x.i + '">' + (sl.p.ghost ? "<option>— nobody —</option>" : "") + opts + "</select></div>";
      }).join("") + "</div>";
    });
    html += "</div>";
    var inXI = {}; st.slots.forEach(function (sl) { inXI[sl.p.id] = 1; });
    var bench = G.squad.filter(function (p) { return !inXI[p.id]; }).sort(function (a, b) { return b.ovr - a.ovr; });
    html += '<div class="card"><h3>BENCH</h3><p class="muted">' + bench.map(function (p) { return badge(p) + " " + esc(L.shortName(p.name)) + " " + p.ovr + (p.injured ? " <span class='inj'>✚" + p.injured + "</span>" : ""); }).join(" &nbsp; ") + "</p>" +
      "<p class='muted'>Rating shown is the player's rating in that position. Natural position: full rating · related position (e.g. CB at LB): -2 · same area: -4 · out of area: -9 · keeper swap: -25.</p></div>";
    return html;
  }

  // ---------- MANAGER ----------
  function tabManager() {
    var r = L.managerRating(G), max = L.MANAGER_SKILLS.length * L.MGR_MAX;
    var title = r >= 50 ? "LEGENDARY" : r >= 35 ? "ELITE" : r >= 20 ? "EXPERIENCED" : r >= 8 ? "PROMISING" : "ROOKIE";
    var html = '<div class="card"><h3>MANAGER · CC: ' + G.cc + "</h3><p>Manager rating <b class='gold'>" + r + "/" + max + "</b> · " + title + "</p><p class='muted'>Your own coaching skills. Each level costs more than the last.</p>";
    L.MANAGER_SKILLS.forEach(function (sk) {
      var lv = L.mgr(G, sk.key), bar = "";
      for (var i = 1; i <= L.MGR_MAX; i++) bar += '<i class="' + (i <= lv ? "on" : "") + '"></i>';
      html += '<div class="card facility"><div><b>' + esc(sk.label) + "</b> · LEVEL " + lv + "/" + L.MGR_MAX + '<br><span class="lvl">' + bar + "</span><br><span class='muted'>" + esc(sk.desc) + "</span></div>" +
        (lv < L.MGR_MAX ? '<button class="gold" data-mgr="' + sk.key + '">TRAIN ' + L.mgrCost(G, sk.key) + " CC</button>" : "<span class='good'>MAX</span>") + "</div>";
    });
    return html + "</div>";
  }

  // ---------- CLUB SHOP ----------
  function tabShop() {
    G.boost = G.boost || { attacks: 0, oppMinus: 0 };
    var html = '<div class="card"><h3>CLUB SHOP · CC: ' + G.cc + "</h3><p class='muted'>Spend coaching credits on the club. Items marked ONCE PER ROUND can be bought again after the next match." +
      (G.boost.attacks || G.boost.oppMinus ? "<br><span class='good'>Next match: +" + G.boost.attacks + " attacks for you, -" + G.boost.oppMinus + " for the opponent.</span>" : "") + "</p>";
    L.SHOP.forEach(function (it) {
      var err = L.shopBlocked(G, it.key);
      html += '<div class="card facility"><div><b>' + esc(it.label) + "</b>" + (it.once ? " <span class='muted'>· ONCE PER ROUND</span>" : "") + "<br><span class='muted'>" + esc(it.desc) + "</span>" +
        (err ? "<br><span class='bad'>" + esc(err) + "</span>" : "") + "</div>" +
        '<button class="gold" data-buy="' + it.key + '"' + (err ? " disabled" : "") + ">" + it.cost + " CC</button></div>";
    });
    html += "<p class='muted'>Player upgrades (private coaching, elite mentor, injury treatment, position retraining) are on each player's MANAGE button in the SQUAD tab.</p></div>";
    return html;
  }

  // ---------- player management modal ----------
  function manage(id) {
    var p = G.squad.filter(function (x) { return x.id === id; })[0]; if (!p) { closeModal(); return; }
    var r = roleOf(p), need = L.FAC.xpNeed(G.facilities.training);
    var html = "<h2>" + esc(p.name) + "</h2><p>" + badge(p) + " " + esc((L.ROLES[r] || {}).name || r) + " · age " + p.age + " · " + starHtml(L.stars(p.ovr)) + "<br>OVR <b>" + p.ovr + "</b> · potential <b>" + p.pot + "</b> · XP " + p.xp + "/" + need +
      " · contract " + p.contract + " yr" + (p.contract > 1 ? "s" : "") + (p.injured ? " · <span class='inj'>injured " + p.injured + "</span>" : "") +
      "<br>At the club: " + (p.apps || 0) + " apps, " + (p.goals || 0) + " goals · CC: <b class='gold'>" + G.cc + "</b>" +
      (p.age >= 34 ? "<br><span class='" + (L.retireChance(Object.assign({}, p, { age: p.age + 1 })) > 0.4 ? "bad" : "muted") + "'>Retirement risk this summer: " +
        Math.round(L.retireChance(Object.assign({}, p, { age: p.age + 1 })) * 100) + "% (age, form vs career best " + Math.max(p.peak || p.ovr, p.ovr) + ", minutes played)</span>" : "") +
      "</p><div class='answers'>";
    function btn(key, label, cost, note) { return '<button data-pa="' + key + '">' + label + " — <b class='gold'>" + cost + " CC</b><br><span class='muted'>" + note + "</span></button>"; }
    html += btn("train", "PRIVATE COACHING", L.trainCost(p), "+1 OVR now (up to potential). Once per player per round.");
    html += btn("mentor", "ELITE MENTOR", L.mentorCost(p), "+3 potential. Once per player per season.");
    html += "</div><p><b>TRAITS</b> <span class='muted'>(" + (p.traits || []).length + "/" + L.MAX_TRAITS + " · each extra trait costs 50% more)</span></p><div class='traits'>";
    Object.keys(L.TRAITS).forEach(function (k) {
      var t = L.TRAITS[k], have = L.hasT(p, k), err = have ? null : L.traitBlocked(G, p, k);
      if (!have && err && /Goalkeepers only|Not for goalkeepers/.test(err)) return;
      html += '<div class="perk ' + (have ? "have" : "") + '"><div>' + t.icon + " <b>" + esc(t.label) + "</b><br><span class='muted'>" + esc(t.desc) + "</span></div>" +
        (have ? "<span class='good'>LEARNT</span>" : '<button class="small gold" data-trait="' + k + '"' + (err ? ' disabled title="' + esc(err) + '"' : "") + ">" + L.traitCost(p, k) + " CC</button>") + "</div>";
    });
    html += "</div><div class='answers'>";
    if (p.injured) html += btn("heal", "RUSH BACK FROM INJURY", L.healCost(p), "Fit for the next match.");
    if (p.contract <= 1) html += '<button data-renewm="1">RENEW CONTRACT — <b class="gold">' + L.renewCost(p, G) + " CC</b><br><span class='muted'>+" + L.renewYears(p) + " years.</span></button>";
    var retr = L.ROLE_ORDER.filter(function (x) { return x !== r && ((x === "GK") === (r === "GK")); });
    html += "</div>" + (retr.length ? "<p><b>RETRAIN POSITION</b> <span class='muted'>(5 CC in the same area, 10 CC to another area)</span><br><select id='retrainSel'>" +
      retr.map(function (x) { return "<option value='" + x + "'>" + x + " — " + esc(L.ROLES[x].name) + " (" + L.retrainCost(p, x) + " CC)</option>"; }).join("") +
      "</select> <button id='retrainBtn'>RETRAIN</button></p>" : "<p class='muted'>Goalkeepers can't be retrained to outfield positions.</p>") +
      "<p><button class='warn' id='sellBtn'>SELL FOR +" + L.sellValue(p, G) + " CC</button> <button id='mClose'>CLOSE</button></p>";
    modal(html);
    function done(err, okMsg) { if (err) toast(err); else { toast(okMsg); save(); } renderHub(); manage(id); }
    Array.prototype.forEach.call(document.querySelectorAll("[data-trait]"), function (b) {
      b.onclick = function () { done(L.learnTrait(G, id, b.dataset.trait), "Learnt " + L.TRAITS[b.dataset.trait].label + "!"); };
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-pa]"), function (b) {
      b.onclick = function () { var k = b.dataset.pa; done(L.playerAction(G, id, k), { train: "Private coaching: +1 OVR", mentor: "Elite mentor: +3 potential", heal: "Back to full fitness!" }[k]); };
    });
    if (document.querySelector("[data-renewm]")) document.querySelector("[data-renewm]").onclick = function () { done(L.renew(G, id), "Contract renewed!"); };
    if ($("retrainBtn")) $("retrainBtn").onclick = function () { var role = $("retrainSel").value; done(L.retrain(G, id, role), "Retrained as " + role); };
    $("sellBtn").onclick = function () {
      if (!confirm("Sell " + p.name + " for " + L.sellValue(p, G) + " CC?")) return;
      var err = L.sell(G, id); if (err) toast(err); else { toast(p.name + " sold."); save(); closeModal(); } renderHub();
    };
    $("mClose").onclick = closeModal;
  }

  function bindTab() {
    var body = $("tabBody");
    Array.prototype.forEach.call(body.querySelectorAll("[data-act]"), function (b) { b.onclick = function () { act(b.dataset.act); }; });
    Array.prototype.forEach.call(body.querySelectorAll("[data-tabgo]"), function (b) { b.onclick = function () { tab = b.dataset.tabgo; renderHub(); }; });
    Array.prototype.forEach.call(body.querySelectorAll("[data-mgr]"), function (b) {
      b.onclick = function () { var err = L.mgrUpgrade(G, b.dataset.mgr); if (err) toast(err); else { toast("Manager skill improved!"); save(); } renderHub(); };
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-fgroup]"), function (b) { b.onclick = function () { facGroup = +b.dataset.fgroup; renderHub(); }; });
    Array.prototype.forEach.call(body.querySelectorAll("[data-perk]"), function (b) {
      b.onclick = function () { var err = L.buyPerk(G, b.dataset.perk); if (err) toast(err); else { toast("Specialist upgrade built!"); save(); } renderHub(); };
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-manage]"), function (b) { b.onclick = function () { manage(+b.dataset.manage); }; });
    Array.prototype.forEach.call(body.querySelectorAll("[data-form]"), function (b) { b.onclick = function () { L.setFormation(G, b.dataset.form); save(); renderHub(); }; });
    Array.prototype.forEach.call(body.querySelectorAll("[data-slot]"), function (sel) {
      sel.onchange = function () { L.setPick(G, +sel.dataset.slot, +sel.value); save(); renderHub(); };
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-buy]"), function (b) {
      b.onclick = function () { var r = L.buy(G, b.dataset.buy); if (r.err) toast(r.err); else { toast(r.msg); save(); } renderHub(); };
    });
    Array.prototype.forEach.call(body.querySelectorAll("[data-sign]"), function (b) {
      b.onclick = function () {
        var p = G.market.filter(function (x) { return x.id === +b.dataset.sign; })[0];
        var err = L.sign(G, p.id); if (err) toast(err); else { toast(p.name + " signed!"); save(); } renderHub();
      };
    });
    bindRenew(body, renderHub);
    Array.prototype.forEach.call(body.querySelectorAll("[data-up]"), function (b) {
      b.onclick = function () { var err = L.upgrade(G, b.dataset.up); if (err) toast(err); else { toast("Upgraded!"); save(); } renderHub(); };
    });
  }

  function bindRenew(root, after) {
    Array.prototype.forEach.call(root.querySelectorAll("[data-renew]"), function (b) {
      b.onclick = function () {
        var p = G.squad.filter(function (x) { return x.id === +b.dataset.renew; })[0];
        var err = L.renew(G, p.id);
        if (err) toast(err); else { toast(p.name + " signs a " + p.contract + "-year deal!"); save(); }
        after();
      };
    });
  }

  function act(a) {
    if (a === "play") return playMatch();
    if (a === "sim") { var r = simOne(); save(); return postMatch(r, true); }
    if (a === "sim5" || a === "simAll") {
      var n = a === "sim5" ? 5 : 38, reps = [];
      while (n-- > 0 && !G.seasonOver) reps.push(simOne());
      save(); renderHub();
      var w = reps.filter(function (r) { return r.result === "W"; }).length, d = reps.filter(function (r) { return r.result === "D"; }).length;
      var inj = [].concat.apply([], reps.map(function (r) { return r.injuries; })), lv = [].concat.apply([], reps.map(function (r) { return r.levelUps; }));
      modal("<h2>SIMULATED " + reps.length + " ROUNDS</h2><p>W" + w + " D" + d + " L" + (reps.length - w - d) + " · now " + ordinal(L.position(G, G.clubId)) + "</p>" +
        reps.map(function (r) { return "R" + r.round + ": " + resultLine(r); }).join("<br>") +
        (lv.length ? "<p class='good'>" + lv.map(esc).join("<br>") + "</p>" : "") + (inj.length ? "<p class='bad'>" + inj.map(esc).join("<br>") + "</p>" : "") +
        "<button class='big' id='mOk'>OK</button>");
      $("mOk").onclick = function () { closeModal(); if (G.seasonOver) act("endSeason"); };
      return;
    }
    if (a === "endSeason") return seasonEnd();
    if (a === "autoxi") { L.setAuto(G); save(); renderHub(); toast("Auto-pick on: best XI every match."); return; }
    if (a === "title") { show("title"); initTitle(); return; }
    if (a === "reset") { if (confirm("Delete your save permanently?")) { localStorage.removeItem(SAVE_KEY); G = null; show("title"); initTitle(); } return; }
    if (a === "difficulty") { var o = ["easy", "normal", "hard"]; G.difficulty = o[(o.indexOf(G.difficulty) + 1) % 3]; save(); renderHub(); }
  }

  function simOne() {
    var M = L.prepareMatch(G);
    M.events.forEach(function (ev) { if (ev.side === "O") L.resolveOppAttack(G, M, ev); else L.simUserAttack(G, M, ev); });
    return L.finishMatch(G, M);
  }

  // ---------- playing a match ----------
  var matchInit = false;
  function playMatch() {
    show("matchScreen");
    if (!matchInit) {
      Match.init($("pitch")); matchInit = true;
      $("btnSimAttack").onclick = function () { Match.simAttack(); };
      $("btnSimRest").onclick = function () { Match.simRest(); };
      $("btnSound").onclick = function () { Match.sound.on = !Match.sound.on; $("btnSound").textContent = "SOUND: " + (Match.sound.on ? "ON" : "OFF"); };
    }
    Match.start(G, function (rep) { save(); show("hub"); postMatch(rep, false); });
  }

  function postMatch(r, simmed) {
    tab = "home"; renderHub();
    var html = "<h2>" + (r.result === "W" ? "VICTORY!" : r.result === "D" ? "DRAW" : "DEFEAT") + "</h2>" +
      '<div class="score">' + (r.home ? esc(club(G.clubId).id) + " " + r.us + " - " + r.them + " " + esc(r.opp.id) : esc(r.opp.id) + " " + r.them + " - " + r.us + " " + esc(club(G.clubId).id)) + "</div>";
    var mine = r.roundResults.filter(function (m) { return m.h === G.clubId || m.a === G.clubId; })[0];
    if (mine.scorers.length) html += "<p class='muted'>" + mine.scorers.map(function (s) { return s.min + "' " + esc(L.shortName(s.name)) + " (" + (s.side === "h" ? mine.h : mine.a) + ")"; }).join(" · ") + "</p>";
    html += "<p>" + (r.ccEarned >= 0 ? "+" : "") + r.ccEarned + " CC · Now " + ordinal(L.position(G, G.clubId)) + " with " + G.table[G.clubId].pts + " pts</p>";
    if (r.levelUps.length) html += "<p class='good'>▲ " + r.levelUps.map(esc).join("<br>▲ ") + "</p>";
    if (r.injuries.length) html += "<p class='bad'>✚ " + r.injuries.map(esc).join("<br>✚ ") + "</p>";
    if (r.notes.length) html += "<p class='muted'>" + r.notes.map(esc).join("<br>") + "</p>";
    html += "<h3 class='gold'>ROUND " + r.round + " RESULTS</h3>" + roundTable(r.roundResults);
    html += "<button class='big' id='mOk'>CONTINUE</button>";
    modal(html);
    $("mOk").onclick = function () {
      closeModal();
      if (Math.random() < L.pressChance(G)) pressConference(); else if (G.seasonOver) seasonEnd();
    };
  }

  function pressConference() {
    var q = L.pick(PRESS_QUESTIONS);
    modal("<h2>PRESS CONFERENCE</h2><p>" + esc(q.q) + "</p><div class='answers'>" + q.a.map(function (a, i) { return "<button data-a='" + i + "'>" + esc(a.t) + "</button>"; }).join("") + "</div>");
    Array.prototype.forEach.call(document.querySelectorAll("[data-a]"), function (b) {
      b.onclick = function () {
        var a = q.a[+b.dataset.a];
        if (a.risky && L.position(G, G.clubId) > 10) a = { morale: -2, fans: -3 };
        var eff = L.applyPress(G, a); save(); closeModal(); renderHub();
        var bits = [];
        if (eff.morale) bits.push("Morale " + (eff.morale > 0 ? "+" : "") + eff.morale);
        if (eff.fans) bits.push("Fans " + (eff.fans > 0 ? "+" : "") + eff.fans);
        if (eff.cc) bits.push("CC " + (eff.cc > 0 ? "+" : "") + eff.cc);
        toast(bits.join(" · ") || "No effect");
        if (G.seasonOver) setTimeout(seasonEnd, 400);
      };
    });
  }

  function seasonEnd() {
    var t = L.sortedTable(G), pos = L.position(G, G.clubId);
    var champ = club(t[0].id), rel = t.slice(17).map(function (r) { return club(r.id).name; });
    var html = "<h2>SEASON " + G.season + "-" + String(G.season + 1).slice(2) + " FINAL</h2>" +
      "<p>Champions: " + crest(champ, "sm") + "<b class='gold'>" + esc(champ.name) + "</b> (" + t[0].pts + " pts)</p>" +
      "<p>You finished <b>" + ordinal(pos) + "</b> with " + G.table[G.clubId].pts + " points. Objective: " + G.objective.text + ".</p>" +
      "<p class='bad'>Relegated: " + rel.map(esc).join(", ") + "</p>";
    var exp = L.expiring(G);
    if (exp.length) {
      html += "<h3 class='gold'>LAST CHANCE: EXPIRING CONTRACTS (CC: " + G.cc + ")</h3><p class='muted'>These players leave for free when you continue unless you renew them now.</p><table>" +
        exp.map(function (p) { return "<tr><td>" + badge(p) + "</td><td>" + esc(p.name) + '</td><td class="num">' + p.ovr + '</td><td class="num">age ' + p.age + "</td>" + contractCell(p) + "</tr>"; }).join("") + "</table>";
    }
    html += "<button class='big' id='mNext'>CONTINUE</button>";
    modal(html);
    bindRenew($("modalBox"), seasonEnd);
    $("mNext").onclick = function () {
      var out = L.endSeason(G); save();
      var h2 = out.sacked
        ? "<h2 class='bad'>YOU'RE SACKED!</h2><p>The board expected: " + out.lastObjective.text + ". Finishing " + ordinal(out.rec.pos) + " wasn't good enough.</p><button class='big' id='mSack'>CHOOSE A NEW CLUB</button><button id='mStay'>IGNORE THE BOARD (keep playing)</button>"
        : "<h2>NEW SEASON " + G.season + "-" + String(G.season + 1).slice(2) + "</h2><p>Season bonus: <b class='gold'>+" + out.bonus + " CC</b></p>";
      h2 += "<p class='muted'><b>Player development:</b><br>" + (out.changes.map(esc).join("<br>") || "none") + "</p>";
      if (out.departed.length) h2 += "<p class='bad'><b>Left on free transfers:</b> " + out.departed.map(esc).join(", ") + "</p>";
      if (out.retired.length) h2 += "<p class='muted'><b>Retired:</b> " + out.retired.map(esc).join(", ") + "</p>";
      if (out.youth.length) h2 += "<p class='good'><b>Youth intake:</b><br>" + out.youth.map(esc).join("<br>") + "</p>";
      h2 += "<p>New objective: <b>" + G.objective.text + "</b></p>";
      if (!out.sacked) h2 += "<button class='big' id='mOk'>KICK OFF THE NEW SEASON</button>";
      modal(h2);
      if ($("mOk")) $("mOk").onclick = function () { closeModal(); tab = "home"; renderHub(); };
      if ($("mSack")) $("mSack").onclick = function () { closeModal(); localStorage.removeItem(SAVE_KEY); renderPick(); show("pick"); };
      if ($("mStay")) $("mStay").onclick = function () { closeModal(); tab = "home"; renderHub(); };
    };
  }

  initTitle();
})();
