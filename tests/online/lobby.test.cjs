'use strict';
/* The lobby of online battles, with two players and with spectators: node --test tests/online */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Room, OrreLobby, PARTIES, STAGES, party, teams, random, chance } = require('./room.cjs');

const battles = peer => peer.goes.map(({ sides, ...battle }) => battle);
const same = (room, count) => {
  assert.equal(room.host.goes.length, count, 'battles of the host');
  for (const peer of room.peers) assert.deepEqual(battles(peer), battles(room.host));
};

test('fingerprints, and teams in messages', () => {
  assert.equal(OrreLobby.sha256('abc'), require('node:crypto').createHash('sha256').update('abc').digest('hex'));
  assert.equal(OrreLobby.sum({ b: 1, a: [1, { d: 2, c: 3 }] }), OrreLobby.sum({ a: [1, { c: 3, d: 2 }], b: 1 }));
  assert.notEqual(OrreLobby.sum({ a: 1 }), OrreLobby.sum({ a: 2 }));
  assert.deepEqual(OrreLobby.unpack(OrreLobby.pack(PARTIES[0])), PARTIES[0]);
  assert.deepEqual(OrreLobby.unpack(OrreLobby.pack([{ id: 'eevee', name: 'A|B\nC', moves: [] }])), [{ id: 'eevee', name: 'A B C', shiny: false, moves: [] }]);
  assert.deepEqual(OrreLobby.unpack('x'.repeat(5000)), []);
});

test('both meet, and see each other and the launcher\'s rules', () => {
  const room = new Room({ room: { level: 100, size: 4, double: 1, turn: 40 } }).run(1000);
  assert.equal(room.phases(), 'lobby lobby');
  for (const peer of room.peers) {
    const view = peer.lobby.view();
    assert.deepEqual([view.rules.format, view.rules.level, view.rules.pick, view.rules.turn], ['doubles', 100, 4, 45]);
    assert.deepEqual(view.players.map(player => [player.name, player.trainer, player.team.size, player.team.fits]), [['RED', 'hero:0', 6, true], ['BLUE', 'hero:1', 4, true]]);
    assert.equal(view.stages.length, 97);
  }
});

test('from ready to the battle: preview, a secret choice, the same battle in both', () => {
  const room = new Room({ room: { level: 50, size: 3 } }).run(1000);
  room.host.lobby.input({ do: 'ready' });
  room.run(300);
  assert.deepEqual(room.guest.lobby.view().players.map(player => player.ready), [true, false]);
  room.guest.lobby.input({ do: 'ready' });
  room.run(500);
  assert.equal(room.phases(), 'choose choose');
  const { choice } = room.guest.lobby.view();
  assert.deepEqual(Object.keys(choice.teams[0][0]).sort(), ['gender', 'id', 'level', 'shiny'], 'only what a preview shows of the other team');
  assert.equal(choice.teams[1][0].moves.length, 2);
  assert.equal(choice.want, 3);
  room.host.lobby.input({ do: 'choose', order: [4, 0] });
  room.run(300);
  assert.equal(room.phases(), 'choose choose');
  assert.deepEqual(room.guest.lobby.view().choice.done, [true, false]);
  assert.ok(!JSON.stringify(room.history.filter(each => each.from === 0).slice(-1)).includes('"o"'), 'the choice stays secret');
  room.guest.lobby.input({ do: 'choose', order: [2, 1, 0] });
  room.run(500);
  assert.equal(room.phases(), 'battle battle');
  same(room, 1);
  const [battle] = room.host.goes;
  assert.deepEqual(battle.teams.map(team => team.map(member => member.species)), [['vaporeon', 'eevee', 'umbreon'], ['spinarak', 'ledyba', 'teddiursa']]);
  assert.deepEqual(room.peers.map(peer => peer.goes[0].sides), [['human', 'remote'], ['remote', 'human']]);
  assert.ok(STAGES.includes(battle.arena));
  assert.equal(battle.tag, 'online');
});

test('both press at once, every time', () => {
  const room = new Room().run(1000);
  for (let n = 1; n <= 5; n++) {
    room.begin();
    same(room, n);
    room.end(n % 2);
    assert.equal(room.phases(), 'lobby lobby');
  }
  assert.deepEqual(room.host.lobby.view().score, [2, 3]);
  assert.deepEqual(room.guest.lobby.view().score, [2, 3]);
  assert.equal(new Set(room.host.goes.map(battle => battle.arena)).size, 5, 'another stage each time');
  assert.equal(new Set(room.host.goes.map(battle => battle.seed)).size, 5);
});

test('the rules are the host\'s, and the guest may ask', () => {
  const room = new Room().run(1000), { host, guest } = room;
  guest.lobby.input({ do: 'rule', key: 'level', value: 100 });
  guest.lobby.input({ do: 'ask', set: { format: 'doubles', level: 100, turn: 7 } });
  room.run(500);
  assert.equal(guest.lobby.view().rules.level, 50);
  assert.deepEqual(host.lobby.view().ask, { format: 'doubles', level: 100 });
  host.lobby.input({ do: 'answer', ok: true });
  room.run(1000);
  for (const peer of room.peers) assert.deepEqual([peer.lobby.view().rules.format, peer.lobby.view().rules.level, peer.lobby.view().ask], ['doubles', 100, null]);
  guest.lobby.input({ do: 'ask', key: 'format', value: 'singles' });
  room.run(500);
  host.lobby.input({ do: 'answer', ok: false });
  room.run(500);
  assert.equal(guest.lobby.view().ask, null);
  assert.ok(guest.notices.includes('RED would rather not.'));
  assert.equal(host.lobby.view().rules.format, 'doubles');
});

test('a rule that changes while the guest gets ready: nobody fights by other rules than they saw', () => {
  const room = new Room().run(1000), { host, guest } = room;
  host.lobby.input({ do: 'ready' });
  room.run(500);
  host.lobby.input({ do: 'rule', key: 'format', value: 'doubles' });     // at the very moment the guest presses
  guest.lobby.input({ do: 'ready' });
  room.run(2000);
  assert.equal(room.phases(), 'lobby lobby');
  assert.deepEqual(guest.lobby.view().players.map(player => player.ready), [false, false]);
  room.begin();
  same(room, 1);
  assert.equal(host.goes[0].format, 'doubles');
});

test('a guest who is not ready any more as the round begins', () => {
  const room = new Room({ latency: 200 }).run(2000), { host, guest } = room;
  guest.lobby.input({ do: 'ready' });
  room.run(500);
  host.lobby.input({ do: 'ready' });
  guest.lobby.input({ do: 'wait' });
  room.run(3000);
  assert.equal(room.phases(), 'lobby lobby');
  assert.deepEqual(room.peers.map(peer => peer.lobby.view().players.map(player => player.ready)), [[false, false], [false, false]]);
  room.begin().run(2000);
  same(room, 1);
});

test('back to the lobby from the preview, by either, by both, and after the own choice', () => {
  const room = new Room({ latency: 150 }).run(2000), { host, guest } = room;
  const preview = () => { room.both({ do: 'ready' }).run(1500); assert.equal(room.phases(), 'choose choose'); };
  preview();
  guest.lobby.input({ do: 'back' });
  room.run(1000);
  assert.equal(room.phases(), 'lobby lobby');
  assert.ok(host.notices.includes('BLUE went back to the lobby.'));
  preview();
  room.both({ do: 'back' }).run(1000);
  assert.equal(room.phases(), 'lobby lobby');
  preview();
  host.lobby.input({ do: 'choose', order: [] });
  room.run(20);
  guest.lobby.input({ do: 'choose', order: [] });
  host.lobby.input({ do: 'back' });          // the guest has chosen by now, and the host goes back before knowing it
  room.run(2000);
  assert.equal(room.phases(), 'lobby lobby');
  assert.equal(guest.goes.length, 0);
  room.begin().run(1500);
  same(room, 1);
});

test('time to choose runs out', () => {
  const room = new Room({ room: { level: 50, size: 2 } }).run(1000);
  room.both({ do: 'ready' }).run(1000);
  room.host.lobby.input({ do: 'choose', order: [5, 4] });
  room.run(80000);
  assert.equal(room.phases(), 'choose choose');
  room.run(15000);
  same(room, 1);
  assert.deepEqual(room.host.goes[0].teams.map(team => team.map(member => member.species)), [['flareon', 'vaporeon'], ['teddiursa', 'ledyba']]);
});

test('stages: the host\'s, one of the two named, a new one each battle', () => {
  const room = new Room().run(1000), { host, guest } = room;
  const stage = () => { room.begin(); const { arena } = host.goes[host.goes.length - 1]; room.end(0); return arena; };
  host.lobby.input({ do: 'rule', set: { stage: 'one', arena: 150 } });
  room.run(1000);
  assert.deepEqual([stage(), stage()], [150, 150]);
  host.lobby.input({ do: 'rule', key: 'stage', value: 'each' });
  host.lobby.input({ do: 'stage', id: 7 });
  guest.lobby.input({ do: 'stage', id: 120 });
  room.run(1000);
  const named = Array.from({ length: 12 }, stage);
  assert.deepEqual([...new Set(named)].sort((a, b) => a - b), [7, 120]);
  host.lobby.input({ do: 'rule', key: 'stage', value: 'new' });
  room.run(1000);
  const seen = Array.from({ length: 97 }, stage);
  assert.equal(new Set(seen).size, 97, 'all of them before one comes again');
  same(room, 111);
});

test('games with different stages battle on those both have', () => {
  const room = new Room({ of: [{ stages: [5, 6, 7, 100] }, { stages: [6, 7, 8, 200] }] }).run(1000);
  for (let n = 0; n < 6; n++) room.begin().end(0);
  same(room, 6);
  assert.deepEqual([...new Set(room.host.goes.map(battle => battle.arena))].sort(), [6, 7]);
});

test('teams: a saved one, one by chance, and one that does not fit', () => {
  const room = new Room().run(1000), { host, guest } = room;
  host.lobby.input({ do: 'team', team: { kind: 'own', name: 'Rain', members: party('pelipper', 'mewtwo') } });
  guest.lobby.input({ do: 'team', team: { kind: 'random' } });
  room.run(500);
  assert.deepEqual(guest.lobby.view().players.map(player => [player.team.kind, player.team.size]), [['own', 2], ['random', 6]]);
  assert.ok(!JSON.stringify(room.history).includes('pelipper'), 'nothing of the team before both are ready');
  room.begin();
  same(room, 1);
  assert.deepEqual(host.goes[0].teams.map(team => team.length), [2, 6]);
  room.end(1);
  host.lobby.input({ do: 'rule', key: 'legends', value: false });
  room.run(500);
  assert.equal(guest.lobby.view().players[0].team.fits, false);
  host.lobby.input({ do: 'ready' });
  assert.equal(host.lobby.view().players[0].ready, false);
  assert.equal(host.lobby.view().problems[0].field, 'species');
  host.lobby.input({ do: 'rule', key: 'teams', value: 'random' });
  room.run(500).begin();
  same(room, 2);
  assert.deepEqual(host.goes[1].teams.map(team => team.length), [6, 6]);
  assert.notDeepEqual(host.goes[1].teams[0], host.goes[1].teams[1]);
});

test('a launcher\'s party needs only the room\'s own rules', () => {
  const odd = party('eevee', 'mewtwo').map(member => ({ ...member, ability: 'bad' })), parties = [odd, PARTIES[1]];
  const room = new Room({ of: [{ parties }, { parties }] }).run(1000);
  room.begin();
  same(room, 1);
  room.end(0);
  room.host.lobby.input({ do: 'rule', key: 'legends', value: false });
  assert.equal(room.host.lobby.view().problems.length, 1);
});

test('nobody can bring another team, or fight with others, than they have said', () => {
  for (const cheat of ['tm', 'pr']) {
    const room = new Room({ room: { level: 50, size: 2 } });
    const post = room.post.bind(room);
    room.post = (to, from, text) => {
      const message = JSON.parse(text);
      if (from === 1 && message.t === cheat) { if (cheat === 'tm') message.m = message.m.replace('teddiursa', 'mewtwo'); else message.o = [3, 2]; }
      post(to, from, JSON.stringify(message));
    };
    room.run(1000);
    room.both({ do: 'ready' }).run(1000);
    if (cheat === 'pr') room.both({ do: 'choose', order: [0, 1] }).run(1000);
    assert.equal(room.phases(), 'lobby lobby', cheat);
    assert.equal(room.host.goes.length + room.guest.goes.length, 0);
    assert.ok(room.host.notices.includes('Something in this battle did not match. Try again.'));
  }
});

test('games that make different battles do not start one', () => {
  const other = { ...require('./room.cjs').teams, toBattle: member => ({ species: member.id, level: 1 }) };
  const room = new Room({ of: [{}, { teams: other, data: 'data-2' }] }).run(1000).begin();
  assert.equal(room.phases(), 'lobby lobby');
  assert.equal(room.host.goes.length + room.guest.goes.length, 0);
  assert.ok(room.guest.lobby.view().plain, 'the plain battle is offered');
  room.guest.lobby.input({ do: 'plain' });
  room.run(500);
  assert.equal(room.phases(), 'battle battle');
  same(room, 1);
  assert.equal(room.host.goes[0].plain, true);
});

test('messages that are lost, doubled and late', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const room = new Room({ seed, lose: 0.25, double: 0.25, shuffle: true, latency: 60, of: [{ times: { answer: 1e6 } }, { times: { answer: 1e6 } }] }).run(20000);
    for (let n = 1; n <= 3; n++) {
      for (let i = 0; i < 20 && !room.peers.every(peer => peer.goes.length === n); i++) room.both({ do: 'ready' }).run(20000).both({ do: 'choose', order: [] }).run(20000);
      same(room, n);
      room.end(n & 1).run(60000);
    }
    assert.deepEqual(room.host.lobby.view().score, [1, 2]);
    assert.deepEqual(room.guest.lobby.view().score, [1, 2]);
  }
});

test('the connection is lost and comes back, at any moment', () => {
  for (let at = 0; at < 2000; at += 50) {
    const room = new Room({ latency: 120 }).run(1000);
    let time = 0;
    const step = ms => { for (let i = 0; i < ms; i += 50) { if (time === at) room.lose().run(3000).back(); room.run(50); time += 50; } };
    room.both({ do: 'ready' });
    step(1000);
    if (room.host.lobby.view().phase !== 'choose') room.run(8000);
    room.both({ do: 'choose', order: [] });
    step(1500);
    room.run(12000);
    if (!room.host.goes.length) { room.both({ do: 'ready' }).run(9000); room.both({ do: 'choose', order: [] }).run(12000); }   // (a press while it was lost is not heard)
    same(room, 1);
  }
});

test('the other game comes much later', () => {
  const room = new Room({ silent: [1] }).run(30000);
  assert.equal(room.host.lobby.view().phase, 'meet');
  assert.ok(room.host.lobby.view().plain, 'the plain battle is offered after ten seconds');
  room.options.silent = [];
  room.open(room.guest);                      // what the host has said is lost to it
  room.run(6000);
  assert.equal(room.phases(), 'lobby lobby');
  assert.ok(!room.host.lobby.view().plain);
  room.begin();
  same(room, 1);
});

test('a game that never answers gets a plain battle', () => {
  const quiet = new Room({ silent: [1] }).run(59000);
  assert.equal(quiet.host.goes.length, 0);
  quiet.run(2000);
  assert.deepEqual(quiet.host.goes, [{ tag: 'online', n: 1, plain: true, sides: ['human', 'remote'], level: [0, 0] }]);
  quiet.host.lobby.over({ winner: 0, reason: 'won' });
  quiet.run(120000);
  assert.equal(quiet.host.goes.length, 1, 'only one by itself');
  assert.equal(quiet.host.lobby.view().phase, 'meet');
  const deaf = new Room({ silent: [1] }).run(5000);
  deaf.host.lobby.receive(1, { q: 1, t: 'something else' });
  deaf.run(9000);
  assert.equal(deaf.host.goes.length, 0);
  deaf.run(2000);
  assert.equal(deaf.host.goes.length, 1, 'ten seconds after it was heard of');
});

test('one presses for the plain battle, or both do', () => {
  for (const who of [[0], [1], [0, 1]]) {
    const room = new Room({ latency: 300 });
    room.cut = true;
    room.wire = [];
    room.run(11000);
    assert.deepEqual(room.peers.map(peer => [peer.lobby.view().phase, peer.lobby.view().plain]), [['meet', true], ['meet', true]]);
    room.cut = false;
    for (const side of who) room.peers[side].lobby.input({ do: 'plain' });
    room.run(12000);
    same(room, 1);
    assert.equal(room.phases(), 'battle battle');
    room.end(0).run(12000);
    assert.equal(room.phases(), 'lobby lobby');
    same(room, 1);
  }
});

test('leaving: both hear who has won, once', () => {
  const room = new Room().run(1000);
  room.begin().end(1).begin().end(1).begin().end(0);
  room.guest.lobby.input({ do: 'leave' });
  room.run(500);
  assert.deepEqual(room.peers.map(peer => [peer.left.winner, peer.left.played, peer.left.next]), [[1, true, false], [1, true, false]]);
  assert.equal(room.host.left.text, 'BLUE has left the room.');
  room.host.left = null;
  room.host.lobby.net('left');
  room.host.lobby.input({ do: 'leave' });
  assert.equal(room.host.left, null);
  const empty = new Room().run(1000);
  empty.host.lobby.input({ do: 'leave' });
  assert.deepEqual([empty.host.left.played, empty.host.left.winner], [false, null]);
});

test('the connection breaks in a battle and does not come back: nobody has won it', () => {
  const room = new Room().run(1000).begin().end(1).begin();
  room.cut = true;
  room.host.lobby.net('lost');
  for (const [side, peer] of room.peers.entries()) {        // (each launcher tells its own game that the other one has left)
    peer.lobby.net('left');
    assert.equal(peer.left, null);
    peer.lobby.over({ winner: side, reason: 'left', turns: 3 });
  }
  assert.deepEqual(room.peers.map(peer => [peer.left.text, peer.left.winner]), [['BLUE\'s connection did not come back.', 1], ['The connection to RED has ended.', 1]]);
  assert.deepEqual(room.peers.map(peer => [peer.lobby.view().score, peer.lobby.view().lost]), [[[0, 1], false], [[0, 1], false]]);
});

test('one leaves while the other still sees the end of the battle', () => {
  const room = new Room().run(1000).begin();
  room.guest.lobby.over({ winner: 1, reason: 'won' });
  room.run(200);
  room.guest.lobby.input({ do: 'leave' });
  room.run(500);
  assert.equal(room.host.left, null);
  assert.equal(room.host.lobby.view().phase, 'battle');
  room.host.lobby.over({ winner: 1, reason: 'won' });
  assert.deepEqual([room.host.left.winner, room.host.left.played], [1, true]);
});

test('ends that do not count', () => {
  const room = new Room().run(1000).begin().end(null, 'parted');
  assert.deepEqual(room.host.lobby.view().score, [0, 0]);
  assert.equal(room.host.lobby.view().last.counts, false);
  room.begin();
  room.host.lobby.over({ winner: 0, reason: 'won' });
  room.guest.lobby.over({ winner: 1, reason: 'won' });
  room.run(500);
  for (const peer of room.peers) assert.deepEqual([peer.lobby.view().score, peer.lobby.view().last.counts], [[0, 0], false]);
  room.begin().end(null, 'draw');
  assert.equal(room.guest.lobby.view().draws, 1);
  same(room, 3);
});

test('a set of the launcher: the room again, with the evening\'s score', () => {
  const first = new Room().run(1000);
  first.host.lobby.input({ do: 'rule', set: { format: 'doubles', level: 100 } });
  first.guest.lobby.input({ do: 'team', team: { kind: 'own', name: 'Sun', members: party('torkoal', 'vulpix') } });
  first.run(1000).begin().end(0);
  first.host.lobby.input({ do: 'next' });
  assert.equal(first.host.left, null, 'the first game cannot know that it is a set');
  first.host.lobby.input({ do: 'leave' });
  first.run(500);
  const again = new Room({ of: first.peers.map(peer => ({ saved: peer.kept })) }).run(1000);
  for (const peer of again.peers) {
    const view = peer.lobby.view();
    assert.deepEqual([view.set, view.score, view.rules.format, view.rules.level], [2, [1, 0], 'doubles', 100]);
  }
  assert.equal(again.guest.lobby.view().team.name, 'Sun');
  again.begin().end(1);
  again.guest.lobby.input({ do: 'next' });
  again.run(500);
  assert.deepEqual(again.peers.map(peer => [peer.left.winner, peer.left.next]), [[1, true], [1, true]]);
  assert.deepEqual(again.host.kept.games.map(game => game.winner), [0, 1]);
  const third = new Room({ of: again.peers.map(peer => ({ saved: peer.kept })) }).run(1000).begin().end(1);
  assert.deepEqual([third.host.lobby.view().set, third.host.lobby.view().played], [3, true]);
  third.host.lobby.input({ do: 'leave', set: true });
  third.run(500);
  assert.deepEqual(third.peers.map(peer => peer.left.played), [false, true], 'whoever ends the set says no result');
  const other = new Room({ of: [{ saved: { ...first.host.kept, code: 'XYZ-XYZ' } }, {}] }).run(1000);
  assert.deepEqual([other.host.lobby.view().set, other.host.lobby.view().score], [1, [0, 0]]);
});

test('a set whose games are not told the room\'s code', () => {
  const no = { code: '' }, later = minutes => ({ ...no, date: () => Date.now() + minutes * 60000 });
  const first = new Room({ of: [no, no] }).run(1000);
  first.host.lobby.input({ do: 'rule', set: { stage: 'one', arena: 120 } });
  first.run(1000).begin().end(0);
  first.guest.lobby.input({ do: 'leave' });
  first.run(500);
  const next = (options, more = {}) => new Room({ ...more, of: first.peers.map(peer => ({ ...options, saved: peer.kept })) }).run(1000).peers.map(peer => { const view = peer.lobby.view(); return [view.set, view.score, view.rules.arena]; });
  assert.deepEqual(next(later(5)), [[2, [1, 0], 120], [2, [1, 0], 120]]);
  assert.deepEqual(next(later(60)), [[1, [0, 0], 0], [1, [0, 0], 0]], 'another evening');
  assert.deepEqual(next({ ...later(5), names: ['RED', 'GOLD'] })[0], [1, [0, 0], 0], 'somebody else');
  assert.deepEqual(next(later(5), { room: { level: 100, size: 3 } })[0], [1, [0, 0], 0], 'another room of the same players');
});

test('an evening that only one of the two games remembers begins anew in both', () => {
  const first = new Room({ of: [{ code: 'ABC-DEF' }, { code: '' }] }).run(1000).begin().end(1);
  first.host.lobby.input({ do: 'leave' });
  first.run(500);
  // the same players in another room a little later, and only the host's game is told its code
  const other = new Room({ of: [{ code: 'XYZ-XYZ', saved: first.host.kept }, { code: '', saved: first.guest.kept }] }).run(1000);
  for (const peer of other.peers) { const view = peer.lobby.view(); assert.deepEqual([view.set, view.score, view.n], [1, [0, 0], 1]); }
  other.begin().end(0);
  assert.deepEqual(other.peers.map(peer => [peer.goes[0].n, peer.lobby.view().score]), [[1, [1, 0]], [1, [1, 0]]]);
});

test('a host who waits chooses already, and the room begins with it', () => {
  const sent = [];
  let kept = null;
  const waiting = OrreLobby.create({ side: 0, code: 'ABC-DEF', names: ['RED'], room: { level: 50, size: 6 }, stages: STAGES, data: 'data-1', trainer: 'hero:0', teams, random, waits: true, now: () => 0 });
  waiting.on('send', message => sent.push(message)).on('keep', value => { kept = JSON.parse(JSON.stringify(value)); }).open();
  assert.deepEqual([waiting.view().phase, waiting.view().problems, waiting.view().players[1].here], ['wait', [], false]);
  waiting.input({ do: 'rule', set: { stage: 'one', arena: 120, format: 'doubles' } });
  waiting.input({ do: 'trainer', id: 'hero:9' });
  waiting.input({ do: 'team', team: { kind: 'own', name: 'Sun', members: party('torkoal', 'vulpix') } });
  waiting.input({ do: 'ready' });
  waiting.tick();
  waiting.net('waiting');
  assert.deepEqual([sent, waiting.view().phase], [[], 'wait']);
  for (const code of ['', 'ABC-DEF']) {
    const room = new Room({ of: [{ code, saved: kept }, { code }] }).run(1000), { set, rules, players, team, code: shown } = room.host.lobby.view();
    assert.deepEqual([set, rules.arena, rules.format, players[0].trainer, team.name, shown], [1, 120, 'doubles', 'hero:9', 'Sun', 'ABC-DEF']);
    assert.deepEqual([room.guest.lobby.view().rules.arena, room.guest.lobby.view().players[0].trainer], [120, 'hero:9']);
  }
  const other = new Room({ of: [{ code: 'XYZ-XYZ', saved: kept }, {}] }).run(1000);
  assert.deepEqual([other.host.lobby.view().rules.arena, other.host.lobby.view().players[0].trainer], [0, 'hero:0']);
});

test('greetings: ready-made ones, and not too many', () => {
  const room = new Room().run(1000);
  for (let i = 0; i < 40; i++) { room.host.lobby.input({ do: 'say', i: 1 }); room.run(100); }
  room.host.lobby.input({ do: 'say', i: 99 });
  assert.deepEqual(room.guest.says, ['Good luck!', 'Good luck!', 'Good luck!']);
  assert.equal(room.host.lobby.view().sayings.length, 3);
});

test('a spectator from the start sees the lobby and every battle', () => {
  const room = new Room(), watcher = room.enter(2);
  room.run(1000);
  assert.equal(watcher.lobby.view().phase, 'lobby');
  room.both({ do: 'ready' }).run(500);
  assert.equal(room.phases(), 'choose choose choose');
  room.both({ do: 'choose', order: [] }).run(3000);
  same(room, 1);
  assert.deepEqual(watcher.goes[0].sides, ['remote', 'remote']);
  room.end(1);
  assert.deepEqual(watcher.lobby.view().score, [0, 1]);
  assert.equal(room.phases(), 'lobby lobby lobby');
  watcher.lobby.input({ do: 'ready' });
  assert.deepEqual(watcher.lobby.view().players.map(player => player.ready), [false, false]);
});

test('a spectator who comes late, or whose game is slower', () => {
  const room = new Room().run(1000);
  room.begin().end(0).begin().end(1).begin();
  const watcher = room.enter(2);
  room.run(3000);
  assert.equal(watcher.goes.length, 1, 'the battle that runs, not the old ones');
  assert.deepEqual(battles(watcher)[0], battles(room.host)[2]);
  assert.deepEqual(watcher.lobby.view().score, [1, 1]);
  for (const peer of room.peers.slice(0, 2)) peer.lobby.over({ winner: 0, reason: 'won' });
  room.run(500).begin().run(3000);
  assert.equal(room.host.goes.length, 4);
  assert.equal(watcher.goes.length, 1, 'still at the third');
  watcher.lobby.over({ winner: 0, reason: 'won' });
  room.run(3000);
  assert.deepEqual(battles(watcher)[1], battles(room.host)[3]);
  assert.deepEqual(watcher.lobby.view().score, [2, 1]);
  room.host.lobby.over({ winner: 0, reason: 'won' });
  room.guest.lobby.over({ winner: 0, reason: 'won' });
  room.run(300);
  room.guest.lobby.input({ do: 'leave' });
  room.run(500);
  assert.equal(watcher.left, null, 'it sees the battle to its end');
  watcher.lobby.over({ winner: 0, reason: 'won' });
  assert.equal(watcher.left.winner, 0);
});

test('a spectator who gets each player\'s messages in one piece', () => {
  const room = new Room().run(1000);
  room.begin().end(0).begin();
  for (const order of [[0, 1], [1, 0]]) {
    const history = room.history;
    room.history = [...history.filter(each => each.from === order[0]), ...history.filter(each => each.from === order[1])];
    const watcher = room.enter(2);
    room.history = history;
    room.run(3000);
    assert.deepEqual(battles(watcher), battles(room.host).slice(1));
    assert.deepEqual(watcher.lobby.view().score, [1, 0]);
  }
});

test('evenings by chance: never one battle without the other, never stuck', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const roll = chance(seed * 7919), rough = seed % 2;
    const room = new Room({ seed, latency: 20 + roll(300), ...(rough ? { lose: 0.1, double: 0.1, shuffle: true } : {}) }), watcher = room.enter(2);
    room.run(rough ? 20000 : 3000);
    const press = peer => {
      const view = peer.lobby.view(), pick = roll(20);
      if (view.phase === 'battle') { if (pick < 4) finish(peer); return; }
      if (pick < 6) peer.lobby.input({ do: 'ready' });
      else if (pick < 10) peer.lobby.input({ do: 'choose', order: roll(2) ? [] : [roll(4)] });
      else if (pick === 10) peer.lobby.input({ do: 'wait' });
      else if (pick === 11) peer.lobby.input({ do: 'back' });
      else if (pick === 12) peer.lobby.input({ do: 'rule', key: 'level', value: [50, 100, 0][roll(3)] });
      else if (pick === 13) peer.lobby.input({ do: 'rule', key: 'preview', value: Boolean(roll(2)) });
      else if (pick === 14) peer.lobby.input({ do: 'ask', set: { format: ['singles', 'doubles'][roll(2)], pick: 1 + roll(6) } });
      else if (pick === 15) peer.lobby.input({ do: 'answer', ok: Boolean(roll(2)) });
      else if (pick === 16) peer.lobby.input({ do: 'team', team: [{ kind: 'party' }, { kind: 'random' }, { kind: 'own', name: 'Own', members: party('abra', 'gastly', 'mewtwo') }][roll(3)] });
      else if (pick === 17) peer.lobby.input({ do: 'trainer', id: 'xd:' + roll(9) });
      else if (pick === 18) peer.lobby.input({ do: 'stage', id: STAGES[roll(97)] });
      else peer.lobby.input({ do: 'say', i: roll(12) });
    };
    const finish = peer => { const { n } = peer.goes[peer.goes.length - 1]; peer.lobby.over({ winner: n % 3 === 2 ? null : n % 3, reason: n % 3 === 2 ? 'draw' : 'won' }); };
    for (let i = 0; i < 400; i++) {
      press(room.peers[roll(2)]);
      if (watcher.lobby.view().phase === 'battle' && !roll(6)) finish(watcher);
      if (rough && !room.cut && !roll(120)) room.lose();
      else if (room.cut && !roll(4)) room.back();
      room.run(10 + roll(400));
      const [host, guest] = [room.host.goes.length, room.guest.goes.length];
      assert.ok(Math.abs(host - guest) <= 1);
      assert.deepEqual(battles(room.host).slice(0, Math.min(host, guest)), battles(room.guest).slice(0, Math.min(host, guest)));
    }
    // quiet again: both come to the same place, and a battle can be had
    if (room.cut) room.back();
    Object.assign(room.options, { lose: 0, double: 0, shuffle: false });
    room.run(70000);
    for (const peer of room.peers) if (peer.lobby.view().phase === 'battle') finish(peer);
    room.run(3000);
    for (const peer of room.peers) if (peer.lobby.view().phase === 'battle') finish(peer);
    room.run(3000);
    room.both({ do: 'back' }).run(2000);
    assert.equal(room.phases(), 'lobby lobby lobby', 'seed ' + seed);
    assert.equal(room.host.goes.length, room.guest.goes.length);
    const [a, b, c] = room.peers.map(peer => peer.lobby.view());
    assert.deepEqual([b.rules, b.score, b.draws], [a.rules, a.score, a.draws], 'seed ' + seed);
    assert.deepEqual([c.rules, c.score, c.draws], [a.rules, a.score, a.draws], 'spectator, seed ' + seed);
    const count = room.host.goes.length;
    room.both({ do: 'team', team: { kind: 'party' } }).run(1000);
    room.both({ do: 'ready' }).run(2000);
    room.both({ do: 'choose', order: [] }).run(5000);
    assert.equal(room.phases(), 'battle battle battle', 'seed ' + seed);
    assert.equal(room.host.goes.length, count + 1);
    assert.deepEqual(battles(room.guest), battles(room.host));
    assert.deepEqual(battles(watcher).pop(), battles(room.host).pop());
  }
});
