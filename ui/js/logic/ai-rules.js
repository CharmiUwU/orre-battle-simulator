/* The rules of a battle that the computer opponent reckons with: types, stats, who is faster, how much a hit does.
 *
 * The damage follows the game's own formula step by step (power, attack and defense each with their chain of modifiers in
 * 4096ths, then spread, weather, critical hit, roll, same type, type chart, burn, final modifiers), so that its results
 * are the game's own numbers wherever everything about both Pokemon is known. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const Data = node ? require('./data.js') : root.OrreData, Moves = node ? require('./ai-moves.js') : root.OrreAIMoves;

  /* ---- types ---- */

  const TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug',
    'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy', 'shadow'];
  const T = Object.create(null);
  TYPES.forEach((name, i) => { T[name] = i; });
  T.electr = T.electric; T.psychc = T.psychic; T.fight = T.fighting;   /* (as the game writes them) */
  const NONE = -1;
  const [NORMAL, FIRE, WATER, ELECTRIC, GRASS, ICE, FIGHTING, POISON, GROUND, FLYING, PSYCHIC, BUG, ROCK, GHOST, DRAGON, DARK, STEEL, FAIRY, SHADOW] = TYPES.keys();

  /* attacking type: what it is strong, weak and useless against */
  const CHART_TEXT = {
    normal: ['', 'rock steel', 'ghost'],
    fire: ['grass ice bug steel', 'fire water rock dragon', ''],
    water: ['fire ground rock', 'water grass dragon', ''],
    electric: ['water flying', 'electric grass dragon', 'ground'],
    grass: ['water ground rock', 'fire grass poison flying bug dragon steel', ''],
    ice: ['grass ground flying dragon', 'fire water ice steel', ''],
    fighting: ['normal ice rock dark steel', 'poison flying psychic bug fairy', 'ghost'],
    poison: ['grass fairy', 'poison ground rock ghost', 'steel'],
    ground: ['fire electric poison rock steel', 'grass bug', 'flying'],
    flying: ['grass fighting bug', 'electric rock steel', ''],
    psychic: ['fighting poison', 'psychic steel', 'dark'],
    bug: ['grass psychic dark', 'fire fighting poison flying ghost steel fairy', ''],
    rock: ['fire ice flying bug', 'fighting ground steel', ''],
    ghost: ['psychic ghost', 'dark', 'normal'],
    dragon: ['dragon', 'steel', 'fairy'],
    dark: ['psychic ghost', 'fighting dark fairy', ''],
    steel: ['ice rock fairy', 'fire water electric steel', ''],
    fairy: ['fighting dragon dark', 'fire poison steel', '']
  };
  const N = TYPES.length;
  const CHART = new Float64Array(N * N).fill(1);
  for (const name in CHART_TEXT) CHART_TEXT[name].forEach((list, k) => {
    for (const other of list.split(' ')) if (other) CHART[T[name] * N + T[other]] = [2, 0.5, 0][k];
  });

  const typeOf = name => {
    const t = T[String(name == null ? '' : name).toLowerCase()];
    return t === undefined ? NONE : t;
  };
  /* one attacking type against one defending type */
  const against = (type, other) => (type < 0 || other < 0 ? 1 : CHART[type * N + other]);

  /* ---- numbers as the game rounds them ---- */

  const modify = (value, m) => Math.floor((value * m + 2047) / 4096);
  const chain = (m, next) => (m * next + 2048) >> 12;
  const STAGE = [2 / 8, 2 / 7, 2 / 6, 2 / 5, 2 / 4, 2 / 3, 1, 3 / 2, 4 / 2, 5 / 2, 6 / 2, 7 / 2, 8 / 2];
  const ACCURACY_STAGE = [3 / 9, 3 / 8, 3 / 7, 3 / 6, 3 / 5, 3 / 4, 1, 4 / 3, 5 / 3, 6 / 3, 7 / 3, 8 / 3, 9 / 3];
  const staged = (value, stage) => Math.floor(value * STAGE[stage + 6]);

  /* numbers from 0 to 1 from a seed (mulberry32), and a seed from anything */
  function dice(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mix(...parts) {
    let h = 2166136261;
    for (const part of parts) for (const c of String(part)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  }

  /* ---- items ---- */

  const words = text => text.trim().split(/\s+/);
  const TYPE_ITEMS = Object.create(null);
  for (const pair of words(`silkscarf-normal charcoal-fire flameplate-fire mysticwater-water seaincense-water waveincense-water
    splashplate-water magnet-electric zapplate-electric miracleseed-grass roseincense-grass meadowplate-grass nevermeltice-ice
    icicleplate-ice blackbelt-fighting fistplate-fighting poisonbarb-poison toxicplate-poison softsand-ground earthplate-ground
    sharpbeak-flying skyplate-flying twistedspoon-psychic oddincense-psychic mindplate-psychic silverpowder-bug insectplate-bug
    hardstone-rock rockincense-rock stoneplate-rock spelltag-ghost spookyplate-ghost dragonfang-dragon dracoplate-dragon
    blackglasses-dark dreadplate-dark metalcoat-steel ironplate-steel fairyfeather-fairy pixieplate-fairy`)) {
    const [item, type] = pair.split('-');
    TYPE_ITEMS[item] = T[type];
  }
  const RESIST_BERRIES = Object.create(null);
  for (const pair of words(`occaberry-fire passhoberry-water wacanberry-electric rindoberry-grass yacheberry-ice chopleberry-fighting
    kebiaberry-poison shucaberry-ground cobaberry-flying payapaberry-psychic tangaberry-bug chartiberry-rock kasibberry-ghost
    habanberry-dragon colburberry-dark babiriberry-steel roseliberry-fairy chilanberry-normal`)) {
    const [item, type] = pair.split('-');
    RESIST_BERRIES[item] = T[type];
  }
  const HEAVY_ITEMS = new Set(words('ironball machobrace powerweight powerbracer powerbelt powerlens powerband poweranklet'));
  /* the items of these families belong to their holder: nothing takes them away */
  const isFixedItem = (item, species) => /ite[xyz]?$/.test(item) && item !== 'eviolite' || /iumz$/.test(item) || /memory$/.test(item) ||
    /drive$/.test(item) || (/plate$/.test(item) && species === 'arceus') || item === 'redorb' || item === 'blueorb' ||
    item === 'griseousorb' || /^rusted/.test(item) || /mask$/.test(item) || item === 'boosterenergy';

  /* ---- abilities ---- */

  const set = text => new Set(words(text));
  const MOLD_BREAKERS = set('moldbreaker teravolt turboblaze');
  /* what Mold Breaker does not get past */
  const UNBREAKABLE = set('shadowshield prismarmor fullmetalbody neuroforce asoneglastrier asonespectrier');
  /* abilities that make one type's attacks half as strong again */
  const OF_TYPE = { steelworker: STEEL, steelyspirit: STEEL, firemane: FIRE, transistor: ELECTRIC, dragonsmaw: DRAGON, rockypayload: ROCK };
  const ATE = { aerilate: FLYING, pixilate: FAIRY, refrigerate: ICE, galvanize: ELECTRIC, dragonize: DRAGON };
  /* abilities that take a type's moves in: what they get for it is in ai-battle.js */
  const ABSORB = { voltabsorb: ELECTRIC, lightningrod: ELECTRIC, motordrive: ELECTRIC, waterabsorb: WATER, dryskin: WATER,
    stormdrain: WATER, flashfire: FIRE, wellbakedbody: FIRE, sapsipper: GRASS, eartheater: GROUND };

  /* ---- the game's data, prepared once ---- */

  const idOf = text => {
    if (text == null) return '';
    return String(text).toLowerCase().replace(/♀/g, 'f').replace(/♂/g, 'm').normalize('NFD').replace(/[^a-z0-9]/g, '');
  };

  /* whom a move covers: both foes, all but its user, one by chance; '' for one target or none */
  const REACH = { foes: 'foes', others: 'all', random: 'random' };

  class Move {
    constructor(id, raw) {
      const kinds = Moves.kinds(id);
      const fx = Moves.effect(id);
      this.id = id;
      this.name = raw.name || id;
      this.type = typeOf(raw.type);
      this.kind = raw.kind === 'physical' ? 1 : raw.kind === 'special' ? 2 : 0;
      this.power = this.kind ? raw.power || 0 : 0;
      this.accuracy = raw.accuracy > 100 ? 0 : raw.accuracy || 0;
      this.pp = raw.pp || 5;
      this.priority = raw.priority || 0;
      this.fx = fx;
      this.depends = fx.power || '';
      this.reach = REACH[raw.target] || '';
      this.aimed = raw.target === 'one';
      const flags = raw.flags || [];
      this.contact = flags.includes('contact');
      this.sound = flags.includes('sound');
      this.punch = flags.includes('punch');
      this.bite = flags.includes('bite');
      this.ball = flags.includes('bullet');
      this.slice = flags.includes('slicing');
      this.wind = flags.includes('wind');
      this.powder = flags.includes('powder') || id === 'ragepowder';
      this.pulse = !!kinds.pulse;
      this.stomps = !!kinds.stomps;
      this.hits = fx.hits || null;
      this.added = fx.added;
      this.forced = fx.added.length > 0 || !!fx.brnraised;   /* (what Sheer Force trades for power) */
      this.reckless = !!(fx.recoil || fx.crash);
      this.shadow = this.type === SHADOW || /^shadow(blast|blitz|bolt|break|chill|down|end|fire|half|hold|mist|panic|rave|rush|shed|sky|storm|wave)$/.test(id);
      if (this.shadow) this.type = SHADOW;
    }
  }

  /* nothing resists Struggle */
  const STRUGGLE = new Move('struggle', { name: 'Struggle', type: 'none', kind: 'physical', power: 50, accuracy: 0, pp: 1, target: 'one' });

  const GENDER = { M: 0, F: 1, N: 2 };
  class Species {
    constructor(id, raw) {
      this.id = id;
      this.name = raw.name || id;
      this.num = raw.num || 0;
      this.base = raw.base || id;
      this.types = (raw.types || []).map(typeOf);
      this.stats = raw.stats || [80, 80, 80, 80, 80, 80];
      this.abilities = (raw.abilities || []).filter(Boolean).map(idOf);
      this.weight = raw.weight || 50;
      this.gender = raw.gender;
      this.evolves = Array.isArray(raw.evolves) ? raw.evolves.length > 0 : !!raw.evolves;
      this.mega = raw.mega || [];
      this.kind = raw.kind || '';              /* '' one of its own; mega primal ultra giant battle item look: a form of `holder` */
      this.holder = raw.holder || '';
      this.battleOnly = !!raw.battleOnly;
      this.row = raw.engine && raw.engine.row;   /* the game's own number for it, if the data have it */
    }
  }

  /* What has been worked out from the data so far, kept for the next time: one shelf for each kind. `renew` empties them all (the data
   * have changed). */
  let shelves = new Map();
  const shelf = kind => { if (!shelves.has(kind)) shelves.set(kind, new Map()); return shelves.get(kind); };
  const renew = () => { shelves = new Map(); };
  const raw = (kind, id) => (id ? Data[kind](id) : null) || null;
  /* one of a kind by its id, made of the data's entry when it is asked for the first time */
  function kept(kind, id, make) {
    const all = shelf(kind);
    let it = all.get(id);
    if (it === undefined) { const r = raw(kind, id); it = r ? make(id, r) : null; all.set(id, it); }
    return it;
  }
  const move = id => (id === 'struggle' ? STRUGGLE : kept('move', id, (i, r) => new Move(i, r)));
  const species = id => kept('species', id, (i, r) => new Species(i, r));

  /* An id from the game's spelling of a name: the same letters, or a shortened name whose letters all come, in order, in
   * one name of the list (GRASSTERRAIN for Grassy Terrain). */
  const RENAMED = { vicegrip: 'visegrip', hijumpkick: 'highjumpkick', faintattack: 'feintattack', smellingsalt: 'smellingsalts', sparklearia: 'sparklingaria' };
  function byName(kind, text) {
    const id = idOf(text), found = shelf(kind + ' names');
    if (!id || raw(kind, id)) return id;
    if (found.has(id)) return found.get(id);
    let best = RENAMED[id] || '';
    if (!best) for (const one of Data.ids(kind === 'ability' ? 'abilities' : kind + 's')) {
      if (one[0] !== id[0] || one.length < id.length || (best && one.length >= best.length)) continue;
      let k = 0;
      for (let i = 0; i < one.length && k < id.length; i++) if (one[i] === id[k]) k++;
      if (k === id.length) best = one;
    }
    found.set(id, best || id);
    return best || id;
  }

  /* all Pokemon and forms with a National number */
  function numbered(num) {
    const numbers = shelf('numbers');
    if (!numbers.size) for (const id of Data.ids('species')) { const n = Data.species(id).num; if (!numbers.has(n)) numbers.set(n, []); numbers.get(n).push(id); }
    return numbers.get(num) || [];
  }

  /* ---- a Pokemon in a battle ----
   * `fix` is what stays the same for the whole battle and is shared by all copies; the rest is copied. The arrays are
   * never changed in place (a changed one is a new one), so a copy may share them. */
  const FLAT = Object.freeze([0, 0, 0, 0, 0, 0, 0]);
  const ST = { none: 0, burn: 1, paralysis: 2, poison: 3, toxic: 4, sleep: 5, freeze: 6 };

  class Mon {
    constructor(fix) {
      this.fix = fix;          /* { entry, pos, species, level, gender, weight, moves: [Move], hidden ... } */
      this.hp = 1; this.maxhp = 1;
      this.atk = 1; this.def = 1; this.spa = 1; this.spd = 1; this.spe = 1;
      this.t0 = NONE; this.t1 = NONE; this.t2 = NONE;
      this.ability = ''; this.item = '';
      this.status = 0; this.count = 0;       /* (turns asleep still to come, or turns badly poisoned) */
      this.pp = 0;                           /* what is left of each move's PP, seven bits each (`left`) */
      this.mega = 0;                         /* 1: has changed for good, 2: Primal */
      this.fallenAllies = 0;
      this.timesHit = 0;
      this.disguise = 0;                     /* 1: Disguise or Ice Face still whole */
      this.lostItem = '';
      this.was = null;                       /* what it was before it transformed */
      this.reset();
    }
    /* what leaving the field ends */
    reset() {
      this.boosts = FLAT;
      this.sub = 0; this.confused = 0; this.taunt = 0; this.encore = 0; this.encoreSlot = -1; this.disable = 0; this.disableSlot = -1;
      this.lock = -1;                        /* the slot a Choice item (or Gorilla Tactics) holds it to */
      this.seeded = 0; this.perish = 0; this.yawn = 0; this.bind = 0; this.held = 0; this.cursed = 0; this.nightmare = 0; this.ring = 0; this.salt = 0;
      this.charging = -1; this.hiding = 0; this.resting = 0; this.raging = 0; this.ragingSlot = -1;
      this.protects = 0; this.guard = ''; this.enduring = 0; this.flinched = 0; this.moved = 0; this.hurt = 0;
      this.hurtPhysical = 0; this.hurtSpecial = 0; this.hurtBy = -1;
      this.redirect = 0; this.helped = 0; this.focused = 0; this.fired = 0; this.charged = 0;
      this.turns = 0;                        /* the turns it has been out */
      this.dynamax = 0; this.gmax = 0;
      this.unburden = 0; this.slow = 0; this.float = 0; this.grounded = 0; this.tar = 0; this.exposed = 0; this.noAbility = 0;
      this.healblock = 0; this.embargo = 0; this.torment = 0; this.attracted = 0; this.last = -1; this.streak = 0; this.stock = 0;
      this.paradox = 0;                      /* the stat Protosynthesis or Quark Drive raises: 1 to 5 */
      this.boosted = 0;                      /* it has used a Booster Energy for that, which lasts until it leaves */
      this.switching = 0; this.bonded = 0; this.minimized = 0; this.silenced = 0;
      this.plan = 0; this.rush = 0; this.came = 0; this.idle = 0;   /* (within a turn: what it is going to do, how early, whether it has only just come in) */
    }
    /* (written out, and in the order in which a new one gets its fields: copies are made by the thousand when it thinks ahead) */
    copy() {
      const m = new Bare(this.fix);
      m.hp = this.hp; m.maxhp = this.maxhp; m.atk = this.atk; m.def = this.def; m.spa = this.spa; m.spd = this.spd; m.spe = this.spe; m.t0 = this.t0;
      m.t1 = this.t1; m.t2 = this.t2; m.ability = this.ability; m.item = this.item; m.status = this.status; m.count = this.count; m.pp = this.pp;
      m.mega = this.mega; m.fallenAllies = this.fallenAllies; m.timesHit = this.timesHit; m.disguise = this.disguise; m.lostItem = this.lostItem;
      m.was = this.was; m.boosts = this.boosts; m.sub = this.sub; m.confused = this.confused; m.taunt = this.taunt; m.encore = this.encore;
      m.encoreSlot = this.encoreSlot; m.disable = this.disable; m.disableSlot = this.disableSlot; m.lock = this.lock; m.seeded = this.seeded;
      m.perish = this.perish; m.yawn = this.yawn; m.bind = this.bind; m.held = this.held; m.cursed = this.cursed; m.nightmare = this.nightmare;
      m.ring = this.ring; m.salt = this.salt; m.charging = this.charging; m.hiding = this.hiding; m.resting = this.resting; m.raging = this.raging;
      m.ragingSlot = this.ragingSlot; m.protects = this.protects; m.guard = this.guard; m.enduring = this.enduring; m.flinched = this.flinched;
      m.moved = this.moved; m.hurt = this.hurt; m.hurtPhysical = this.hurtPhysical; m.hurtSpecial = this.hurtSpecial; m.hurtBy = this.hurtBy;
      m.redirect = this.redirect; m.helped = this.helped; m.focused = this.focused; m.fired = this.fired; m.charged = this.charged;
      m.turns = this.turns; m.dynamax = this.dynamax; m.gmax = this.gmax; m.unburden = this.unburden; m.slow = this.slow; m.float = this.float;
      m.grounded = this.grounded; m.tar = this.tar; m.exposed = this.exposed; m.noAbility = this.noAbility; m.healblock = this.healblock;
      m.embargo = this.embargo; m.torment = this.torment; m.attracted = this.attracted; m.last = this.last; m.streak = this.streak;
      m.stock = this.stock; m.paradox = this.paradox; m.boosted = this.boosted; m.switching = this.switching; m.bonded = this.bonded; m.minimized = this.minimized;
      m.silenced = this.silenced; m.plan = this.plan; m.rush = this.rush; m.came = this.came; m.idle = this.idle;
      return m;
    }
    has(type) { return this.t0 === type || this.t1 === type || this.t2 === type; }
  }
  /* a Mon without its fields yet */
  function Bare(fix) { this.fix = fix; }
  Bare.prototype = Mon.prototype;

  /* one side of the field; the numbers of screens and the like are the turns left, of hazards the layers */
  class Side {
    constructor() {
      this.mons = []; this.active = [-1, -1];
      this.reflect = 0; this.lightscreen = 0; this.auroraveil = 0; this.tailwind = 0; this.safeguard = 0; this.mist = 0; this.luckychant = 0;
      this.spikes = 0; this.toxicspikes = 0; this.stealthrock = 0; this.stickyweb = 0; this.steelsurge = 0;
      this.burning = 0; this.burningKind = 0;              /* the four fields that Gigantamax moves leave behind */
      this.wish0 = 0; this.wish1 = 0; this.wishHp0 = 0; this.wishHp1 = 0;
      this.later0 = 0; this.later1 = 0; this.laterHp0 = 0; this.laterHp1 = 0; this.passheal0 = 0; this.passheal1 = 0;
      this.megaUsed = 0; this.zUsed = 0; this.dynamaxUsed = 0;
      this.fallen = 0; this.fell = 0; this.fellLastTurn = 0;
      this.wide = 0; this.quick = 0; this.mat = 0; this.crafty = 0;
      this.unknown = 0;                                    /* members that have not been seen yet */
      this.fresh = 0;                                      /* which members belong to this copy alone, a bit for each (see `touch` in ai-battle.js) */
    }
    copy() {
      const S = new Side();
      S.mons = this.mons.slice(); S.active = [this.active[0], this.active[1]];
      S.reflect = this.reflect; S.lightscreen = this.lightscreen; S.auroraveil = this.auroraveil; S.tailwind = this.tailwind;
      S.safeguard = this.safeguard; S.mist = this.mist; S.luckychant = this.luckychant; S.spikes = this.spikes; S.toxicspikes = this.toxicspikes;
      S.stealthrock = this.stealthrock; S.stickyweb = this.stickyweb; S.steelsurge = this.steelsurge; S.burning = this.burning;
      S.burningKind = this.burningKind; S.wish0 = this.wish0; S.wish1 = this.wish1; S.wishHp0 = this.wishHp0; S.wishHp1 = this.wishHp1;
      S.later0 = this.later0; S.later1 = this.later1; S.laterHp0 = this.laterHp0; S.laterHp1 = this.laterHp1; S.passheal0 = this.passheal0;
      S.passheal1 = this.passheal1; S.megaUsed = this.megaUsed; S.zUsed = this.zUsed; S.dynamaxUsed = this.dynamaxUsed; S.fallen = this.fallen;
      S.fell = this.fell; S.fellLastTurn = this.fellLastTurn; S.wide = this.wide; S.quick = this.quick; S.mat = this.mat; S.crafty = this.crafty;
      S.unknown = this.unknown;
      return S;
    }
  }

  const left = (m, k) => (k < 0 ? 1 : (m.pp >>> (7 * k)) & 127);
  const packed = list => list.reduce((n, pp, k) => n | Math.max(0, Math.min(127, pp || 0)) << (7 * k), 0) >>> 0;

  /* the stats of a species at a level: spread = { ivs, evs, nature: [up, down] (1 to 5, or 0) } */
  function statsOf(base, level, ivs, evs, up, down) {
    const out = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i++) {
      const core = Math.floor((2 * base[i] + ivs[i] + Math.floor(evs[i] / 4)) * level / 100);
      if (i === 0) { out[0] = base[0] === 1 ? 1 : core + level + 10; continue; }
      let v = core + 5;
      if (up !== down) { if (i === up) v = Math.floor(v * 110 / 100); else if (i === down) v = Math.floor(v * 90 / 100); }
      out[i] = v;
    }
    return out;
  }

  /* ---- what holds on the field ---- */

  const WEATHER = { none: 0, sun: 1, rain: 2, sandstorm: 3, hail: 4, shadow_sky: 5, weather6: 6, weather7: 7 };
  const [, SUN, RAIN, SAND, HAIL, SHADOW_SKY, WINDS] = [0, 1, 2, 3, 4, 5, 6];
  const TERRAIN = { none: 0, electric: 1, grassy: 2, misty: 3, psychic: 4 };
  const [, ELECTRIC_TERRAIN, GRASSY_TERRAIN, MISTY_TERRAIN, PSYCHIC_TERRAIN] = [0, 1, 2, 3, 4];

  /* the item that does something (not under Klutz or Embargo) */
  const hold = m => (m.ability === 'klutz' || m.embargo ? '' : m.item);
  const grounded = (F, m) => {
    if (F.gravity || m.grounded || m.item === 'ironball') return true;
    if (m.float || m.item === 'airballoon') return false;
    return !(m.has(FLYING) || m.ability === 'levitate' || m.ability === 'eelevate');
  };
  /* the weather as abilities let it be felt */
  const weatherOf = F => {
    if (!F.weather) return 0;
    for (const s of F.sides) for (const i of s.active) {
      const m = i >= 0 ? s.mons[i] : null;
      if (m && m.hp > 0 && (m.ability === 'cloudnine' || m.ability === 'airlock')) return 0;
    }
    return F.weather;
  };
  const weatherFor = (F, m) => {
    const w = weatherOf(F);
    return (w === SUN || w === RAIN) && m.item === 'utilityumbrella' ? 0 : w;
  };
  /* the stat that Protosynthesis or Quark Drive raises now, 1 to 5, or 0: the best one, boosts counted, at the time it starts */
  const DRIVES = { protosynthesis: F => weatherOf(F) === SUN, quarkdrive: F => F.terrain === ELECTRIC_TERRAIN };
  function driven(F, m) {
    const on = DRIVES[m.ability];
    if (!on || !(m.boosted || on(F))) return 0;
    if (m.paradox) return m.paradox;
    const now = [m.atk, m.def, m.spa, m.spd, m.spe].map((v, i) => staged(v, m.boosts[i]));
    return now.indexOf(Math.max(...now)) + 1;
  }
  const breaks = (a, mv) => MOLD_BREAKERS.has(a.ability) || (mv && mv.fx.breaker);
  /* the target's ability as this attack meets it */
  const facing = (a, d, mv) => (breaks(a, mv) && !UNBREAKABLE.has(d.ability) ? '' : d.ability);
  const partner = (F, m) => {
    const s = F.sides[m.fix.side];
    const other = s.active[0] >= 0 && s.mons[s.active[0]] === m ? s.active[1] : s.active[0];
    const p = other >= 0 ? s.mons[other] : null;
    return p && p !== m && p.hp > 0 ? p : null;
  };

  function speed(F, m) {
    let v = staged(m.spe, m.boosts[4]);
    const w = weatherFor(F, m);
    const ab = m.ability;
    if ((ab === 'swiftswim' && w === RAIN) || (ab === 'chlorophyll' && w === SUN) || (ab === 'sandrush' && w === SAND) ||
        (ab === 'slushrush' && w === HAIL) || (ab === 'surgesurfer' && F.terrain === ELECTRIC_TERRAIN)) v *= 2;
    if (m.paradox === 5) v = Math.floor(v * 1.5);
    const item = m.item;
    if (HEAVY_ITEMS.has(item)) v = Math.floor(v / 2);
    if (item === 'choicescarf' && hold(m) && !m.dynamax) v = Math.floor(v * 1.5);
    if (item === 'quickpowder' && m.fix.species.base === 'ditto') v *= 2;
    if (ab === 'quickfeet' && m.status) v = Math.floor(v * 1.5);
    else if (m.status === ST.paralysis) v = Math.floor(v / 2);
    if (m.slow) v = Math.floor(v / 2);
    if (ab === 'unburden' && m.unburden && !item) v *= 2;
    if (F.sides[m.fix.side].tailwind) v *= 2;
    return v;
  }

  /* a move's priority as its user uses it */
  function priority(F, m, mv, max) {
    if (max) return mv.kind ? 0 : 4;
    let p = mv.priority;
    const ab = m.ability;
    if (ab === 'prankster' && !mv.kind) p += 1;
    else if (ab === 'galewings' && mv.type === FLYING && m.hp === m.maxhp) p += 1;
    else if (ab === 'triage' && (mv.fx.drain || mv.fx.heal || mv.fx.mend || mv.fx.rest || mv.fx.wish || mv.fx.sap)) p += 3;
    if (mv.fx.glide && F.terrain === GRASSY_TERRAIN && grounded(F, m)) p += 1;
    return p;
  }

  /* ---- a move as it is used: its type, power, and how well it works ---- */

  const HIDDEN = /^hiddenpower(.+)$/;
  function typeUsed(F, a, mv, o) {
    let t = mv.type;
    const item = a.item;
    switch (mv.id) {
    case 'judgment': if (/plate$/.test(item) && TYPE_ITEMS[item] !== undefined) t = TYPE_ITEMS[item]; break;
    case 'multiattack': if (/memory$/.test(item)) t = typeOf(item.slice(0, -6)); break;
    case 'technoblast': t = item === 'burndrive' ? FIRE : item === 'chilldrive' ? ICE : item === 'dousedrive' ? WATER : item === 'shockdrive' ? ELECTRIC : t; break;
    case 'revelationdance': t = a.t0; break;
    case 'ragingbull': case 'ivycudgel': t = a.t1 >= 0 ? a.t1 : t; break;
    case 'weatherball': { const w = weatherFor(F, a); t = [NORMAL, FIRE, WATER, ROCK, ICE, NORMAL, NORMAL, NORMAL][a.ability === 'megasol' ? SUN : w]; break; }
    case 'terrainpulse': if (F.terrain && grounded(F, a)) t = [NORMAL, ELECTRIC, GRASS, FAIRY, PSYCHIC][F.terrain]; break;
    case 'hiddenpower': if (a.fix.hiddenPower >= 0) t = a.fix.hiddenPower; break;
    case 'aurawheel': if (/hangry/.test(a.fix.species.id)) t = DARK; break;
    default: { const m = HIDDEN.exec(mv.id); if (m) t = typeOf(m[1]); }
    }
    if (o && o.z) return t;
    if (a.ability === 'normalize' && mv.id !== 'struggle') return NORMAL;
    if (t === NORMAL && ATE[a.ability] !== undefined && mv.kind) return ATE[a.ability];
    if (mv.sound && a.ability === 'liquidvoice') return WATER;
    if (a.charged && t === ELECTRIC) return t;
    return t;
  }

  /* how a hit of a type fares against the target: 0, 0.25, 0.5, 1, 2, 4 (abilities and items included) */
  function effect(F, a, d, mv, type) {
    if (type < 0) return 1;
    const ab = facing(a, d, mv);
    if (type === SHADOW) return d.fix.shadow ? 0.5 : 2;
    if (type === GROUND && !mv.fx.arrows && !grounded(F, d)) {
      if (!(ab === '' && (d.ability === 'levitate' || d.ability === 'eelevate') && !d.has(FLYING) && !d.float && d.item !== 'airballoon')) return 0;
    }
    if (ab !== '' && ABSORB[ab] === type) return 0;
    if (mv.sound && ab === 'soundproof') return 0;
    if (mv.ball && ab === 'bulletproof') return 0;
    if (mv.wind && ab === 'windrider') return 0;
    let e = 1;
    const winds = F.weather === WINDS;
    for (let k = 0; k < 3; k++) {
      const t = k === 0 ? d.t0 : k === 1 ? d.t1 : d.t2;
      if (t < 0 || (k > 0 && t === d.t0) || (k === 2 && t === d.t1)) continue;
      let c = CHART[type * N + t];
      if (c === 0) {
        if (t === GHOST && (a.ability === 'scrappy' || a.ability === 'mindseye')) c = 1;
        else if (t === FLYING && type === GROUND && grounded(F, d)) c = 1;
        else if (t === FLYING && mv.fx.arrows) c = 1;
        else if (d.item === 'ringtarget') c = 1;
        else return 0;
      }
      if (mv.fx.freezedry && t === WATER) c = 2;
      if (mv.fx.flyingpress) c *= CHART[FLYING * N + t];
      if (winds && t === FLYING && c > 1) c = 1;
      e *= c;
    }
    if (d.tar && type === FIRE) e *= 2;
    if (mv.fx.arrows && d.has(FLYING) && !grounded(F, d)) e = 1;
    if (ab === 'wonderguard' && e <= 1) return 0;
    if (ab === 'terashell' && d.hp === d.maxhp && e >= 1) return 0.5;
    return e;
  }

  /* the power of the moves whose power depends on something. `o.late`: the target has already moved this turn. */
  function powerOf(F, a, d, mv, o) {
    const p = mv.power;
    const w = a.ability === 'megasol' ? SUN : weatherFor(F, a);
    switch (mv.depends) {
    case '': case 'none': return p;
    case 'hp': return Math.max(1, Math.floor(150 * a.hp / a.maxhp));
    case 'low': { const r = Math.max(1, Math.floor(a.hp * 48 / a.maxhp)); return r < 2 ? 200 : r < 5 ? 150 : r < 10 ? 100 : r < 17 ? 80 : r < 33 ? 40 : 20; }
    case 'weight': { const kg = weight(d); return kg >= 200 ? 120 : kg >= 100 ? 100 : kg >= 50 ? 80 : kg >= 25 ? 60 : kg >= 10 ? 40 : 20; }
    case 'ratio': { const r = weight(a) / weight(d); return r >= 5 ? 120 : r >= 4 ? 100 : r >= 3 ? 80 : r >= 2 ? 60 : 40; }
    case 'gyro': return Math.min(150, 1 + Math.floor(25 * speed(F, d) / Math.max(1, speed(F, a))));
    case 'electro': { const r = Math.floor(speed(F, a) / Math.max(1, speed(F, d))); return r >= 4 ? 150 : r === 3 ? 120 : r === 2 ? 80 : r === 1 ? 60 : 40; }
    case 'boosts': { let n = 1; for (const b of a.boosts) if (b > 0) n += b; return 20 * n; }
    case 'foeboosts': { let n = 3; for (const b of d.boosts) if (b > 0) n += b; return Math.min(200, 20 * n); }
    case 'foehp': return Math.max(1, Math.floor(120 * d.hp / d.maxhp));
    case 'hardpress': return Math.max(1, Math.floor(100 * d.hp / d.maxhp));
    case 'hex': return d.status || d.ability === 'comatose' ? p * 2 : p;
    case 'venoshock': return d.status === ST.poison || d.status === ST.toxic ? p * 2 : p;
    case 'brine': return d.hp * 2 <= d.maxhp ? p * 2 : p;
    case 'facade': return a.status && a.status !== ST.sleep && a.status !== ST.freeze ? p * 2 : p;
    case 'acrobatics': return a.item ? p : p * 2;
    case 'knockoff': return d.item && !isFixedItem(d.item, d.fix.species.base) ? modify(p, 6144) : p;
    case 'payback': return o && o.late ? p * 2 : p;
    case 'revenge': return a.hurt && a.hurtBy === d.fix.entry ? p * 2 : p;
    case 'assurance': return d.hurt ? p * 2 : p;
    case 'first': return o && o.late ? p : p * 2;
    case 'pursuit': return d.switching ? p * 2 : p;
    case 'weather': return w && w !== WINDS ? p * 2 : p;
    case 'terrain': return F.terrain && grounded(F, a) ? p * 2 : p;
    case 'expanding': return F.terrain === PSYCHIC_TERRAIN && grounded(F, a) ? modify(p, 6144) : p;
    case 'rising': return F.terrain === ELECTRIC_TERRAIN && grounded(F, d) ? p * 2 : p;
    case 'psyblade': return F.terrain === ELECTRIC_TERRAIN ? modify(p, 6144) : p;
    case 'hydrosteam': return w === SUN ? modify(p, 6144) : p;
    case 'solar': return w === RAIN || w === SAND || w === HAIL ? modify(p, 2048) : p;
    case 'grav': return F.gravity ? modify(p, 6144) : p;
    case 'misty': return F.terrain === MISTY_TERRAIN && grounded(F, a) ? modify(p, 6144) : p;
    case 'lastrespects': return 50 + 50 * Math.min(100, F.sides[a.fix.side].fallen);
    case 'ragefist': return Math.min(350, 50 + 50 * a.timesHit);
    case 'retaliate': return F.sides[a.fix.side].fellLastTurn ? p * 2 : p;
    case 'furycutter': return Math.min(160, 40 << Math.min(2, a.last >= 0 && a.fix.moves[a.last] === mv ? a.streak : 0));
    case 'echo': return Math.min(200, 40 * (1 + (a.last >= 0 && a.fix.moves[a.last] === mv ? a.streak : 0)));
    case 'rollout': return 30 << Math.min(4, a.last >= 0 && a.fix.moves[a.last] === mv ? a.streak : 0);
    case 'climb': return p * (o && o.hit ? o.hit : 1);
    case 'magnitude': return 71;
    case 'present': return 52;
    case 'spitup': return 100 * a.stock;
    case 'fling': return a.item ? (a.item === 'ironball' ? 130 : 30) : 0;
    case 'naturalgift': return /berry$/.test(a.item) ? 80 : 0;
    case 'onpar': return d.status === ST.paralysis ? p * 2 : p;
    case 'onslp': return d.status === ST.sleep ? p * 2 : p;
    case 'trumpcard': return 50;
    case 'bond': return 102;
    case 'sixty': return 60;
    case 'fickle': return o && o.lucky ? p * 2 : p;
    case 'beatup': return Math.max(1, 5 + Math.floor(a.fix.species.stats[1] / 10));
    default: return p;
    }
  }
  const weight = m => {
    let kg = m.fix.species.weight;
    if (m.ability === 'heavymetal') kg *= 2; else if (m.ability === 'lightmetal') kg /= 2;
    if (m.item === 'floatstone') kg /= 2;
    return Math.max(0.1, kg);
  };

  const Z_POWER = p => (p >= 140 ? 200 : p >= 130 ? 195 : p >= 120 ? 190 : p >= 110 ? 185 : p >= 100 ? 180 : p >= 90 ? 175 : p >= 80 ? 160 : p >= 70 ? 140 : p >= 60 ? 120 : 100);
  const Z_OWN = { megadrain: 120, weatherball: 160, hex: 160, geargrind: 180, vcreate: 220, flyingpress: 170, coreenforcer: 140, fissure: 180,
    guillotine: 180, horndrill: 180, sheercold: 180, seismictoss: 100, nightshade: 100, superfang: 100, naturesmadness: 100, endeavor: 160,
    electroball: 160, gyroball: 160, lowkick: 160, grassknot: 160, heavyslam: 160, heatcrash: 160, flail: 160, reversal: 160, crushgrip: 190,
    wringout: 190, return: 160, frustration: 160, bonemerang: 100, bonerush: 140, bulletseed: 140, iciclespear: 140, rockblast: 140,
    tailslap: 140, pinmissile: 140, doubleironbash: 180, dualchop: 100, watershuriken: 100, triplekick: 120, storedpower: 160, powertrip: 160 };
  function zPower(mv) { return Z_OWN[mv.id] || Z_POWER(mv.depends === 'hp' ? 150 : mv.depends === 'sixty' ? 60 : mv.power); }
  /* the crystals that only one Pokemon can use: their Z-Moves have a power of their own */
  const Z_ALONE = { pikaniumz: 210, snorliumz: 210, mewniumz: 185, aloraichiumz: 175, decidiumz: 180, inciniumz: 180, primariumz: 195, marshadiumz: 195,
    kommoniumz: 185, lycaniumz: 190, mimikiumz: 190, solganiumz: 200, lunaliumz: 200, ultranecroziumz: 200 };
  function maxPower(mv, type) {
    const p = mv.hits ? (mv.hits[1] > 3 ? 90 : mv.power * mv.hits[1]) : mv.depends === 'hp' ? 150 : mv.power < 10 ? 100 : mv.power;
    const low = type === FIGHTING || type === POISON;
    return p >= 150 ? (low ? 100 : 150) : p >= 110 ? (low ? 95 : 140) : p >= 75 ? (low ? 90 : 130) : p >= 65 ? (low ? 85 : 120) : p >= 55 ? (low ? 80 : 110) : p >= 45 ? (low ? 75 : 100) : (low ? 70 : 90);
  }

  const sideHas = (F, m, ability) => { if (m.ability === ability) return true; const p = partner(F, m); return !!p && p.ability === ability; };
  const fieldHas = (F, ability) => {
    for (const s of F.sides) for (const i of s.active) if (i >= 0 && s.mons[i].hp > 0 && s.mons[i].ability === ability) return true;
    return false;
  };

  /* The damage of one hit. o: { roll: 85..100, crit, spread, z: power of the Z-Move, max: power of the Max Move, late, hit,
   * through: past a protection (a quarter), type } - all may be left out. Its effectiveness stays in `last.e`. */
  const last = { e: 1, type: NONE };
  const PLAIN = { roll: 92 };
  function damage(F, a, d, mv, o) {
    o = o || PLAIN;
    const type = o.type !== undefined ? o.type : typeUsed(F, a, mv, o);
    const e = o.e !== undefined ? o.e : effect(F, a, d, mv, type);
    last.e = e; last.type = type;
    if (!e || !mv.kind) return 0;
    /* Extreme Evoboost is no attack, Guardian of Alola takes three quarters of the HP */
    if (o.z && a.item === 'eeviumz') return 0;
    if (o.z && a.item === 'tapuniumz') return Math.max(1, modify(Math.floor(d.hp * 3 / 4), o.through ? 1024 : 4096));
    const power = o.z ? Z_ALONE[a.item] || o.z : o.max;
    const special = power ? true : false;
    let physical = mv.kind === 1;
    if (mv.fx.best) physical = staged(a.atk, a.boosts[0]) > staged(a.spa, a.boosts[2]);
    if (mv.fx.fixed && !special) return fixedDamage(F, a, d, mv, o);
    if (mv.fx.ohko && !special) return d.fix.level > a.fix.level || facing(a, d, mv) === 'sturdy' ? 0 : d.hp;
    const ab = facing(a, d, mv), own = a.ability, item = hold(a), ditem = hold(d);
    const w = own === 'megasol' && !special ? SUN : weatherOf(F);
    const contact = mv.contact && !special && own !== 'longreach' && item !== 'protectivepads' && !(item === 'punchingglove' && mv.punch);

    /* the power */
    let bp = power || powerOf(F, a, d, mv, o);
    if (!bp) return 0;
    let m = 4096;
    if (!special) {
      if (own === 'reckless' && mv.reckless) m = chain(m, 4915);
      if (own === 'ironfist' && mv.punch) m = chain(m, 4915);
      if (own === 'sheerforce' && mv.forced) m = chain(m, 5325);
      if (own === 'toughclaws' && contact) m = chain(m, 5325);
      if (own === 'strongjaw' && mv.bite) m = chain(m, 6144);
      if (own === 'megalauncher' && mv.pulse) m = chain(m, 6144);
      if (own === 'sharpness' && mv.slice) m = chain(m, 6144);
      if (own === 'punkrock' && mv.sound) m = chain(m, 5325);
      if (ATE[own] === type && mv.type === NORMAL) m = chain(m, 4915);
      if (own === 'normalize') m = chain(m, 4915);
      if (item === 'punchingglove' && mv.punch) m = chain(m, 4506);
    }
    if (own === 'technician' && bp <= 60 && mv.id !== 'struggle') m = chain(m, 6144);
    if (a.charged && type === ELECTRIC) m = chain(m, 8192);
    if (a.helped) for (let k = 0; k < a.helped; k++) m = chain(m, 6144);
    if (TYPE_ITEMS[item] === type && item) m = chain(m, 4915);
    if (item === 'normalgem' && type === NORMAL && !special) m = chain(m, 5325);
    if (item === 'muscleband' && physical) m = chain(m, 4505);
    if (item === 'wiseglasses' && !physical) m = chain(m, 4505);
    if (item === 'adamantorb' && a.fix.species.num === 483 && (type === DRAGON || type === STEEL)) m = chain(m, 4915);
    if (item === 'lustrousorb' && a.fix.species.num === 484 && (type === DRAGON || type === WATER)) m = chain(m, 4915);
    if (item === 'griseousorb' && a.fix.species.num === 487 && (type === DRAGON || type === GHOST)) m = chain(m, 4915);
    if (item === 'souldew' && (a.fix.species.num === 380 || a.fix.species.num === 381) && (type === DRAGON || type === PSYCHIC)) m = chain(m, 4915);
    if (own === 'rivalry' && a.fix.gender !== 2 && d.fix.gender !== 2) m = chain(m, a.fix.gender === d.fix.gender ? 5120 : 3072);
    if (type === FIRE) {
      if (ab === 'heatproof') m = chain(m, 2048);
      if (ab === 'dryskin') m = chain(m, 5120);
    }
    if (own === 'sandforce' && w === SAND && (type === ROCK || type === GROUND || type === STEEL)) m = chain(m, 5325);
    if (own === 'analytic' && o.late) m = chain(m, 5325);
    if (F.terrain) {
      if (F.terrain === ELECTRIC_TERRAIN && type === ELECTRIC && grounded(F, a)) m = chain(m, 6144);
      else if (F.terrain === GRASSY_TERRAIN && type === GRASS && grounded(F, a)) m = chain(m, 6144);
      else if (F.terrain === PSYCHIC_TERRAIN && type === PSYCHIC && grounded(F, a)) m = chain(m, 6144);
      else if (F.terrain === MISTY_TERRAIN && type === DRAGON && grounded(F, d)) m = chain(m, 2048);
      if (F.terrain === GRASSY_TERRAIN && !special && (mv.id === 'earthquake' || mv.id === 'bulldoze' || mv.id === 'magnitude') && grounded(F, d)) m = chain(m, 2048);
    }
    if ((type === DARK && fieldHas(F, 'darkaura')) || (type === FAIRY && fieldHas(F, 'fairyaura'))) m = chain(m, fieldHas(F, 'aurabreak') ? 3072 : 5448);
    if (own === 'supremeoverlord' && a.fallenAllies) m = chain(m, [4096, 4506, 4915, 5325, 5734, 6144][Math.min(5, a.fallenAllies)]);
    if (F.doubles) {
      const p = partner(F, a), help = p ? p.ability : '';
      if (help === 'powerspot' || help === 'battery' && !physical) m = chain(m, 5325);
      else if (help === 'steelyspirit' && type === STEEL) m = chain(m, 6144);
    }
    bp = Math.max(1, modify(bp, m));

    /* the attacking and the defending stat */
    const foul = mv.fx.attackwith === 'foe' && !special, press = mv.fx.attackwith === 'def' && !special;
    const hitsDef = physical || (mv.fx.against === 'def' && !special);
    let attack = foul ? d.atk : press ? a.def : physical ? a.atk : a.spa;
    let as = foul ? d.boosts[0] : press ? a.boosts[1] : physical ? a.boosts[0] : a.boosts[2];
    let defense = hitsDef ? d.def : d.spd;
    let ds = hitsDef ? d.boosts[1] : d.boosts[3];
    if (ab === 'unaware') as = 0;
    if (own === 'unaware' || (mv.fx.ignoreboosts && !special)) ds = 0;
    if (o.crit) { if (as < 0) as = 0; if (ds > 0) ds = 0; }
    attack = staged(attack, as); defense = staged(defense, ds);
    let am = 4096, dm = 4096;
    if (physical) {
      if (own === 'hugepower' || own === 'purepower') am = chain(am, 8192);
      if (own === 'hustle') am = chain(am, 6144);
      if (own === 'guts' && a.status) am = chain(am, 6144);
      if (own === 'gorillatactics' && !a.dynamax) am = chain(am, 6144);
      if (own === 'toxicboost' && (a.status === ST.poison || a.status === ST.toxic)) am = chain(am, 6144);
      if (own === 'orichalcumpulse' && w === SUN) am = chain(am, 5461);
      if (own === 'flowergift' && w === SUN) am = chain(am, 6144);
      if (item === 'choiceband' && !a.dynamax) am = chain(am, 6144);
      if (item === 'thickclub' && (a.fix.species.num === 104 || a.fix.species.num === 105)) am = chain(am, 8192);
      if (a.slow) am = chain(am, 2048);
    } else {
      if (item === 'choicespecs' && !a.dynamax) am = chain(am, 6144);
      if (item === 'deepseatooth' && a.fix.species.num === 366) am = chain(am, 8192);
      if (own === 'solarpower' && w === SUN) am = chain(am, 6144);
      if (own === 'flareboost' && a.status === ST.burn) am = chain(am, 6144);
      if (own === 'hadronengine' && F.terrain === ELECTRIC_TERRAIN) am = chain(am, 5461);
      if (own === 'plus' || own === 'minus') { const p = partner(F, a); if (p && (p.ability === 'plus' || p.ability === 'minus')) am = chain(am, 6144); }
    }
    if (item === 'lightball' && a.fix.species.num === 25) am = chain(am, 8192);
    if (a.fired && type === FIRE) am = chain(am, 6144);
    if (a.hp * 3 <= a.maxhp && ((type === GRASS && own === 'overgrow') || (type === FIRE && own === 'blaze') || (type === WATER && own === 'torrent') || (type === BUG && own === 'swarm'))) am = chain(am, 6144);
    if (own === 'defeatist' && a.hp * 2 <= a.maxhp) am = chain(am, 2048);
    if (OF_TYPE[own] === type) am = chain(am, 6144);
    if (own === 'waterbubble' && type === WATER) am = chain(am, 8192);
    if (own === 'stakeout' && d.switching) am = chain(am, 8192);
    if (a.paradox === (physical ? 1 : 3)) am = chain(am, 5325);
    if ((ab === 'thickfat' && (type === FIRE || type === ICE)) || (ab === 'waterbubble' && type === FIRE) || (ab === 'purifyingsalt' && type === GHOST)) am = chain(am, 2048);
    if (own !== (physical ? 'tabletsofruin' : 'vesselofruin') && fieldHas(F, physical ? 'tabletsofruin' : 'vesselofruin')) am = chain(am, 3072);
    if (hitsDef) {
      if (ab === 'marvelscale' && d.status) dm = chain(dm, 6144);
      if (ab === 'furcoat' && physical) dm = chain(dm, 8192);
      if (ab === 'grasspelt' && F.terrain === GRASSY_TERRAIN) dm = chain(dm, 6144);
      if (ditem === 'metalpowder' && d.fix.species.base === 'ditto') dm = chain(dm, 8192);
    } else {
      if (ditem === 'assaultvest') dm = chain(dm, 6144);
      if (ditem === 'deepseascale' && d.fix.species.num === 366) dm = chain(dm, 8192);
      if (ab === 'flowergift' && w === SUN) dm = chain(dm, 6144);
    }
    if (ditem === 'eviolite' && d.fix.species.evolves) dm = chain(dm, 6144);
    if (d.paradox === (hitsDef ? 2 : 4)) dm = chain(dm, 5325);
    if (d.ability !== (hitsDef ? 'swordofruin' : 'beadsofruin') && fieldHas(F, hitsDef ? 'swordofruin' : 'beadsofruin')) dm = chain(dm, 3072);
    attack = Math.max(1, modify(attack, am));
    defense = Math.max(1, modify(defense, dm));
    if (!hitsDef && w === SAND && d.has(ROCK)) defense = modify(defense, 6144);

    /* the damage */
    let n = Math.floor(Math.floor((Math.floor(a.fix.level * 2 / 5) + 2) * bp * attack / defense) / 50) + 2;
    if (o.spread) n = modify(n, 3072);
    if (o.echo) n = modify(n, 1024);                 /* (the second hit of Parental Bond) */
    if (own === 'megasol' || (w && ditem !== 'utilityumbrella')) {
      if (w === RAIN) { if (type === WATER) n = modify(n, 6144); else if (type === FIRE) n = modify(n, 2048); }
      else if (w === SUN) { if (type === FIRE) n = modify(n, 6144); else if (type === WATER && mv.depends !== 'hydrosteam') n = modify(n, 2048); }
      else if (w === SHADOW_SKY && type === SHADOW) n = modify(n, 6144);
    }
    if (o.crit) n = Math.floor(n * 3 / 2);
    n = Math.floor(n * (o.roll || 92) / 100);
    if (a.has(type) || ((own === 'protean' || own === 'libero') && !special)) n = modify(n, own === 'adaptability' ? 8192 : 6144);
    n = Math.floor(Math.max(1, n) * e);
    if (physical && a.status === ST.burn && own !== 'guts' && mv.depends !== 'facade') n = modify(n, 2048);
    let f = 4096;
    const wall = F.sides[d.fix.side];
    if (!o.crit && own !== 'infiltrator' && !mv.fx.shatter && a.fix.side !== d.fix.side && (wall.auroraveil || (physical ? wall.reflect : wall.lightscreen))) f = chain(f, F.doubles ? 2732 : 2048);
    if (e < 1 && own === 'tintedlens') f = chain(f, 8192);
    if (e > 1) {
      if (ab === 'filter' || ab === 'solidrock' || d.ability === 'prismarmor') f = chain(f, 3072);
      if (item === 'expertbelt') f = chain(f, 4915);
      if (own === 'neuroforce') f = chain(f, 5120);
      if (mv.depends === 'strong' && !special) f = chain(f, 5461);
    }
    if (o.crit && own === 'sniper') f = chain(f, 6144);
    if (item === 'metronome') f = chain(f, [4096, 4915, 5734, 6553, 7372, 8192][Math.min(5, a.last >= 0 && a.fix.moves[a.last] === mv ? a.streak : 0)]);
    if (item === 'lifeorb') f = chain(f, 5324);
    if ((ab === 'multiscale' || d.ability === 'shadowshield') && d.hp === d.maxhp) f = chain(f, 2048);
    if (ab === 'fluffy') { if (contact) f = chain(f, 2048); if (type === FIRE) f = chain(f, 8192); }
    if (ab === 'icescales' && !physical) f = chain(f, 2048);
    if (ab === 'auraguard' && contact) f = chain(f, 2048);
    if (ab === 'punkrock' && mv.sound) f = chain(f, 2048);
    if (F.doubles && ab !== '') { const p = partner(F, d); if (p && p.ability === 'friendguard') f = chain(f, 3072); }
    if (d.minimized && mv.stomps && !special) f = chain(f, 8192);
    if (d.exposed) f = chain(f, 8192);
    if (d.hiding && !special && (mv.id === 'earthquake' || mv.id === 'surf' || mv.id === 'gust' || mv.id === 'twister')) f = chain(f, 8192);
    if (mv.depends === 'giant' && d.dynamax && !special) f = chain(f, 8192);
    if (RESIST_BERRIES[ditem] === type && (e > 1 || type === NORMAL) && own !== 'unnerve' && !special) f = chain(f, 2048);
    n = modify(n, f);
    if (o.through) n = modify(n, 1024);
    return Math.max(1, n);
  }

  function fixedDamage(F, a, d, mv, o) {
    const k = mv.fx.fixed;
    if (typeof k === 'number') return k;
    if (k === 'level') return a.fix.level;
    if (k === 'half') return Math.max(1, Math.floor(d.hp / 2));
    if (k === 'hp') return a.hp;
    if (k === 'endeavor') return Math.max(0, d.hp - a.hp);
    if (k === 'counter') return a.hurtPhysical * 2;
    if (k === 'mirrorcoat') return a.hurtSpecial * 2;
    if (k === 'metalburst') return Math.floor((a.hurtPhysical + a.hurtSpecial) * 1.5);
    return 0;
  }

  /* the chance that a move hits, 0 to 1 */
  function accuracy(F, a, d, mv, sure) {
    if (sure || !mv.accuracy || a.ability === 'noguard' || d.ability === 'noguard' || d.exposed) return 1;
    const w = weatherFor(F, d), id = mv.id;
    let rate = mv.accuracy;
    if (id === 'thunder' || id === 'hurricane' || id === 'bleakwindstorm' || id === 'wildboltstorm' || id === 'sandsearstorm') {
      if (w === RAIN) return 1;
      if (w === SUN && (id === 'thunder' || id === 'hurricane')) rate = 50;
    }
    if (id === 'blizzard' && w === HAIL) return 1;
    if (id === 'toxic' && a.has(POISON)) return 1;
    if (d.minimized && mv.stomps) return 1;
    if (mv.fx.ohko) return d.fix.level > a.fix.level ? 0 : Math.min(1, (30 + a.fix.level - d.fix.level) / 100);
    const ab = facing(a, d, mv);
    let stage = (ab === 'unaware' ? 0 : a.boosts[5]) - (a.ability === 'unaware' || mv.fx.ignoreboosts ? 0 : d.boosts[6]);
    stage = Math.max(-6, Math.min(6, stage));
    rate *= ACCURACY_STAGE[stage + 6];
    if (a.ability === 'compoundeyes') rate *= 1.3;
    if (a.ability === 'hustle' && mv.kind === 1) rate *= 0.8;
    if (sideHas(F, a, 'victorystar')) rate *= 1.1;
    if ((ab === 'sandveil' && w === SAND) || (ab === 'snowcloak' && w === HAIL)) rate *= 0.8;
    if (ab === 'tangledfeet' && d.confused) rate *= 0.5;
    if (ab === 'wonderskin' && !mv.kind && rate > 50) rate = 50;
    if (a.item === 'widelens') rate *= 1.1;
    if (d.item === 'brightpowder' || d.item === 'laxincense') rate *= 0.9;
    if (F.gravity) rate *= 5 / 3;
    return Math.min(1, rate / 100);
  }

  /* the chance of a critical hit */
  function critChance(F, a, d, mv, max) {
    const ab = facing(a, d, mv);
    if (ab === 'battlearmor' || ab === 'shellarmor' || F.sides[d.fix.side].luckychant) return 0;
    if (mv.fx.crit && !max) return 1;
    if (a.ability === 'merciless' && (d.status === ST.poison || d.status === ST.toxic)) return 1;
    let s = a.focused + (mv.fx.sharp && !max ? 1 : 0) + (a.ability === 'superluck' ? 1 : 0) + (a.item === 'scopelens' || a.item === 'razorclaw' ? 1 : 0);
    if ((a.item === 'stick' || a.item === 'leek') && (a.fix.species.num === 83 || a.fix.species.num === 865)) s += 2;
    if (a.item === 'luckypunch' && a.fix.species.num === 113) s += 2;
    return [1 / 16, 1 / 8, 1 / 2, 1][Math.min(3, s)];
  }

  /* ---- what gets through to a target at all ---- */

  const PROUD = set('dazzling queenlymajesty armortail');
  /* 1: the move reaches the target, 0: something of the target's keeps it off for good (Protect is not meant here),
   * -1: it comes back at its user (Magic Bounce). `p`: its priority as used. */
  function reaches(F, a, d, mv, p, special) {
    if (a === d) return 1;
    const ab = facing(a, d, mv);
    if (mv.fx.faint && mv.kind && !mv.fx.fixed && (ab === 'damp' || a.ability !== 'moldbreaker' && fieldHas(F, 'damp'))) return 0;
    if (p > 0 && a.fix.side !== d.fix.side) {
      if (F.terrain === PSYCHIC_TERRAIN && grounded(F, d)) return 0;
      if (PROUD.has(ab)) return 0;
      const ally = partner(F, d);
      if (ally && PROUD.has(ally.ability) && !breaks(a, mv)) return 0;
    }
    if (mv.kind || special) return 1;
    if (ab === 'goodasgold') return 0;
    if (a.ability === 'prankster' && d.has(DARK) && a.fix.side !== d.fix.side) return 0;
    if (mv.powder && (d.has(GRASS) || ab === 'overcoat' || hold(d) === 'safetygoggles')) return 0;
    if (mv.sound && ab === 'soundproof') return 0;
    if (d.hiding && a.ability !== 'noguard') return 0;
    if (ab === 'magicbounce' && a.fix.side !== d.fix.side && !mv.fx.conf && RETURNED(mv)) return -1;
    if (d.sub && a.ability !== 'infiltrator' && !mv.sound && !PASSES_DOLL.has(mv.id)) return 0;
    return 1;
  }
  const PASSES_DOLL = set('attract curse destinybond disable encore foresight grudge haze imprison perishsong roar skillswap spite taunt torment whirlwind psychup healpulse');
  const RETURNED = mv => !!(mv.fx.condition || mv.fx.foe || mv.fx.seed || mv.fx.taunt || mv.fx.encore || mv.fx.disable || mv.fx.torment || mv.fx.drag ||
    mv.fx.foeside || mv.fx.yawn || mv.fx.attract || mv.fx.hold || mv.fx.gastroacid || mv.fx.clear || mv.fx.healblock || mv.fx.embargo || mv.fx.spite);

  /* whether a Pokemon can get a condition now; `a` gives it (null: a hazard, an item, itself) */
  function takes(F, a, d, what, mv) {
    const ab = a && a !== d ? facing(a, d, mv) : d.ability;
    const foreign = a && a !== d;
    if (d.hp <= 0) return false;
    if (foreign && d.sub && a.ability !== 'infiltrator' && !(mv && mv.sound)) return false;
    if (what === 'flinch') return ab !== 'innerfocus' && !d.dynamax && !d.moved;
    if (foreign && mv && mv.kind && (ab === 'shielddust' || hold(d) === 'covertcloak')) return false;
    if (foreign && F.sides[d.fix.side].safeguard && a.ability !== 'infiltrator') return false;
    const misty = F.terrain === MISTY_TERRAIN && grounded(F, d);
    if (what === 'conf') return !d.confused && ab !== 'owntempo' && !misty;
    if (d.status || misty || ab === 'comatose' || ab === 'purifyingsalt') return false;
    if (ab === 'leafguard' && weatherOf(F) === SUN) return false;
    if (what === 'tri' || what === 'dire') return true;
    if (what === 'brn') return !d.has(FIRE) && ab !== 'waterveil' && ab !== 'waterbubble' && ab !== 'thermalexchange';
    if (what === 'par') return !d.has(ELECTRIC) && ab !== 'limber';
    if (what === 'psn' || what === 'tox') return (!(d.has(POISON) || d.has(STEEL)) || (a && a.ability === 'corrosion')) && ab !== 'immunity' && !sideHas(F, d, 'pastelveil');
    if (what === 'slp') return ab !== 'insomnia' && ab !== 'vitalspirit' && !sideHas(F, d, 'sweetveil') && !(F.terrain === ELECTRIC_TERRAIN && grounded(F, d));
    if (what === 'frz') return !d.has(ICE) && ab !== 'magmaarmor' && weatherOf(F) !== SUN;
    return true;
  }

  /* whether a Pokemon may choose the move in a slot now */
  function usable(F, m, k) {
    const mv = m.fix.moves[k];
    if (!mv || !left(m, k)) return false;
    if (m.dynamax) return mv.kind > 0 || !m.taunt;
    if (m.disable && m.disableSlot === k) return false;
    if (m.encore && m.encoreSlot >= 0 && m.encoreSlot !== k) return false;
    if (m.lock >= 0 && m.lock !== k && (m.ability === 'gorillatactics' || /^choice/.test(hold(m)))) return false;
    if (m.torment && m.last === k) return false;
    if (!mv.kind && (m.taunt || hold(m) === 'assaultvest')) return false;
    if (m.healblock && (mv.fx.heal || mv.fx.rest || mv.fx.drain || mv.fx.wish || mv.fx.mend)) return false;
    if (m.silenced && mv.sound) return false;
    if (mv.fx.notwice && m.last === k) return false;
    return !(F.gravity && (mv.id === 'fly' || mv.id === 'bounce' || mv.id === 'highjumpkick' || mv.id === 'jumpkick' || mv.id === 'splash' || mv.id === 'magnetrise' || mv.id === 'telekinesis' || mv.id === 'flyingpress'));
  }

  /* the field a move covers when used: '' one target, 'foes', 'all' (all but its user), 'random' */
  function covers(F, a, mv, single) {
    if (single) return '';
    if (mv.depends === 'expanding' && F.terrain === PSYCHIC_TERRAIN && grounded(F, a)) return 'foes';
    return mv.reach;
  }
  /* whether its damage is shared between several targets */
  function spreads(F, a, mv, single) {
    if (!F.doubles) return false;
    const reach = covers(F, a, mv, single);
    if (reach !== 'foes' && reach !== 'all') return false;
    const S = F.sides[1 - a.fix.side];
    let n = 0;
    for (const i of S.active) if (i >= 0 && S.mons[i].hp > 0) n++;
    if (reach === 'all' && partner(F, a)) n++;
    return n > 1;
  }

  /* ---- Z-Moves ---- */

  const CRYSTALS = { normaliumz: NORMAL, firiumz: FIRE, wateriumz: WATER, electriumz: ELECTRIC, grassiumz: GRASS, iciumz: ICE, fightiniumz: FIGHTING, poisoniumz: POISON,
    groundiumz: GROUND, flyiniumz: FLYING, psychiumz: PSYCHIC, buginiumz: BUG, rockiumz: ROCK, ghostiumz: GHOST, dragoniumz: DRAGON, darkiniumz: DARK, steeliumz: STEEL, fairiumz: FAIRY };
  /* whether a Pokemon could use this move as a Z-Move with what it holds */
  function crystalFits(m, mv) {
    if (!m.item || m.mega || m.dynamax || !/iumz$/.test(m.item)) return false;
    if (CRYSTALS[m.item] !== undefined) return CRYSTALS[m.item] === mv.type;
    const item = raw('item', m.item);
    return !!item && item.move === mv.id && (!item.for || item.for.includes(m.fix.species.id));
  }

  /* ---- Mega Evolution ---- */

  /* the species a Pokemon can change into now with what it holds, or null */
  function megaOf(m) {
    if (m.mega || m.dynamax || !m.fix.species.mega.length) return null;
    for (const x of m.fix.species.mega) {
      if (x.stone ? x.stone === m.item : m.fix.moves.some(mv => mv && mv.id === 'dragonascent')) return species(x.id);
    }
    return null;
  }
  /* Changes it into another species: its numbers move by what the base stats differ. */
  function become(m, sp) {
    const old = m.fix.species.stats, now = sp.stats, level = m.fix.level;
    const by = k => Math.floor(2 * (now[k] - old[k]) * level / 100);
    m.atk = Math.max(1, m.atk + by(1)); m.def = Math.max(1, m.def + by(2)); m.spa = Math.max(1, m.spa + by(3));
    m.spd = Math.max(1, m.spd + by(4)); m.spe = Math.max(1, m.spe + by(5));
    m.t0 = sp.types[0]; m.t1 = sp.types.length > 1 ? sp.types[1] : NONE; m.t2 = NONE;
    if (sp.abilities.length) m.ability = sp.abilities[0];
    m.fix = Object.assign({}, m.fix, { species: sp });
    return m;
  }

  const api = {
    reaches, takes, usable, covers, spreads, megaOf, become, crystalFits, left, packed,
    TYPES, NONE, typeOf, against, idOf, shelf, renew, move, species, byName, numbered, statsOf, Mon, Side, Move, Species, FLAT, ST, WEATHER, TERRAIN, GENDER,
    TYPE_ITEMS, RESIST_BERRIES, MOLD_BREAKERS, ABSORB, ATE, isFixedItem,
    hold, grounded, weatherOf, weatherFor, driven, breaks, facing, partner, sideHas, fieldHas, speed, priority, typeUsed, effect, powerOf, zPower, maxPower,
    damage, last, accuracy, critChance, staged, modify, dice, mix
  };
  if (node) module.exports = api; else root.OrreAIRules = api;
})(typeof globalThis === 'object' ? globalThis : this);
