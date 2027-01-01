'use strict';
/* The lobby with the simulator's own teams and random teams, and with the files a finished simulator folder has:
 *     ORRE_SIM_DIR=…/Battle-Simulator/simulator node --test tests/online/teams.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../../ui/js/logic/data.js');
const Teams = require('../../ui/js/logic/teams.js');
const Random = require('../../ui/js/logic/random.js');
const { Room, OrreLobby } = require('./room.cjs');

const folder = process.env.ORRE_SIM_DIR, read = name => JSON.parse(fs.readFileSync(name, 'utf8'));
if (folder) Data.use(Object.assign({ sets: read(path.join(__dirname, '../../own/sets.json')) }, ...['species', 'moves', 'items', 'abilities', 'learnsets'].map(name => ({ [name]: read(path.join(folder, 'data', name + '.json')) }))));
const real = (name, fn) => test(name, { skip: folder ? false : 'ORRE_SIM_DIR is not set' }, fn);
const room = options => new Room({ ...options, of: [0, 1].map(side => ({ teams: Teams, random: Random, ...((options || {}).of || [])[side] })) });
const same = (at, n) => {
  assert.equal(at.host.goes.length, n, at.host.notices.concat(at.guest.notices).join(' '));
  assert.equal(at.guest.goes.length, n);
  const [one, other] = [at.host, at.guest].map(peer => ({ ...peer.goes[n - 1], sides: 0 }));
  assert.deepEqual(one, other);
  return one;
};

real('saved teams of the Team Builder fight, and the same in both games', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const format = seed % 2 ? 'singles' : 'doubles', at = room({ seed, room: { level: 50, size: 3 } }).run(1000);
    at.host.lobby.input({ do: 'rule', key: 'format', value: format });
    at.both(side => ({ do: 'team', team: { kind: 'own', name: 'Mine', members: Random.team({ seed: seed * 10 + side, format }) } })).run(500);
    assert.deepEqual(at.host.lobby.view().problems, []);
    at.begin();
    const battle = same(at, 1);
    assert.deepEqual(battle.teams.map(team => team.length), format === 'singles' ? [3, 3] : [4, 4]);
    for (const member of battle.teams.flat()) assert.ok(member.species > 0 && member.level === 50 && member.moves.length && member.moves.every(move => move > 0), JSON.stringify(member));
  }
});

real('random teams for both', () => {
  const at = room({ seed: 5 }).run(1000);
  at.host.lobby.input({ do: 'rule', set: { teams: 'random', pick: 6, preview: false } });
  at.run(500);
  for (let n = 1; n <= 5; n++) { at.begin(); const battle = same(at, n); assert.deepEqual(battle.teams.map(team => team.length), [6, 6]); at.end(n % 2); }
  assert.equal(new Set(at.host.goes.map(battle => JSON.stringify(battle.teams))).size, 5);
});

real('what a room forbids is found, also in a launcher\'s party, but nothing else there', () => {
  const party = [{ id: 'mewtwo', level: 50, item: 'leftovers', moves: ['psychic', 'spore'] }, { id: 'pikachu', level: 50, item: 'leftovers', moves: ['thunderbolt'] }].map(Teams.fix), parties = [party, party];
  const at = room({ of: [{ parties }, { parties }] }).run(1000), rule = (key, value) => { at.host.lobby.input({ do: 'rule', key, value }); return at.host.lobby.view().problems.map(each => [each.slot, each.field]); };
  assert.deepEqual(at.host.lobby.view().problems, []);
  assert.deepEqual(rule('legends', false), [[0, 'species']]);
  assert.deepEqual(rule('items', true), [[0, 'species'], [1, 'item']]);
  at.host.lobby.input({ do: 'team', team: { kind: 'own', name: 'The same', members: party } });
  assert.ok(at.host.lobby.view().problems.length >= 2);
});

real('a party as the game tells it becomes the same members again', () => {
  for (const id of Data.ids('species')) {
    const species = Data.species(id);
    if (species.battleOnly) continue;
    const member = Teams.fix({ id, level: 63, item: 'leftovers', nature: 'jolly', shiny: true, moves: Data.learnset(id).slice(0, 4), evs: [1, 2, 3, 4, 5, 6], ivs: [31, 30, 29, 28, 27, 26] });
    assert.deepEqual(OrreLobby.party([Teams.toBattle(member)], Data), [member], id);
  }
});
