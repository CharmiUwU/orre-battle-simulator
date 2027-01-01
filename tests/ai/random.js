/* Thousands of random situations: every answer, also the one at once (`quick`), has to be one that the game takes.
 *     node random.js [--count 2000] [--seed 1] [--data FOLDER] [--rounds 60]
 * FOLDER: where the simulator's species.json and the others are; without it a small sample is used. --rounds: how often the strengths that
 * look ahead may do so; 0: as long as in the game. Prints how many were answered, how long that took (the answers at once come last),
 * and every answer that would be refused. */
'use strict';
const { make } = require('./sample.js'), { Scene, refusals } = require('./scene.js');
const AI = require('../../ui/js/logic/ai.js');

const words = process.argv.slice(2), option = (name, value) => { const i = words.indexOf('--' + name); return i < 0 ? value : words[i + 1]; };
const count = +option('count', 2000), rounds = +option('rounds', 60) || undefined, folder = option('data', '');
let state = +option('seed', 1);
const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
const pick = array => array[Math.floor(random() * array.length)];
const chance = p => random() < p;

const data = folder ? require('./files.js').open(folder) : make();
const TYPES = 'normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' ');
const moves = data.ids('moves').filter(id => id !== 'struggle'), items = data.ids('items'), abilities = data.ids('abilities');
const species = data.add ? [] : data.ids('species').filter(id => !data.species(id).battleOnly);
const STATUS = ['none', 'none', 'none', 'none', 'burn', 'paralysis', 'poison', 'toxic', 'sleep', 'freeze'];

function member(first) {
  const known = [];
  while (known.length < 1 + Math.floor(random() * 4)) { const m = pick(moves); if (!known.includes(m)) known.push(m); }
  const pp = {};
  for (const m of known) if (chance(0.15)) pp[m] = 0; else if (chance(0.2)) pp[m] = 1;
  const named = species.length ? { is: pick(species) } : {};
  const about = { ...named, types: chance(0.5) ? pick(TYPES) : pick(TYPES) + ' ' + pick(TYPES), stats: [0, 0, 0, 0, 0, 0].map(() => 30 + Math.floor(random() * 120)), moves: known, pp,
    ability: pick(abilities), item: chance(0.7) ? pick(items) : '', level: chance(0.7) ? 50 : 1 + Math.floor(random() * 100), hp: first ? 0.01 + random() * 0.99 : chance(0.25) ? 0 : random(),
    status: pick(STATUS), gender: pick(['M', 'F', 'N']) };
  if (chance(0.3)) about.boosts = { atk: Math.floor(random() * 13) - 6, spe: Math.floor(random() * 13) - 6, def: Math.floor(random() * 5) - 2 };
  if (chance(0.2)) about.disabled = [pick(known)];
  if (chance(0.15)) about.trapped = true;
  if (chance(0.1)) about.sub = true;
  const megas = named.is ? data.species(named.is).mega : [];
  if (megas.length) { about.item = megas[0].stone || ''; about.can_mega = chance(0.7); }
  else if (data.add && chance(0.15)) { about.mega = [{ stone: 'testite', id: data.add('mega' + Math.floor(random() * 1e9), { types: pick(TYPES), stats: [80, 120, 100, 120, 100, 110] }) }]; about.item = 'testite'; about.can_mega = true; }
  else if (chance(0.15)) about.can_zmove = known.filter(() => chance(0.6)).concat(known[0]);
  if (chance(0.2)) about.can_dynamax = true; else if (chance(0.1)) { about.dynamaxed = 1 + Math.floor(random() * 3); about.can_mega = false; about.can_zmove = false; }
  return about;
}

/* which slots of the team may use which special move: often everybody, sometimes a few or none */
function special(size) {
  if (chance(0.5)) return null;
  const some = () => Array.from({ length: size }, (_, i) => i).filter(() => chance(0.3)), out = {};
  for (const kind of ['mega', 'zmove', 'dynamax']) if (chance(0.85)) out[kind] = some();
  return out;
}
/* an answer that uses what its slot may not */
function overstepped(kept, requests, answers, party) {
  const out = [];
  for (const { id, action } of answers) for (const kind of ['mega', 'zmove', 'dynamax']) {
    const r = requests.find(x => x.id === id), slot = party.find(m => m.pos === r.pos);
    if (action[kind] && kept && kept[kind] && !kept[kind].includes(slot.entry)) out.push(`${kind} is not for slot ${slot.entry}`);
  }
  return out;
}

function swap(side, requests, p, q) {
  const other = pos => (pos === p ? q : pos === q ? p : pos);
  for (const m of side.party) m.pos = other(m.pos);
  side.party.sort((x, y) => x.pos - y.pos);
  side.active = side.active.map(other);
  for (const r of requests) {
    if (r.pos !== undefined) r.pos = other(r.pos);
    r.switches = r.switches.map(other).sort();
    for (const m of r.moves) if (m.revive_targets) m.revive_targets = m.revive_targets.map(other);
  }
}

let wrong = 0, asked = 0, troubles = 0;
const spent = [0, 0, 0, 0, 0], most = [0, 0, 0, 0, 0];
for (let i = 0; i < count; i++) {
  const doubles = chance(0.5), scene = new Scene(data), team = () => { const n = 1 + Math.floor(random() * 6); return Array.from({ length: n }, (_, k) => member(k < 2)); };
  const made = scene.make({ mine: team(), foe: team(), doubles, side: chance(0.5) ? 1 : 0, turn: 1 + Math.floor(random() * 20), weather: pick(['none', 'none', 'sun', 'rain', 'sandstorm', 'hail', 'weather6']),
    terrain: pick(['none', 'none', 'electric', 'grassy', 'misty', 'psychic']), conditions: [{ stealthrock: +chance(0.2), tailwind: chance(0.1) ? 3 : 0 }, { spikes: Math.floor(random() * 4), reflect: chance(0.1) ? 3 : 0 }] });
  const forced = chance(0.15) && made.state.sides[made.side].party.some(m => m.hp > 0 && !m.out);
  const requests = forced ? [scene.change(made.state, made.side)] : made.requests;
  const party = made.state.sides[made.side].party, kept = special(party.length);
  /* members change places in a battle: `pos` moves, `entry` stays */
  if (chance(0.5) && party.length > 1) swap(made.state.sides[made.side], requests, Math.floor(random() * party.length), Math.floor(random() * party.length));
  for (let level = 0; level < 4; level++) for (const way of ['quick', 'choose']) {
    const memory = {}, before = JSON.stringify(memory), start = process.hrtime.bigint();
    const answers = AI[way]({ state: made.state, requests, side: made.side, format: made.format, level, seed: i, memory, special: kept, rules: {}, rounds });
    const ms = Number(process.hrtime.bigint() - start) / 1e6, k = way === 'quick' ? 4 : level;
    spent[k] += ms; most[k] = Math.max(most[k], ms);
    asked++;
    if (AI.trouble) { if (++troubles <= 5) console.log(`situation ${i}, strength ${level}: ${AI.trouble.stack}`); }
    const why = refusals(requests, answers).concat(overstepped(kept, requests, answers, party));
    if (way === 'quick' && JSON.stringify(memory) !== before) why.push('the memory has changed');
    if (why.length) { wrong++; console.log(`situation ${i}, strength ${level}, ${way}: ${why.join(', ')}\n  ${JSON.stringify(answers)}\n  ${JSON.stringify(requests)}`); }
  }
}
console.log(`${asked} answers, ${wrong} refused, ${troubles} errors; ms per answer (mean, longest) by strength: ${spent.map((s, k) => (s / count / (k === 4 ? 4 : 1)).toFixed(2) + ' ' + most[k].toFixed(0)).join(' | ')}`);
process.exitCode = wrong || troubles ? 1 : 0;
