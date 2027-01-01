'use strict';
/* Battle 100: the trainers of Mt. Battle and the rules of a climb: node --test tests/hundred.test.cjs
 * With ORRE_SIM_DIR=.../simulator (a finished simulator folder) every team is also checked against the facts. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Hundred = require('../ui/js/logic/hundred.js');
const mountain = require('../own/hundred.json');
const { stages, music } = require('../own/venues.json');
const cast = require('../own/cast.json');

Hundred.use(mountain);

const trainers = mountain.zones.flatMap(zone => zone.trainers);
const COUNT = trainers.length;
const TEAM = ['eevee', 'mew', 'ditto', 'lapras', 'absol', 'minun'].map(id => ({ id, name: id, level: 5, moves: ['tackle'] }));
const NOTE = { toBattle: member => ({ species: member.id, level: member.level }) };
const FORMATS = ['doubles', 'singles'];

const begin = how => Hundred.start(null, Object.assign({ team: TEAM, seed: 7, now: 1000 }, how));
const win = save => Hundred.result(Hundred.begin(save), { winner: 0, turns: 5, seconds: 60, now: 2000 });
const lose = save => Hundred.result(Hundred.begin(save), { winner: 1, turns: 5, seconds: 60, now: 2000 });
/* a climb that stands before battle n */
const at = (n, how) => { const save = begin(how); save.run.n = n; return save; };

test('ten zones of ten, with a stage, music and a body for everybody', () => {
    assert.equal(mountain.zones.length, 10);
    const known = { arena: new Set(stages.map(s => s.id)), music: new Set(music.map(m => m.id)), trainer: new Set(cast.trainers.map(t => t.id)) };
    const names = new Set();
    for (const [z, zone] of mountain.zones.entries()) {
        assert.equal(zone.trainers.length, 10, zone.name);
        for (const [k, one] of zone.trainers.entries()) {
            const { arena, music: song } = Hundred.battle(z * 10 + k + 1, {});
            assert.ok(known.arena.has(arena) && known.music.has(song) && known.trainer.has(one.trainer), one.name);
            assert.match(one.name, /^[A-Za-z. ]{2,10}$/);
            assert.ok(!names.has(one.name), one.name + ' twice');
            names.add(one.name);
            for (const line of ['before', 'win', 'lose']) assert.ok(one[line].length > 0 && one[line].length <= 110, `${one.name}: ${line}`);
        }
    }
});

test('every team is complete, and what is special about it is among those who fight', () => {
    for (let n = 1; n <= COUNT; n++) for (const format of FORMATS) for (const size of ['zone', 'full']) {
        const { name, team, special, size: count } = Hundred.battle(n, { format, size, level: '100' }), about = `${n} ${name}, ${format}`;
        assert.equal(trainers[n - 1].team.length, 6, about);
        assert.equal(team.length, count, about);
        assert.equal(new Set(team.map(m => m.id)).size, count, about + ': somebody twice');
        const items = team.map(m => m.item).filter(Boolean);
        assert.equal(new Set(items).size, items.length, about + ': an item twice');
        for (const member of team) {
            assert.ok(member.moves.length >= 1 && member.moves.length <= 4 && new Set(member.moves).size === member.moves.length, `${about}: ${member.id}`);
            assert.ok(member.evs.every(v => v >= 0 && v <= 252 && v % 4 === 0) && member.evs.reduce((a, b) => a + b) <= 510, `${about}: ${member.id}`);
            assert.ok(member.ivs.every(v => v >= 0 && v <= 31), `${about}: ${member.id}`);
            assert.ok(member.ability && !member.singles && !member.doubles && !member.low, `${about}: ${member.id}`);
        }
        for (const [what, slots] of Object.entries(trainers[n - 1].special || {})) assert.equal(special[what].length, slots.length, `${about}: ${what} never comes`);
    }
});

const folder = process.env.ORRE_SIM_DIR;
test('every set is possible: species, moves, items and abilities', { skip: folder ? false : 'ORRE_SIM_DIR is not set' }, () => {
    const Data = require('../ui/js/logic/data.js'), Teams = require('../ui/js/logic/teams.js');
    Data.use(Object.fromEntries(['species', 'moves', 'items', 'abilities', 'learnsets'].map(name => [name, JSON.parse(fs.readFileSync(path.join(folder, 'data', name + '.json'), 'utf8'))])));
    const wrong = [];
    for (let n = 1; n <= COUNT; n++) for (const format of FORMATS) {
        const { name, team } = Hundred.battle(n, { format, size: 'full', level: '100' });
        for (const problem of Teams.check({ members: team }, Object.assign({ size: 6 }, Hundred.teamRules(format)))) wrong.push(`${n} ${name}, ${format}: ${problem.text}`);
    }
    assert.deepEqual(wrong, []);
});

test('nobody is on the mountain too often, and every Mega Evolution comes once', () => {
    const often = {}, stones = {};
    for (const one of trainers) {
        for (const m of one.team) often[m.id] = (often[m.id] || 0) + 1;
        for (const slot of (one.special || {}).mega || []) stones[one.team[slot].item] = (stones[one.team[slot].item] || 0) + 1;
    }
    assert.deepEqual(Object.keys(often).filter(id => often[id] > 2), []);
    assert.deepEqual(Object.keys(stones).filter(id => stones[id] > 1), []);
});

test('the mountain gets harder with every zone', () => {
    for (const key of ['size', 'strength', 'iv', 'effort', 'climb']) for (const k of [0, 9]) {
        const values = mountain.zones.map(zone => (k && zone.master[key] !== undefined ? zone.master : zone)[key]);
        assert.deepEqual(values, values.slice().sort((a, b) => a - b), key);
    }
});

test('levels: everybody at 50 or 100, or the trainers rise', () => {
    assert.deepEqual([Hundred.battle(1, { level: '50' }).level, Hundred.battle(1, { level: '50' }).ownLevel], [50, 50]);
    assert.deepEqual([Hundred.battle(1, { level: '100' }).level, Hundred.battle(1, { level: '100' }).ownLevel], [100, 100]);
    assert.ok(Hundred.battle(1, { level: 'climb' }).level < 50);
    assert.ok(Hundred.battle(COUNT, { level: 'climb' }).level > 50);
    assert.equal(Hundred.battle(COUNT, { level: 'climb' }).ownLevel, 50);
});

test('a climb: next trainer, next zone, a new team only where it is allowed', () => {
    let save = begin();
    assert.deepEqual([Hundred.status(save).n, Hundred.status(save).change, Hundred.status(save).format], [1, true, 'doubles']);
    let end = win(save);
    assert.deepEqual([end.event, end.n, end.record], ['next', 1, true]);
    save = end.save;
    assert.equal(Hundred.status(save).n, 2);
    assert.throws(() => Hundred.setTeam(save, TEAM), /start of a zone/);
    save = Hundred.setOrder(save, [5, 4, 3, 2, 1, 0]);
    assert.equal(Hundred.status(save).team[0].id, 'minun');
    assert.throws(() => Hundred.setOrder(save, [0, 0, 1, 2, 3, 4]), /each of the six/);
    end = win(at(10));
    assert.deepEqual([end.event, end.zone], ['zone', 1]);
    save = Hundred.setTeam(end.save, TEAM.slice().reverse());
    assert.deepEqual([save.run.n, save.run.team[0].id, save.run.order[0]], [11, 'minun', 0]);
    assert.throws(() => begin({ team: TEAM.slice(1) }), /six/);
});

test('a loss: back to the first of the zone, or the end', () => {
    let end = lose(at(17));
    assert.deepEqual([end.event, end.save.run.n, end.save.run.change, end.save.run.losses], ['back', 11, true, 1]);
    end = lose(at(20));
    assert.equal(end.save.run.n, 11);
    end = lose(at(17, { loss: 'end' }));
    assert.deepEqual([end.event, end.save.run], ['over', null]);
    assert.equal(Hundred.status(end.save), null);
});

test('a battle without a winner, or cut short, is fought again', () => {
    const save = Hundred.begin(at(17));
    assert.equal(Hundred.status(save).again, true);
    const end = Hundred.result(save, { winner: null, reason: 'draw', turns: 9 });
    assert.deepEqual([end.event, end.save.run.n, end.save.total.battles, Hundred.status(end.save).again], ['again', 17, 0, false]);
    const seed = s => Hundred.toBattle(s, { name: 'A', trainer: 'hero:wes' }, NOTE).seed;
    assert.equal(seed(save), seed(save));
    assert.notEqual(seed(save), seed(end.save));
});

test('the summit: hall of fame and records', () => {
    const lost = lose(at(100)).save;
    lost.run.n = 100;
    let { save, event } = win(lost);
    assert.deepEqual([event, save.run, save.hall.length, save.hall[0].losses, save.hall[0].team[1].id], ['summit', null, 1, 1, 'mew']);
    let book = Hundred.records(save);
    assert.deepEqual([book.kinds.length, book.kinds[0].summits, book.kinds[0].best, book.kinds[0].losses, book.met[99]], [1, 1, 100, 1, '2']);
    const second = Hundred.start(save, { team: TEAM, seed: 8 });
    second.run.n = 100;
    save = win(second).save;
    book = Hundred.records(save);
    assert.deepEqual([book.kinds[0].summits, book.kinds[0].losses, save.hall.length, book.total.wins, book.total.losses], [2, 0, 2, 2, 1]);
});

test('nothing changes the object that was given, and a broken save starts anew', () => {
    const save = begin(), before = JSON.stringify(save);
    win(save); lose(save); Hundred.setOrder(save, [1, 0, 2, 3, 4, 5]); Hundred.giveUp(save); Hundred.records(save); Hundred.status(save);
    assert.equal(JSON.stringify(save), before);
    for (const broken of [null, 5, {}, { version: 9 }, { version: 1, met: 'x', run: { n: 300, team: [] }, hall: 3 }]) {
        const fixed = Hundred.fix(broken);
        assert.deepEqual([fixed.run, fixed.met.length, fixed.hall.length], [null, 100, 0]);
    }
});

test('the battle for the game', () => {
    const { size } = Hundred.battle(1, {}), b = Hundred.toBattle(at(1), { name: 'A player with a long name', trainer: 'hero:wes' }, NOTE);
    assert.deepEqual([b.tag, b.format, b.names[0].length, b.teams[0].length, b.teams[1].length, b.sides], ['hundred', 'doubles', 10, size, size, ['human', 'cpu']]);
    assert.deepEqual(b.teams[0][0], { species: 'eevee', level: 50 });
    assert.equal(b.special[0], null);
    assert.ok(b.names[1] === b.names[1].toUpperCase() && b.seed > 0);
    assert.equal(Hundred.toBattle(at(1, { size: 'full' }), { name: 'A', trainer: 'hero:wes' }, NOTE).teams[0].length, 6);
});

test('nobody meets himself', () => {
    for (let n = 1; n <= COUNT; n++) {
        const { trainer, twin } = trainers[n - 1];
        if (/^hero:/.test(trainer)) assert.ok(twin, trainers[n - 1].name);
        if (twin) assert.deepEqual([Hundred.battle(n, { hero: trainer }).trainer, Hundred.battle(n, {}).trainer], [twin.trainer, trainer]);
    }
});
