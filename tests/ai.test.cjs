'use strict';
/* The computer opponent: node --test tests/ai.test.cjs
 * With ORRE_SIM_DIR=.../simulator (a finished simulator folder) also with everything that is in the games.
 * More of the same: tests/ai/random.js (random situations) and tests/ai/arena.js (the strengths against each other). */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const AI = require('../ui/js/logic/ai.js'), See = require('../ui/js/logic/ai-see.js'), Rules = require('../ui/js/logic/ai-rules.js');
const { Scene, refusals } = require('./ai/scene.js');
const situations = require('./ai/situations.js');
const scene = new Scene(require('./ai/sample.js').make());

const words = text => String(text).split(' ');

/* what is wrong with these answers in this situation; '' if nothing is */
function wrong(s, made, answers) {
  const refused = refusals(made.requests, answers);
  if (refused.length) return refused.join(', ');
  const actions = answers.map(({ action }, k) => {
    const team = s.mine, m = action.type === 'move' && action.slot >= 0 ? words(team[made.requests[k].pos].moves)[action.slot] : undefined;
    return Object.assign({}, action, m ? { move: m } : {});
  });
  const told = JSON.stringify(actions);
  if (s.right && !s.right(actions)) return told;
  for (const [k, want] of (s.both || [s]).entries()) {
    const a = actions[k];
    const fine = (want.move === undefined || words(want.move).includes(a.move)) && (want.not === undefined || !words(want.not).includes(a.move)) &&
      (want.to === undefined || want.to.includes(a.pos)) && (!want.stays || a.type === 'move') && (want.aim === undefined || a.target === want.aim) &&
      (want.mega === undefined || !!a.mega === want.mega) && (want.z === undefined || !!a.zmove === want.z) && (want.max === undefined || !!a.dynamax === want.max);
    if (!fine) return told;
  }
  return '';
}

function ask(s, level, seed, way = 'choose') {
  const made = scene.make(s);
  if (s.change) made.requests = made.state.sides[0].active.map(() => scene.change(made.state, 0)).slice(0, made.requests.length);
  const rules = { mega: s.mine.some(m => m.can_mega), zmove: s.mine.some(m => m.can_zmove), dynamax: s.mine.some(m => m.can_dynamax) };
  const answers = AI[way](Object.assign(made, { level, seed, rules, memory: {}, ms: 1e6, rounds: level === 3 ? 1500 : 400 }));
  assert.equal(AI.trouble, null, AI.trouble && AI.trouble.stack);
  return wrong(s, made, answers);
}

for (const s of situations) {
  test(s.name, () => {
    const mistakes = [];
    let asked = 0;
    for (let level = s.from; level <= 3; level++) {
      for (let seed = 1; seed <= (level < 2 ? 12 : 4); seed++) { asked++; const w = ask(s, level, seed); if (w) mistakes.push(`strength ${level}, seed ${seed}: ${w}`); }
    }
    assert.ok(s.mostly ? mistakes.length < asked / 2 : !mistakes.length, mistakes.slice(0, 4).join('; '));
  });
}

test('an answer at once takes the Mega Evolution, unless that costs the fight', () => {
  for (const s of situations.filter(x => x.mega !== undefined)) for (let level = 2; level <= 3; level++) for (let seed = 1; seed <= 6; seed++) assert.equal(ask(s, level, seed, 'quick'), '', s.name);
});

test('Quark Drive raises the best stat on Electric Terrain, and after a Booster Energy until its Pokemon leaves', () => {
  const pair = [{ types: 'steel psychic', stats: [90, 72, 100, 122, 108, 98], ability: 'quarkdrive', moves: 'psychic' }, { types: 'water', stats: [80, 80, 80, 80, 80, 80], moves: 'surf' }];
  const seen = (about, memory, ...messages) => {
    const { state } = scene.make(Object.assign({ mine: [pair[1]], foe: pair, match: 'drive' }, about));
    const m = See.look(state, 0, See.remember(memory, state, messages), { level: 3 }).sides[1].mons[0];
    return m.paradox;
  };
  const out = { mine: [pair[1]], foe: [pair[0], Object.assign({ out: true }, pair[1])] }, memory = {};
  assert.equal(seen({}, {}), 0);
  assert.equal(seen({ terrain: 'electric' }, {}), 3);
  assert.equal(seen({}, memory, "CPU's MON used its BOOSTER ENERGY!"), 3);
  assert.equal(seen({ turn: 3 }, memory), 3);
  assert.equal(seen(Object.assign({ turn: 4 }, out), memory), 0);
  assert.equal(seen({ turn: 5 }, memory), 0);
});

test('of the other side it knows what the battle has shown, and no more', () => {
  const one = { types: 'fire', stats: [90, 90, 90, 90, 90, 90], item: 'leftovers', moves: 'flamethrower overheat' };
  const after = (text, big) => {
    const { state } = scene.make({ mine: [one], foe: [Object.assign({ pp: { overheat: 1 } }, one)] }), [mine, foe] = state.sides.map(s => s.party[0]);
    foe.dynamaxed = !!big;
    const { item, moves, behind } = See.remember({}, state, text ? [text(mine.species, foe.species)] : []).seen[1][0];
    return { item, moves: Object.keys(moves), behind: Object.keys(behind).map(Number) };
  };
  assert.deepEqual(after(), { item: null, moves: ['overheat'], behind: [] });
  /* its own Leftovers say nothing about those of the other side */
  assert.equal(after(mine => `RED's ${mine}'s\nLEFTOVERS restored its HP a little!`).item, null);
  assert.equal(after((mine, foe) => `BLUE's ${foe}'s\nLEFTOVERS restored its HP a little!`).item, 'leftovers');
  /* a Max Move only tells the type */
  assert.deepEqual(after(null, true), { item: null, moves: [], behind: [Rules.typeOf('fire')] });
});

test('two that cannot be hurt by turns do not change places for ever', () => {
  /* Psychic does nothing to the one, Thunderbolt nothing to the other */
  const pair = [{ types: 'dark flying', stats: [110, 65, 105, 55, 95, 80], moves: 'foulplay bravebird toxic roost' }, { types: 'ground ghost', stats: [89, 124, 80, 55, 80, 55], moves: 'earthquake stoneedge shadowclaw stealthrock' }];
  const foe = { types: 'psychic', stats: [90, 60, 80, 130, 90, 110], moves: 'psychic thunderbolt', pp: { psychic: 5, thunderbolt: 5 } };
  for (let level = 2; level <= 3; level++) {
    const memory = {};
    let out = 0, row = 0, done = '';
    for (let turn = 2; turn < 9; turn++) {
      const made = scene.make({ mine: pair.map((m, i) => Object.assign({ out: i === out }, m)), foe: [foe], turn, match: 'to and fro' });
      const [{ action }] = AI.choose(Object.assign(made, { level, seed: turn, rules: {}, memory, ms: 1e6, rounds: 200 }));
      assert.equal(AI.trouble, null, AI.trouble && AI.trouble.stack);
      row = action.type === 'switch' ? row + 1 : 0;
      if (row) out = 1 - out;
      done += row ? 'changes ' : 'attacks ';
      assert.ok(row < 3, `strength ${level}: ${done}`);
    }
    assert.match(done, /changes/);      /* (it still does so when that is better) */
  }
});

test('the Z-Moves that belong to one Pokemon have their own power', () => {
  const one = [{ types: 'psychic', stats: [100, 100, 100, 100, 100, 100], moves: 'psychic stoneedge' }];
  const { state } = scene.make({ mine: one, foe: one, match: 'crystals' });
  const F = See.look(state, 0, See.remember({}, state, []), { level: 3 }), a = F.sides[0].mons[0], d = F.sides[1].mons[0];
  const hit = (item, move, more) => {
    a.item = item;
    const mv = Rules.move(move);
    return Rules.damage(F, a, d, mv, Object.assign({ roll: 100, z: Rules.zPower(mv) }, more));
  };
  assert.equal(hit('mewniumz', 'psychic'), hit('psychiumz', 'psychic', { z: 185 }));
  assert.equal(hit('lycaniumz', 'stoneedge'), hit('rockiumz', 'stoneedge', { z: 190 }));
  assert.equal(hit('tapuniumz', 'psychic'), Math.floor(d.hp * 3 / 4));
  assert.equal(hit('tapuniumz', 'psychic', { through: true }), Math.floor((Math.floor(d.hp * 3 / 4) * 1024 + 2047) / 4096));
  assert.equal(hit('eeviumz', 'psychic'), 0);
});

const data = process.env.ORRE_SIM_DIR ? ['--data', path.join(process.env.ORRE_SIM_DIR, 'data')] : [];
/* a program of tests/ai that ends with an error when something was refused or went wrong */
const run = (file, ...words) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(__dirname, 'ai', file), ...words, ...data], { encoding: 'utf8' });
  assert.equal(status, 0, (stdout + stderr).slice(0, 2000));
};
test('the game takes every answer in random situations', () => run('random.js', '--count', '400', '--rounds', '30'));
for (const format of ['singles', 'doubles']) {
  test(`whole battles, ${format}`, { skip: data.length ? false : 'ORRE_SIM_DIR is not set' }, () => run('arena.js', '3', '1', '--games', '4', '--size', '6', '--rounds', '60', ...(format === 'doubles' ? ['--doubles'] : [])));
}
