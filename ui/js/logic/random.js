/* Random teams that make sense: sets that work, a plan for the whole team, no type that beats everybody, and weaker Pokémon at a higher level.
 *
 *   OrreRandom.team({ format, size, level, gens: [1, 5], legends, mega, zmove, dynamax, even, seed }) → members, the first one goes out first
 *     level: the highest one; strong Pokémon are a few levels below it (even: true gives everybody the same) · gens: only these generations
 *     mega, zmove, dynamax: false when the battle has none; with them a team as a rule has one Pokémon that can Mega Evolve, and one with a Z-Crystal or one
 *     that can Gigantamax; never two of a kind
 *   OrreRandom.member(id, { format, level, items: [taken], seed }) → one good set for this Pokémon
 *
 * The same seed gives the same team on every machine: only whole numbers and plain arithmetic are used. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const Data = node ? require('./data.js') : root.OrreData, Sets = node ? require('./sets.js') : root.OrreSets;

  // ---- numbers from a seed ----

  function numbers(seed) {
    let h = 1779033703;
    for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = h << 13 | h >>> 19; }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  const pick = (list, random) => list[Math.floor(random() * list.length)];

  // ---- who may come ----

  const words = text => text.trim().split(/\s+/);
  const NEVER = new Set(words('unown cosmog cosmoem kubfu poipole meltan gimmighoulroaming'));
  // these can still evolve and are good with an Eviolite, or for what they do
  const YOUNG = new Set(words(`chansey porygon2 scyther dusclops magneton rhydon gligar tangela haunter kadabra sneasel murkrow clefairy electabuzz magmar togetic roselia
    piloswine doublade pikachu typenull duraludon vigoroth dipplin`));

  /* how strong a Pokémon is, about 1 for a usual one: its stats, more for the better attack, and what its ability makes of them */
  const ABILITY = {
    hugepower: 90, purepower: 90, wonderguard: 60, speedboost: 45, protean: 25, libero: 25, multiscale: 25, shadowshield: 25, drizzle: 25, drought: 25,
    intimidate: 20, magicguard: 25, regenerator: 25, furcoat: 45, icescales: 45, gorillatactics: 45, adaptability: 25, sheerforce: 20, toughclaws: 20, moxie: 15,
    beastboost: 15, prankster: 20, magicbounce: 20, shadowtag: 40, arenatrap: 25, poisonheal: 25, guts: 20, technician: 20, waterbubble: 40, triage: 20,
    intrepidsword: 30, orichalcumpulse: 40, hadronengine: 40, sandstream: 20, snowwarning: 20, electricsurge: 25, psychicsurge: 25, grassysurge: 25,
    imposter: 260, unaware: 15, disguise: 25, truant: -170, slowstart: -170, defeatist: -110,
  };
  function strength(id) {
    const s = Data.species(id), [hp, atk, def, spa, spd, spe] = s.stats, first = ABILITY[s.abilities[0]];
    const extra = Math.max(...s.abilities.filter(Boolean).map(a => ABILITY[a] || 0), first < 0 && !s.abilities[2] ? first : -999);
    return (Math.min(hp, 130) + (def + spd) * 0.95 + Math.max(atk, spa) * 1.35 + Math.min(atk, spa) * 0.25 + spe * 1.1 + extra) / 510;
  }
  const levelOf = (id, o) => (o.even ? o.level : Math.max(1, Math.round(o.level * Math.min(1, Math.max(0.84, 1.24 - 0.28 * strength(id))))));

  /* every Pokémon by its number, with those of its forms that may come */
  function families(o) {
    const byNumber = new Map();
    for (const [id, s] of Data.list('species')) {
      if (s.battleOnly || s.kind === 'look' || NEVER.has(id) || (s.evolves && !YOUNG.has(id) && !(o.dynamax && s.gmax))) continue;
      if ((o.gens && !o.gens.includes(s.gen)) || (!o.legends && s.legend)) continue;
      if (!byNumber.has(s.num)) byNumber.set(s.num, []);
      byNumber.get(s.num).push(id);
    }
    return byNumber;
  }

  // ---- what a team can be about ----

  const THEMES = {
    rain: { types: 'water', not: 'fire' }, sun: { types: 'fire', not: 'water' }, sand: { types: 'rock ground steel' }, snow: { types: 'ice' },
    electric: { types: 'electric' }, grassy: { types: 'grass' }, psychic: { types: 'psychic' }, trickroom: { types: '' },
  };
  function brings(id, theme) {
    const s = Data.species(id);
    return theme === 'trickroom' ? Data.learnset(id).includes('trickroom') && s.stats[5] < 75 : s.abilities.some(a => Sets.WEATHER_OF[a] === theme);
  }
  function likes(id, theme) {
    const s = Data.species(id);
    if (theme === 'trickroom') return s.stats[5] <= 50 && Math.max(s.stats[1], s.stats[3]) >= 95 ? 1 : 0;
    if (s.abilities.some(a => Sets.FITS_WEATHER[a] === theme)) return 2;
    const storm = theme === 'rain' && s.types.includes('flying') && Data.learnset(id).includes('hurricane');
    return storm || words(THEMES[theme].types).some(type => s.types.includes(type)) ? 1 : 0;
  }

  // ---- how well one more fits ----

  const HAZARD = new Set(words('stealthrock spikes toxicspikes stickyweb')), CLEAR = new Set(words('rapidspin defog mortalspin tidyup'));
  const PIVOT = new Set(words('uturn voltswitch flipturn partingshot teleport')), PACE = new Set(words('tailwind trickroom icywind electroweb thunderwave'));
  const FRIEND = new Set(words('fakeout followme ragepowder helpinghand tailwind trickroom decorate coaching healpulse wideguard'));
  // what one in a team does for all
  const ONCE = ['stealthrock', 'stickyweb', 'spikes', 'toxicspikes', 'rapidspin defog mortalspin', 'healbell aromatherapy', 'reflect', 'lightscreen', 'auroraveil',
    'tailwind', 'followme ragepowder'].map(words);
  const IMMUNE = {
    levitate: 'ground', eartheater: 'ground', flashfire: 'fire', wellbakedbody: 'fire', waterabsorb: 'water', stormdrain: 'water', dryskin: 'water',
    voltabsorb: 'electric', lightningrod: 'electric', motordrive: 'electric', sapsipper: 'grass',
  };

  function traits(m, as) {
    const s = Data.species(as || m.id), ability = as ? s.abilities[0] : m.ability, has = set => m.moves.some(id => set.has(id));
    const hits = m.moves.map(id => Data.move(id)).filter(x => x && x.kind !== 'status'), physical = hits.filter(x => x.kind === 'physical').length;
    const setup = m.moves.some(id => Sets.SETUP.physical[id] > 4 || Sets.SETUP.special[id] > 4);
    const taken = type => (IMMUNE[ability] === type ? 0 : Data.effect(type, s.types)) * (ability === 'thickfat' && (type === 'fire' || type === 'ice') ? 0.5 : 1);
    return {
      s, hits, setup, kind: hits.length < 2 ? 'none' : physical * 2 > hits.length ? 'physical' : physical * 2 < hits.length ? 'special' : 'both',
      helper: hits.length < 3 && !setup, hazard: has(HAZARD), clear: has(CLEAR), pivot: has(PIVOT), pace: has(PACE), friend: has(FRIEND),
      priority: hits.some(x => x.priority > 0 && x.id !== 'fakeout'), weather: Sets.WEATHER_OF[ability], loves: Sets.FITS_WEATHER[ability],
      room: m.moves.includes('trickroom'), takes: Data.types.map(taken), attacks: new Set(hits.map(x => x.type)), slow: s.stats[5] < 60, fast: s.stats[5] >= 95,
    };
  }

  function score(t, team, o, theme) {
    let mark = 0;
    const all = team.map(x => x.traits), count = test => all.filter(test).length, places = o.size - team.length;
    for (const type of t.s.types) mark -= [0, 2, 9, 99][Math.min(3, count(x => x.s.types.includes(type)))];
    t.takes.forEach((factor, i) => {
      const weak = count(x => x.takes[i] > 1), safe = count(x => x.takes[i] < 1);
      if (factor > 1) mark -= weak - safe >= 1 ? (weak - safe) * 3.5 + (factor > 2 ? 2 : 0) : 0.4;
      if (factor < 1 && weak > safe) mark += factor === 0 ? 3 : 2;
    });
    mark += [...t.attacks].filter(type => !all.some(x => x.attacks.has(type))).length * 0.6;
    const same = count(x => x.kind === t.kind);
    if (t.kind !== 'none' && same > o.size / 2) mark -= (same - o.size / 2) * 4;
    const helpers = count(x => x.helper);
    if (t.helper) mark -= helpers >= Math.ceil(o.size / 3) ? 12 : 0; else if (!helpers && o.size > 3) mark -= places < 3 ? 4 : 0;
    if (t.setup && count(x => x.setup) > 1) mark -= 4;
    if (o.format === 'singles') {
      if (t.hazard) mark += count(x => x.hazard) ? -4 : o.size > 4 ? 4 : 0;
      if (t.clear) mark += count(x => x.clear) ? -3 : o.size > 4 ? 2 : 0;
      if (t.pivot && !count(x => x.pivot)) mark += 2;
    } else {
      if (t.friend && count(x => x.friend) < 2) mark += 4;
      if (t.pace) mark += count(x => x.pace) > 1 ? -4 : count(x => x.pace) ? 0 : 4;
    }
    if (t.weather) mark -= all.some(x => x.weather) ? 14 : 0;
    if (t.loves) mark += t.loves === theme || all.some(x => x.weather === t.loves) ? 5 : -3;
    if (t.room && theme !== 'trickroom') mark -= t.slow ? 1 : 5;
    if (theme === 'trickroom') mark += (t.slow ? 5 : t.fast ? -9 : -2) - (t.room && count(x => x.room) > 1 ? 6 : 0);
    if ((t.fast || t.priority) && theme !== 'trickroom' && !count(x => x.fast || x.priority)) mark += 2;
    if (theme && THEMES[theme].not && t.s.types.includes(THEMES[theme].not)) mark -= 5;
    return mark;
  }

  // ---- the team ----

  function team(options) {
    const usual = { format: 'singles', size: 6, level: 50, legends: true, mega: true, zmove: true, dynamax: true, even: false, seed: 1 };
    const o = Object.assign(usual, options);
    if (o.gens && !o.gens.length) o.gens = null;
    const random = numbers(['team', o.seed, o.format, o.size, o.level, (o.gens || []).join('.'), o.legends, o.mega, o.zmove, o.dynamax].join('|'));
    const byNumber = families(o), chosen = [], items = new Set(), left = new Set(byNumber.keys());
    let theme = null, great = 0, legends = 0;

    const weight = id => {
      const s = Data.species(id);
      return s.class === 'restricted' ? 0.35 : s.legend ? 0.6 : s.evolves ? (o.dynamax && s.gmax ? 0.4 : 0.12) : 1;
    };
    const open = id => {
      const s = Data.species(id);
      return left.has(s.num) && !(s.class === 'restricted' && great) && !(s.legend && legends >= Math.ceil(o.size / 3));
    };
    function draw(test) {
      const forms = [...left].map(number => byNumber.get(number).filter(id => open(id) && (!test || test(id)))).filter(ids => ids.length);
      if (!forms.length) return null;
      let mark = random() * forms.reduce((sum, ids) => sum + weight(ids[0]), 0);
      return pick(forms.find(ids => (mark -= weight(ids[0])) < 0) || forms[0], random);
    }
    function take(member, as) {
      const s = Data.species(member.id);
      left.delete(s.num);
      if (s.class === 'restricted') great++;
      if (s.legend) legends++;
      if (member.item) items.add(member.item);
      chosen.push({ member, traits: traits(member, as) });
    }
    const set = (id, more) => {
      const done = ONCE.filter(line => line.some(move => chosen.some(x => x.member.moves.includes(move)))).flat();
      const room = o.format === 'singles' || theme === 'trickroom';
      return Sets.make(id, Object.assign({ format: o.format, items, random, weather: theme, room, done }, more));
    };
    /* of some that come by chance, the one that helps the team most; next() gives a member and the Mega form it will take */
    function takeBest(many, next) {
      let best = null, most = -Infinity;
      for (let i = 0; i < many; i++) {
        const one = next();
        if (!one) break;
        const mark = score(traits(one.member, one.as), chosen, o, theme) + random() * 3;
        if (mark > most) { best = one; most = mark; }
      }
      if (best) take(best.member, best.as);
      return best;
    }
    const few = () => (chosen.length ? 3 : 1);         // (the first one may be anybody)

    // the plan: weather, terrain or Trick Room for some teams
    if (o.size > 3 && random() < (o.format === 'doubles' ? 0.55 : 0.35)) {
      const wish = pick(Object.keys(THEMES).filter(t => o.format === 'doubles' || t !== 'trickroom'), random), first = draw(id => brings(id, wish));
      if (first && [...left].some(number => byNumber.get(number).some(id => id !== first && likes(id, wish)))) {
        theme = wish;
        const member = set(first, wish === 'trickroom' ? { must: wish } : {});
        if (wish !== 'trickroom') member.ability = Data.species(first).abilities.find(a => Sets.WEATHER_OF[a] === wish);
        take(member);
      }
    }
    // what makes a battle big: a Mega Evolution, and a Z-Move or a Gigantamax form or both; a small team has room for one of them
    const small = o.size < 3, first = random(), mega = o.mega && first < (small ? 0.55 : 0.95), second = random();
    const both = o.zmove && o.dynamax, more = !small || !mega, crystal = o.zmove && more && second < (both ? 0.7 : 0.85);
    const giant = o.dynamax && more && (both ? second > (small ? 0.7 : 0.45) : second < 0.85);
    if (mega) {
      const other = m => theme && theme !== 'trickroom' && Data.species(m.id).abilities.some(a => Sets.WEATHER_OF[a] && Sets.WEATHER_OF[a] !== theme);
      const forms = id => (Data.species(id).mega || []).filter(m => !(m.stone && items.has(m.stone)) && !other(m));
      takeBest(few(), () => {
        const id = draw(one => forms(one).length > 0), as = id && pick(forms(id), random).id;
        return id && { member: set(id, { as }), as };
      });
    }
    if (crystal && chosen.length < o.size) {
      const owners = new Set(Data.list('items').filter(([, item]) => item.group === 'crystal').flatMap(([, item]) => item.for || []));
      const may = ({ needs, evolves, stats }) => !needs && !evolves && Math.max(stats[1], stats[3]) >= 90;
      takeBest(few(), () => {
        const id = (random() < 0.5 && draw(one => owners.has(one))) || draw(one => may(Data.species(one)));
        return id && { member: set(id, { crystal: true }) };
      });
    }
    if (giant && chosen.length < o.size) {
      // an item that holds it to one move does nothing while it is large
      const held = new Set([...items, 'choiceband', 'choicespecs', 'choicescarf']);
      takeBest(few(), () => {
        const id = draw(one => Data.species(one).gmax);
        return id && { member: set(id, { items: held }) };
      });
    }

    // the others; with a plan, first some who like it
    for (let friends = theme ? Math.min(2, o.size - 3) : 0; chosen.length < o.size && left.size; friends--) {
      const fan = friends > 0 ? one => likes(one, theme) > (random() < 0.5 ? 1 : 0) : null;
      const found = takeBest(9, () => {
        const id = (fan && draw(fan)) || draw();
        return id && { member: set(id) };
      });
      if (!found) break;
    }
    return order(chosen, o, random).map(x => complete(x.member, levelOf(x.member.id, o), random));
  }

  /* who prepares something goes first, who needs others to have prepared it goes last */
  function order(chosen, o, random) {
    const big = item => item && /stone|crystal/.test(item.group), two = o.format === 'doubles';
    const place = ({ traits: t, member }) => (t.hazard && !two ? -4 : 0) - (t.weather ? 3 : 0) - (t.friend && two ? 3 : 0) - (t.pivot ? 1 : 0) + (t.setup ? 2 : 0)
      + (big(Data.item(member.item)) ? 2 : 0) + random() * 3;
    return chosen.map(x => [x, place(x)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }

  /* level, gender, now and then a shiny one, and one of its looks */
  function complete(m, level, random) {
    const s = Data.species(m.id), looks = (Data.species(s.base).forms || []).filter(id => Data.species(id).kind === 'look' && Data.species(id).holder === m.id);
    const look = looks.length && random() < 0.7 ? pick(looks, random) : m.id;
    const gender = m.gender || (typeof s.gender === 'string' ? s.gender : random() < s.gender ? 'M' : 'F');
    return {
      id: look, name: '', level, item: m.item, ability: m.ability, nature: m.nature, gender, shiny: random() < 0.02, moves: m.moves, evs: m.evs, ivs: m.ivs,
    };
  }

  function member(id, options) {
    const o = Object.assign({ format: 'singles', level: 50, items: [], seed: 1 }, options), random = numbers(['member', id, o.seed, o.format].join('|'));
    const s = Data.species(id), own = s.kind === 'look' ? s.holder : id;
    return Object.assign(complete(Sets.make(own, { format: o.format, items: o.items, random }), o.level, random), { id, shiny: false });
  }

  const api = { team, member, strength };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OrreRandom = api;
})(typeof globalThis === 'object' ? globalThis : this);
