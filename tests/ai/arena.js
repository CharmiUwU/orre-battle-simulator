/* Lets two strengths of the computer opponent play each other.
 *     node arena.js FIRST SECOND --data FOLDER [--games 100] [--doubles] [--size 4] [--seed 1] [--ms N] [--rounds N] [--show] [--untold]
 * Every pair of random teams is played twice, with the teams changed over. FOLDER: where the simulator's species.json and the others are. --ms, --rounds: how
 * long, how often a strength that looks ahead may do so, one number for both or two as in 3000,400 (--rounds makes a result repeatable). --untold: the state leaves out what the game's plain state leaves
 * out (screens, hazards, conditions). Prints the share of wins of FIRST and how sure that is. */
'use strict';
const words = process.argv.slice(2), levels = [+words[0], +words[1]];
const option = (name, value) => { const i = words.indexOf('--' + name); return i < 0 ? value : words[i + 1]; };
const has = name => words.includes('--' + name), each = name => { const [x, y] = String(option(name, '')).split(','); return [x, y || x].map(n => +n || undefined); };

require('./files.js').open(option('data', '.'));
const { Match, randomTeam } = require('./match.js'), AI = require('../../ui/js/logic/ai.js');

const games = +option('games', 100), ms = each('ms'), rounds = each('rounds'), size = +option('size', 4), seed = +option('seed', 1), doubles = has('doubles'), format = doubles ? 'doubles' : 'singles';
let points = 0, played = 0, turns = 0, refused = 0;
const spent = [0, 0], asked = [0, 0], most = [0, 0], troubles = new Map();
for (let g = 0; g < games; g++) {
  const teams = [0, 1].map(s => randomTeam({ format, size, seed: [seed, g >> 1, s].join() }));
  if (g & 1) teams.reverse();
  const match = new Match(teams, { doubles, seed: seed * 7919 + g, log: has('show'), told: !has('untold') });
  for (let s = 0; s < 2; s++) {
    const memory = {};
    match.players[s] = question => {
      const start = process.cpuUsage();
      const answers = AI.choose(Object.assign(question, { level: levels[s], seed: seed * 31 + g, memory, ms: ms[s], rounds: rounds[s] }));
      const { user, system } = process.cpuUsage(start), took = (user + system) / 1000;
      spent[s] += took; asked[s]++; most[s] = Math.max(most[s], took);
      if (AI.trouble) { const what = String(AI.trouble.stack).split('\n').slice(0, 3).join(' '); troubles.set(what, (troubles.get(what) || 0) + 1); }
      return answers;
    };
  }
  const w = match.play();
  played++; turns += match.count; refused += match.refused.length;
  points += w === 0 ? 1 : w === 2 ? 0.5 : 0;
  if (match.refused.length) console.log('refused:', JSON.stringify(match.refused[0]));
  if (has('show')) console.log(match.log.join('\n') + `\n== ${w === 2 ? 'nobody' : 'side ' + w} wins\n`);
}
const share = points / played, wide = 1.96 * Math.sqrt(Math.max(0.0001, share * (1 - share)) / played);
console.log(`${levels[0]} against ${levels[1]} (${format}, ${size} each): ${(100 * share).toFixed(1)} % of ${played} (+-${(100 * wide).toFixed(1)}), ${(turns / played).toFixed(1)} turns, ` +
  `ms a choice ${spent.map((x, s) => (x / Math.max(1, asked[s])).toFixed(1) + ' (most ' + most[s].toFixed(0) + ')').join(' / ')}, ${refused} refused`);
for (const [what, n] of troubles) console.log(`${n} times: ${what}`);
process.exitCode = refused || troubles.size ? 1 : 0;
