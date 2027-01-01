/* What the pickers of the Team Builder show: search, filters, order and jump marks of the lists of species, moves, items and abilities, and what a
 * team is good and weak at. Pure functions on rows made from OrreData's entries; they work in the page and in node. */
(function (root) {
  'use strict';

  const TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
  const LAST_OF_GENERATION = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
  const plain = text => String(text).toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '');
  const wordsOf = text => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const generation = num => LAST_OF_GENERATION.findIndex(last => num <= last) + 1 || 9;

  // ---- names: "Rotom-Wash" is Rotom with the word Wash beside it, "Charizard-Mega-X" is Mega Charizard X ----

  const REGIONS = { Alola: 'Alolan', Galar: 'Galarian', Hisui: 'Hisuian', Paldea: 'Paldean' };
  const formOf = s => (s.form === 'F' ? 'Female' : (s.form || '').replace(/-/g, ' '));
  /* base: the entry of s.base */
  const nameOf = (s, base) => (s.form && base ? base.name : s.name);
  function titleOf(s, base) {
    const name = nameOf(s, base), form = formOf(s);
    if (s.kind === 'giant') return 'Gigantamax ' + name;
    const [first, ...rest] = form.split(' '), before = REGIONS[first] || (['mega', 'primal', 'ultra'].includes(s.kind) ? first : '');
    return before ? [before, name, ...rest].join(' ') : form ? name + ' ' + form : name;
  }

  // ---- rows ----

  const row = (id, entry, more) => ({ id, entry, name: entry.name, key: plain(entry.name).replace(/ /g, ''), words: wordsOf(entry.name), more: more.flatMap(wordsOf) });

  // what a player would look for; `learns` = the ids of the moves the species can have
  const HELP = new Set(['tailwind', 'trickroom', 'lightscreen', 'reflect', 'auroraveil', 'followme', 'ragepowder', 'helpinghand', 'wish', 'healbell', 'aromatherapy', 'healpulse',
    'lifedew', 'pollenpuff', 'stealthrock', 'spikes', 'toxicspikes', 'stickyweb', 'willowisp', 'thunderwave', 'spore', 'sleeppowder', 'yawn', 'taunt', 'encore', 'fakeout',
    'wideguard', 'quickguard', 'defog', 'rapidspin', 'icywind', 'electroweb', 'partingshot', 'haze', 'allyswitch', 'coaching', 'decorate', 'memento', 'nuzzle', 'leechseed']);
  const ROLES = [
    { id: 'physical', name: 'Physical attacker', is: s => s[1] >= 95 && s[1] >= s[3] - 5 },
    { id: 'special', name: 'Special attacker', is: s => s[3] >= 95 && s[3] >= s[1] - 5 },
    { id: 'fast', name: 'Fast', is: s => s[5] >= 95 },
    { id: 'slow', name: 'Slow and strong', is: s => s[5] <= 50 && Math.max(s[1], s[3]) >= 95 },
    { id: 'wall', name: 'Physical wall', is: s => s[2] >= 95 && s[0] + s[2] >= 170 },
    { id: 'shield', name: 'Special wall', is: s => s[4] >= 95 && s[0] + s[4] >= 170 },
    { id: 'support', name: 'Support', is: (s, learns) => learns.reduce((n, m) => n + HELP.has(m), 0) >= 7 },
  ];

  /* every Pokémon a team can have; other looks of the same one are chosen in the team */
  function speciesRows(entries, tools) {
    const all = new Map(entries);
    return entries.filter(([, s]) => !s.kind).map(([id, s]) => {
      const learns = tools.learns(id) || [], base = all.get(s.base);
      return Object.assign(row(id, s, [...s.types, ...s.abilities.filter(Boolean).map(tools.ability), titleOf(s, base), s.mega.length ? 'mega' : '', s.gmax ? 'gigantamax gmax' : '']), {
        title: titleOf(s, base), short: nameOf(s, base), form: formOf(s), num: s.num, gen: s.gen, types: s.types, stats: s.stats, total: s.stats.reduce((a, b) => a + b, 0), final: !s.evolves, legend: !!s.legend,
        mega: !!s.mega.length, gmax: !!s.gmax, learns: new Set(learns), roles: ROLES.filter(r => r.is(s.stats, learns)).map(r => r.id),
      });
    }).sort((a, b) => a.num - b.num || (a.id !== a.entry.base) - (b.id !== b.entry.base));
  }

  /* attacks by what they do from this species, the best known others among them; far from exact, but the useful ones come first */
  const WORTH = { protect: 96, recover: 100, roost: 100, slackoff: 100, softboiled: 100, milkdrink: 95, moonlight: 88, morningsun: 88, synthesis: 88, strengthsap: 98, shoreup: 98,
    wish: 84, rest: 50, substitute: 88, swordsdance: 104, dragondance: 108, nastyplot: 104, calmmind: 98, quiverdance: 112, shellsmash: 112, bulkup: 84, irondefense: 60, agility: 70,
    rockpolish: 70, autotomize: 66, curse: 76, coil: 88, shiftgear: 104, tidyup: 90, victorydance: 104, tailglow: 104, stealthrock: 100, spikes: 86, toxicspikes: 80, stickyweb: 90,
    willowisp: 94, thunderwave: 88, toxic: 92, spore: 112, sleeppowder: 92, hypnosis: 66, yawn: 76, leechseed: 88, taunt: 86, encore: 86, trick: 76, switcheroo: 72, tailwind: 96,
    trickroom: 90, lightscreen: 84, reflect: 84, auroraveil: 96, followme: 98, ragepowder: 98, helpinghand: 82, wideguard: 74, quickguard: 60, haze: 66, defog: 78, healbell: 70,
    aromatherapy: 70, partingshot: 98, whirlwind: 68, roar: 66, healpulse: 66, lifedew: 72, kingsshield: 98, spikyshield: 98, banefulbunker: 98, silktrap: 90, burningbulwark: 98,
    detect: 70, destinybond: 74, memento: 66, perishsong: 60, bellydrum: 84, clangoroussoul: 100, noretreat: 94, filletaway: 90, doubleteam: 30, painsplit: 70, raindance: 66,
    sunnyday: 66, sandstorm: 40, snowscape: 50, electricterrain: 50, grassyterrain: 50, mistyterrain: 45, psychicterrain: 50, revivalblessing: 90, coaching: 66, decorate: 76 };
  // a turn of rest or of preparation, and attacks that work now and then only
  const SLOW = new Set(('hyperbeam gigaimpact frenzyplant blastburn hydrocannon rockwrecker roaroftime prismaticlaser eternabeam meteorassault solarbeam solarblade skyattack razorwind ' +
    'fly dig dive bounce phantomforce shadowforce skullbash freezeshock iceburn meteorbeam electroshot skydrop selfdestruct explosion mistyexplosion finalgambit focuspunch dreameater ' +
    'snore lastresort synchronoise belch steelbeam mindblown chloroblast futuresight doomdesire guillotine horndrill fissure sheercold bide').split(' '));
  function moveScore(id, m, species) {
    if (m.kind === 'status') return WORTH[id] || 20;
    const own = species && species.types.includes(m.type) ? 1.5 : 1, s = species ? species.stats : null;
    const side = s ? s[m.kind === 'physical' ? 1 : 3] / Math.max(s[1], s[3]) : 1;
    let v = (m.power > 1 ? m.power : 60) * (m.accuracy ? Math.min(1, m.accuracy / 100) : 1) * own * (0.35 + 0.65 * side);
    if (m.priority > 0) v += 25;
    return SLOW.has(id) ? v * 0.45 : v;
  }
  function moveRows(entries, species) {
    return entries.map(([id, m]) => Object.assign(row(id, m, [m.type, m.kind]), {
      type: m.type, kind: m.kind, power: m.power > 1 ? m.power : 0, accuracy: m.accuracy || 0, pp: m.pp, own: !!species && m.kind !== 'status' && species.types.includes(m.type), score: moveScore(id, m, species),
    }));
  }

  const KNOWN = ('leftovers lifeorb choicescarf choiceband choicespecs focussash assaultvest heavydutyboots sitrusberry rockyhelmet lumberry eviolite expertbelt weaknesspolicy ' +
    'boosterenergy safetygoggles covertcloak clearamulet loadeddice throatspray blacksludge airballoon mentalherb whiteherb powerherb lightclay flameorb toxicorb redcard ejectbutton ' +
    'ejectpack mirrorherb punchingglove widelens scopelens brightpowder quickclaw kingsrock shellbell heatrock damprock smoothrock icyrock terrainextender figyberry wikiberry magoberry aguavberry iapapaberry ' +
    'liechiberry petayaberry salacberry custapberry chestoberry').split(' ');
  const KNOWN_AT = new Map(KNOWN.map((id, i) => [id, i]));
  function itemRows(entries, speciesId) {
    return entries.map(([id, it]) => Object.assign(row(id, it, [it.group || '', it.text || '']), {
      group: it.group || 'held', text: it.text || '', mine: !!speciesId && (it.for || []).includes(speciesId), known: KNOWN_AT.has(id) ? KNOWN_AT.get(id) : 999,
    }));
  }

  // ---- search: every word has to be found; entries whose name begins with the text come first ----

  function rank(r, words, whole) {
    if (r.key.startsWith(whole) || String(r.num) === whole) return 5;
    let least = 5;
    for (const w of words) {
      const v = r.key.startsWith(w) ? 4 : r.words.some(x => x.startsWith(w)) ? 3 : w.length > 1 && r.words.some(x => x.includes(w)) ? 2 : w.length > 2 && r.more.some(x => x.startsWith(w)) ? 1 : 0;
      if (!v) return 0;
      least = Math.min(least, v);
    }
    return least;
  }
  function search(rows, text) {
    const words = plain(text).split(' ').filter(Boolean), whole = words.join('');
    if (!whole) return rows;
    const found = [];
    rows.forEach((r, i) => { const v = rank(r, words, whole); if (v) found.push([v, i, r]); });
    return found.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(f => f[2]);
  }

  // ---- filters: an empty field lets everything through ----

  const FILTERS = {
    species: (r, f) => (f.types || []).every(t => r.types.includes(t)) && (!f.gens || !f.gens.length || f.gens.includes(r.gen)) && (!f.role || r.roles.includes(f.role)) &&
      (!f.final || r.final) && (!f.special || (f.special === 'ordinary' ? !r.legend : r[f.special])) && (!f.move || r.learns.has(f.move)),
    moves: (r, f) => (!f.types || !f.types.length || f.types.includes(r.type)) && (!f.kind || r.kind === f.kind),
    items: (r, f) => !f.group || (f.group === 'mine' ? r.mine : r.group === f.group),
  };
  const filter = (kind, rows, f) => f && FILTERS[kind] ? rows.filter(r => FILTERS[kind](r, f)) : rows;
  const filterCount = f => Object.values(f || {}).reduce((n, v) => n + (Array.isArray(v) ? v.length : v ? 1 : 0), 0);

  // ---- orders: `mark` is what L and R jump by ----

  const letter = r => /^[a-z]/.test(r.key) ? r.key[0].toUpperCase() : '#';
  const byName = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  const down = f => (a, b) => f(b) - f(a) || byName(a, b);
  const stat = (id, name, i) => ({ id, name, sort: down(r => r.stats[i]), value: r => r.stats[i], mark: r => String(Math.floor(r.stats[i] / 10) * 10) });
  const ORDERS = {
    species: [
      { id: 'num', name: 'Number', sort: null, mark: r => String(generation(r.num)), flag: m => 'Generation ' + m },
      { id: 'name', name: 'Name', sort: byName, mark: letter },
      stat('hp', 'HP', 0), stat('atk', 'Attack', 1), stat('def', 'Defense', 2), stat('spa', 'Sp. Atk', 3), stat('spd', 'Sp. Def', 4), stat('spe', 'Speed', 5),
      { id: 'total', name: 'Total', sort: down(r => r.total), value: r => r.total, mark: r => String(Math.floor(r.total / 50) * 50) },
    ],
    moves: [
      { id: 'best', name: 'Useful first', sort: down(r => r.score) },
      { id: 'name', name: 'Name', sort: byName, mark: letter },
      { id: 'type', name: 'Type', sort: (a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || b.power - a.power || byName(a, b), mark: r => r.type, flag: m => m[0].toUpperCase() + m.slice(1) },
      { id: 'power', name: 'Power', sort: down(r => r.power), mark: r => String(Math.floor(r.power / 10) * 10) },
      { id: 'accuracy', name: 'Accuracy', sort: down(r => r.accuracy || 101) },
      { id: 'pp', name: 'PP', sort: down(r => r.pp), mark: r => String(r.pp) },
    ],
    items: [
      { id: 'best', name: 'Useful first', sort: (a, b) => b.mine - a.mine || a.known - b.known || byName(a, b) },
      { id: 'name', name: 'Name', sort: byName, mark: letter },
    ],
  };
  const orderOf = (kind, id) => ORDERS[kind].find(o => o.id === id) || ORDERS[kind][0];
  /* the rows a list shows: { text, filter, order, back: true to turn the order round } */
  function view(kind, rows, ask) {
    const order = orderOf(kind, ask.order), kept = filter(kind, rows, ask.filter);
    const sorted = order.sort ? [...kept].sort(order.sort) : [...kept];
    if (ask.back) sorted.reverse();
    return search(sorted, ask.text || '');
  }

  // ---- a team's types ----

  const SHIELDS = { levitate: { ground: 0 }, eartheater: { ground: 0 }, flashfire: { fire: 0 }, wellbakedbody: { fire: 0 }, heatproof: { fire: 0.5 }, waterbubble: { fire: 0.5 },
    waterabsorb: { water: 0 }, stormdrain: { water: 0 }, dryskin: { water: 0, fire: 1.25 }, voltabsorb: { electric: 0 }, lightningrod: { electric: 0 }, motordrive: { electric: 0 },
    sapsipper: { grass: 0 }, thickfat: { fire: 0.5, ice: 0.5 }, purifyingsalt: { ghost: 0.5 }, fluffy: { fire: 2 } };
  /* for each type, how hard it hits each member: `effect(type, [types])` is OrreData's */
  function defence(members, data) {
    return TYPES.map(type => {
      const hits = members.map(m => {
        const s = data.species(m.id);
        if (!s) return 1;
        let v = data.effect(type, s.types);
        const shield = SHIELDS[m.ability];
        if (shield && type in shield) v *= shield[type];
        if (m.ability === 'wonderguard' && v < 2) v = 0;
        if (m.item === 'airballoon' && type === 'ground') v = 0;
        return v;
      });
      return { type, hits, weak: hits.filter(v => v > 1).length, safe: hits.filter(v => v < 1).length };
    });
  }
  /* for each type, how many members have an attack that is very effective on it */
  function offence(members, data) {
    return TYPES.map(type => ({ type, can: members.filter(m => (m.moves || []).some(id => { const mv = id && data.move(id); return mv && mv.kind !== 'status' && data.effect(mv.type, [type]) > 1; })).length }));
  }

  const api = { TYPES, ROLES, ORDERS, generation, formOf, nameOf, titleOf, speciesRows, moveRows, itemRows, search, filter, filterCount, orderOf, view, defence, offence };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OrrePick = api;
})(typeof globalThis === 'object' ? globalThis : this);
