'use strict';
/* Search, filters, order and jump marks of the pickers, and a team's types. The whole lists need the files of a finished simulator folder:
 *     ORRE_SIM_DIR=…/Battle-Simulator/simulator node --test tests/pick.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../ui/js/logic/data.js');
const Pick = require('../ui/js/logic/pick.js');

const folder = process.env.ORRE_SIM_DIR;
const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
if (folder) Data.use(Object.assign({ sets: read(path.join(__dirname, '../own/sets.json')) }, ...['species', 'moves', 'items', 'abilities', 'learnsets'].map(name => ({ [name]: read(path.join(folder, 'data', name + '.json')) }))));
const real = (name, fn) => test(name, { skip: folder ? false : 'ORRE_SIM_DIR is not set' }, fn);
const ids = rows => rows.map(r => r.id);

/* made-up Pokémon with the fields of OrreData's entries */
const one = (name, num, types, stats, more) => [Data.toId(name), Object.assign({ name, num, types, stats, abilities: ['blaze'], mega: [], gen: Pick.generation(num), base: Data.toId(name) }, more)];
const ZOO = [
  one('Flabébé', 669, ['fairy'], [44, 38, 39, 61, 79, 42], { evolves: true }),
  one('Mr. Mime', 122, ['psychic', 'fairy'], [40, 45, 65, 100, 120, 90]),
  one('Dragonite', 149, ['dragon', 'flying'], [91, 134, 95, 100, 100, 80], { legend: false }),
  one('Rayquaza', 384, ['dragon', 'flying'], [105, 150, 90, 150, 90, 95], { legend: true, mega: ['rayquazamega'] }),
  one('Rotom', 479, ['electric', 'ghost'], [50, 50, 77, 95, 77, 91]),
  one('Rotom-Wash', 479, ['electric', 'water'], [50, 65, 107, 105, 107, 86], { form: 'Wash', base: 'rotom' }),
  one('Haxorus', 612, ['dragon'], [76, 147, 90, 60, 70, 97]),
  one('Munchlax', 446, ['normal'], [135, 85, 40, 40, 85, 5], { evolves: true }),
];
const LEARNS = { munchlax: ['wish', 'helpinghand'], mrmime: ['lightscreen', 'reflect', 'wish', 'encore', 'taunt', 'followme', 'helpinghand'] };
const zoo = () => Pick.speciesRows(ZOO, { learns: id => LEARNS[id] || [], ability: id => id });

test('names without the hyphens of the files', () => {
  const title = (name, form, kind, base) => Pick.titleOf({ name, form, kind }, { name: base });
  assert.equal(title('Rotom-Wash', 'Wash', undefined, 'Rotom'), 'Rotom Wash');
  assert.equal(title('Charizard-Mega-X', 'Mega-X', 'mega', 'Charizard'), 'Mega Charizard X');
  assert.equal(title('Raichu-Alola', 'Alola', undefined, 'Raichu'), 'Alolan Raichu');
  assert.equal(title('Kyogre-Primal', 'Primal', 'primal', 'Kyogre'), 'Primal Kyogre');
  assert.equal(title('Gengar-Gmax', 'Gmax', 'giant', 'Gengar'), 'Gigantamax Gengar');
  assert.equal(Pick.formOf({ form: 'F' }), 'Female');
});

test('generations by number', () => assert.deepEqual([1, 151, 152, 386, 387, 905, 906, 1025].map(Pick.generation), [1, 1, 2, 3, 4, 8, 9, 9]));

test('search forgives accents, signs and the order of words', () => {
  const find = text => ids(Pick.search(zoo(), text));
  assert.deepEqual(find('flabebe'), ['flabebe']);
  assert.deepEqual(find('FLABÉ'), ['flabebe']);
  assert.deepEqual(find('mr mime'), ['mrmime']);
  assert.deepEqual(find('mime mr'), ['mrmime']);
  assert.deepEqual(find('149'), ['dragonite']);
  assert.deepEqual(find('wash rotom'), ['rotomwash']);
  assert.deepEqual(find('dragon flying'), ['dragonite', 'rayquaza'], 'types are found too');
  assert.deepEqual(find('ro'), ['rotom', 'rotomwash']);
  assert.deepEqual(find('zzz'), []);
  assert.equal(find('').length, ZOO.length);
});

test('a form stands behind its first form, and all by number', () => assert.deepEqual(ids(zoo()), ['mrmime', 'dragonite', 'rayquaza', 'munchlax', 'rotom', 'rotomwash', 'haxorus', 'flabebe']));

test('filters of Pokémon go together', () => {
  const keep = f => ids(Pick.filter('species', zoo(), f));
  assert.deepEqual(keep({ types: ['dragon', 'flying'] }), ['dragonite', 'rayquaza'], 'two types: both');
  assert.deepEqual(keep({ types: ['dragon'], gens: [3] }), ['rayquaza']);
  assert.deepEqual(keep({ gens: [1, 6] }), ['mrmime', 'dragonite', 'flabebe']);
  assert.deepEqual(keep({ special: 'legend' }), ['rayquaza']);
  assert.ok(!keep({ special: 'ordinary' }).includes('rayquaza'));
  assert.deepEqual(keep({ special: 'mega' }), ['rayquaza']);
  assert.ok(!keep({ final: true }).includes('munchlax'));
  assert.deepEqual(keep({ move: 'wish' }), ['mrmime', 'munchlax']);
  assert.deepEqual(keep({ role: 'support' }), ['mrmime']);
  assert.deepEqual(keep({ role: 'physical' }), ['dragonite', 'rayquaza', 'haxorus']);
  assert.equal(keep({}).length, ZOO.length);
  assert.equal(Pick.filterCount({ types: ['dragon', 'flying'], gens: [], role: 'fast', final: false }), 3);
});

test('moves: any of the types, the own type marked, a place for the useful ones', () => {
  const move = (name, type, kind, power, accuracy, more) => [Data.toId(name), Object.assign({ name, type, kind, power, accuracy, pp: 10, priority: 0 }, more)];
  const rows = Pick.moveRows([move('Ember', 'fire', 'special', 40, 100), move('Flamethrower', 'fire', 'special', 90, 100), move('Surf', 'water', 'special', 90, 100), move('Splash', 'normal', 'status', 0, 0),
    move('Protect', 'normal', 'status', 0, 0), move('Hyper Beam', 'normal', 'special', 150, 90)], { types: ['fire'], stats: [78, 84, 78, 109, 85, 100] });
  const best = ids(Pick.view('moves', rows, { order: 'best' }));
  assert.equal(best[0], 'flamethrower');
  assert.ok(best.indexOf('protect') < best.indexOf('splash'));
  assert.ok(best.indexOf('surf') < best.indexOf('hyperbeam'), 'an attack that costs a turn waits');
  assert.deepEqual(ids(Pick.filter('moves', rows, { types: ['fire', 'water'] })), ['ember', 'flamethrower', 'surf']);
  assert.deepEqual(ids(Pick.filter('moves', rows, { kind: 'status' })), ['splash', 'protect']);
  assert.deepEqual(rows.map(r => r.own), [true, true, false, false, false, false]);
  assert.deepEqual(ids(Pick.view('moves', rows, { order: 'power', back: true })).slice(-1), ['hyperbeam']);
});

test('what a team is weak to, with abilities and items', () => {
  const data = { species: id => ({ types: { gengar: ['ghost', 'poison'], shedinja: ['bug', 'ghost'], heatran: ['fire', 'steel'] }[id] }), move: id => ({ earthpower: { type: 'ground', kind: 'special' }, toxic: { type: 'poison', kind: 'status' } })[id], effect: Data.effect };
  const row = (members, type) => Pick.defence(members, data).find(t => t.type === type);
  assert.deepEqual(row([{ id: 'gengar' }], 'ground').hits, [2]);
  assert.deepEqual(row([{ id: 'gengar', ability: 'levitate' }], 'ground').hits, [0]);
  assert.deepEqual(row([{ id: 'heatran', item: 'airballoon' }], 'ground').hits, [0]);
  assert.deepEqual(row([{ id: 'heatran' }, { id: 'gengar' }], 'ground'), { type: 'ground', hits: [4, 2], weak: 2, safe: 0 });
  assert.deepEqual(['water', 'fire'].map(t => row([{ id: 'shedinja', ability: 'wonderguard' }], t).hits[0]), [0, 2]);
  const can = type => Pick.offence([{ moves: ['earthpower', 'toxic', null] }, { moves: ['toxic'] }], data).find(t => t.type === type).can;
  assert.deepEqual([can('steel'), can('grass'), can('flying')], [1, 0, 0], 'only attacks count');
});

// ---- the whole lists ----

const lists = () => {
  const entries = Data.list('species');
  return { species: Pick.speciesRows(entries, { learns: Data.learnset, ability: id => (Data.ability(id) || { name: '' }).name }), moves: Pick.moveRows(Data.list('moves'), null), items: Pick.itemRows(Data.list('items'), 'charizard') };
};

real('every list: no row twice, a name, and all rows in every order', () => {
  for (const [kind, rows] of Object.entries(lists())) {
    assert.ok(rows.length > 300, kind);
    assert.equal(new Set(ids(rows)).size, rows.length, kind);
    assert.ok(rows.every(r => r.name && r.key), kind);
    for (const o of Pick.ORDERS[kind]) for (const back of [false, true])
      assert.equal(new Set(ids(Pick.view(kind, rows, { order: o.id, back }))).size, rows.length, kind + ' by ' + o.id);
  }
});

real('jump marks stand together in every order, so that L and R never go back to one', () => {
  for (const [kind, rows] of Object.entries(lists())) for (const o of Pick.ORDERS[kind].filter(o => o.mark)) for (const back of [false, true]) {
    const marks = Pick.view(kind, rows, { order: o.id, back }).map(o.mark), jumps = marks.filter((m, i) => m !== marks[i - 1]);
    assert.equal(new Set(jumps).size, jumps.length, `${kind} by ${o.id}: ${jumps.join(' ')}`);
  }
});

real('every Pokémon is found first by its own name and by its number', () => {
  const rows = lists().species;
  for (const r of rows) {
    const byName = Pick.search(rows, r.name);
    assert.ok(byName.length && (byName[0].id === r.id || byName[0].key.startsWith(r.key)), r.name);
    assert.ok(Pick.search(rows, String(r.num)).some(x => x.id === r.id), r.name + ' by number');
  }
});

real('no battle form among the Pokémon to choose from', () => assert.deepEqual(lists().species.filter(r => r.entry.kind).map(r => r.id), []));

real('lists are quick enough to follow the typing', () => {
  const now = () => Number(process.hrtime.bigint()) / 1e6;
  let start = now();
  const rows = lists().species;
  assert.ok(now() - start < 1000, `${now() - start} ms for the rows`);
  start = now();
  for (const text of ['c', 'ch', 'cha', 'char', 'dragon fly', 'water', 'x', '25']) Pick.view('species', rows, { order: 'spe', text });
  assert.ok((now() - start) / 8 < 100, `${(now() - start) / 8} ms for a search`);
});
