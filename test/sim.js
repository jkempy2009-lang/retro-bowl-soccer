// Node check: simulate full seasons with all-AI teams and report average finishing stats.
const fs = require("fs"), vm = require("vm");
const ctx = { Math, JSON, console };
vm.createContext(ctx);
for (const f of ["js/data.js", "js/league.js"]) vm.runInContext(fs.readFileSync(f, "utf8").replace(/^var /gm, "this."), ctx);
const L = ctx.L;
const N = +(process.argv[2] || 200), agg = {}, champs = {}, rel = {};
let goals = 0, games = 0, homeW = 0, draws = 0, ptsTop = 0, ptsBottom3 = 0;
for (let s = 0; s < N; s++) {
  const G = L.newGame("HUL", "normal");
  G.clubId = "NONE"; // everyone AI
  for (let r = 0; r < 38; r++) { G.fixtures[r].forEach(m => { L.simMatch(G, m); goals += m.hg + m.ag; games++; if (m.hg > m.ag) homeW++; if (m.hg === m.ag) draws++; }); }
  const t = L.sortedTable(G);
  t.forEach((row, i) => { agg[row.id] = agg[row.id] || { pts: 0, pos: 0 }; agg[row.id].pts += row.pts; agg[row.id].pos += i + 1; });
  champs[t[0].id] = (champs[t[0].id] || 0) + 1; t.slice(17).forEach(r => rel[r.id] = (rel[r.id] || 0) + 1);
  ptsTop += t[0].pts; ptsBottom3 += t[17].pts;
}
Object.keys(agg).sort((a, b) => agg[b].pts - agg[a].pts).forEach(id =>
  console.log(id, "avgPts", (agg[id].pts / N).toFixed(1), "avgPos", (agg[id].pos / N).toFixed(1), "title%", ((champs[id] || 0) * 100 / N).toFixed(0), "rel%", ((rel[id] || 0) * 100 / N).toFixed(0)));
console.log("goals/game", (goals / games).toFixed(2), "home win%", (homeW * 100 / games).toFixed(1), "draw%", (draws * 100 / games).toFixed(1), "champ pts", (ptsTop / N).toFixed(1), "18th pts", (ptsBottom3 / N).toFixed(1));
