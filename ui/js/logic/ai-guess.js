/* What a Pokemon of the other side most likely has: the moves it has not shown, its ability, its item, its numbers.
 *
 * Any experienced player knows the sets that a species is usually played with. Here they come from the same source as the random
 * teams (sets.js). A set counts for less the more it contradicts what has been seen, and what has been seen is always kept. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const Data = node ? require('./data.js') : root.OrreData, Sets = node ? require('./sets.js') : root.OrreSets, R = node ? require('./ai-rules.js') : root.OrreAIRules;

  const MANY = 10;                   /* sets kept in mind for each species */

  /* The sets one thinks of for a species, always the same ones: the most usual first. A third of those who can have a Mega Stone hold one. */
  function common(sp, doubles) {
    const id = sp.kind && sp.holder ? sp.holder : sp.id, key = id + (doubles ? ' doubles' : ''), all = R.shelf('sets');
    if (all.has(key)) return all.get(key);
    const random = R.dice(R.mix(key)), stones = (Data.species(id) || {}).mega || [], list = [];
    all.set(key, list);
    if (!Data.species(id)) return list;
    for (let i = 0; i < MANY; i++) {
      const o = { format: doubles ? 'doubles' : 'singles', random: i ? random : () => 0.5 };
      if (stones.length && i % 3 === 1) o.as = stones[(i / 3 | 0) % stones.length].id; else if (i === 5) o.crystal = true;
      const made = Sets.make(id, o), nature = Data.nature(made.nature) || { up: 0, down: 0 };
      list.push({ moves: made.moves.map(R.move).filter(Boolean), item: made.item || '', ability: made.ability || '', evs: made.evs, ivs: made.ivs, up: nature.up, down: nature.down });
    }
    return list;
  }

  /* What a Pokemon has shown: { moves: [Move], types, item, ability }, null for what is not known. Of a Max Move or a Z-Move one only
   * sees the type of its attack: `types` are those of which no attack is known yet. */
  function shown(seen) {
    const moves = Object.keys(seen.moves).map(id => R.move(id)).filter(Boolean);
    return { moves, types: Object.keys(seen.behind || {}).map(Number).filter(type => !attackOf(moves, type)), item: seen.item, ability: seen.ability };
  }
  const attackOf = (moves, type) => moves.find(mv => mv.kind && mv.type === type);

  /* how well a set goes with what is known, 1 if nothing speaks against it */
  function fits(set, known) {
    let v = 1;
    for (const mv of known.moves) if (!set.moves.includes(mv)) v *= 0.15;
    for (const type of known.types) if (!attackOf(set.moves, type)) v *= 0.15;
    if (known.item !== null && known.item !== undefined && known.item !== set.item) v *= known.item === '' ? 0.8 : 0.3;
    if (known.ability !== null && known.ability !== undefined && known.ability !== set.ability) v *= 0.4;
    return v;
  }

  /* the set as it is thought to be: what is known, and the rest as in `set` */
  function complete(sp, level, set, known) {
    const moves = known.moves.slice(0, 4), add = mv => { if (mv && moves.length < 4 && !moves.includes(mv)) moves.push(mv); };
    for (const type of known.types) add(attackOf(set.moves, type) || obvious(sp, type));
    for (const mv of set.moves) add(mv);
    return { moves, item: known.item !== null && known.item !== undefined ? known.item : set.item, ability: known.ability !== null && known.ability !== undefined ? known.ability : set.ability,
      stats: R.statsOf(sp.stats, level, set.ivs, set.evs, set.up, set.down) };
  }

  /* a Pokemon nobody has heard of: as strong as it can be, with what it has shown */
  const plain = sp => {
    const physical = sp.stats[1] >= sp.stats[3];
    return { moves: [], item: '', ability: sp.abilities[0] || '', evs: [4, physical ? 252 : 0, 0, physical ? 0 : 252, 0, 252], ivs: [31, 31, 31, 31, 31, 31], up: 5, down: physical ? 3 : 1 };
  };

  /* The set one expects: { moves (four, the shown ones first), item, ability, stats }. `strength` of play: below 2 only the moves that were
   * seen count, and one plain attack of each of its types; items are not thought of. */
  function usual(sp, level, known, strength, doubles) {
    let best = null, most = -1;
    for (const set of common(sp, doubles)) { const v = fits(set, known); if (v > most) { most = v; best = set; } }
    best = best || plain(sp);
    if (strength >= 2) return complete(sp, level, best, known);
    const moves = known.moves.slice(0, 4);
    for (const type of known.types.concat(sp.types)) {
      if (moves.length >= 4 || attackOf(moves, type)) continue;
      const mv = obvious(sp, type);
      if (mv) moves.push(mv);
    }
    return Object.assign(complete(sp, level, best, known), { moves, item: known.item || '' });
  }
  /* the attack of a type that comes to mind first */
  function obvious(sp, type) {
    const id = sp.kind && sp.holder ? sp.holder : sp.id, all = R.shelf('attacks');
    if (!all.has(id)) all.set(id, Data.species(id) ? Sets.attacks(id, sp.abilities[0] || '') : []);
    const first = all.get(id).find(x => x.type === R.TYPES[type] && x.worth > 40);
    return first ? R.move(first.id) : null;
  }

  /* One possible set, drawn by chance, the usual ones more often: for looking ahead against several. `random()` gives 0 to 1. */
  function drawn(sp, level, known, random, doubles) {
    const list = common(sp, doubles);
    if (!list.length) return complete(sp, level, plain(sp), known);
    const weights = list.map(set => fits(set, known)), sum = weights.reduce((n, w) => n + w, 0);
    let left = random() * sum;
    for (let i = 0; i < list.length; i++) { left -= weights[i]; if (left <= 0) return complete(sp, level, list[i], known); }
    return complete(sp, level, list[0], known);
  }

  const api = { usual, drawn, shown };
  if (node) module.exports = api; else root.OrreAIGuess = api;
})(typeof globalThis === 'object' ? globalThis : this);
