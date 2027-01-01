'use strict';
/* A room for the lobby's tests: the players' and the spectators' lobbies, a clock of its own, and a network between them
 * that can be slow, lose and double messages, and break down. The network does what the launcher and its room do: a
 * player's messages come to the other player, and to every spectator from the first one on. */
const OrreLobby = require('../../ui/js/logic/lobby.js');

// numbers by chance, the same ones for the same seed
function chance(seed) {
  let state = seed >>> 0;
  return (below = 1) => {
    state = state + 0x6D2B79F5 >>> 0;
    let x = Math.imul(state ^ state >>> 15, state | 1);
    x = x + Math.imul(x ^ x >>> 7, x | 61) ^ x;
    const value = ((x ^ x >>> 14) >>> 0) / 0x100000000;
    return below === 1 ? value : Math.floor(value * below);
  };
}

// Stand-ins for the modules a lobby uses: a member with `bad` doesn't fit, a legend only where legends may fight.
const teams = {
  fix: member => ({ level: 50, moves: [], ...member }),
  check: ({ members }, rules) => members.flatMap((member, slot) => [
    ...(member.ability === 'bad' ? [{ slot, field: 'ability', index: null, text: 'It cannot have that ability.' }] : []),
    ...(member.id === 'mewtwo' && rules.legends === false ? [{ slot, field: 'species', index: null, text: 'No legendary Pokémon here.' }] : [])]),
  toBattle: member => ({ species: member.id, level: member.level, moves: member.moves })
};
const random = {
  team({ seed, size, level }) {
    const roll = chance(seed);
    return Array.from({ length: size }, () => ({ id: 'mon' + roll(900), level, moves: ['tackle'] }));
  }
};
const party = (...ids) => ids.map(id => ({ id, name: id.toUpperCase(), level: 40, item: 'leftovers', ability: 'levitate', nature: 'bold', gender: 'N', shiny: false,
  moves: ['tackle', 'growl'], evs: [252, 0, 0, 0, 252, 4], ivs: [31, 0, 31, 31, 31, 31] }));
const PARTIES = [party('eevee', 'umbreon', 'espeon', 'jolteon', 'vaporeon', 'flareon'), party('teddiursa', 'ledyba', 'spinarak', 'mareep')];
const STAGES = [...Array.from({ length: 20 }, (_, i) => i + 5), ...Array.from({ length: 77 }, (_, i) => i + 100)];

class Room {
  // options: seed, room (the launcher's rules), latency (ms), lose and double (0 to 1), of (each player's own options)
  constructor(options = {}) {
    this.options = options;
    this.time = 0;
    this.roll = chance(options.seed || 1);
    this.history = [];      // every message of both players, for spectators who come later
    this.wire = [];         // on the way: { at, to, from, message }
    this.cut = false;       // the connection between the players is down
    this.peers = [];
    for (const side of [0, 1]) this.enter(side, { closed: true });
    for (const peer of this.peers) if (!(options.silent || []).includes(peer.side)) this.open(peer);
  }

  // the launcher keeps what is said to a game that has not started yet
  open(peer) { peer.open = true; peer.lobby.open(); }

  enter(side, { closed = false } = {}) {
    const { options } = this, own = side < 2 ? (options.of || [])[side] || {} : {};
    const peer = { side, goes: [], notices: [], kept: null, left: null, says: [], metAt: null, due: 0 };
    peer.lobby = OrreLobby.create({ side, code: 'ABC-DEF', seed: options.seed || 1, names: ['RED', 'BLUE'], room: options.room || { level: 50, size: 6 }, parties: PARTIES,
      stages: STAGES, data: 'data-1', trainer: 'hero:' + side, teams, random, now: () => this.time, ...own });
    peer.lobby.on('send', message => this.sent(peer, message)).on('go', battle => peer.goes.push(battle)).on('notice', each => peer.notices.push(each.text))
      .on('keep', value => { peer.kept = JSON.parse(JSON.stringify(value)); }).on('left', value => { peer.left = value; }).on('say', each => peer.says.push(each.text))
      .on('met', () => { peer.metAt = this.time; });
    this.peers.push(peer);
    if (side === 2) for (const { from, message } of this.history) this.post(peer, from, message);
    if (!closed) this.open(peer);
    return peer;
  }

  sent(peer, message) {
    if (this.options.silent && this.options.silent.includes(peer.side)) return;
    const text = JSON.stringify(message);
    this.history.push({ from: peer.side, message: text });
    for (const other of this.peers) {
      if (other === peer) continue;
      if (other.side < 2 && (this.cut || this.roll() < (this.options.lose || 0))) continue;
      this.post(other, peer.side, text);
      if (other.side < 2 && this.roll() < (this.options.double || 0)) this.post(other, peer.side, text);
    }
  }
  post(to, from, text) {
    const slow = this.options.latency || 40;
    let at = this.time + (this.options.shuffle && to.side < 2 ? this.roll() * 4 * slow : slow);
    if (!this.options.shuffle || to.side === 2) at = Math.max(at, to.due);   // (in order, as the room has them)
    to.due = Math.max(to.due, at);
    this.wire.push({ at, to, from, text });
  }

  run(ms) {
    for (const end = this.time + ms; this.time < end;) {
      this.time += 10;
      const now = this.wire.filter(each => each.at <= this.time);
      this.wire = this.wire.filter(each => each.at > this.time);
      for (const { to, from, text } of now.sort((a, b) => a.at - b.at)) to.lobby.receive(from, JSON.parse(text));
      if (this.time % 100 === 0) for (const peer of this.peers) if (peer.open) peer.lobby.tick();
    }
    return this;
  }

  // the connection between the players is lost and comes back: what was sent meanwhile is gone
  lose() { this.cut = true; for (const peer of this.peers.slice(0, 2)) peer.lobby.net('lost'); return this; }
  back() { this.cut = false; for (const peer of this.peers.slice(0, 2)) peer.lobby.net('back'); return this; }

  get host() { return this.peers[0]; }
  get guest() { return this.peers[1]; }
  phases() { return this.peers.map(peer => peer.lobby.view().phase).join(' '); }
  both(action) { for (const peer of this.peers.slice(0, 2)) peer.lobby.input(typeof action === 'function' ? action(peer.side) : action); return this; }
  // both are ready and choose; the battle has begun afterwards
  begin(orders = [[], []]) {
    this.both({ do: 'ready' }).run(1500);
    if (this.host.lobby.view().phase === 'choose') this.both(side => ({ do: 'choose', order: orders[side] })).run(1500);
    return this;
  }
  end(winner, reason = 'won') { for (const peer of this.peers) peer.lobby.over({ winner, reason, turns: 9 }); return this.run(500); }
}

module.exports = { Room, OrreLobby, PARTIES, STAGES, party, teams, random, chance };
