// Retro Prem — playable attacking possessions, drawn as top-down pixel art.
var Match = (function () {
  "use strict";
  var BW = 480, BH = 270, S = 6;          // buffer size, pixels per metre
  var PL = 105, PW = 68, MX = 12, MY = 11; // pitch + stadium margins (metres)
  var POST_L = 30.34, POST_R = 37.66, BAR = 2.44;
  var G_ACC = 9.8;
  var SKINS = ["#F1C9A5", "#E0AC84", "#C68642", "#8D5524", "#5C3A1E", "#F5D6BA"];
  var HAIRS = ["#2B1B10", "#111111", "#6B4423", "#D9B26A", "#8A2F12", "#3A2A20"];
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };

  // ---------- audio (tiny synth, no assets) ----------
  var Snd = {
    on: true, ctx: null,
    init: function () { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.on = false; } } },
    tone: function (f, d, type, vol) {
      if (!this.on || !this.ctx) return;
      var c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type || "square"; o.frequency.value = f; g.gain.value = vol || 0.05;
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d);
      o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + d);
    },
    noise: function (d, vol) {
      if (!this.on || !this.ctx) return;
      var c = this.ctx, b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), data = b.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      var s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      f.type = "bandpass"; f.frequency.value = 900; s.buffer = b; g.gain.value = vol || 0.15;
      s.connect(f); f.connect(g); g.connect(c.destination); s.start();
    },
    kick: function () { this.tone(140, 0.08, "triangle", 0.12); },
    whistle: function () { this.tone(2100, 0.18, "sine", 0.05); var s = this; setTimeout(function () { s.tone(2100, 0.35, "sine", 0.05); }, 220); },
    goal: function () { this.noise(1.6, 0.25); this.tone(523, 0.12); var s = this; setTimeout(function () { s.tone(659, 0.12); }, 120); setTimeout(function () { s.tone(784, 0.3); }, 240); },
    miss: function () { this.noise(0.6, 0.08); this.tone(196, 0.3, "sawtooth", 0.03); }
  };

  // ---------- canvas setup ----------
  var canvas, ctx, buf, bctx, stadium, M, G, onDone, raf, last = 0;
  var input = { keys: {}, ptr: null, mode: null, aim: null };

  function init(c) {
    canvas = c; ctx = canvas.getContext("2d");
    buf = document.createElement("canvas"); buf.width = BW; buf.height = BH; bctx = buf.getContext("2d");
    bctx.imageSmoothingEnabled = false; ctx.imageSmoothingEnabled = false;
    window.addEventListener("keydown", function (e) {
      input.keys[e.key.toLowerCase()] = true;
      if (M && M.state === "play" && (e.key === " " || e.key === "Enter")) { keyKick(); e.preventDefault(); }
      else if (M && (e.key === " " || e.key === "Enter") && M.state !== "play") { tap(); e.preventDefault(); }
    });
    window.addEventListener("keyup", function (e) { input.keys[e.key.toLowerCase()] = false; });
    canvas.addEventListener("pointerdown", function (e) { canvas.setPointerCapture(e.pointerId); pdown(evToBuf(e)); e.preventDefault(); });
    canvas.addEventListener("pointermove", function (e) { var p = evToBuf(e); input.hover = p; if (input.mode) input.ptr = p; });
    canvas.addEventListener("pointerup", function (e) { pup(evToBuf(e)); });
    canvas.addEventListener("pointercancel", function () { input.mode = null; input.ptr = null; });
  }
  function evToBuf(e) {
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * BW, y: (e.clientY - r.top) / r.height * BH };
  }
  function toWorld(p) { return { x: (p.x - BW / 2) / S + M.cam.x, y: (p.y - BH / 2) / S + M.cam.y }; }
  function toBuf(x, y) { return { x: Math.round((x - M.cam.x) * S + BW / 2), y: Math.round((y - M.cam.y) * S + BH / 2) }; }

  // ---------- stadium pre-render ----------
  function buildStadium(home, away) {
    var W = (PL + 2 * MX) * S, H = (PW + 2 * MY) * S, c = document.createElement("canvas");
    c.width = W; c.height = H; var g = c.getContext("2d");
    var ox = MX * S, oy = MY * S;
    // stands + crowd
    g.fillStyle = "#23252e"; g.fillRect(0, 0, W, H);
    var crowd = [home.kit[0], home.kit[0], home.kit[1], home.kit[2], "#d8d8d8", "#2a2a2a", away.kit[0], "#e7c39c", "#8d5524"];
    for (var y = 0; y < H; y += 2) for (var x = 0; x < W; x += 2) {
      var inside = x > ox - 4.5 * S && x < ox + PL * S + 4.5 * S && y > oy - 4.5 * S && y < oy + PW * S + 4.5 * S;
      if (inside) continue;
      if ((x / 2 + y / 2) % 7 === 0 && Math.random() < 0.5) continue;
      g.fillStyle = crowd[Math.floor(Math.random() * crowd.length)];
      g.fillRect(x, y, 2, 2);
    }
    // grass apron and stripes
    g.fillStyle = "#2f7a2f"; g.fillRect(ox - 4.5 * S, oy - 4.5 * S, PL * S + 9 * S, PW * S + 9 * S);
    for (var i = 0; i < 18; i++) { g.fillStyle = i % 2 ? "#3b8f37" : "#43a03e"; g.fillRect(ox + i * PL * S / 18, oy - 2 * S, PL * S / 18 + 1, PW * S + 4 * S); }
    // ad boards
    g.fillStyle = "#101820"; g.fillRect(ox - 4 * S, oy - 4 * S, PL * S + 8 * S, 1.2 * S); g.fillRect(ox - 4 * S, oy + PW * S + 2.8 * S, PL * S + 8 * S, 1.2 * S);
    g.font = "bold 6px monospace"; g.textBaseline = "middle";
    for (var a = 0; a < 14; a++) {
      g.fillStyle = a % 2 ? home.kit[0] : "#f2d024";
      g.fillText(a % 2 ? home.name.toUpperCase() : "RETRO PREM", ox - 2 * S + a * 60, oy - 3.4 * S);
      g.fillText(a % 2 ? "RETRO PREM" : home.name.toUpperCase(), ox - 2 * S + a * 60, oy + PW * S + 3.4 * S);
    }
    // lines
    g.strokeStyle = "#f4f4f4"; g.lineWidth = 1;
    function L(x1, y1, x2, y2) { g.beginPath(); g.moveTo(ox + x1 * S + 0.5, oy + y1 * S + 0.5); g.lineTo(ox + x2 * S + 0.5, oy + y2 * S + 0.5); g.stroke(); }
    function R(x, y, w, h) { g.strokeRect(ox + x * S + 0.5, oy + y * S + 0.5, w * S, h * S); }
    R(0, 0, PL, PW); L(PL / 2, 0, PL / 2, PW);
    g.beginPath(); g.arc(ox + PL / 2 * S, oy + PW / 2 * S, 9.15 * S, 0, Math.PI * 2); g.stroke();
    [0, 1].forEach(function (side) {
      var bx = side ? PL - 16.5 : 0, sx = side ? PL - 5.5 : 0;
      R(bx, PW / 2 - 20.16, 16.5, 40.32); R(sx, PW / 2 - 9.16, 5.5, 18.32);
      var spot = side ? PL - 11 : 11;
      g.fillStyle = "#f4f4f4"; g.fillRect(ox + spot * S, oy + PW / 2 * S, 2, 2);
      g.beginPath(); g.arc(ox + spot * S, oy + PW / 2 * S, 9.15 * S, side ? Math.PI * 0.705 : -Math.PI * 0.295, side ? Math.PI * 1.295 : Math.PI * 0.295); g.stroke();
      // goal + net
      var gx = side ? ox + PL * S : ox - 2 * S;
      g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(gx, oy + POST_L * S, 2 * S, (POST_R - POST_L) * S);
      g.strokeStyle = "rgba(255,255,255,0.35)";
      for (var n = 0; n < 2 * S; n += 3) { g.beginPath(); g.moveTo(gx + n + 0.5, oy + POST_L * S); g.lineTo(gx + n + 0.5, oy + POST_R * S); g.stroke(); }
      for (var m = POST_L * S; m < POST_R * S; m += 3) { g.beginPath(); g.moveTo(gx, oy + m + 0.5); g.lineTo(gx + 2 * S, oy + m + 0.5); g.stroke(); }
      g.fillStyle = "#ffffff"; g.fillRect(gx + (side ? 0 : 2 * S - 2), oy + POST_L * S - 1, 2, (POST_R - POST_L) * S + 2);
      g.strokeStyle = "#f4f4f4";
    });
    return c;
  }

  // ---------- kits ----------
  function hexDist(a, b) {
    var p = function (h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; };
    var x = p(a), y = p(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]);
  }
  function kits(home, away) {
    var hk = { shirt: home.kit[0], shorts: home.kit[1], socks: home.kit[2], stripes: home.stripes };
    var ak = { shirt: away.kit[0], shorts: away.kit[1], socks: away.kit[2], stripes: away.stripes };
    if (hexDist(home.kit[0], away.kit[0]) < 200) ak = { shirt: away.away[0], shorts: away.away[1], socks: away.away[2] };
    return { home: hk, away: ak };
  }

  // ---------- sprites ----------
  function drawPlayer(g, e, frame) {
    var p = toBuf(e.x, e.y), x = p.x, y = p.y, k = e.kit;
    if (x < -8 || x > BW + 8 || y < -14 || y > BH + 4) return;
    g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(x - 3, y - 1, 7, 2);
    var run = e.moving ? frame : 0;
    // legs
    g.fillStyle = k.socks;
    if (run) { g.fillRect(x - 2, y - 3, 1, 3); g.fillRect(x + 1, y - 2, 1, 2); }
    else { g.fillRect(x - 1, y - 3, 1, 3); g.fillRect(x + 1, y - 3, 1, 3); }
    g.fillStyle = "#111"; g.fillRect(run ? x - 2 : x - 1, y - 1, 1, 1); g.fillRect(x + 1, y - 1, 1, 1);
    // shorts
    g.fillStyle = k.shorts; g.fillRect(x - 2, y - 5, 5, 2);
    // shirt
    g.fillStyle = k.shirt; g.fillRect(x - 2, y - 9, 5, 4);
    if (k.stripes) { g.fillStyle = k.stripes; g.fillRect(x - 1, y - 9, 1, 4); g.fillRect(x + 1, y - 9, 1, 4); }
    g.fillStyle = e.skin; g.fillRect(x - 3, y - 8, 1, 2); g.fillRect(x + 3, y - 8, 1, 2);
    // head
    g.fillStyle = e.skin; g.fillRect(x - 1, y - 12, 3, 3);
    g.fillStyle = e.hair; g.fillRect(x - 1, y - 12, 3, 1);
    g.fillRect(e.face > 0 ? x - 1 : x + 1, y - 11, 1, 1);
  }

  // ---------- possession setup ----------
  function mkEnt(x, y, kit, ref, role, seed) {
    return { x: x, y: y, vx: 0, vy: 0, kit: kit, ref: ref, role: role, skin: SKINS[seed % SKINS.length], hair: HAIRS[(seed * 7) % HAIRS.length], face: 1, moving: false, tx: x, ty: y };
  }

  function setupPossession() {
    var k = M.kits, uk = M.home ? k.home : k.away, ok = M.home ? k.away : k.home;
    var counter = Math.random() < 0.3;
    var sx = counter ? L.rand(34, 44) : L.rand(44, 56), sy = L.rand(22, 46);
    var att = [], def = [];
    // Your line-up decides who attacks: the three most attacking positions make the runs,
    // the next two (midfield first) carry and support.
    var slots = L.resolveLineup(G.squad, G.lineup).slots.filter(function (sl) { return sl.role !== "GK"; });
    var byAtt = slots.slice().sort(function (a, b) { return L.ROLES[b.role].aw - L.ROLES[a.role].aw; });
    var runners = byAtt.slice(0, 3), rest = byAtt.slice(3).sort(function (a, b) { return (b.group === "MID") - (a.group === "MID") || L.ROLES[b.role].aw - L.ROLES[a.role].aw; });
    var carrier = rest[0], support = rest[1];
    att.push(mkEnt(sx, sy, uk, carrier.p, "carrier", carrier.p.id > 0 ? carrier.p.id : 3));
    att.push(mkEnt(sx - 7, sy < 34 ? sy + 14 : sy - 14, uk, support.p, "mid", support.p.id > 0 ? support.p.id : 5));
    var lanes = runners.map(function (sl) { return sl.role.charAt(0) === "L" ? 14 : sl.role.charAt(0) === "R" ? 54 : 34; });
    // spread out runners that want the same lane (e.g. two strikers)
    var central = lanes.filter(function (l) { return l === 34; }).length, ci = 0;
    lanes = lanes.map(function (l) { if (l !== 34 || central < 2) return l; var spread = central === 2 ? [27, 41] : [20, 34, 48]; return spread[ci++]; });
    runners.forEach(function (sl, i) {
      var depth = sl.role === "AM" ? -4 : sl.group === "MID" ? -2 : 0;
      att.push(mkEnt(sx + (counter ? 8 : 14) + depth + L.rand(-2, 3), lanes[i] + L.rand(-3, 3), uk, sl.p, "fwd", sl.p.id > 0 ? sl.p.id : i));
      att[att.length - 1].lane = lanes[i];
    });
    var dLine = counter ? sx + 18 : 78;
    var dYs = counter ? [22, 34, 46] : [16, 28, 40, 52];
    dYs.forEach(function (y, i) { def.push(mkEnt(dLine + L.rand(-1.5, 1.5), y + L.rand(-2, 2), ok, null, "def", 11 + i * 3)); });
    var midsN = counter ? 1 : 2;
    for (var i = 0; i < midsN; i++) def.push(mkEnt(sx + 8 + L.rand(0, 4), sy + (i ? 8 : -8), ok, null, "dmid", 23 + i));
    if (counter) def.push(mkEnt(sx - 6, sy + 4, ok, null, "chaser", 31)); // recovering midfielder from behind
    var gk = mkEnt(PL - 1.5, PW / 2, { shirt: M.home ? "#F2A900" : "#9BE15D", shorts: "#222", socks: "#222" }, null, "gk", 41);
    def.push(gk);
    // carry ratings for the defending side
    var dr = M.oppDef;
    var press = L.perk(G, "f_press") ? 0.94 : 1;
    def.forEach(function (d) { d.rating = dr + L.rand(-4, 4); d.speed = (5.55 + (d.rating - 70) * 0.05) * M.diff.def * (d.role === "def" ? 1 : 0.93) * press; });
    gk.speed = 4.2 + (dr - 70) * 0.03;
    var fit = 1 + L.FAC.speed(G.facilities.fitness || 1) + L.pe(G, "speed");
    att.forEach(function (a) { a.rating = a.ref.eff || a.ref.ovr; a.speed = (6.1 + (a.rating - 70) * 0.06) * fit * (L.hasT(a.ref, "speedster") ? 1.08 : 1); a.face = 1; });
    M.P = {
      att: att, def: def, gk: gk, carrier: att[0], counter: counter,
      ball: { x: att[0].x + 0.6, y: att[0].y, z: 0, vx: 0, vy: 0, vz: 0, owner: att[0], lastKicker: null, kickT: 0, shot: false, gkRolled: false },
      t: 0, limit: (counter ? 12 : 15) + L.FAC.clockBonus(G.facilities.analysis || 1), tackleT: 0, msg: null, over: false, tick: 0
    };
    M.cam = { x: att[0].x + 12, y: att[0].y };
  }

  // ---------- input ----------
  function pdown(p) {
    Snd.init();
    if (!M) return;
    if (M.state !== "play") { tap(); return; }
    var P = M.P; if (P.over || !P.carrier) return;
    var w = toWorld(p), c = P.carrier;
    if (Math.hypot(w.x - c.x, w.y - (c.y - 0.8)) < 3.2) { input.mode = "aim"; input.ptr = p; }
    else { input.mode = "run"; input.ptr = p; }
  }
  function pup(p) {
    if (input.mode === "aim" && M && M.state === "play" && M.P.carrier) {
      var a = aimVector(p);
      if (a.len > 2.5) kick(a);
    }
    input.mode = null; input.ptr = null;
  }
  // The pointer marks the TARGET spot. Aiming at/behind the goal mouth = shot.
  var LOFT_DIST = 24;
  function aimVector(p) {
    var c = M.P.carrier, w = toWorld(p), dx = w.x - c.x, dy = w.y - c.y, len = Math.hypot(dx, dy) || 1;
    var shot = w.x > PL - 1.5 && w.y > POST_L - 4 && w.y < POST_R + 4;
    return { tx: w.x, ty: w.y, dx: dx / len, dy: dy / len, len: len, shot: shot, loft: !shot && len > LOFT_DIST };
  }
  function keyKick() {
    if (!M.P.carrier) return;
    var target = input.hover || toBuf(PL + 1, PW / 2);
    kick(aimVector(target));
  }

  function kick(a) {
    var P = M.P, c = P.carrier, b = P.ball, rating = c.rating, tx = a.tx, ty = a.ty;
    b.receiver = null;
    if (a.shot) {
      var D = Math.hypot(PL - c.x, ty - c.y);
      ty = clamp(ty, POST_L - 3, POST_R + 3);
      var shotSkill = 1 - L.FAC.shotSkill(G.facilities.finishing || 1);
      if (L.hasT(c.ref, "clinical")) shotSkill *= 0.7;
      var angS = Math.atan2(ty - c.y, PL + 1 - c.x) + (0.01 + (96 - rating) * 0.0016) * (1 + D / 25) * shotSkill * gaussish();
      var v = 24 + (rating - 70) * 0.12;
      var T = D / v, h = 0.7 + Math.abs(gaussish()) * (0.25 + D * 0.025 + Math.max(0, 88 - rating) * 0.02);
      b.vx = Math.cos(angS) * v; b.vy = Math.sin(angS) * v; b.vz = (h + 0.5 * G_ACC * T * T) / T;
      b.shot = true; b.shotDist = D;
    } else {
      // pass assist: if the spot is near a teammate, lead the pass to where they are running
      var best = null, bd = 6;
      P.att.forEach(function (m) { if (m === c) return; var q = Math.hypot(m.x - tx, m.y - ty); if (q < bd) { bd = q; best = m; } });
      var d = Math.hypot(tx - c.x, ty - c.y);
      if (best) {
        var lead = a.loft ? 1.0 : d / 32;
        tx = best.x + best.vx * lead; ty = best.y + best.vy * lead; d = Math.hypot(tx - c.x, ty - c.y);
        b.receiver = best;
      }
      var err = (0.012 + (96 - rating) * 0.0018) * (1 + d / 30) * (L.hasT(c.ref, "playmaker") ? 0.7 : 1);
      var ang = Math.atan2(ty - c.y, tx - c.x) + err * gaussish();
      var dd = d * (1 + err * 0.8 * gaussish());
      var loft = d > LOFT_DIST;
      if (!loft) {
        var sp = clamp(1.1 * dd + 6, 9, 30);              // arrives with a little pace
        b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp; b.vz = 0;
      } else {
        var vz = 6.5 + (dd - LOFT_DIST) * 0.06, Tf = 2 * vz / G_ACC, vh = dd / Tf;  // lands on the spot
        b.vx = Math.cos(ang) * vh; b.vy = Math.sin(ang) * vh; b.vz = vz;
      }
      b.target = { x: c.x + Math.cos(ang) * dd, y: c.y + Math.sin(ang) * dd };
      b.shot = false;
    }
    b.owner = null; b.lastKicker = c; b.kickT = 0; b.gkRolled = false; b.rolls = {};
    P.carrier = null;
    Snd.kick();
  }
  function gaussish() { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.15; }

  // ---------- simulation step ----------
  function step(dt) {
    var P = M.P, b = P.ball;
    P.t += dt; P.tick += dt;
    if (P.over) { P.overT -= dt; moveAll(dt, true); if (P.overT <= 0) endPossession(); return; }
    if (P.t > P.limit) return finish("TIME UP", "Attack broke down", false);

    // carrier control
    if (P.carrier) {
      var c = P.carrier, dx = 0, dy = 0, k = input.keys;
      if (k["arrowleft"] || k["a"]) dx -= 1; if (k["arrowright"] || k["d"]) dx += 1;
      if (k["arrowup"] || k["w"]) dy -= 1; if (k["arrowdown"] || k["s"]) dy += 1;
      if (input.mode === "run" && input.ptr) { var w = toWorld(input.ptr); dx = w.x - c.x; dy = w.y - c.y; if (Math.hypot(dx, dy) < 0.6) dx = dy = 0; }
      var l = Math.hypot(dx, dy), sp = c.speed * 0.95 * (input.mode === "aim" ? 0.45 : 1);
      c.tx = l ? c.x + dx / l * 5 : c.x; c.ty = l ? c.y + dy / l * 5 : c.y;
      steer(c, l ? dx / l * sp : 0, l ? dy / l * sp : 0, dt, 9);
      b.x = c.x + (c.face > 0 ? 0.7 : -0.7); b.y = c.y + 0.2; b.z = 0; b.vx = c.vx; b.vy = c.vy;
      if (c.x < -1 || c.x > PL + 1 || c.y < -1 || c.y > PW + 1) return finish("OUT", "Ran it out of play", false);
    }
    aiTeammates(dt); aiDefenders(dt); aiKeeper(dt);
    moveAll(dt);
    if (!P.carrier) ballPhysics(dt); else tackles(dt);
    // camera
    var tx = clamp(b.x + 10, -MX + BW / S / 2, PL + MX - BW / S / 2), ty = clamp(b.y, -MY + BH / S / 2, PW + MY - BH / S / 2);
    M.cam.x += (tx - M.cam.x) * Math.min(1, dt * 4); M.cam.y += (ty - M.cam.y) * Math.min(1, dt * 4);
  }

  function steer(e, vx, vy, dt, acc) {
    var a = Math.min(1, dt * (acc || 7));
    e.vx += (vx - e.vx) * a; e.vy += (vy - e.vy) * a;
  }
  function moveAll(dt, coast) {
    var all = M.P.att.concat(M.P.def);
    all.forEach(function (e) {
      if (coast) { e.vx *= 0.9; e.vy *= 0.9; }
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.moving = Math.hypot(e.vx, e.vy) > 0.8;
      if (Math.abs(e.vx) > 0.3) e.face = e.vx > 0 ? 1 : -1;
      e.y = clamp(e.y, -2, PW + 2); e.x = clamp(e.x, -2, PL + 2.5);
    });
  }
  function goTo(e, x, y, sp, dt) {
    var dx = x - e.x, dy = y - e.y, l = Math.hypot(dx, dy);
    if (l < 0.3) { steer(e, 0, 0, dt); return; }
    var s = Math.min(sp, l * 2.5); steer(e, dx / l * s, dy / l * s, dt);
  }

  function offsideLine() {
    var xs = M.P.def.map(function (d) { return d.x; }).sort(function (a, b) { return b - a; });
    return Math.max(xs[1], M.P.ball.x);
  }

  function aiTeammates(dt) {
    var P = M.P, b = P.ball, line = offsideLine();
    P.att.forEach(function (m, i) {
      if (m === P.carrier) return;
      var tx, ty, sp = m.speed;
      if (!P.carrier && b.receiver === m && b.target && b.kickT < 3) { goTo(m, clamp(b.target.x, 0, PL), clamp(b.target.y, 0, PW), sp, dt); return; }
      if (!P.carrier && b.lastKicker !== m) {
        // move to meet the ball if it is coming our way
        var meet = interceptPoint(m, b);
        if (meet && meet.t < 2.2) { goTo(m, meet.x, meet.y, sp, dt); return; }
      }
      var ref = P.carrier || b;
      if (m.role === "fwd") {
        var wob = Math.sin(P.tick * 1.3 + i * 2) * 5;
        tx = Math.min(line - 0.4, Math.max(ref.x + 9, ref.x + 16 + wob * 0.4));
        ty = m.lane + wob;
        // drift away from the nearest defender to find space
        var nd = nearest(P.def, m);
        if (nd && dist(nd, m) < 4) ty += (m.y > nd.y ? 3 : -3);
      } else { tx = ref.x - 6; ty = ref.y + (ref.y < 34 ? 12 : -12); sp *= 0.85; }
      goTo(m, clamp(tx, 1, PL - 3), clamp(ty, 3, PW - 3), sp, dt);
    });
  }

  function interceptPoint(e, b) {
    var bx = b.x, by = b.y, vx = b.vx, vy = b.vy, best = null;
    for (var t = 0.05; t < 2.5; t += 0.1) {
      var decay = Math.exp(-1.1 * t), fx = bx + vx * (1 - decay) / 1.1, fy = by + vy * (1 - decay) / 1.1;
      var need = Math.hypot(fx - e.x, fy - e.y) / (e.speed || 6);
      if (need <= t) { best = { x: fx, y: fy, t: t }; break; }
    }
    return best;
  }
  function nearest(list, e, skip) {
    var b = null, bd = 1e9;
    list.forEach(function (d) { if (d === skip) return; var q = dist(d, e); if (q < bd) { bd = q; b = d; } });
    return b;
  }

  function aiDefenders(dt) {
    var P = M.P, b = P.ball, field = P.def.filter(function (d) { return d.role !== "gk"; });
    var target = P.carrier || b;
    // two closest defenders press the ball
    var sorted = field.slice().sort(function (x, y) { return dist(x, target) - dist(y, target); });
    var pressers = sorted.slice(0, P.carrier ? 1 : 2);
    if (P.carrier && sorted[1] && dist(sorted[1], target) < 4.5) pressers.push(sorted[1]);
    var marks = P.att.filter(function (a) { return a !== P.carrier; });
    var taken = {};
    field.forEach(function (d) {
      if (pressers.indexOf(d) >= 0) {
        var lead = P.carrier ? 0.35 : 0.5, tx = target.x + (target.vx || 0) * lead, ty = target.y + (target.vy || 0) * lead;
        if (!P.carrier) { var ip = interceptPoint(d, b); if (ip) { tx = ip.x; ty = ip.y; } }
        else { tx += 0.6; } // approach goal-side
        goTo(d, tx, ty, d.speed, dt);
        return;
      }
      // man-mark the most dangerous free attacker, staying goal-side
      var m = null, md = 1e9;
      marks.forEach(function (a) { if (taken[a.x]) return; var q = dist(a, d) - a.x * 0.15; if (q < md) { md = q; m = a; } });
      if (!m) { goTo(d, Math.max(target.x + 8, 70), d.y, d.speed * 0.6, dt); return; }
      taken[m.x] = 1;
      var gx = PL, gy = PW / 2, vx = gx - m.x, vy = gy - m.y, vl = Math.hypot(vx, vy) || 1;
      var react = d.role === "def" ? 0.78 : 0.65;
      goTo(d, m.x + vx / vl * 3.2, m.y + vy / vl * 3.2, d.speed * react, dt);
    });
  }

  function aiKeeper(dt) {
    var P = M.P, b = P.ball, gk = P.gk;
    var tx = PL - 1.2, ty = clamp(PW / 2 + (b.y - PW / 2) * 0.25, POST_L + 0.6, POST_R - 0.6), sp = gk.speed;
    if (!P.carrier && b.shot && b.kickT > 0.3 - (M.oppDef - 70) * 0.006) {
      var t = (gk.x - b.x) / b.vx;
      if (t > 0 && t < 1.6) { ty = clamp(b.y + b.vy * t, POST_L - 1.5, POST_R + 1.5); sp = gk.speed * 1.6; }
    } else if (P.carrier && P.carrier.x > PL - 16.5 && Math.abs(P.carrier.y - PW / 2) < 20) {
      var d = dist(P.carrier, { x: PL, y: PW / 2 });
      if (d < 11) { tx = PL - Math.min(6, (12 - d) * 0.8); ty = P.carrier.y; }
    }
    goTo(gk, tx, ty, sp, dt);
  }

  function tackles(dt) {
    var P = M.P, c = P.carrier;
    var close = P.def.filter(function (d) { return dist(d, c) < 0.95; });
    if (!close.length) { P.tackleT = Math.max(0, P.tackleT - dt); return; }
    P.tackleT += dt;
    if (P.tackleT > 0.4) {
      P.tackleT = 0;
      var d = close[0], p = 0.24 * Math.pow(d.rating / c.rating, 2) * M.diff.def;
      // tackling from behind the dribbler (relative to their running direction) rarely works
      var cv = Math.hypot(c.vx, c.vy);
      if (cv > 2 && ((d.x - c.x) * c.vx + (d.y - c.y) * c.vy) / cv < -0.2) p *= 0.35;
      if (d.role === "gk") p += 0.2;
      if (Math.random() < p) { Snd.tone(110, 0.15, "square", 0.08); return finish("TACKLED", L.shortName(c.ref.name) + " loses the ball", false); }
    }
  }

  function ballPhysics(dt) {
    var P = M.P, b = P.ball;
    b.kickT += dt;
    var prevX = b.x;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) {
      b.vz -= G_ACC * dt; b.z += b.vz * dt;
      if (b.z <= 0) { b.z = 0; if (b.vz < -2) { b.vz = -b.vz * 0.4; b.vx *= 0.75; b.vy *= 0.75; } else b.vz = 0; }
      b.vx *= (1 - 0.05 * dt); b.vy *= (1 - 0.05 * dt);
    } else { var f = Math.exp(-1.1 * dt); b.vx *= f; b.vy *= f; }
    var spd = Math.hypot(b.vx, b.vy);

    // goal line crossing
    if (prevX <= PL && b.x > PL) {
      var inMouth = b.y > POST_L && b.y < POST_R;
      if (Math.abs(b.y - POST_L) < 0.15 || Math.abs(b.y - POST_R) < 0.15 || (inMouth && Math.abs(b.z - BAR) < 0.1)) {
        b.x = PL - 0.05; b.vx = -b.vx * 0.5; b.vy += (Math.random() - 0.5) * 6; Snd.tone(880, 0.15, "square", 0.06);
        flash("POST!"); return;
      }
      if (inMouth && b.z < BAR) return goal();
      return finish(b.z >= BAR && inMouth ? "OVER!" : "WIDE!", "Off target", false);
    }
    if (b.x < -0.5 || b.y < -0.5 || b.y > PW + 0.5 || b.x > PL + 0.5) return finish("OUT", "Ball out of play", false);

    // keeper
    var gk = P.gk;
    if (!b.gkRolled && dist(gk, b) < 1.8 && b.z < 2.7) {
      b.gkRolled = true;
      var dd = dist(gk, b), r = M.oppDef;
      var save = clamp(1.0 - (spd - 10) * 0.032 - dd * 0.2 + (r - 78) * 0.012 - (b.z > 1.8 ? 0.12 : 0) + ((b.shotDist || 12) - 12) * 0.03 - L.FAC.shotSkill(G.facilities.finishing || 1) * 0.5 - (L.perk(G, "fi_special") ? 0.05 : 0), 0.1, 0.97);
      if (spd < 9) save = 0.99;
      if (Math.random() < save) {
        if (spd > 14 && Math.random() < 0.4) {
          b.vx = -Math.abs(b.vx) * 0.35; b.vy = (Math.random() - 0.5) * 14; b.vz = 2; b.lastKicker = null; b.kickT = 0;
          flash("PARRIED!"); Snd.tone(300, 0.1, "square", 0.06); return;
        }
        return finish("SAVED!", L.shortName(M.opp.name) + " keeper holds it", false);
      }
    }
    // control / interception
    if (b.z < 1.7) {
      for (var i = 0; i < P.def.length; i++) {
        var d = P.def[i]; if (d.role === "gk") continue;
        if (dist(d, b) < 0.85 && (spd < 8 || roll(b, "d" + i, 0.25))) return finish("INTERCEPTED", "Cut out by the defence", false);
      }
      for (var j = 0; j < P.att.length; j++) {
        var m = P.att[j];
        if (m === b.lastKicker && b.kickT < 0.35) continue;
        if (dist(m, b) < 1.3 && (spd < 20 || roll(b, "a" + j, 0.7))) { P.carrier = m; b.owner = m; m.face = 1; Snd.tone(330, 0.05, "triangle", 0.06); return; }
      }
    }
    if (spd < 0.4 && b.z === 0) {
      var nd = nearest(P.def, b), na = nearest(P.att, b);
      if (nd && dist(nd, b) < dist(na, b) && dist(nd, b) < 1.2) return finish("LOST", "Loose ball recovered by defence", false);
    }
  }

  // one chance per player per kick to control a fast-moving ball
  function roll(b, key, p) { b.rolls = b.rolls || {}; if (key in b.rolls) return false; b.rolls[key] = Math.random() < p; return b.rolls[key]; }

  function flash(t) { M.P.flash = { text: t, t: 0.9 }; }

  function goal() {
    var P = M.P, scorer = P.ball.lastKicker ? P.ball.lastKicker.ref : null;
    if (!scorer || scorer.ghost) scorer = L.bestXI(G.squad, G.lineup).FWD[0] || L.bestXI(G.squad, G.lineup).MID[0];
    L.recordUserGoal(G, M, M.cur, scorer);
    Snd.goal();
    P.confetti = [];
    for (var i = 0; i < 90; i++) P.confetti.push({ x: Math.random() * BW, y: -Math.random() * BH, v: 30 + Math.random() * 60, c: L.pick([M.user.kit[0], M.user.kit[1], "#fff", "#f2d024"]) });
    finish("GOAL!", L.shortName(scorer.name) + " scores!", true, 2.6);
  }

  function finish(big, small, good, t) {
    var P = M.P; if (P.over) return;
    P.over = true; P.overT = t || 1.6; P.result = { big: big, small: small, good: good };
    if (!good) Snd.miss();
    if (!good) M.log.push({ min: M.cur.min, side: "U", text: small });
    input.mode = null;
  }

  function endPossession() { M.state = "ticker"; M.wait = 0.4; M.idx++; }

  // ---------- match flow ----------
  function start(game, done) {
    G = game; onDone = done;
    M = L.prepareMatch(G);
    var homeC = M.home ? M.user : M.opp, awayC = M.home ? M.opp : M.user;
    M.homeC = homeC; M.awayC = awayC;
    M.kits = kits(homeC, awayC);
    stadium = buildStadium(homeC, awayC);
    M.state = "intro"; M.clock = 0; M.cam = { x: PL / 2, y: PW / 2 }; M.wait = 0; M.banner = null;
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop);
    return M;
  }

  function tap() {
    if (!M) return;
    if (M.state === "intro") { Snd.init(); Snd.whistle(); M.state = "ticker"; M.wait = 0.3; }
    else if (M.state === "ready") { M.state = "play"; setupPossession(); }
    else if (M.state === "banner") { M.wait = 0; }
    else if (M.state === "ft") { finishUp(); }
  }

  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    update(dt); render();
    if (M && M.state !== "done") raf = requestAnimationFrame(loop);
  }

  function update(dt) {
    if (!M) return;
    if (M.state === "play") { var steps = 2; for (var i = 0; i < steps; i++) step(dt / steps); if (M.P.flash) M.P.flash.t -= dt; if (M.P.confetti) M.P.confetti.forEach(function (c) { c.y += c.v * dt; }); return; }
    if (M.state === "ticker") {
      M.wait -= dt; if (M.wait > 0) return;
      var ev = M.events[M.idx];
      var target = ev ? ev.min : 90;
      M.clock = Math.min(target, M.clock + dt * 45);
      M.cam.x += (PL / 2 - M.cam.x) * dt; M.cam.y += (PW / 2 - M.cam.y) * dt;
      if (M.clock >= target) {
        if (!ev) { M.state = "ft"; Snd.whistle(); return; }
        M.cur = ev;
        if (ev.side === "O") {
          var r = L.resolveOppAttack(G, M, ev);
          M.banner = { title: ev.min + "'  " + M.opp.name.toUpperCase() + " ATTACK", text: r.text, bad: r.goal };
          if (r.goal) Snd.noise(0.8, 0.12); else Snd.tone(440, 0.08);
          M.state = "banner"; M.wait = r.goal ? 2.4 : 1.6; M.idx++;
        } else { M.state = "ready"; }
      }
      return;
    }
    if (M.state === "banner") { M.wait -= dt; if (M.wait <= 0) { M.state = "ticker"; M.wait = 0.2; } }
  }

  function simAttack() {
    if (!M || (M.state !== "ready" && M.state !== "play")) return;
    var ev = M.cur, g = L.simUserAttack(G, M, ev);
    M.banner = { title: ev.min + "'  " + M.user.name.toUpperCase() + " ATTACK (SIM)", text: M.log[M.log.length - 1].text, good: g };
    M.state = "banner"; M.wait = 1.6; M.idx++;
    if (g) Snd.goal();
  }
  function simRest() {
    if (!M || M.state === "done") return;
    if (M.state === "intro") Snd.init();
    if ((M.state === "ready" || M.state === "play") && M.cur) { L.simUserAttack(G, M, M.cur); M.idx++; }
    while (M.idx < M.events.length) {
      var ev = M.events[M.idx]; M.cur = ev;
      if (ev.side === "O") L.resolveOppAttack(G, M, ev); else L.simUserAttack(G, M, ev);
      M.idx++;
    }
    M.clock = 90; M.state = "ft";
  }
  function finishUp() {
    M.state = "done"; cancelAnimationFrame(raf);
    var rep = L.finishMatch(G, M);
    var done = onDone; M = null;
    done(rep);
  }

  // ---------- rendering ----------
  function render() {
    if (!M) return;
    var g = bctx;
    g.fillStyle = "#111"; g.fillRect(0, 0, BW, BH);
    g.drawImage(stadium, Math.round(-(M.cam.x + MX) * S + BW / 2), Math.round(-(M.cam.y + MY) * S + BH / 2));
    if (M.state === "play") renderPlay(g);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, 0, 0, canvas.width, canvas.height);
    renderHud();
  }

  function renderPlay(g) {
    var P = M.P, frame = Math.floor(performance.now() / 120) % 2;
    var ents = P.att.concat(P.def).sort(function (a, b) { return a.y - b.y; });
    // carrier marker
    if (P.carrier) {
      var cp = toBuf(P.carrier.x, P.carrier.y);
      g.fillStyle = "#f2d024"; g.fillRect(cp.x - 1, cp.y - 17, 3, 1); g.fillRect(cp.x, cp.y - 16, 1, 1);
      g.strokeStyle = "rgba(242,208,36,0.6)"; g.beginPath(); g.ellipse(cp.x + 0.5, cp.y, 5, 2, 0, 0, Math.PI * 2); g.stroke();
    }
    ents.forEach(function (e) { drawPlayer(g, e, frame); });
    // ball
    var b = P.ball, bp = toBuf(b.x, b.y);
    g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(bp.x - 1, bp.y, 3, 1);
    var bz = Math.round(b.z * S);
    g.fillStyle = "#ffffff"; g.fillRect(bp.x - 1, bp.y - 2 - bz, 2, 2); g.fillStyle = "#333"; g.fillRect(bp.x, bp.y - 1 - bz, 1, 1);
    // aim guide: dotted path to the target spot
    if (input.mode === "aim" && input.ptr && P.carrier) {
      var a = aimVector(input.ptr), c = P.carrier;
      var col = a.shot ? "#ff4040" : a.loft ? "#f2d024" : "#7CFC00";
      var tx = a.shot ? PL : a.tx, ty = a.ty, L2 = Math.hypot(tx - c.x, ty - c.y);
      g.fillStyle = col;
      for (var s = 1; s < L2; s += 1.4) {
        var f = s / L2, q = toBuf(c.x + (tx - c.x) * f, c.y + (ty - c.y) * f);
        var lift = a.loft ? Math.sin(f * Math.PI) * Math.min(30, L2 * 0.6) : 0;
        g.fillRect(q.x, q.y - 1 - lift, 1, 1);
      }
      var tp = toBuf(tx, ty);
      g.strokeStyle = col; g.beginPath(); g.ellipse(tp.x + 0.5, tp.y + 0.5, 4, 2, 0, 0, Math.PI * 2); g.stroke();
      var lab = a.shot ? "SHOOT" : a.loft ? "LOFT" : "PASS";
      g.font = "bold 7px monospace"; g.fillStyle = "#000"; g.fillText(lab, tp.x + 6, tp.y - 3); g.fillStyle = col; g.fillText(lab, tp.x + 5, tp.y - 4);
    }
    if (P.confetti) P.confetti.forEach(function (c) { g.fillStyle = c.c; g.fillRect(c.x | 0, c.y | 0, 2, 2); });
  }

  function txt(s, x, y, size, col, align, shadow) {
    ctx.font = size + "px 'Press Start 2P', monospace"; ctx.textAlign = align || "left"; ctx.textBaseline = "top";
    if (shadow !== false) { ctx.fillStyle = "#000"; ctx.fillText(s, x + 2, y + 2); }
    ctx.fillStyle = col || "#fff"; ctx.fillText(s, x, y);
  }
  function box(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

  function renderHud() {
    var W = canvas.width, H = canvas.height, hc = M.homeC, ac = M.awayC, k = M.kits;
    var hs = M.home ? M.us : M.them, as = M.home ? M.them : M.us;
    box(W / 2 - 170, 8, 340, 40, "rgba(0,0,0,0.75)");
    box(W / 2 - 162, 16, 14, 24, k.home.shirt); box(W / 2 + 148, 16, 14, 24, k.away.shirt);
    txt(hc.id, W / 2 - 140, 20, 16, "#fff"); txt(ac.id, W / 2 + 140, 20, 16, "#fff", "right");
    txt(hs + " - " + as, W / 2, 20, 18, "#f2d024", "center");
    var min = Math.floor(M.state === "play" || M.state === "ready" ? M.cur.min : M.clock);
    var attacksLeft = M.events.slice(M.idx).filter(function (e) { return e.side === "U"; }).length;
    box(W / 2 - 170, 50, 340, 22, "rgba(0,0,0,0.6)");
    txt(min + "'", W / 2 - 160, 55, 11, "#9fe");
    txt("YOUR ATTACKS LEFT: " + attacksLeft, W / 2 + 160, 56, 9, "#9fe", "right");

    if (M.state === "intro") {
      box(0, H / 2 - 110, W, 220, "rgba(0,0,0,0.75)");
      txt("MATCHDAY " + (G.round + 1), W / 2, H / 2 - 92, 14, "#9fe", "center");
      txt(hc.name.toUpperCase(), W / 2, H / 2 - 56, 22, k.home.shirt === "#FFFFFF" ? "#fff" : lighten(k.home.shirt), "center");
      txt("VS", W / 2, H / 2 - 22, 14, "#fff", "center");
      txt(ac.name.toUpperCase(), W / 2, H / 2 + 6, 22, lighten(k.away.shirt), "center");
      txt(hc.ground, W / 2, H / 2 + 44, 10, "#ccc", "center");
      txt("TAP TO KICK OFF", W / 2, H / 2 + 72, 12, blink() ? "#f2d024" : "#a88d10", "center");
    }
    if (M.state === "ready") {
      box(0, H / 2 - 70, W, 140, "rgba(0,0,0,0.7)");
      txt(M.cur.min + "'  YOUR ATTACK!", W / 2, H / 2 - 50, 20, "#7CFC00", "center");
      txt("Drag FROM your player to a spot: pass there, long ones are lofted. Aim in the goal to SHOOT", W / 2, H / 2 - 8, 9, "#fff", "center");
      txt("Hold anywhere else (or WASD / arrows) to run", W / 2, H / 2 + 10, 9, "#fff", "center");
      txt("TAP TO START", W / 2, H / 2 + 40, 12, blink() ? "#f2d024" : "#a88d10", "center");
    }
    if (M.state === "banner" && M.banner) {
      box(0, H / 2 - 50, W, 100, "rgba(0,0,0,0.78)");
      txt(M.banner.title, W / 2, H / 2 - 34, 12, "#9fe", "center");
      txt(M.banner.text, W / 2, H / 2 + 2, 13, M.banner.bad ? "#ff5050" : M.banner.good ? "#7CFC00" : "#fff", "center");
    }
    if (M.state === "ticker") {
      box(W / 2 - 160, H - 50, 320, 34, "rgba(0,0,0,0.6)");
      txt("… " + Math.floor(M.clock) + "' …", W / 2, H - 42, 12, "#ccc", "center");
    }
    if (M.state === "play") {
      var P = M.P;
      var left = Math.max(0, P.limit - P.t);
      box(16, 84, 150, 14, "rgba(0,0,0,0.6)"); box(18, 86, 146 * left / P.limit, 10, left < 4 ? "#ff5050" : "#7CFC00");
      txt(P.counter ? "COUNTER!" : "ATTACK", 18, 104, 10, "#fff");
      if (P.carrier) txt(L.shortName(P.carrier.ref.name) + "  " + "★".repeat(Math.floor(L.stars(P.carrier.ref.ovr))), 18, H - 26, 10, "#f2d024");
      if (P.flash && P.flash.t > 0) txt(P.flash.text, W / 2, 110, 22, "#f2d024", "center");
      if (P.over && P.result) {
        txt(P.result.big, W / 2, H / 2 - 40, P.result.good ? 44 : 30, P.result.good ? (blink() ? "#f2d024" : "#fff") : "#ff5050", "center");
        txt(P.result.small, W / 2, H / 2 + 16, 12, "#fff", "center");
      }
    }
    if (M.state === "ft") {
      box(0, H / 2 - 90, W, 180, "rgba(0,0,0,0.8)");
      txt("FULL TIME", W / 2, H / 2 - 70, 22, "#f2d024", "center");
      txt(hc.id + "  " + hs + " - " + as + "  " + ac.id, W / 2, H / 2 - 30, 22, "#fff", "center");
      var ours = M.scorers.filter(function (s) { return s.side === "U"; }).map(function (s) { return L.shortName(s.name) + " " + s.min + "'"; }).join(", ");
      txt(ours ? "⚽ " + ours : "", W / 2, H / 2 + 10, 9, "#7CFC00", "center");
      txt("TAP TO CONTINUE", W / 2, H / 2 + 52, 12, blink() ? "#f2d024" : "#a88d10", "center");
    }
  }
  function blink() { return Math.floor(performance.now() / 400) % 2 === 0; }
  function lighten(h) { return hexDist(h, "#000000") < 200 ? "#dddddd" : h; }

  return { debug: function () { return M; }, init: init, start: start, simAttack: simAttack, simRest: simRest, tap: tap, sound: Snd, state: function () { return M && M.state; } };
})();
