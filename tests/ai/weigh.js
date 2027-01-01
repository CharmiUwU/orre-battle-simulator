/* How much each thing in a position counts: makes the numbers of WEIGHTS in ai-worth.js anew.
 *     node weigh.js --data FOLDER [--games 300] [--doubles] [--seed 1] [--rounds 60]
 * The computer opponent plays itself with random teams. Every position is kept with the result of its battle, and the weights are fitted
 * to them (logistic regression, drawn a little towards the weights in use). Prints how well both foretell battles that they were not fitted
 * to (the smaller the better), and the new weights. FOLDER: where the simulator's species.json and the others are. --rounds: how far the
 * players look ahead. Some hundred battles give a rough idea; weights that are to be kept need 1500 or more. */
'use strict';
const words = process.argv.slice(2);
const option = (name, value) => { const i = words.indexOf('--' + name); return i < 0 ? value : words[i + 1]; };
require('./files.js').open(option('data', '.'));
const L = '../../ui/js/logic/';
const { Match, randomTeam } = require('./match.js'), AI = require(L + 'ai.js'), R = require(L + 'ai-rules.js'), Battle = require(L + 'ai-battle.js'), Worth = require(L + 'ai-worth.js');

const games = +option('games', 300), seed = +option('seed', 1), rounds = +option('rounds', 60), doubles = words.includes('--doubles'), format = doubles ? 'doubles' : 'singles';
const PARTS = 5, DRAWN = 1e-3, LONG = 150;

/* ---- positions ---- */

const rows = [];                     /* { x: what counts, y: 1 if side 0 has won, game } */
const random = R.dice(R.mix(seed, 'weigh'));
for (let game = 0; game < games; game++) {
  const size = 2 + Math.floor(random() * 5) + (doubles ? 1 : 0), rules = { mega: random() < 0.75, zmove: random() < 0.6, dynamax: random() < 0.6 };
  const teams = [size, random() < 0.2 ? size - 1 : size].map((n, s) => randomTeam(Object.assign({ format, size: Math.min(6, n), seed: [seed, game, s].join() }, rules)));
  const match = new Match(teams, { doubles, seed: seed * 7919 + game, rules }), seen = [];
  for (let s = 0; s < 2; s++) { const memory = {}; match.players[s] = question => AI.choose(Object.assign(question, { level: 2, seed: game * 2 + s, memory, rounds, ms: 1e6 })); }
  match.start();
  while (Battle.winner(match.F) < 0 && match.count < LONG) { seen.push(Array.from(Worth.features(match.F, Worth.table(match.F)))); match.turn(); }
  const winner = Battle.winner(match.F);
  if (winner >= 0) for (const x of seen) rows.push({ x, y: winner === 0 ? 1 : winner === 2 ? 0.5 : 0, game });
}

/* ---- the fit ---- */

const chance = (w, x) => { let z = 0; for (let k = 0; k < w.length; k++) z += w[k] * x[k]; return 1 / (1 + Math.exp(-z)); };
const surprise = (w, set) => set.reduce((n, r) => { const p = Math.min(1 - 1e-9, Math.max(1e-9, chance(w, r.x))); return n - r.y * Math.log(p) - (1 - r.y) * Math.log(1 - p); }, 0) / set.length;

/* Newton's steps towards the weights that are surprised least, `old` being where they are drawn to */
function fit(set, old) {
  const n = old.length, w = old.slice();
  for (let step = 0; step < 30; step++) {
    const rest = new Float64Array(n), bend = Array.from({ length: n }, () => new Float64Array(n + 1));
    for (const r of set) {
      const p = chance(w, r.x), v = Math.max(1e-6, p * (1 - p));
      for (let k = 0; k < n; k++) if (r.x[k]) { rest[k] += (p - r.y) * r.x[k]; for (let l = 0; l < n; l++) bend[k][l] += v * r.x[k] * r.x[l]; }
    }
    for (let k = 0; k < n; k++) { bend[k][k] += DRAWN * set.length; bend[k][n] = rest[k] + DRAWN * set.length * (w[k] - old[k]); }
    const move = solve(bend);
    for (let k = 0; k < n; k++) w[k] -= move[k];
    if (Math.max(...move.map(Math.abs)) < 1e-6) break;
  }
  return w;
}
/* the solution of as many equations as there are rows, the right side in the last column */
function solve(rows) {
  const n = rows.length;
  for (let c = 0; c < n; c++) {
    let top = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[top][c])) top = r;
    [rows[c], rows[top]] = [rows[top], rows[c]];
    for (let r = 0; r < n; r++) if (r !== c && rows[r][c]) { const f = rows[r][c] / rows[c][c]; for (let k = c; k <= n; k++) rows[r][k] -= f * rows[c][k]; }
  }
  return rows.map((r, c) => r[n] / r[c]);
}

const used = Worth.WEIGHTS[format];
let before = 0, after = 0;
for (let part = 0; part < PARTS; part++) {
  const away = rows.filter(r => r.game % PARTS === part), w = fit(rows.filter(r => r.game % PARTS !== part), used);
  before += surprise(used, away) * away.length / rows.length; after += surprise(w, away) * away.length / rows.length;
}
console.log(`${format}: ${rows.length} positions of ${games} battles; surprise with the weights in use ${before.toFixed(4)}, with new ones ${after.toFixed(4)}`);
const fitted = fit(rows, used);
console.log(Worth.NAMES.map((name, k) => `  ${name.padEnd(12)} ${used[k].toFixed(2).padStart(6)}  ->  ${fitted[k].toFixed(2).padStart(6)}`).join('\n'));
console.log(`    ${format}: [${fitted.map(v => +v.toFixed(2)).join(', ')}]`);
