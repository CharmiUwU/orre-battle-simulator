'use strict';
/* Two lobbies with the launcher's own room code between them (its src/online.js) and a room server on this computer. The
 * launcher's files are not part of this repository: ORRE_LAUNCHER=FOLDER[:FOLDER] names one or more copies of its src.
 * The games are stand-ins, which do what host/xd/sim_net.inc does between the launcher's lines and the lobby. */
const test = require('node:test'), assert = require('node:assert/strict'), net = require('node:net'), path = require('node:path');
const { OrreLobby, STAGES, PARTIES, party, teams, random } = require('./room.cjs');
const { rooms } = require('./rooms.cjs');

const FOLDERS = (process.env.ORRE_LAUNCHER || '').split(':').filter(Boolean);
const PART = 342;      // bytes of a message in one line
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(ready, what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(20)) if (ready()) return;
  assert.fail('no ' + what);
}

/* One run of the program: from the launcher's port to its end. */
class Game {
  constructor(player, port) {
    Object.assign(this, { player, lines: [], sent: 0, parts: [{}, {}], battles: [], acts: [[], []], lobby: null });
    this.over = new Promise(done => { this.done = done; });
    this.socket = net.connect(port, '127.0.0.1');
    let rest = '';
    this.socket.setEncoding('utf8').on('data', data => { rest += data; const lines = rest.split('\n'); rest = lines.pop(); lines.forEach(line => this.hear(line)); }).on('error', () => {}).on('close', () => { clearInterval(this.clock); this.done(); });
    this.put('hello 1');
    this.clock = setInterval(() => { if (this.lobby) this.lobby.tick(); }, 50);
  }
  put(line) { this.socket.write(line + '\n'); }
  end() { clearInterval(this.clock); this.socket.end(); }      // (what was said last still goes out)

  hear(line) {
    this.lines.push(line);
    const words = line.split(' ');
    if (words[0] === 'config') { Object.assign(this, { side: Number(words[1]), level: Number(words[2]), size: Number(words[3]), code: words[5] || '' }); if (!this.side) setTimeout(() => { if (!this.lobby) this.begin({ waits: true }); }, 100); }
    if (words[0] === 'start') this.begin({ seed: Number(words[1]), names: [words[2], words[3]] });
    if (words[0] === 'from') this.take(Number(words[1]), words.slice(2).join(' '));
    if (words[0] === 'pick' || words[0] === 'act') this.take(1 - this.side, line);
    if (words[0] === 'close') { this.lobby.net('close'); this.end(); }
    if (['lost', 'back', 'left'].includes(words[0])) this.lobby.net(words[0]);
  }
  begin(more) {
    if (more.waits) this.put('waiting');
    this.lobby = OrreLobby.create({ side: this.side, code: this.code, room: { level: this.level, size: this.size }, parties: more.waits ? [] : PARTIES, stages: STAGES, data: 'data-1', trainer: 'hero:' + this.side, teams, random, saved: this.player.kept, ...more });
    this.lobby.on('send', message => this.say(message)).on('keep', kept => { this.player.kept = JSON.parse(JSON.stringify(kept)); }).on('go', battle => this.fight(battle))
      .on('left', left => { this.left = left; if (left.played && this.side < 2) this.put('end ' + (left.winner === null ? -1 : left.winner)); setTimeout(() => this.end(), 50); }).open();
  }
  say(message) {
    const text = Buffer.from(JSON.stringify(message)), parts = Math.ceil(text.length / PART);
    this.sent++;
    for (let part = 0; part < parts; part++) this.put(`pick 0 ${this.sent} ${parts} ${part + 1} ${text.subarray(part * PART, part * PART + PART).toString('base64url')}`);
  }
  take(from, line) {
    if (line.startsWith('act ')) { this.acts[from].push(line); return; }
    const [, , message, parts, part, text] = line.split(' '), had = this.parts[from];
    if (part === '1') had.list = [];
    had.list.push(Buffer.from(text, 'base64url'));
    if (part === parts) this.lobby.receive(from, JSON.parse(Buffer.concat(had.list).toString()));
  }
  /* A battle: both say three choices, and it is over when all are there. */
  async fight(battle) {
    this.battles.push(battle);
    const { n } = battle, want = this.battles.length * 3, before = this.side === 2 ? this.player.missed * 3 : 0;
    if (this.side < 2) for (let i = 0; i < 3; i++) this.put(`act ${n} ${i} ${battle.seed} 0 0 d=00000000`);
    await until(() => [0, 1].every(side => side === this.side || this.acts[side].length >= before + want), 'choices of battle ' + n);
    await wait(this.player.slow);
    this.lobby.over({ winner: this.player.winner(n), reason: 'won', turns: 3 });
  }
}

/* A launcher with its session: starts the game as often as the launcher does. */
class Player {
  constructor(online, url, winner) {
    this.session = new online.Session({ url, features: { rules: true, picks: true } });
    Object.assign(this, { games: [], ends: [], sets: [], winner, kept: null, slow: 0, missed: 0 });
    this.session.on('end', end => this.ends.push(end)).on('set', set => this.sets.push(set));
  }
  async play() {
    const { session } = this, port = await session.attachGame(), run = async () => { const game = new Game(this, port); this.games.push(game); await game.over; };
    if (session.role === 'host') session.prepareGame(); else if (!await session.again()) { session.close(); return; }
    do await run(); while (await session.again());
    session.close();
  }
  get game() { return this.games[this.games.length - 1]; }
  get view() { return this.game && this.game.lobby ? this.game.lobby.view() : {}; }
  do(action) { this.game.lobby.input(action); }
}
const HELLO = name => ({ name, build: 'xd-battle-11102', version: '1', launcher: '1', party: [25, 150, 130, 143, 94, 149] });

async function evening(folder, options, story) {
  const online = require(path.join(folder, 'online.js')), server = await rooms(options), winner = options.winner || (() => 0), players = [0, 1, 2].map(() => new Player(online, server.url, winner)), [host, guest, watcher] = players, runs = [];
  const enter = {
    host: async () => { await host.session.host({ ...HELLO('RED'), rules: { level: 50, size: 6, preview: true }, bestOf: options.bestOf || 1 }); runs.push(host.play()); await until(() => host.view.phase === 'wait', 'waiting host'); },
    guest: async () => { await guest.session.join({ ...HELLO('BLUE'), code: server.room.code }); runs.push(guest.play()); await until(() => [host, guest].every(one => one.view.phase === 'lobby'), 'lobby'); },
    watcher: async () => { await watcher.session.watch({ ...HELLO('GREEN'), code: server.room.code }); runs.push(watcher.play()); }
  };
  const battle = async () => {
    const n = host.game.battles.length + 1, own = [host, guest];
    for (const one of own) one.do({ do: 'ready' });
    await until(() => own.every(one => one.view.phase === 'choose'), 'choice of who fights');
    for (const one of own) one.do({ do: 'choose', order: [2, 1, 0, 3, 4, 5] });
    await until(() => own.every(one => one.game.battles.length === n && one.view.phase === 'lobby'), 'end of battle ' + n);
  };
  try { await story({ server, host, guest, watcher, enter, battle }); await Promise.all(runs); } finally { for (const { session } of players) session.close(); server.close(); }
}
const made = player => player.game.battles.map(({ sides, ...battle }) => battle);      // (each game's own side is `human` in it)
const same = (one, other) => assert.deepEqual(made(one), made(other));

for (const folder of FOLDERS) {
  const name = path.basename(path.dirname(path.resolve(folder)));

  for (const tellsCode of [false, true]) test(`${name}: a host waits and chooses, a guest comes, two battles, and the guest goes${tellsCode ? ' (the start says the code)' : ''}`, async () => {
    await evening(folder, { tellsCode, winner: n => n - 1 }, async ({ host, guest, enter, battle, server }) => {
      await enter.host();
      host.do({ do: 'rule', set: { stage: 'one', arena: 120, format: 'doubles' } });
      host.do({ do: 'team', team: { kind: 'own', name: 'Sun', members: party('torkoal', 'vulpix', 'eevee', 'umbreon', 'espeon', 'jolteon') } });
      await enter.guest();
      assert.deepEqual([host.games.length, guest.games.length, host.view.team.name, host.view.rules.format], [2, 1, 'Sun', 'doubles']);
      await battle();
      assert.equal(host.game.battles[0].arena, 120);
      await battle();
      same(host, guest);
      assert.deepEqual([host.view.score, guest.view.score], [[1, 1], [1, 1]]);
      guest.do({ do: 'leave' });
      await until(() => host.session.over && guest.session.over, 'end of the room');
      assert.deepEqual([host, guest].map(one => one.ends), [[{ reason: 'over', winner: null }], [{ reason: 'over', winner: null }]]);
      assert.ok(server.room.lines.every(([, line]) => line.length < 512));
    });
  });

  test(`${name}: a spectator who comes between two battles sees the second`, async () => {
    await evening(folder, {}, async ({ host, guest, watcher, enter, battle }) => {
      await enter.host();
      await enter.guest();
      await battle();
      watcher.missed = 1;
      await enter.watcher();
      host.slow = guest.slow = 2500;
      await battle();
      await until(() => watcher.view.score && watcher.view.score[0] === 2, 'end of the second battle');
      same(host, guest);
      assert.deepEqual(made(watcher), made(host).slice(1));
      host.do({ do: 'leave' });
      await until(() => host.session.over && guest.session.over && watcher.game.left, 'end of the room');
    });
  });

  test(`${name}: the connection breaks down in the lobby and in a battle, and nothing is lost`, async () => {
    await evening(folder, {}, async ({ host, guest, enter, battle, server }) => {
      await enter.host();
      await enter.guest();
      for (const side of [1, 0]) {
        server.cut(side);
        const other = side ? host : guest;
        await until(() => other.game.lines.filter(line => line === 'lost').length > 0, 'word of the break');
        await until(() => other.game.lines[other.game.lines.length - 1] === 'back' || other.game.lines.includes('back'), 'way back');
        await battle();
      }
      const fight = battle();
      await until(() => host.game.battles.length === 3, 'third battle');
      server.cut(0, 3000);      // (and the first try to come back fails)
      await fight;
      await until(() => guest.game.lines.filter(line => line === 'back').length === 2, 'way back');
      same(host, guest);
      assert.deepEqual(host.view.score, [3, 0]);
      host.do({ do: 'leave' });
      await until(() => host.session.over && guest.session.over, 'end of the room');
    });
  });

  test(`${name}: a player who does not come back`, async () => {
    await evening(folder, { hold: 300 }, async ({ host, guest, enter, server }) => {
      await enter.host();
      await enter.guest();
      guest.session.closing = true;      // (this launcher is gone, too)
      server.cut(1);
      await until(() => host.session.over && host.game.left, 'end of the room');
      assert.deepEqual([host.game.left.text, host.game.left.played, host.ends[0].reason], ['BLUE\'s connection did not come back.', false, 'left']);
      guest.game.end();
    });
  });

  test(`${name}: a set of three`, async () => {
    await evening(folder, { bestOf: 3, winner: n => [0, 1, 1][n - 1] }, async ({ host, guest, enter, battle, server }) => {
      await enter.host();
      host.do({ do: 'rule', set: { stage: 'one', arena: 121 } });
      await enter.guest();
      for (let game = 1; game <= 3; game++) {
        assert.deepEqual([host.view.set, guest.view.set, host.view.n, host.view.rules.arena], [game, game, game, 121]);
        await battle();
        (game % 2 ? host : guest).do(game === 1 ? { do: 'leave' } : { do: 'next' });
        if (game < 3) await until(() => [host, guest].every(one => one.games.length === game + (one === host ? 2 : 1) && one.view.phase === 'lobby'), 'game ' + (game + 1));
      }
      await until(() => host.sets.length && guest.sets.length, 'end of the set');
      assert.deepEqual([host.sets[0].wins, guest.sets[0].wins, server.room.wins], [[1, 2], [1, 2], [1, 2]]);
    });
  });
}
if (!FOLDERS.length) test('the launcher between two lobbies', { skip: 'ORRE_LAUNCHER names no copy of the launcher' }, () => {});
