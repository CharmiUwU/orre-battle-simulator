/* Battles as the game describes them (its events `state` and `request`), made from short descriptions; and the game's own
 * refusals, to check that an answer is allowed. */
'use strict';
const R = require('../../ui/js/logic/ai-rules.js');

const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const list = text => (Array.isArray(text) ? text : String(text || '').trim().split(/\s+/).filter(Boolean));

class Scene {
  /* data: OrreData, or the one of sample.js that can `add` species */
  constructor(data) { this.data = data; this.count = 0; this.requests = 0; }

  /* one party member. about: { is: a species of the data, or types and stats for a new one, moves: 'a b c d', ability, item, level,
   * hp: 0..1, status, boosts: { atk: 1 }, pp: { move: left }, evs, out, better: { types, stats, ability } of the Mega Evolution its item gives, ... } */
  member(about, entry) {
    const data = this.data, level = about.level || 50;
    const own = about.id || 'mon' + ++this.count, big = about.better;
    if (big) data.add(own + 'mega', { types: big.types, stats: big.stats, abilities: [big.ability || 'none'], base: own, form: 'Mega', kind: 'mega', holder: own });
    const id = about.is || data.add(own, { types: about.types, stats: about.stats, abilities: about.abilities || [about.ability || 'none'],
      mega: big ? [{ stone: about.item, id: own + 'mega' }] : [], learns: about.learns ? list(about.learns) : list(about.moves), weight: about.weight, evolves: about.evolves });
    const sp = data.species(id);
    const stats = R.statsOf(sp.stats, level, about.ivs || [31, 31, 31, 31, 31, 31], about.evs || [84, 84, 84, 84, 84, 84], 0, 0);
    const part = about.hp === undefined ? 1 : about.hp, hp = part <= 0 ? 0 : Math.max(1, Math.round(stats[0] * part));
    const item = about.item || '', ability = about.ability || sp.abilities[0] || 'none';
    const moves = list(about.moves).map((name, slot) => {
      const mv = data.move(name);
      if (!mv) throw new Error('no such move in the sample: ' + name);
      return { slot, id: mv.num || 0, name: mv.name.toUpperCase(), pp: about.pp && about.pp[name] !== undefined ? about.pp[name] : mv.pp, max_pp: mv.pp, key: name };
    });
    const row = (sp.engine && sp.engine.row) || sp.num;
    return { pos: entry, entry, species_id: row, dex: sp.num, species: sp.name.toUpperCase(), level, hp, max_hp: stats[0], fainted: !hp,
      status: about.status || 'none', item_id: item ? 1 : 0, item: item.toUpperCase(), ability_id: 1,
      ability: ability.toUpperCase(), gender: about.gender || 'N', shiny: false, out: false, now_species_id: row, now_species: sp.name.toUpperCase(),
      changed: false, stats: Object.fromEntries(STATS.map((k, i) => [k, stats[i]])), types: sp.types.map(t => t.toUpperCase()), moves, about };
  }

  /* about: { mine: [members], foe: [members], doubles, turn, weather, terrain, conditions: [{}, {}], field, side: which side thinks,
   * the first one or two of each team are out (or those with out: true) } */
  make(about) {
    const doubles = !!about.doubles, side = about.side || 0;
    const parties = [about.mine, about.foe].map(team => team.map((m, i) => this.member(m, i)));
    if (side) parties.reverse();
    const sides = parties.map((party, s) => {
      const named = party.filter(m => m.about.out), out = named.length ? named : party.filter(m => m.hp > 0).slice(0, doubles ? 2 : 1);
      for (const m of out) {
        m.out = true;
        m.boosts = Object.assign({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }, m.about.boosts);
        if (m.about.sub) m.substitute_hp = Math.floor(m.max_hp / 4);
        if (m.about.volatile) m.volatile = m.about.volatile;
      }
      const cond = (about.conditions || [])[side ? 1 - s : s];
      return Object.assign({ name: s ? 'BLUE' : 'RED', active: out.map(m => m.pos), party, dynamax_used: false }, cond ? { conditions: cond } : {});
    });
    const state = { ev: 'state', match: about.match || 'scene' + ++this.count, turn: about.turn || 2, weather: about.weather || 'none', terrain: about.terrain || 'none', terrain_turns: about.terrain ? 4 : 0, result: 0, sides };
    if (about.field || about.conditions) state.field = about.field || {};
    const requests = [];
    sides[side].active.forEach((pos, k) => { requests.push(this.request(state, side, sides[side].party[pos], k, about)); });
    return { state, requests, side, format: doubles ? 'doubles' : 'singles' };
  }

  request(state, side, m, k, about) {
    const foes = state.sides[1 - side], own = state.sides[side], opt = m.about;
    const foeNames = foes.active.map((_, j) => 'foe' + j), ally = own.active.length > 1 ? ['ally'] : [];
    const disabled = list(opt.disabled);
    const moves = m.moves.map(slot => {
      const mv = this.data.move(slot.key), aimed = mv.target === 'one';
      const out = { slot: slot.slot, id: slot.id, name: slot.name, pp: slot.pp, max_pp: slot.max_pp, disabled: slot.pp <= 0 || disabled.includes(slot.key), targets: aimed ? foeNames.concat(ally) : [] };
      if (slot.key === 'revivalblessing') out.revive_targets = own.party.filter(x => !x.hp).map(x => x.pos);
      if (opt.can_zmove && list(opt.can_zmove).includes(slot.key)) { out.zmove = 'Z'; out.ztargets = mv.kind === 'status' ? out.targets : foeNames; }
      if (opt.can_dynamax || opt.dynamaxed) {
        const type = R.typeOf(mv.type);
        out.maxmove = 'MAX'; out.max_power = mv.kind === 'status' ? 0 : R.maxPower(R.move(slot.key), type); out.max_disabled = slot.pp <= 0;
        out.maxtargets = mv.kind === 'status' ? [] : foeNames;
        if (opt.dynamaxed) { out.disabled = out.max_disabled; out.targets = out.maxtargets; }
      }
      return out;
    });
    const usable = moves.some(x => !x.disabled);
    const request = { ev: 'request', id: ++this.requests, side, slot: k, pos: m.pos, kind: 'move',
      moves: usable ? moves : [{ slot: -1, id: 165, name: 'STRUGGLE', pp: 1, max_pp: 1, disabled: false, targets: [] }],
      switches: opt.trapped ? [] : own.party.filter(x => x.hp > 0 && !x.out).map(x => x.pos), trapped: !!opt.trapped,
      can_mega: !!opt.can_mega, can_zmove: !!opt.can_zmove };
    if (opt.can_mega) request.mega_species = 'MEGA';
    if (opt.can_dynamax) request.can_dynamax = true;
    if (opt.dynamaxed) { request.dynamaxed = true; request.dynamax_turns_left = opt.dynamaxed; m.dynamax = { turns_left: opt.dynamaxed, gigantamax: false }; m.hp *= 2; m.max_hp *= 2; }
    void about;
    return request;
  }

  /* the request after a knockout */
  change(state, side) {
    const own = state.sides[side];
    return { ev: 'request', id: ++this.requests, side, kind: 'switch', moves: [], switches: own.party.filter(x => x.hp > 0 && !x.out).map(x => x.pos) };
  }
}

/* Why the game would refuse these answers; an empty list if it takes them all. */
function refusals(requests, answers) {
  const out = [], taken = [];
  let once = { mega: 0, zmove: 0, dynamax: 0 };
  if (answers.length !== requests.length) out.push(`${answers.length} answers to ${requests.length} requests`);
  for (const { id, action } of answers) {
    const r = requests.find(x => x.id === id);
    if (!r) { out.push('no request with id ' + id); continue; }
    if (!action) { out.push('no action'); continue; }
    if (action.type === 'switch') {
      if (r.kind === 'move' && r.trapped) out.push('trapped');
      if (!r.switches.includes(action.pos)) out.push('that party member cannot come in');
      if (taken.includes(action.pos)) out.push('the other Pokemon is already changing to that one');
      taken.push(action.pos);
      continue;
    }
    if (r.kind === 'switch' || action.type !== 'move') { out.push('a change was asked for'); continue; }
    const m = r.moves.find(x => x.slot === action.slot);
    if (!m) { out.push('no move in that slot'); continue; }
    const big = action.dynamax || r.dynamaxed;
    if (big ? m.max_disabled : m.disabled) out.push('that move cannot be used now');
    if (action.dynamax && (!r.can_dynamax || action.mega || action.zmove)) out.push('no Dynamax now');
    if (action.mega && (!r.can_mega || action.zmove || r.dynamaxed)) out.push('no Mega Evolution now');
    if (action.zmove && (!r.can_zmove || !m.zmove || r.dynamaxed)) out.push('no Z-Move now');
    const targets = action.dynamax ? m.maxtargets : action.zmove ? m.ztargets : m.targets;
    if (targets && targets.length ? !targets.includes(action.target) : action.target !== undefined) out.push('wrong target ' + action.target);
    if (m.revive_targets && !big ? !m.revive_targets.includes(action.revive_pos) : action.revive_pos !== undefined) out.push('wrong revive_pos');
    for (const k in once) if (action[k]) once[k]++;
  }
  for (const k in once) if (once[k] > 1) out.push('two at once: ' + k);
  return out;
}

module.exports = { Scene, refusals };
