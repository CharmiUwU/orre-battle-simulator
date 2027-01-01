'use strict';
/* Facts, teams and random teams, with the files a finished simulator folder has:
 *     ORRE_SIM_DIR=…/Battle-Simulator/simulator node --test tests/teams.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../ui/js/logic/data.js');
const Teams = require('../ui/js/logic/teams.js');
const Sets = require('../ui/js/logic/sets.js');
const Random = require('../ui/js/logic/random.js');

const folder = process.env.ORRE_SIM_DIR;
const read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
const own = read(path.join(__dirname, '../own/sets.json'));
const start = process.cpuUsage();
if (folder) Data.use(Object.assign({ sets: own }, ...['species', 'moves', 'items', 'abilities', 'learnsets'].map(name => ({ [name]: read(path.join(folder, 'data', name + '.json')) }))));
const loading = process.cpuUsage(start).user / 1000;
const real = (name, fn) => test(name, { skip: folder ? false : 'ORRE_SIM_DIR is not set' }, fn);
const problems = (team, rules) => Teams.check(team, rules).map(x => [x.slot, x.field, x.index]);

test('ids and types', () => {
  assert.equal(Data.toId('Flabébé'), 'flabebe');
  assert.equal(Data.toId('Nidoran♀'), 'nidoranf');
  assert.equal(Data.toId("King's Shield"), 'kingsshield');
  assert.equal(Data.toId(null), '');
  assert.equal(Data.effect('ice', ['dragon', 'flying']), 4);
  assert.equal(Data.effect('ground', ['fire', 'flying']), 0);
  assert.equal(Data.effect('fairy', ['steel', 'fire']), 0.25);
  assert.equal(Data.list('natures').length, 25);
  assert.deepEqual([Data.nature('timid').up, Data.nature('timid').down], [5, 1]);
});

test('a sum is the same for the same things in another order', () => {
  assert.equal(Teams.sum({ b: 1, a: [1, { d: 1, c: 2 }] }), Teams.sum({ a: [1, { c: 2, d: 1 }], b: 1, none: undefined }));
  assert.notEqual(Teams.sum({ a: [1, 2] }), Teams.sum({ a: [2, 1] }));
});

real('the files are quick to read', () => assert.ok(loading < 300, `${loading} ms`));

real('every id in the files stands for something', () => {
  for (const [id, s] of Data.list('species')) {
    const names = [s.base, s.holder, s.from, ...(s.evolves || []), ...(s.forms || []), ...s.mega.map(m => m.id)].filter(Boolean);
    for (const other of names) assert.ok(Data.species(other), `${id}: ${other}`);
    for (const ability of s.abilities.filter(Boolean)) assert.ok(Data.ability(ability), `${id}: ${ability}`);
    for (const type of s.types) assert.ok(Data.types.includes(type), `${id}: ${type}`);
    for (const item of [s.needs, ...s.mega.map(m => m.stone)].filter(Boolean)) assert.ok(Data.item(item), `${id}: ${item}`);
    assert.ok(Data.learnset(id).length > 0, `${id} has no moves`);
    for (const move of Data.learnset(id)) assert.ok(Data.move(move), `${id}: ${move}`);
    assert.equal(s.battleOnly && !s.holder, false, id);
  }
  for (const [id, it] of Data.list('items')) for (const other of it.for || []) assert.ok(Data.species(other), `${id}: ${other}`);
});

real('stats as in the games', () => {
  const garchomp = { id: 'garchomp', level: 78, evs: [74, 190, 91, 48, 84, 23], ivs: [24, 12, 30, 16, 23, 5], nature: 'adamant' };
  assert.deepEqual(Data.stats(garchomp), [289, 278, 193, 135, 171, 171]);
  assert.equal(Data.stats({ id: 'shedinja', level: 50 })[0], 1);
});

const PASTE = `=== [gen9vgc2024regg] Folder/Rain Room ===

Washer (Rotom-Wash) @ Leftovers
Ability: Levitate
Level: 50
Shiny: Yes
Tera Type: Fire
EVs: 252 HP / 4 SpA / 252 SpD
Calm Nature
IVs: 0 Atk
- Volt Switch
- Hydro Pump
- Will-O-Wisp
- Pain Split

Charizard-Mega-X (F) @ Charizardite X
Ability: Blaze
EVs: 252 Atk / 4 SpD / 252 Spe
Jolly Nature
- Dragon Dance
- Flare Blitz
- Dragon Claw
- Roost

Zapdos @ Life Orb
Ability: Pressure
- Hidden Power [Ice]
- Thunderbolt

Nidoran-F (F) @ Eviolite
Ability: Hustle
- Double Kick

Urshifu-Rapid-Strike-Gmax @ An Item Nobody Has
Ability: Unseen Fist
Gigantamax: Yes
- Surging Strikes
- A Move Nobody Has

Cream (Alcremie-Ruby-Cream) @ Lum Berry
- Dazzling Gleam
`;

real('text of Showdown in and out', () => {
  const team = Teams.read(PASTE), [rotom, charizard, zapdos, nidoran, urshifu, alcremie] = team.members;
  assert.equal(team.name, 'Rain Room');
  assert.equal(team.format, 'doubles');
  assert.deepEqual(rotom, { id: 'rotomwash', name: 'Washer', level: 50, item: 'leftovers', ability: 'levitate', nature: 'calm', gender: 'N', shiny: true, moves: ['voltswitch', 'hydropump', 'willowisp', 'painsplit'], evs: [252, 0, 0, 4, 252, 0], ivs: [31, 0, 31, 31, 31, 31] });
  assert.deepEqual([charizard.id, charizard.item, charizard.gender], ['charizard', 'charizarditex', 'F']);
  assert.deepEqual([zapdos.moves[0], zapdos.ivs], ['hiddenpower', [30, 31, 30, 31, 31, 31]]);
  assert.deepEqual([nidoran.id, nidoran.gender], ['nidoranf', 'F']);
  assert.deepEqual([urshifu.id, urshifu.item, urshifu.moves], ['urshifurapidstrike', null, ['surgingstrikes']]);
  assert.deepEqual([alcremie.id, alcremie.name, alcremie.gender], ['alcremie', 'Cream', 'F']);
  assert.equal(team.notes.length, 2);
  const again = Teams.read(Teams.write(team));
  assert.deepEqual(again.members, team.members);
  assert.deepEqual([again.name, again.format, again.notes], [team.name, team.format, []]);
});

real('text without a heading, of a Mac or of Windows, and nonsense', () => {
  assert.equal(Teams.read('Pikachu\r\n- Thunderbolt\r\n- Surf\r\n\r\nMew\r\n- Psychic').members.length, 2);
  assert.deepEqual(Teams.read('').members, []);
  assert.deepEqual(Teams.read('hello\nworld').members, []);
  assert.deepEqual(Teams.read('Nobody @ Leftovers\nAbility: Drizzle\n- Surf\n\nMew\n- Psychic').notes, ['Not in this game: Nobody.']);
  assert.equal(Teams.read(Array(9).fill('Mew\n- Psychic').join('\n\n')).members.length, 6);
});

const GOOD = { id: 'garchomp', name: '', level: 50, item: 'lifeorb', ability: 'roughskin', nature: 'jolly', gender: 'M', shiny: false, moves: ['earthquake', 'dragonclaw', 'swordsdance', 'stoneedge'], evs: [4, 252, 0, 0, 0, 252], ivs: [31, 31, 31, 31, 31, 31] };
const like = changes => ({ members: [Object.assign({}, GOOD, changes)] });

real('what is wrong with a team', () => {
  assert.deepEqual(problems(like({}), 'singles'), []);
  assert.deepEqual(problems({ members: [] }), [[null, 'team', null]]);
  assert.deepEqual(problems(like({}), 'doubles'), [[null, 'team', null]]);
  assert.deepEqual(problems(like({ id: 'garchompmega' })), [[0, 'form', null]]);
  assert.deepEqual(problems(like({ id: 'agumon' })), [[0, 'species', null]]);
  assert.deepEqual(problems(like({ ability: 'levitate', nature: 'happy', level: 101, gender: 'N' })), [[0, 'level', null], [0, 'gender', null], [0, 'ability', null], [0, 'nature', null]]);
  assert.deepEqual(problems(like({ moves: ['earthquake', 'earthquake', 'surf', 'spacialrend'] })), [[0, 'moves', 1], [0, 'moves', 3]]);
  assert.deepEqual(problems(like({ moves: [] })), [[0, 'moves', null]]);
  assert.deepEqual(problems(like({ evs: [252, 252, 252, 0, 0, 0] })), [[0, 'evs', null]]);
  assert.deepEqual(problems(like({ evs: [0, 256, 0, 0, 0, 0], ivs: [31, 31, 31, 31, 31, 32] })), [[0, 'evs', 1], [0, 'ivs', 5]]);
  assert.deepEqual(problems(like({ item: 'charizarditex' })), [[0, 'item', null]]);
  assert.deepEqual(problems(like({ item: 'garchompite' }), { mega: false }), [[0, 'item', null]]);
  assert.deepEqual(problems(like({ item: 'firiumz' })), [[0, 'item', null]]);
  assert.deepEqual(problems(like({ item: 'groundiumz' })), []);
  assert.deepEqual(problems(like({ name: 'ELEVENCHARS' })), [[0, 'name', null]]);
  const two = { members: [GOOD, Object.assign({}, GOOD)] };
  assert.deepEqual(problems(two, { itemClause: true }), [[1, 'species', null], [1, 'item', null]]);
  assert.deepEqual(problems(two, { speciesClause: false }), []);
  const mewtwo = { members: [{ id: 'mewtwo', moves: ['psystrike'] }] };
  assert.deepEqual(problems(mewtwo), []);
  assert.deepEqual(problems(mewtwo, { legends: false }), [[0, 'species', null]]);
  assert.deepEqual(problems(mewtwo, { restricted: 0 }), [[0, 'species', null]]);
  assert.deepEqual(problems({ members: [{ id: 'charmander', level: 5, moves: ['ember'] }] }, { little: true }), []);
  assert.deepEqual(problems({ members: [{ id: 'arceusfire', item: null, moves: ['judgment'] }] }), [[0, 'form', null]]);
});

real('a member for the game', () => {
  const m = Teams.toBattle(Object.assign({}, GOOD, { name: 'Digger' }));
  assert.deepEqual([m.name, m.level, m.nature, m.gender, m.friendship], ['Digger', 50, 'Jolly', 'M', 255]);
  assert.equal(m.ability, Data.species('garchomp').abilities.indexOf('roughskin'));
  assert.deepEqual(m.evs, { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 });
  assert.ok([m.species, m.form, m.item, ...m.moves].every(Number.isInteger));
  assert.equal(Teams.toBattle({ id: 'charizardmegax', moves: ['flareblitz'] }).item, Data.item('charizarditex').engine);
});

real('every written set can be used', () => {
  for (const [id, sets] of Object.entries(own)) for (const set of sets) {
    assert.ok(Data.species(id), id);
    for (const item of [].concat(set.item)) assert.ok(Data.item(item), `${id}: ${item}`);
    for (const nature of [].concat(set.nature)) assert.ok(Data.nature(nature), `${id}: ${nature}`);
    for (const ability of [].concat(set.ability || [])) assert.ok(Data.species(id).abilities.includes(ability), `${id}: ${ability}`);
    for (const move of set.moves.flat()) assert.ok(Data.learnset(id).includes(move), `${id}: ${move}`);
    assert.ok(set.evs.length === 6 && set.evs.reduce((a, b) => a + b) <= 510, id);
  }
});

real('random teams keep the rules, and a seed always means the same team', () => {
  for (const format of ['singles', 'doubles']) for (let seed = 1; seed <= 150; seed++) {
    const o = { format, size: 3 + seed % 4, level: seed % 2 ? 50 : 100, legends: seed % 3 > 0, mega: seed % 5 > 0, zmove: seed % 7 > 0, dynamax: true, seed }, team = Random.team(o);
    assert.equal(team.length, o.size);
    assert.deepEqual(Teams.check({ members: team }, Object.assign({ itemClause: true, maxLevel: o.level }, o)), [], `${format} ${seed}`);
    for (const m of team) assert.ok(m.moves.length === 4 || Data.learnset(m.id).length < 4, `${format} ${seed}: ${m.id}`);
    const groups = team.map(m => (Data.item(m.item) || {}).group);
    for (const group of ['stone', 'crystal']) assert.ok(groups.filter(g => g === group).length <= 1);
    assert.deepEqual(Random.team(o), team);
  }
});

real('the plan of a team reaches the sets of all', () => {
  const asked = [], make = Sets.make;
  Sets.make = (id, options) => { asked.push(options.weather); return make(id, options); };
  try { for (let seed = 1; seed <= 20; seed++) Random.team({ format: 'doubles', seed }); } finally { Sets.make = make; }
  assert.ok(asked.filter(Boolean).length > asked.length / 4);
});

real('a Trick Room team is slow, and whoever makes the room can do so', () => {
  let found = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const team = Random.team({ format: 'doubles', seed }), maker = team.find(m => m.moves.includes('trickroom'));
    assert.ok(team.every(m => m.item !== 'heavydutyboots'), `seed ${seed}`);
    if (!maker) continue;
    found++;
    assert.ok(!/^choice|assaultvest/.test(maker.item), `seed ${seed}: ${maker.item}`);
    for (const m of team) if (Data.species(m.id).stats[5] < 60) assert.equal(m.evs[5], 0, `seed ${seed}: ${m.id}`);
  }
  assert.ok(found > 0);
});

real('random teams of one generation', () => {
  for (let gen = 1; gen <= 9; gen++) for (const m of Random.team({ gens: [gen], seed: gen, mega: false })) assert.equal(Data.species(m.id).gen, gen, m.id);
});

real('a set for every Pokémon', () => {
  for (const [id, s] of Data.list('species')) if (!s.battleOnly) for (const format of ['singles', 'doubles']) {
    const m = Random.member(id, { format, level: 50, items: ['leftovers', 'lifeorb', 'choicescarf'], seed: 5 });
    assert.equal(m.id, id);
    assert.ok(!['leftovers', 'lifeorb', 'choicescarf'].includes(m.item), id);
    assert.deepEqual(Teams.check({ members: [m] }, {}), [], id);
  }
});
