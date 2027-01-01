/* A whole battle in node: the turn model plays it, and both players are asked the way the game asks them, with its events `state`
 * and `request`. So a player gets to see here exactly what it would in the game. */
'use strict';
const L = '../../ui/js/logic/';
const R = require(L + 'ai-rules.js'), Battle = require(L + 'ai-battle.js'), OrreData = require(L + 'data.js'), OrreRandom = require(L + 'random.js');
const { refusals } = require('./scene.js');

const NAMES = ['none', 'burn', 'paralysis', 'poison', 'toxic', 'sleep', 'freeze'];
const WEATHER = ['none', 'sun', 'rain', 'sandstorm', 'hail', 'shadow_sky', 'weather6', 'weather7'], TERRAIN = ['none', 'electric', 'grassy', 'misty', 'psychic'];
const BOOSTS = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'], CONDITIONS = ['reflect', 'lightscreen', 'auroraveil', 'tailwind', 'safeguard', 'mist', 'spikes', 'toxicspikes', 'stealthrock', 'stickyweb'];

/* a random team as the simulator makes them (random.js), in the form that Match takes: { species, level, moves, item, ability, stats, gender } */
function randomTeam(options) {
  return OrreRandom.team(options).map(m => ({ species: R.species(m.id), level: m.level, moves: m.moves.map(R.move), item: m.item || '', ability: m.ability, stats: OrreData.stats(m), gender: 'MFN'.indexOf(m.gender) }));
}

class Match {
  /* teams: two lists as randomTeam makes them; options: { doubles, rules, seed, told: the state also tells screens, hazards and conditions } */
  constructor(teams, options) {
    this.options = options; this.random = R.dice(options.seed || 1); this.ids = 0; this.log = options.log ? [] : null; this.id = 'match' + (options.seed || 1);
    const F = this.F = { doubles: !!options.doubles, turn: 1, weather: 0, weatherTurns: 0, terrain: 0, terrainTurns: 0, room: 0, gravity: 0, sides: [], can: Object.assign({ mega: true, zmove: true, dynamax: true }, options.rules) };
    for (let s = 0; s < 2; s++) {
      const S = new R.Side();
      S.mons = teams[s].map((t, entry) => {
        const all = { mega: true, zmove: true, dynamax: true };
        const m = new R.Mon({ side: s, entry, pos: entry, species: t.species, level: t.level, gender: t.gender, moves: t.moves, shadow: false, hiddenPower: -1, known: true, may: all, plan: { mega: false, zmove: false, dynamax: false } });
        [m.hp, m.atk, m.def, m.spa, m.spd, m.spe] = t.stats;
        m.maxhp = m.hp; m.ability = t.ability; m.item = t.item || ''; [m.t0, m.t1 = -1] = t.species.types;
        m.pp = R.packed(t.moves.map(mv => Math.min(60, Math.floor(mv.pp * 1.6))));
        if (m.ability === 'disguise' || m.ability === 'iceface') m.disguise = 1;
        return m;
      });
      F.sides.push(S);
    }
    this.places = F.sides.map(S => S.mons.map((_, i) => i));        /* (party position of each member) */
    this.players = [null, null];
    this.refused = [];
    this.count = 0;
  }

  /* ---- what the game would say ---- */

  settle() {
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
      const i = this.F.sides[s].active[k], pos = this.places[s];
      if (i < 0 || pos[i] === k) continue;
      const other = pos.indexOf(k);
      [pos[i], pos[other]] = [pos[other], pos[i]];
    }
  }

  state() {
    this.settle();
    const F = this.F, told = this.options.told !== false;
    const out = { ev: 'state', match: this.id, turn: F.turn, weather: WEATHER[F.weather], terrain: TERRAIN[F.terrain], terrain_turns: F.terrainTurns, result: 0, sides: [] };
    if (told) out.field = { weather_turns: F.weatherTurns, trick_room: Math.max(0, F.room), gravity: F.gravity };
    F.sides.forEach((S, s) => {
      const party = S.mons.map((m, i) => this.member(S, m, i, s)).sort((x, y) => x.pos - y.pos);
      const side = { name: s ? 'BLUE' : 'RED', active: [0, 1].filter(k => Battle.at(S, k)).map(k => this.places[s][S.active[k]]), party, dynamax_used: !!S.dynamaxUsed };
      if (told) side.conditions = Object.fromEntries(CONDITIONS.map(k => [k, S[k]]));
      out.sides.push(side);
    });
    return out;
  }

  member(S, m, i, s) {
    const sp = m.fix.species, base = R.species(m.mega && sp.holder) || sp, out = S.active.includes(i) && m.hp > 0, real = m.was || m;
    const types = [m.t0, m.t1].filter(t => t >= 0).map(t => R.TYPES[t].toUpperCase());
    const it = { pos: this.places[s][i], entry: m.fix.entry, species_id: base.row, dex: base.num, species: base.name.toUpperCase(), level: m.fix.level, hp: Math.max(0, m.hp), max_hp: m.maxhp, fainted: m.hp <= 0,
      status: NAMES[m.status], item_id: m.item ? 1 : 0, item: (OrreData.item(m.item) || { name: m.item }).name.toUpperCase(), ability_id: 1, ability: (OrreData.ability(m.ability) || { name: m.ability }).name.toUpperCase(),
      gender: 'MFN'[m.fix.gender], shiny: false, out, now_species_id: base.row, now_species: sp.name.toUpperCase(), changed: !!m.mega,
      stats: { hp: m.maxhp, atk: real.atk, def: real.def, spa: real.spa, spd: real.spd, spe: real.spe }, types };
    if (m.mega && out) { it.form = m.mega === 2 ? 'primal' : 'mega'; it.now_species = 'MEGA ' + sp.name.replace(/-Mega/, '').replace('-', ' ').toUpperCase(); }
    if (m.dynamax) it.dynamax = { turns_left: m.dynamax, gigantamax: false };
    if (out) {
      it.boosts = Object.fromEntries(BOOSTS.map((k, n) => [k, m.boosts[n]]));
      if (m.sub) it.substitute_hp = m.sub;
      if (this.options.told !== false) it.volatile = { confusion: m.confused, taunt: m.taunt, encore: m.encore, encore_slot: m.encoreSlot, disable: m.disable, disable_slot: m.disableSlot, seeded: m.seeded, perish: m.perish,
        yawn: m.yawn, bound: m.bind, trapped: m.held, curse: m.cursed, recharge: m.resting, locked_slot: m.lock, charging_slot: m.charging, hidden: !!m.hiding, turns_out: m.turns, toxic_turns: m.status === 4 ? m.count : undefined };
    }
    it.moves = m.fix.moves.map((mv, slot) => ({ slot, id: slot, name: mv.name.toUpperCase(), pp: R.left(m, slot), max_pp: Math.min(60, Math.floor(mv.pp * 1.6)) }));
    return it;
  }

  request(s, k) {
    const F = this.F, S = F.sides[s], E = F.sides[1 - s], m = Battle.at(S, k), acts = Battle.choices(F, s, k);
    if (!m || acts[0] === Battle.NOTHING || m.charging >= 0 || m.raging) return null;           /* (held to its move: not asked) */
    const foes = [0, 1].filter(j => Battle.at(E, j)).map(j => 'foe' + j), ally = F.doubles && Battle.at(S, 1 - k) ? ['ally'] : [];
    const big = acts.some(x => x.max && !m.dynamax), mega = acts.some(x => x.mega);
    const moves = m.fix.moves.map((mv, slot) => {
      const it = { slot, id: slot, name: mv.name.toUpperCase(), pp: R.left(m, slot), max_pp: mv.pp, disabled: !acts.some(x => x.slot === slot && !x.z && !(x.max && !m.dynamax)), targets: mv.aimed ? foes.concat(ally) : [] };
      if (mv.fx.revive) it.revive_targets = S.mons.map((x, i) => (x.hp <= 0 ? this.places[s][i] : -1)).filter(p => p >= 0);
      const z = acts.find(x => x.slot === slot && x.z);
      if (z) { it.zmove = 'Z'; it.ztargets = mv.kind ? foes : it.targets; }
      if (m.dynamax || big) {
        const max = acts.find(x => x.slot === slot && x.max);
        it.maxmove = 'MAX'; it.max_disabled = !max; it.max_power = mv.kind && max ? max.max : 0; it.maxtargets = mv.kind ? foes : [];
        if (m.dynamax) { it.disabled = !max; it.targets = it.maxtargets; }
      }
      return it;
    });
    const struggles = acts.some(x => x.slot === -1 && x.mv);
    const switches = acts.filter(x => x.to >= 0).map(x => this.places[s][x.to]).sort();
    const r = { ev: 'request', id: ++this.ids, side: s, slot: k, pos: this.places[s][S.active[k]], kind: 'move',
      moves: struggles ? [{ slot: -1, id: 165, name: 'STRUGGLE', pp: 1, max_pp: 1, disabled: false, targets: [] }] : moves, switches, trapped: Battle.trapped(F, s, m),
      can_mega: mega, can_zmove: !S.zUsed && F.can.zmove && m.fix.moves.some((mv, slot) => R.left(m, slot) > 0 && R.crystalFits(m, mv)), can_dynamax: big };
    if (r.trapped) r.switches = [];
    if (m.dynamax) { r.dynamaxed = true; r.dynamax_turns_left = m.dynamax; }
    return r;
  }

  /* ---- playing ---- */

  /* the choice of the turn model for an answer */
  action(s, k, request, answer) {
    const F = this.F, S = F.sides[s], m = S.mons[S.active[k]];
    if (answer.type === 'switch') return { slot: -1, mv: null, aim: -1, mega: 0, z: 0, max: 0, to: this.places[s].indexOf(answer.pos) };
    if (answer.slot < 0) return { slot: -1, mv: R.move('struggle'), aim: Battle.at(F.sides[1 - s], 0) ? 0 : 1, mega: 0, z: 0, max: 0, to: -1 };
    const mv = m.fix.moves[answer.slot], slot = request.moves.find(x => x.slot === answer.slot);
    return { slot: answer.slot, mv, aim: { foe0: 0, foe1: 1, ally: 2 }[answer.target] === undefined ? -1 : { foe0: 0, foe1: 1, ally: 2 }[answer.target], mega: answer.mega ? 1 : 0,
      z: answer.zmove ? (mv.kind ? R.zPower(mv) : 1) : 0, max: answer.dynamax || request.dynamaxed ? (mv.kind ? slot.max_power : 1) : 0, to: -1 };
  }

  ask(s, requests) {
    const answers = this.players[s]({ state: this.state(), requests, side: s, format: this.F.doubles ? 'doubles' : 'singles', rules: this.F.can });
    const why = refusals(requests, answers);
    if (why.length) this.refused.push({ why, answers, requests });
    return answers;
  }

  /* who comes in: asks that side's player, as the game does after a knockout or in the middle of a turn */
  change(s) {
    const S = this.F.sides[s];
    this.settle();
    const switches = S.mons.map((m, i) => (m.hp > 0 && !S.active.includes(i) ? this.places[s][i] : -1)).filter(p => p >= 0).sort();
    if (!switches.length) return -1;
    const [answer] = this.ask(s, [{ ev: 'request', id: ++this.ids, side: s, kind: 'switch', moves: [], switches }]);
    return this.places[s].indexOf(answer.action.pos);
  }

  start() {
    const F = this.F, places = F.doubles ? 2 : 1;
    for (let k = 0; k < places; k++) for (let s = 0; s < 2; s++) if (F.sides[s].mons[k]) F.sides[s].active[k] = k;
    for (let k = 0; k < places; k++) for (let s = 0; s < 2; s++) if (Battle.at(F.sides[s], k)) Battle.enter(F, s, k, k);
  }

  turn() {
    const F = this.F, asked = [[], []], acts = [[null, null], [null, null]];
    this.settle();
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
      if (!Battle.at(F.sides[s], k)) continue;
      const r = this.request(s, k);
      if (r) asked[s].push([k, r]); else acts[s][k] = Battle.choices(F, s, k)[0];
    }
    for (let s = 0; s < 2; s++) {
      if (!asked[s].length) continue;
      const answers = this.ask(s, asked[s].map(x => x[1]));
      for (const [k, r] of asked[s]) acts[s][k] = this.action(s, k, r, answers.find(x => x.id === r.id).action);
    }
    if (this.log) this.log.push(this.tell(acts));
    Battle.turn(F, acts, this.random, (G, s) => this.change(s));
    this.check();
    this.count++;
  }

  /* plays to the end: 0 or 1 for the winner, 2 for nobody */
  play(limit) {
    this.start();
    while (Battle.winner(this.F) < 0 && this.count < (limit || 200)) this.turn();
    const w = Battle.winner(this.F);
    if (w >= 0) return w;
    const left = this.F.sides.map(S => S.mons.reduce((n, m) => n + Math.max(0, m.hp) / m.maxhp, 0));
    return Math.abs(left[0] - left[1]) < 0.5 ? 2 : left[0] > left[1] ? 0 : 1;
  }

  /* nothing in the field may be out of its bounds */
  check() {
    for (const S of this.F.sides) for (const m of S.mons) {
      if (!(m.hp >= 0 && m.hp <= m.maxhp) || m.boosts.some(b => !(b >= -6 && b <= 6)) || !(m.atk > 0 && m.spe > 0)) throw new Error('out of bounds: ' + m.fix.species.id + ' ' + JSON.stringify([m.hp, m.maxhp, m.boosts, m.atk, m.spe]));
    }
  }

  tell(acts) {
    const F = this.F, name = (s, k) => { const m = Battle.at(F.sides[s], k); return m ? `${m.fix.species.name} ${Math.round(100 * m.hp / m.maxhp)}%${m.status ? ' ' + NAMES[m.status] : ''}` : '-'; };
    const what = (s, act) => (!act ? '' : act.to >= 0 ? '-> ' + F.sides[s].mons[act.to].fix.species.name : act.mv ? act.mv.name + (act.mega ? ' +Mega' : act.z ? ' +Z' : act.max ? ' +Max' : '') + (F.doubles && act.aim >= 0 ? ' @' + act.aim : '') : 'rest');
    const line = s => [0, 1].filter(k => Battle.at(F.sides[s], k)).map(k => `${name(s, k)} [${what(s, acts[s][k])}]`).join(' + ');
    return `${F.turn}. ${line(0)}  ||  ${line(1)}`;
  }
}

module.exports = { Match, randomTeam };
