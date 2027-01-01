/* What the computer opponent knows of a battle.
 *
 * The game's `state` describes both teams in full. The computer opponent may only use what a player in its place would
 * know: its own team; of the other side the Pokemon that have been out, their HP bar, condition and stat changes, the moves they
 * have used, and the items and abilities that have shown themselves. `remember` keeps that in an object that the caller
 * stores for the whole battle, `look` makes the field from it that the other modules think about. What is not known is
 * filled in with what such a Pokemon usually has (ai-guess.js). */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const R = node ? require('./ai-rules.js') : root.OrreAIRules, Guess = node ? require('./ai-guess.js') : root.OrreAIGuess;

  const words = text => new Set(text.trim().split(/\s+/));
  /* abilities that everybody sees as their Pokemon comes out, or that change what is on the field at once */
  const ANNOUNCED = words(`intimidate drizzle drought sandstream snowwarning electricsurge grassysurge mistysurge psychicsurge pressure
    moldbreaker teravolt turboblaze download trace frisk unnerve airlock cloudnine forewarn anticipation slowstart darkaura fairyaura
    aurabreak deltastream desolateland primordialsea intrepidsword dauntlessshield orichalcumpulse hadronengine tabletsofruin swordofruin
    vesselofruin beadsofruin supremeoverlord comatose specialorder terashift asoneglastrier
    asonespectrier supersweetsyrup hospitality neutralizinggas imposter`);
  const STATUS = { none: 0, burn: 1, paralysis: 2, poison: 3, toxic: 4, sleep: 5, freeze: 6 };
  const BOOSTS = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'];

  const partyOf = (state, side) => (state.sides && state.sides[side] && state.sides[side].party) || [];
  const keyOf = m => (m.entry !== undefined && m.entry !== null ? m.entry : m.pos);

  const upper = t => String(t).toUpperCase().replace(/\s+/g, ' ');
  const itemOf = m => (m.item_id === 0 ? '' : R.byName('item', m.item));
  const abilityOf = m => R.byName('ability', m.ability);
  const moveOf = slot => {
    return R.move(R.byName('move', slot.name));
  };

  /* ---- memory ---- */

  function fresh(state) {
    const memory = { turn: -1, seen: [{}, {}], sides: [{}, {}], field: {}, before: null };
    if (state) memory.match = state.match;
    return memory;
  }

  const DRIVES = new Set(['protosynthesis', 'quarkdrive']);
  /* moves whose use alone tells what is on the field now, with the turns it lasts */
  const LASTS = { reflect: 5, lightscreen: 5, auroraveil: 5, tailwind: 4, safeguard: 5, mist: 5, luckychant: 5 };

  /* Compares the state with the one before and notes what has shown itself. `messages`: the lines of battle text since then
   * (optional). `memory` is changed in place. */
  function remember(memory, state, messages) {
    if (memory.match !== state.match || !memory.seen || (memory.turn > state.turn)) {
      for (const k in memory) delete memory[k];
      Object.assign(memory, fresh(state));
    }
    const before = memory.before, newTurn = memory.turn !== state.turn;
    const lines = (messages || []).map(upper), text = lines.join('\n');
    const now = [{}, {}];
    const used = [], around = [];      /* (everybody who is out or was at the last look, with what it has or had) */
    for (let side = 0; side < 2; side++) for (const m of partyOf(state, side)) {
      const old = before && before[side][keyOf(m)];
      if (m.out || old && old.out) around.push([itemOf(m), abilityOf(m), old && old.item, old && old.ability]);
    }
    const whose = side => (state.sides[side].name ? upper(state.sides[side].name) + "'S " : '');
    /* Whether the text tells of this Pokemon's item or ability: a line names its holder too, or nobody else can be meant. */
    const told = (side, m, id, name) => {
      const about = lines.filter(line => line.includes(upper(name)));
      if (about.length && around.filter(has => has.includes(id)).length < 2) return true;
      return about.some(line => [m.now_species, m.species].some(own => own && line.includes(whose(side) + upper(own))));
    };
    if (newTurn) {
      for (const s of memory.sides) for (const k in LASTS) if (s[k] > 0) s[k]--;
      if (memory.field.trickroom > 0) memory.field.trickroom--;
    }
    for (let side = 0; side < 2; side++) for (const m of partyOf(state, side)) {
      const key = keyOf(m), old = before && before[side][key];
      const seen = memory.seen[side][key] || (memory.seen[side][key] = { out: 0, turns: 0, moves: {}, behind: {}, slots: {}, item: null, ability: null, count: 0, protects: 0 });
      const item = itemOf(m), ability = abilityOf(m);
      const big = !!(m.dynamax || m.dynamaxed), note = now[side][key] = { out: !!m.out, item, ability, hp: m.hp, status: m.status, pp: {}, big };
      if (m.out) seen.out = 1;
      /* turns on the field, and turns of a condition that counts */
      if (newTurn) {
        seen.turns = m.out && old && old.out ? seen.turns + 1 : 0;
        seen.count = m.status === (old && old.status) && m.status !== 'none' ? seen.count + 1 : 0;
      }
      let protectedNow = 0;
      for (const slot of m.moves || []) {
        /* (in the middle of a turn a slot may have the name of the Max Move or Z-Move that it was used for) */
        const mv = moveOf(slot) || R.move(seen.slots[slot.slot]);
        if (!mv) continue;
        seen.slots[slot.slot] = mv.id;
        note.pp[mv.id] = slot.pp;
        const had = old && old.pp[mv.id] !== undefined ? old.pp[mv.id] : slot.max_pp;
        if (slot.pp < had) {
          seen.last = mv.id;
          if (big || old && old.big) { if (mv.kind) seen.behind[mv.type] = 1; else protectedNow = 1; continue; }         /* (a Max Move, or Max Guard) */
          used.push({ side, key, mv, m });
          if (mv.fx.protect || mv.fx.endure || mv.fx.guard) protectedNow = 1;
        }
      }
      if (newTurn) seen.protects = protectedNow ? seen.protects + 1 : 0;
      /* items and abilities */
      if (old && old.item !== item) { if (old.item) seen.had = old.item; seen.item = item; }
      if (m.out && item && told(side, m, item, m.item)) seen.item = item;
      /* (of a Booster Energy used before the first question only the text tells) */
      if (!m.out) seen.boosted = 0;
      else if (!item && (old ? old.item === 'boosterenergy' : DRIVES.has(ability) && text.includes('BOOSTER ENERGY'))) seen.boosted = 1;
      if (m.out && ability && (ANNOUNCED.has(ability) || told(side, m, ability, m.ability))) seen.ability = ability;
      if (m.form === 'mega' || m.form === 'primal') {
        seen.item = item; seen.ability = ability; seen.form = m.form; seen.now = m.now_species;
        if (m.form === 'mega') memory.sides[side].mega = 1;
      }
      if (m.out && old && old.out && newTurn && seen.turns > 0 && m.hp > old.hp && (item === 'leftovers' || item === 'blacksludge')) seen.item = item;
    }
    for (const u of used) {
      const seen = memory.seen[u.side][u.key];
      const z = lines.some(line => line.includes('Z-POWER') && line.includes(whose(u.side))) && R.crystalFits({ item: itemOf(u.m), fix: { species: speciesOf(u.m, seen) } }, u.mv);
      notice(memory, u);
      if (z) memory.sides[u.side].z = 1;
      if (z && u.mv.kind) seen.behind[u.mv.type] = 1; else seen.moves[u.mv.id] = 1;      /* (a Z-Move only tells the type of its attack, as a Max Move does) */
    }
    memory.before = now;
    memory.turn = state.turn;
    return memory;
  }

  /* what a move that was used has left on the field (only needed where the game's state does not say it itself) */
  function notice(memory, used) {
    const { side, mv } = used, own = memory.sides[side], foe = memory.sides[1 - side], fx = mv.fx;
    if (fx.side && LASTS[fx.side]) own[fx.side] = LASTS[fx.side] - 1;
    if (fx.foeside) foe[fx.foeside] = Math.min(fx.foeside === 'spikes' ? 3 : fx.foeside === 'toxicspikes' ? 2 : 1, (foe[fx.foeside] || 0) + 1);
    if (fx.trickroom) memory.field.trickroom = memory.field.trickroom > 0 ? 0 : 4;
    if (fx.spin || fx.clear) for (const k of ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb']) { own[k] = 0; if (fx.clear) foe[k] = 0; }
    if (fx.shatter || fx.clear) for (const k of ['reflect', 'lightscreen', 'auroraveil']) foe[k] = 0;
  }

  /* ---- the field as it is known ---- */

  const FIELD_WORDS = { gmax_wildfire: 1, gmax_vinelash: 2, gmax_cannonade: 3, gmax_volcalith: 4 };

  /* How well a species goes with what a party member looks like now: its types, and whether its stats can come from these base
   * stats. (Which form a Pokemon has is there for everybody to see; the game's state only says it in numbers of its own.) */
  function likeness(sp, m) {
    const types = (m.types || []).map(R.typeOf), stats = m.stats || {}, level = m.level || 50;
    let n = types.length === sp.types.length && types.every((t, i) => sp.types[i] === t) ? 4 : 0;
    BASE.forEach((k, i) => {
      if (stats[k] === undefined) return;
      const low = R.statsOf(sp.stats, level, NOTHING, NOTHING, 0, i || 1)[i], high = R.statsOf(sp.stats, level, FULL, ALL, i || 1, 0)[i];
      if (stats[k] < low || stats[k] > high) return;
      /* possible; and more likely so with full IVs and a nature that leaves this stat alone */
      n += stats[k] >= R.statsOf(sp.stats, level, FULL, NOTHING, 0, 0)[i] && stats[k] <= R.statsOf(sp.stats, level, FULL, ALL, 0, 0)[i] ? 1 : 0.6;
    });
    return n;
  }
  const BASE = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'], NOTHING = [0, 0, 0, 0, 0, 0], FULL = [31, 31, 31, 31, 31, 31], ALL = [252, 252, 252, 252, 252, 252];

  /* the species that a party member is now, its Mega Evolution or other form included (`seen` knows one that is back in its ball) */
  function speciesOf(m, seen) {
    const form = m.form === 'mega' || m.form === 'primal' ? m.form : (seen && seen.form) || '';
    const all = R.numbered(m.dex).map(id => R.species(id)).filter(sp => sp.kind !== 'look' && sp.kind !== 'giant');
    let list = form ? all.filter(sp => sp.kind === form) : all.filter(sp => sp.kind !== 'mega' && sp.kind !== 'primal' && sp.kind !== 'ultra');
    if (form === 'mega' && list.length > 1) {
      const item = itemOf(m), letter = /([XYZ])$/.exec(String((seen && seen.now) || m.now_species || '').trim().toUpperCase());
      const stone = [].concat(...all.map(sp => sp.mega)).find(x => x.stone && x.stone === item);
      list = list.filter(sp => (stone ? sp.id === stone.id : !letter || sp.id.endsWith(letter[1].toLowerCase())));
    }
    if (!list.length) list = all;
    if (!form && list.some(sp => sp.row === m.now_species_id)) list = list.filter(sp => sp.row === m.now_species_id);
    let best = list[0], most = -1;
    if (list.length > 1) for (const sp of list) { const n = likeness(sp, m) - (sp.battleOnly && !form ? 0.5 : 0) + (sp.id === sp.base ? 0.2 : 0); if (n > most) { most = n; best = sp; } }
    return best || new R.Species(R.idOf(m.species) || 'unknown', { name: m.species, types: m.types });
  }

  function common(mon, m, seen) {
    const types = (m.types || []).map(R.typeOf);
    const own = types.length && types[0] >= 0 ? types : mon.fix.species.types;
    mon.t0 = own[0] !== undefined ? own[0] : -1; mon.t1 = own[1] !== undefined ? own[1] : -1;
    mon.status = STATUS[m.status] || 0;
    mon.count = mon.status === STATUS.toxic ? seen.count : mon.status === STATUS.sleep ? Math.max(1, 2 - seen.count) : 0;
    if (m.boosts) mon.boosts = BOOSTS.map(k => m.boosts[k] || 0);
    mon.turns = seen.turns;
    mon.protects = seen.protects;
    const form = m.form || seen.form;
    mon.mega = form === 'mega' ? 1 : form === 'primal' ? 2 : 0;
    if (m.dynamax || m.dynamaxed) { mon.dynamax = (m.dynamax && m.dynamax.turns_left) || m.dynamax_turns_left || 1; mon.gmax = m.gigantamax ? 1 : 0; }
    if (seen.had && mon.ability === 'unburden' && !mon.item) mon.unburden = 1;
    if (seen.boosted) mon.boosted = 1;
    if (seen.last && mon.fix.moves) {
      const k = mon.fix.moves.findIndex(mv => mv && mv.id === seen.last);
      if (k >= 0 && m.out) { mon.last = k; mon.streak = 1; }
    }
    if ((mon.ability === 'disguise' || mon.ability === 'iceface') && !/busted|noice/i.test(String(m.form || '') + m.now_species)) mon.disguise = 1;
    if (mon.ability === 'slowstart' && m.out && seen.turns < 5) mon.slow = 5 - seen.turns;
    extras(mon, m);
  }

  /* conditions that a Pokemon loses by leaving, where the game's state tells them (`volatile`) */
  const PLAIN = { confusion: 'confused', taunt: 'taunt', encore: 'encore', disable: 'disable', seeded: 'seeded', perish: 'perish', yawn: 'yawn', bound: 'bind',
    trapped: 'held', curse: 'cursed', nightmare: 'nightmare', ring: 'ring', salt: 'salt', recharge: 'resting', focus: 'focused', flash_fire: 'fired',
    charged: 'charged', protects: 'protects', turns_out: 'turns', float: 'float', grounded: 'grounded', heal_block: 'healblock', embargo: 'embargo',
    torment: 'torment', attract: 'attracted', stockpile: 'stock', minimized: 'minimized', no_ability: 'noAbility', times_hit: 'timesHit', tar: 'tar' };
  function extras(mon, m) {
    const v = m.volatile;
    if (!v) return;
    /* (a slot is the game's; the moves of the other side stand in the order in which they were seen) */
    const own = slot => { const named = (m.moves || []).find(x => x.slot === slot), mv = named && moveOf(named); return mv ? mon.fix.moves.indexOf(mv) : -1; };
    for (const k in PLAIN) if (v[k] !== undefined) mon[PLAIN[k]] = +v[k];
    if (v.toxic_turns !== undefined && mon.status === STATUS.toxic) mon.count = v.toxic_turns;
    if (v.encore_slot !== undefined) mon.encoreSlot = own(v.encore_slot);
    if (v.disable_slot !== undefined) mon.disableSlot = own(v.disable_slot);
    if (v.locked_slot !== undefined) mon.lock = own(v.locked_slot);
    if (v.charging_slot !== undefined) { mon.charging = own(v.charging_slot); mon.hiding = v.hidden ? 1 : 0; }
  }

  const sexOf = g => (g === 'M' ? 0 : g === 'F' ? 1 : 2);

  /* A battle can keep Mega Evolution, Z-Moves and Dynamax for certain slots of a team: special = { mega: [slots], zmove: [slots],
   * dynamax: [slots] }; without it, or without one of its lists, everybody may. `may`: what a member is allowed; `plan`: what is
   * kept for it, so that it does not spend it lightly. A slot counts the team as it was at the start: `pos` changes with every
   * switch, `entry` does not. */
  const ANYTHING = { mega: true, zmove: true, dynamax: true }, NOTHING_KEPT = { mega: false, zmove: false, dynamax: false };
  const SPECIAL = ['mega', 'zmove', 'dynamax'];
  function rights(special, party, m) {
    const may = Object.assign({}, ANYTHING), plan = Object.assign({}, NOTHING_KEPT);
    if (special) {
      const slot = party.filter(x => keyOf(x) < keyOf(m)).length;
      for (const kind of SPECIAL) if (special[kind]) may[kind] = plan[kind] = special[kind].includes(slot);
    }
    return { may, plan };
  }

  /* One of its own: everything is known. */
  function ownMon(m, seen, side, right) {
    const sp = speciesOf(m, seen);
    const slots = [];
    for (const slot of m.moves || []) slots[slot.slot] = moveOf(slot);
    for (let k = 0; k < slots.length; k++) if (slots[k] === undefined) slots[k] = null;
    const mon = new R.Mon({ side, entry: keyOf(m), pos: m.pos, species: sp, level: m.level || 50, gender: sexOf(m.gender), moves: slots, shadow: !!m.shadow,
      hiddenPower: -1, known: true, may: right.may, plan: right.plan });
    mon.hp = m.hp; mon.maxhp = m.max_hp || 1;
    const s = m.stats || {};
    mon.atk = s.atk || 1; mon.def = s.def || 1; mon.spa = s.spa || 1; mon.spd = s.spd || 1; mon.spe = s.spe || 1;
    mon.ability = abilityOf(m); mon.item = itemOf(m);
    mon.pp = R.packed([0, 1, 2, 3].map(k => { const slot = (m.moves || []).find(x => x.slot === k); return slot ? slot.pp : 0; }));
    if (m.substitute_hp) mon.sub = m.substitute_hp;
    common(mon, m, seen);
    return mon;
  }

  /* One of the other side: its numbers are those that such a Pokemon usually has. */
  function foeMon(m, seen, side, level, doubles) {
    const sp = speciesOf(m, seen);
    const set = Guess.usual(sp, m.level || 50, Guess.shown(seen), level, doubles);
    const mon = new R.Mon({ side, entry: keyOf(m), pos: m.pos, species: sp, level: m.level || 50, gender: sexOf(m.gender), moves: set.moves, shadow: !!m.shadow,
      hiddenPower: -1, known: false, seen, may: ANYTHING, plan: NOTHING_KEPT });
    const part = m.max_hp ? m.hp / m.max_hp : 0;
    let hp = set.stats[0];
    if (m.dynamax || m.dynamaxed) hp *= 2;
    mon.maxhp = hp;
    mon.hp = m.hp > 0 ? Math.max(1, Math.round(hp * part)) : 0;
    [, mon.atk, mon.def, mon.spa, mon.spd, mon.spe] = set.stats;
    mon.ability = seen.ability !== null ? seen.ability : set.ability;
    mon.item = seen.item !== null ? seen.item : set.item;
    mon.pp = R.packed([16, 16, 16, 16]);
    if (m.substitute_hp) mon.sub = Math.max(1, Math.floor(hp / 4));
    common(mon, m, seen);
    return mon;
  }

  const CONDITIONS = ['reflect', 'lightscreen', 'auroraveil', 'tailwind', 'safeguard', 'mist', 'luckychant', 'spikes', 'toxicspikes', 'stealthrock', 'stickyweb'];

  /* The field for the player of `side`. options: { doubles, level (of play), rules (of the battle), places: [place, place] where each
   * side's only Pokemon stands, if known, special: which slots of its team may use which special move (see `rights`), preview: both
   * teams were shown before the battle } */
  function look(state, side, memory, options) {
    const o = options || {};
    const F = { doubles: !!o.doubles || state.sides.some(x => (x.active || []).length > 1), turn: state.turn || 1, weather: R.WEATHER[state.weather] || 0, weatherTurns: 5, terrain: R.TERRAIN[state.terrain] || 0,
      terrainTurns: state.terrain_turns || 0, room: memory.field.trickroom || 0, gravity: 0, magicroom: 0, wonderroom: 0, sides: [], me: side,
      can: { mega: true, zmove: true, dynamax: true } };
    if (o.rules) for (const k in F.can) if (o.rules[k] === false) F.can[k] = false;
    const extra = state.field || {};
    if (extra.weather_turns !== undefined) F.weatherTurns = extra.weather_turns;
    if (state.field) F.room = extra.trick_room || 0;
    if (extra.gravity !== undefined) F.gravity = extra.gravity;
    for (let s = 0; s < 2; s++) {
      const S = new R.Side(), given = state.sides[s] || {}, kept = memory.sides[s], cond = given.conditions || {};
      for (const k of CONDITIONS) S[k] = cond[k] !== undefined ? +cond[k] : state.field ? 0 : kept[k] || 0;
      S.steelsurge = cond.gmax_steelsurge ? 1 : 0;
      for (const k in FIELD_WORDS) if (cond[k]) { S.burning = cond[k]; S.burningKind = FIELD_WORDS[k]; }
      S.megaUsed = kept.mega ? 1 : 0;
      S.zUsed = kept.z ? 1 : 0;
      S.dynamaxUsed = given.dynamax_used ? 1 : 0;
      const at = new Map();
      for (const m of partyOf(state, s)) {
        const seen = memory.seen[s][keyOf(m)] || { moves: {}, item: null, ability: null, turns: 0, count: 0, protects: 0 };
        if (!m.hp) S.fallen++;
        if (s !== side && !seen.out && !o.preview) { if (m.hp) S.unknown++; continue; }
        at.set(m.pos, S.mons.length);
        S.mons.push(s === side ? ownMon(m, seen, s, rights(o.special, partyOf(state, s), m)) : foeMon(m, seen, s, o.level, F.doubles));
      }
      const out = given.active || [];
      out.forEach((pos, k) => {
        /* one alone in a double battle may stand in either place */
        const place = out.length > 1 ? k : o.places && o.places[s] !== undefined ? o.places[s] : F.doubles && pos === 1 ? 1 : 0;
        if (place < 2 && at.has(pos)) S.active[place] = at.get(pos);
      });
      for (const m of S.mons) if (m.ability === 'supremeoverlord') m.fallenAllies = S.fallen;
      F.sides.push(S);
    }
    for (const S of F.sides) for (const i of S.active) {
      if (i < 0) continue;
      const m = S.mons[i];
      m.paradox = R.driven(F, m);
      if (!m.paradox && m.item === 'boosterenergy') m.item = '';      /* (it would have used it when it came) */
    }
    return F;
  }

  const api = { fresh, remember, look, moveOf, itemOf, abilityOf, speciesOf, keyOf, ANNOUNCED };
  if (node) module.exports = api; else root.OrreAISee = api;
})(typeof globalThis === 'object' ? globalThis : this);
