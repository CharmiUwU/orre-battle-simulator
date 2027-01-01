/* A battle played forward in the head: who acts when, what hits, what it does, what happens at the end of the turn.
 *
 *   copy(F)                      a field to play on with, the old one stays as it is
 *   choices(F, side, k)          everything the Pokemon in place k may do (see ai-judge.js for what a choice is)
 *   turn(F, acts, random, pick)  plays one turn: acts[side][k] is the choice of each Pokemon. pick(F, side, k) names the member that
 *                                comes in where one has to leave in the middle of the turn or was knocked out (-1: nobody)
 *   winner(F)                    0 or 1, 2 for a draw, -1 while it goes on
 *
 * It follows the game's rules as far as they matter for a decision a few turns ahead. `random` gives numbers from 0 to 1. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const R = node ? require('./ai-rules.js') : root.OrreAIRules;

  const BURN = 1, PARALYSIS = 2, POISON = 3, TOXIC = 4, SLEEP = 5, FREEZE = 6;
  const SUN = 1, RAIN = 2, SAND = 3, HAIL = 4, SHADOW_SKY = 5, WINDS = 6;
  const NORMAL = 0, FIRE = 1, WATER = 2, ELECTRIC = 3, GRASS = 4, ICE = 5, POISON_TYPE = 7, GROUND = 8, FLYING = 9, PSYCHIC = 10, ROCK = 12, GHOST = 13, DARK = 15, STEEL = 16, FAIRY = 17;
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  /* the chance and the picker of the turn that is being played */
  let random = Math.random, pick = () => -1;

  /* ---- copies ---- */

  function copySide(S) {
    const T = S.copy();
    if (T.active[0] >= 0) touch(T, T.active[0]);
    if (T.active[1] >= 0) touch(T, T.active[1]);
    return T;
  }
  /* a member that may be changed: those on the bench are shared by all copies until something happens to them */
  function touch(S, i) {
    if (!(S.fresh & (1 << i))) { S.mons[i] = S.mons[i].copy(); S.fresh |= 1 << i; }
    return S.mons[i];
  }
  function copy(F) {
    return { doubles: F.doubles, turn: F.turn, weather: F.weather, weatherTurns: F.weatherTurns, terrain: F.terrain, terrainTurns: F.terrainTurns, room: F.room, gravity: F.gravity,
      magicroom: F.magicroom, wonderroom: F.wonderroom, sides: [copySide(F.sides[0]), copySide(F.sides[1])], me: F.me, can: F.can };
  }

  const at = (S, k) => (S.active[k] >= 0 && S.mons[S.active[k]].hp > 0 ? S.mons[S.active[k]] : null);

  /* ---- what may be done ---- */

  const NOTHING = { slot: -2, mv: null, aim: -1, mega: 0, z: 0, max: 0, to: -1 };
  /* whether something keeps a Pokemon from leaving */
  function trapped(F, side, m) {
    if (m.has(GHOST) || m.item === 'shedshell') return false;
    if (m.held || m.bind || m.ring === 2) return true;
    for (let j = 0; j < 2; j++) {
      const d = at(F.sides[1 - side], j);
      if (!d) continue;
      if (d.ability === 'shadowtag' && m.ability !== 'shadowtag') return true;
      if (d.ability === 'arenatrap' && R.grounded(F, m)) return true;
      if (d.ability === 'magnetpull' && m.has(STEEL)) return true;
    }
    return false;
  }

  function choices(F, side, k) {
    const S = F.sides[side], E = F.sides[1 - side], m = at(S, k), out = [];
    if (!m) return out;
    if (m.resting) return [NOTHING];
    const foes = [at(E, 0), at(E, 1)], ally = F.doubles ? at(S, 1 - k) : null;
    const add = (slot, mv, mega, z, max) => {
      const single = !!(z && mv.kind || max && mv.kind);
      if (!(single || mv.aimed && !max)) { out.push({ slot, mv, aim: -1, mega, z, max, to: -1 }); return; }
      const friendly = mv.fx.mend || mv.fx.mendboost;
      if (!friendly) for (let j = 0; j < 2; j++) if (foes[j]) out.push({ slot, mv, aim: j, mega, z, max, to: -1 });
      if (ally && !single && (friendly || mv.fx.mendally)) out.push({ slot, mv, aim: 2, mega, z, max, to: -1 });
    };
    /* held to a move it has begun */
    const bound = m.charging >= 0 ? m.charging : m.raging ? m.ragingSlot : -1;
    if (bound >= 0) { add(bound, m.fix.moves[bound], 0, 0, m.dynamax ? maxOf(F, m, m.fix.moves[bound]) : 0); return out.length ? out : [NOTHING]; }
    const may = m.fix.may;
    const mega = !S.megaUsed && F.can.mega && may.mega && R.megaOf(m) ? 1 : 0;
    const grows = !S.dynamaxUsed && F.can.dynamax && may.dynamax && !m.dynamax && !m.mega && !NO_GIANTS[m.fix.species.base];
    for (let slot = 0; slot < 4; slot++) {
      const mv = m.fix.moves[slot];
      if (!R.usable(F, m, slot)) continue;
      if (m.dynamax) { add(slot, mv, 0, 0, maxOf(F, m, mv)); continue; }
      if (mv.fx.revive && !S.mons.some(x => x.hp <= 0)) continue;
      add(slot, mv, 0, 0, 0);
      if (mega) add(slot, mv, 1, 0, 0);
      if (!S.zUsed && F.can.zmove && may.zmove && R.crystalFits(m, mv)) add(slot, mv, 0, mv.kind ? R.zPower(mv) : 1, 0);
      if (grows && !(m.lock >= 0 && m.lock !== slot)) add(slot, mv, 0, 0, maxOf(F, m, mv));
    }
    if (!out.length) { const mv = R.move('struggle'); out.push({ slot: -1, mv, aim: foes[0] ? 0 : 1, mega: 0, z: 0, max: 0, to: -1 }); }
    if (!trapped(F, side, m)) for (let i = 0; i < S.mons.length; i++) if (S.mons[i].hp > 0 && i !== S.active[0] && i !== S.active[1]) out.push({ slot: -1, mv: null, aim: -1, mega: 0, z: 0, max: 0, to: i });
    return out;
  }
  const NO_GIANTS = { zacian: 1, zamazenta: 1, eternatus: 1 };
  const maxOf = (F, m, mv) => (mv.kind ? R.maxPower(mv, R.typeUsed(F, m, mv)) : 1);

  /* ---- stats, HP, conditions ---- */

  const KEEPS = { clearbody: 1, whitesmoke: 1, fullmetalbody: 1, mirrorarmor: 1 };
  /* stat changes; `from`: who causes them (null: the Pokemon itself or the field) */
  function raise(F, m, boosts, from) {
    if (m.hp <= 0) return false;
    const foreign = from && from.fix.side !== m.fix.side, by = (m.ability === 'contrary' ? -1 : 1) * (m.ability === 'simple' ? 2 : 1);
    let next = null, lowered = false;
    for (let s = 0; s < 7; s++) {
      if (!boosts[s]) continue;
      const n = boosts[s] * by;
      if (n < 0 && foreign) {
        const ab = m.ability;
        if (KEEPS[ab] || m.item === 'clearamulet' || F.sides[m.fix.side].mist) continue;
        if ((s === 0 && ab === 'hypercutter') || (s === 1 && ab === 'bigpecks') || (s === 5 && (ab === 'keeneye' || ab === 'mindseye' || ab === 'illuminate'))) continue;
      }
      const then = clamp(m.boosts[s] + n, -6, 6);
      if (then === m.boosts[s]) continue;
      if (!next) next = m.boosts.slice();
      next[s] = then;
      if (n < 0) lowered = true;
    }
    if (!next) return false;
    m.boosts = next;
    if (lowered) {
      if (foreign && m.ability === 'defiant') raise(F, m, ATK2, null);
      else if (foreign && m.ability === 'competitive') raise(F, m, SPA2, null);
      if (m.item === 'whiteherb') { m.boosts = m.boosts.map(b => Math.max(0, b)); use(m); }
    }
    return true;
  }
  const ATK1 = [1, 0, 0, 0, 0, 0, 0], ATK2 = [2, 0, 0, 0, 0, 0, 0], DEF1 = [0, 1, 0, 0, 0, 0, 0], SPA1 = [0, 0, 1, 0, 0, 0, 0], SPA2 = [0, 0, 2, 0, 0, 0, 0], SPD1 = [0, 0, 0, 1, 0, 0, 0],
    SPE1 = [0, 0, 0, 0, 1, 0, 0], LESS_ATK = [-1, 0, 0, 0, 0, 0, 0], LESS_SPE = [0, 0, 0, 0, -1, 0, 0], LESS_DEF = [0, -1, 0, 0, 0, 0, 0], LESS_SPD = [0, 0, 0, -1, 0, 0, 0], LESS_SPA = [0, 0, -1, 0, 0, 0, 0];
  const single = (s, n) => { const b = [0, 0, 0, 0, 0, 0, 0]; b[s] = n; return b; };

  /* an item is used up */
  function use(m) { m.lostItem = m.item; m.item = ''; m.unburden = 1; m.lock = -1; }

  function faint(F, m) {
    m.hp = 0;
    m.status = 0;
    const S = F.sides[m.fix.side];
    S.fallen++;
    S.fell = 1;
  }
  function lose(F, m, n) {
    if (m.hp <= 0 || n <= 0) return;
    m.hp -= Math.max(1, Math.floor(n));
    if (m.hp <= 0) faint(F, m); else munch(F, m);
  }
  function heal(m, n) {
    if (m.hp <= 0 || m.healblock) return;
    m.hp = Math.min(m.maxhp, m.hp + Math.max(1, Math.floor(n)));
  }
  /* damage that Magic Guard keeps off */
  function wear(F, m, n) { if (m.ability !== 'magicguard') lose(F, m, n); }

  const SNACKS = { sitrusberry: 1, oranberry: 2, berryjuice: 3, figyberry: 4, wikiberry: 4, magoberry: 4, aguavberry: 4, iapapaberry: 4, liechiberry: 5, ganlonberry: 6, petayaberry: 7, apicotberry: 8, salacberry: 9 };
  /* berries for a Pokemon that is getting weak */
  function munch(F, m) {
    const snack = SNACKS[m.item];
    if (!snack || m.hp * 2 > m.maxhp || m.embargo || m.ability === 'klutz') return;
    if (snack > 3 && m.hp * 4 > m.maxhp && !(m.ability === 'gluttony' && m.hp * 2 <= m.maxhp)) return;
    if (watched(F, m)) return;
    const more = m.ability === 'ripen' ? 2 : 1;
    use(m);
    if (snack === 1) heal(m, m.maxhp / 4 * more); else if (snack === 2) heal(m, 10 * more); else if (snack === 3) heal(m, 20); else if (snack === 4) heal(m, m.maxhp / 3 * more);
    else raise(F, m, single(snack - 5, more), null);
    if (m.ability === 'cheekpouch') heal(m, m.maxhp / 3);
  }
  const watched = (F, m) => { const E = F.sides[1 - m.fix.side]; for (let j = 0; j < 2; j++) { const d = at(E, j); if (d && (d.ability === 'unnerve' || d.ability === 'asoneglastrier' || d.ability === 'asonespectrier')) return true; } return false; };

  const CONDITION = { brn: BURN, par: PARALYSIS, psn: POISON, tox: TOXIC, slp: SLEEP, frz: FREEZE };
  const CURES = { brn: 'rawstberry', par: 'cheriberry', psn: 'pechaberry', tox: 'pechaberry', slp: 'chestoberry', frz: 'aspearberry' };
  function afflict(F, a, d, what, mv) {
    if (what === 'flinch') { if (R.takes(F, a, d, what, mv)) d.flinched = 1; return true; }
    if (what === 'tri') what = random() < 1 / 3 ? 'brn' : random() < 0.5 ? 'par' : 'frz';
    else if (what === 'dire') what = random() < 1 / 3 ? 'psn' : random() < 0.5 ? 'par' : 'slp';
    if (!R.takes(F, a, d, what, mv)) return false;
    if (what === 'conf') {
      d.confused = 2 + Math.floor(random() * 4);
      if (d.item === 'persimberry' || d.item === 'lumberry') { d.confused = 0; use(d); }
      return true;
    }
    if (d.item === 'lumberry' || d.item === CURES[what]) { if (!watched(F, d)) { use(d); return true; } }
    d.status = CONDITION[what];
    d.count = what === 'slp' ? 2 + Math.floor(random() * 3) : 0;
    if (a && a !== d && d.ability === 'synchronize' && (what === 'brn' || what === 'par' || what === 'psn' || what === 'tox') && R.takes(F, d, a, what, null)) { a.status = d.status; a.count = 0; }
    return true;
  }

  /* ---- the field ---- */

  const ROCKS = { heatrock: SUN, damprock: RAIN, smoothrock: SAND, icyrock: HAIL };
  function setWeather(F, w, m, strong) {
    if (F.weather >= WINDS && !strong) return false;
    if (F.weather === w) return false;
    F.weather = w;
    F.weatherTurns = strong ? 99 : m && ROCKS[m.item] === w ? 8 : 5;
    tune(F);
    return true;
  }
  function setTerrain(F, t, m) {
    if (F.terrain === t) return false;
    F.terrain = t;
    F.terrainTurns = m && m.item === 'terrainextender' ? 8 : 5;
    tune(F);
    return true;
  }
  /* Protosynthesis and Quark Drive follow the field, or a Booster Energy */
  function tune(F) {
    for (const S of F.sides) for (let k = 0; k < 2; k++) {
      const m = at(S, k);
      if (!m || (m.ability !== 'protosynthesis' && m.ability !== 'quarkdrive')) continue;
      m.paradox = R.driven(F, m);
      if (!m.paradox && m.item === 'boosterenergy') { use(m); m.boosted = 1; m.paradox = R.driven(F, m); }
    }
  }

  /* ---- coming and going ---- */

  /* takes the Pokemon in place k off the field */
  function withdraw(F, side, k) {
    const S = F.sides[side], m = S.active[k] >= 0 ? S.mons[S.active[k]] : null;
    if (!m) return;
    if (m.hp > 0) {
      if (m.dynamax) shrink(m);
      if (m.ability === 'regenerator') heal(m, m.maxhp / 3);
      if (m.ability === 'naturalcure') { m.status = 0; m.count = 0; }
      if (m.status === TOXIC) m.count = 0;
    }
    if (m.was) { Object.assign(m, m.was); m.was = null; }
    m.reset();
    m.t0 = m.fix.species.types[0]; m.t1 = m.fix.species.types.length > 1 ? m.fix.species.types[1] : -1; m.t2 = -1;
    /* whom it kept from leaving is free again */
    for (let j = 0; j < 2; j++) { const d = at(F.sides[1 - side], j); if (d) { d.held = 0; d.bind = 0; } }
    S.active[k] = -1;
  }

  const spiky = (type, m) => R.against(type, m.t0) * (m.t1 >= 0 ? R.against(type, m.t1) : 1);
  /* brings member i into place k: what lies on the ground, then its ability */
  function enter(F, side, k, i, passed) {
    const S = F.sides[side], m = touch(S, i);
    S.active[k] = i;
    m.turns = 0; m.switching = 0; m.came = 1;
    if (passed) Object.assign(m, passed);
    if (S['passheal' + k]) { m.hp = m.maxhp; m.status = 0; S['passheal' + k] = 0; }
    if (m.item !== 'heavydutyboots') {
      if (S.stealthrock) wear(F, m, m.maxhp / 8 * spiky(ROCK, m));
      if (S.steelsurge) wear(F, m, m.maxhp / 8 * spiky(STEEL, m));
      if (m.hp > 0 && R.grounded(F, m)) {
        if (S.spikes) wear(F, m, m.maxhp / [8, 8, 6, 4][S.spikes]);
        if (S.toxicspikes) {
          if (m.has(POISON_TYPE)) S.toxicspikes = 0;
          else if (R.takes(F, null, m, 'psn', null)) { m.status = S.toxicspikes > 1 ? TOXIC : POISON; m.count = 0; if (m.item === 'lumberry' || m.item === 'pechaberry') { m.status = 0; use(m); } }
        }
        if (S.stickyweb) raise(F, m, LESS_SPE, F.sides[1 - side].mons[0]);
      }
    }
    if (m.hp > 0) arrive(F, side, k);
  }

  /* what an ability does as its Pokemon comes out (or changes into a form with it) */
  function arrive(F, side, k) {
    const S = F.sides[side], E = F.sides[1 - side], m = S.mons[S.active[k]];
    switch (m.ability) {
    case 'intimidate':
      for (let j = 0; j < 2; j++) {
        const d = at(E, j);
        if (!d || d.sub) continue;
        const ab = d.ability;
        if (ab === 'innerfocus' || ab === 'oblivious' || ab === 'owntempo' || ab === 'scrappy') continue;
        if (ab === 'guarddog') { raise(F, d, ATK1, null); continue; }
        raise(F, d, LESS_ATK, m);
        if (ab === 'rattled') raise(F, d, SPE1, null);
        if (d.item === 'adrenalineorb') { raise(F, d, SPE1, null); use(d); }
      }
      break;
    case 'drizzle': setWeather(F, RAIN, m); break;
    case 'drought': case 'orichalcumpulse': setWeather(F, SUN, m); break;
    case 'sandstream': setWeather(F, SAND, m); break;
    case 'snowwarning': setWeather(F, HAIL, m); break;
    case 'primordialsea': setWeather(F, RAIN, m, true); break;
    case 'desolateland': setWeather(F, SUN, m, true); break;
    case 'deltastream': setWeather(F, WINDS, m, true); break;
    case 'electricsurge': case 'hadronengine': setTerrain(F, 1, m); break;
    case 'grassysurge': setTerrain(F, 2, m); break;
    case 'mistysurge': setTerrain(F, 3, m); break;
    case 'psychicsurge': setTerrain(F, 4, m); break;
    case 'download': {
      const d = at(E, 0) || at(E, 1);
      if (d) raise(F, m, R.staged(d.def, d.boosts[1]) < R.staged(d.spd, d.boosts[3]) ? ATK1 : SPA1, null);
      break;
    }
    case 'intrepidsword': raise(F, m, ATK1, null); break;
    case 'supersweetsyrup': for (let j = 0; j < 2; j++) { const d = at(E, j); if (d && !d.sub) raise(F, d, single(6, -1), m); } break;
    case 'hospitality': { const p = at(S, 1 - k); if (p) heal(p, p.maxhp / 4); break; }
    case 'dauntlessshield': raise(F, m, DEF1, null); break;
    case 'specialorder': raise(F, m, SPA1, null); break;
    case 'slowstart': m.slow = 5; break;
    case 'supremeoverlord': m.fallenAllies = S.fallen; break;
    case 'trace': { const d = at(E, 0) || at(E, 1); if (d && d.ability && !UNIQUE[d.ability]) { m.ability = d.ability; if (m.ability !== 'trace') arrive(F, side, k); } break; }
    case 'imposter': { const d = at(E, k) || at(E, 1 - k); if (d) copyLook(m, d); break; }
    case 'screencleaner': for (const T of F.sides) T.reflect = T.lightscreen = T.auroraveil = 0; break;
    default:
    }
    tune(F);
  }
  const UNIQUE = { disguise: 1, multitype: 1, rkssystem: 1, stancechange: 1, schooling: 1, zenmode: 1, imposter: 1, wonderguard: 1, comatose: 1, iceface: 1, zerotohero: 1, asoneglastrier: 1, asonespectrier: 1, battlebond: 1 };
  /* Transform */
  function copyLook(m, d) {
    if (d.sub || m.was) return;
    m.was = { fix: m.fix, atk: m.atk, def: m.def, spa: m.spa, spd: m.spd, spe: m.spe, ability: m.ability, pp: m.pp };
    m.fix = Object.assign({}, m.fix, { moves: d.fix.moves, species: Object.assign(Object.create(Object.getPrototypeOf(d.fix.species)), d.fix.species, { mega: [] }) });
    m.atk = d.atk; m.def = d.def; m.spa = d.spa; m.spd = d.spd; m.spe = d.spe;
    m.t0 = d.t0; m.t1 = d.t1; m.t2 = d.t2;
    m.ability = d.ability; m.boosts = d.boosts;
    m.pp = R.packed([5, 5, 5, 5]);
  }

  const grow = m => { m.dynamax = 3; m.hp *= 2; m.maxhp *= 2; m.lock = -1; m.encore = 0; m.disable = 0; };
  function shrink(m) { m.dynamax = 0; m.maxhp = Math.max(1, Math.round(m.maxhp / 2)); m.hp = m.hp > 0 ? Math.max(1, Math.ceil(m.hp / 2)) : 0; }

  /* ---- the turn ---- */

  function turn(F, acts, chance, picker) {
    const kept = [random, pick], order = [];
    random = chance; pick = picker;
    for (let s = 0; s < 2; s++) {
      const S = F.sides[s];
      S.wide = S.quick = S.mat = S.crafty = 0;
      S.fellLastTurn = S.fell; S.fell = 0;
      for (let k = 0; k < 2; k++) {
        const m = at(S, k);
        if (!m) continue;
        m.moved = 0; m.guard = ''; m.enduring = 0; m.flinched = 0; m.hurt = 0; m.hurtPhysical = 0; m.hurtSpecial = 0; m.hurtBy = -1; m.redirect = 0; m.helped = 0; m.bonded = 0; m.silenced = Math.max(0, m.silenced - 1);
        m.exposed = 0; m.plan = 0; m.rush = 0; m.came = 0;
        const act = acts[s][k];
        if (act) order.push({ s, k, act, m, speed: R.speed(F, m), p: 0 });
      }
    }
    if (F.room > 0) for (const o of order) o.speed = -o.speed;
    for (const o of order) o.speed += random() * 0.5;
    /* changes first, then Mega Evolutions and Dynamax, then the moves */
    order.sort((x, y) => y.speed - x.speed);
    for (const o of order) if (o.act.to >= 0) { o.m.switching = 1; chase(F, o, order); }
    for (const o of order) if (o.act.to >= 0 && o.m.hp > 0) { withdraw(F, o.s, o.k); enter(F, o.s, o.k, o.act.to); const n = at(F.sides[o.s], o.k); if (n) n.moved = 1; }
    for (const o of order) if (o.m.hp > 0 && o.act.to < 0) {
      if (o.act.mega) { const sp = R.megaOf(o.m); if (sp) { R.become(o.m, sp); o.m.mega = 1; F.sides[o.s].megaUsed = 1; arrive(F, o.s, o.k); if (F.room > 0) o.speed = -R.speed(F, o.m); else o.speed = R.speed(F, o.m); } }
      else if (o.act.max && !o.m.dynamax) { grow(o.m); F.sides[o.s].dynamaxUsed = 1; }
    }
    for (const o of order) if (o.act.to < 0 && o.act.mv) {
      o.p = R.priority(F, o.m, o.act.mv, o.act.max);
      const item = o.m.item;
      if (item === 'quickclaw' && random() < 0.2 || o.m.ability === 'quickdraw' && random() < 0.3) o.p += 0.5;
      else if (item === 'custapberry' && o.m.hp * 4 <= o.m.maxhp) { o.p += 0.5; use(o.m); }
      else if (item === 'laggingtail' || item === 'fullincense' || o.m.ability === 'stall') o.p -= 0.5;
      o.m.plan = o.act.mv.kind ? 2 : 1;             /* (what Sucker Punch and Upper Hand look at) */
      o.m.rush = o.p;
    }
    order.sort((x, y) => y.p - x.p || y.speed - x.speed);
    for (const o of order) if (o.act.to < 0 && o.m.hp > 0 && at(F.sides[o.s], o.k) === o.m && !o.m.moved) perform(F, o);
    evening(F);
    refill(F);
    F.turn++;
    [random, pick] = kept;
  }

  /* Pursuit catches one that is leaving */
  function chase(F, o, order) {
    for (const x of order) if (x.s !== o.s && x.act.mv && x.act.mv.depends === 'pursuit' && x.m.hp > 0 && !x.m.moved && (x.act.aim === o.k || !F.doubles)) perform(F, x);
  }

  /* fills the places of those knocked out */
  function refill(F) {
    for (let s = 0; s < 2; s++) for (let k = 0; k < (F.doubles ? 2 : 1); k++) {
      const S = F.sides[s];
      let tries = 0;
      while (!at(S, k) && tries++ < 6) {
        if (S.active[k] >= 0) withdraw(F, s, k);
        const i = pick(F, s, k);
        if (i < 0) break;
        enter(F, s, k, i);
      }
    }
  }

  /* fills the places after a knockout, outside a turn */
  function settle(F, chance, picker) {
    const kept = [random, pick];
    random = chance; pick = picker;
    refill(F);
    [random, pick] = kept;
  }

  /* ---- a move ---- */

  function stopped(m) { m.charging = -1; m.hiding = 0; m.raging = 0; m.protects = 0; m.streak = 0; }

  function perform(F, o) {
    const { s, k, act, m: a } = o, S = F.sides[s], E = F.sides[1 - s], mv = act.mv, whole = act.max || act.z;
    a.moved = 1;
    if (!mv) { a.resting = 0; return; }
    const fx = mv.fx;
    if (a.resting) { a.resting = 0; return; }
    if (a.flinched) { if (a.ability === 'steadfast') raise(F, a, SPE1, null); return stopped(a); }
    if (a.ability === 'truant') { if (a.idle) { a.idle = 0; return stopped(a); } a.idle = 1; }
    if (a.status === SLEEP) {
      a.count -= a.ability === 'earlybird' ? 2 : 1;
      if (a.count <= 0) { a.status = 0; a.count = 0; a.nightmare = 0; } else if (!fx.whileasleep) return stopped(a);
    } else if (a.status === FREEZE) {
      if (fx.thaw || random() < 0.2) a.status = 0; else return stopped(a);
    }
    if (a.taunt && !mv.kind && !act.max) return stopped(a);
    if (a.disable && a.disableSlot === act.slot && !whole) return stopped(a);
    if (a.confused) {
      a.confused--;
      if (a.confused && random() < 1 / 3) {
        lose(F, a, Math.floor(Math.floor(Math.floor(a.fix.level * 2 / 5 + 2) * 40 * R.staged(a.atk, a.boosts[0]) / R.staged(a.def, a.boosts[1])) / 50) + 2);
        return stopped(a);
      }
    }
    if (a.status === PARALYSIS && random() < 0.25) return stopped(a);
    if (a.attracted && random() < 0.5) return stopped(a);
    if (act.slot >= 0) {
      const cost = E.active.some((i, j) => { const d = at(E, j); return d && d.ability === 'pressure'; }) ? 2 : 1;
      if (a.charging < 0 && !a.raging) a.pp = (a.pp - (Math.min(cost, R.left(a, act.slot)) << (7 * act.slot))) >>> 0;
      if (!a.dynamax && (a.ability === 'gorillatactics' || /^choice/.test(R.hold(a)))) a.lock = act.slot;
    }
    if (act.z) S.zUsed = 1;
    /* a first turn of gathering strength */
    if (fx.charge && !whole && a.charging < 0) {
      if (fx.up) raise(F, a, fx.up, null);
      const w = a.ability === 'megasol' ? SUN : R.weatherFor(F, a);
      if ((fx.charge === 'sun' && w === SUN) || (fx.charge === 'rain' && w === RAIN)) { /* at once */ }
      else if (a.item === 'powerherb') use(a);
      else { a.charging = act.slot; a.hiding = fx.hide ? 1 : 0; a.last = act.slot; a.protects = 0; return; }
    }
    a.charging = -1; a.hiding = 0;
    a.streak = a.last === act.slot ? a.streak + 1 : 0;
    const before = a.last;
    a.last = act.slot;
    const guards = !act.z && (act.max && !mv.kind || fx.protect || fx.endure || fx.guard && fx.guard !== 'crafty');
    if (!guards) a.protects = 0;
    else {
      const holds = random() < (a.protects ? Math.pow(1 / 3, a.protects) : 1) || fx.guard === 'wide' || fx.guard === 'quick';
      if (!holds) { a.protects = 0; return; }
      if (fx.protect || act.max && !mv.kind) { a.guard = act.max ? 'max' : fx.protect === true ? 'protect' : fx.protect; a.protects++; return; }
      if (fx.endure) { a.enduring = 1; a.protects++; return; }
      if (fx.guard === 'mat' && a.turns > 0) return;
      S[fx.guard] = 1;
      return;
    }
    if (fx.first && !whole && a.turns > 0) return;
    if (!mv.kind) { if (act.z) raise(F, a, single(4, 1), null); support({ F, S, E, s, k, a, act, mv, fx, before }); return; }
    assault(F, o);
  }

  /* where an attack or a hostile move goes in the end */
  function target(F, s, k, act, mv, type) {
    const E = F.sides[1 - s], a = F.sides[s].mons[F.sides[s].active[k]];
    if (act.aim === 2) return at(F.sides[s], 1 - k);
    let j = act.aim === 1 ? 1 : 0;
    if (F.doubles) {
      if (a.ability !== 'propellertail' && a.ability !== 'stalwart') {
        for (let i = 0; i < 2; i++) { const d = at(E, i); if (d && d.redirect && !(d.redirect === 2 && (a.has(GRASS) || a.ability === 'overcoat'))) return d; }
        const rod = type === ELECTRIC ? 'lightningrod' : type === WATER ? 'stormdrain' : '';
        if (rod && !R.breaks(a, mv)) for (let i = 0; i < 2; i++) { const d = at(E, i); if (d && d.ability === rod) return d; }
      }
      if (!at(E, j)) j = 1 - j;
    }
    return at(E, j) || at(E, 1 - j);
  }

  /* whether a target is behind something this turn. 0: open, 1: kept off, 2: a Z-Move or Max Move that gets through in part */
  function shut(F, a, d, mv, act, p, reach) {
    const D = F.sides[d.fix.side];
    if (d.fix.side === a.fix.side && !d.guard) return 0;
    if (!act.max && !act.z) {
      if (D.wide && (reach === 'foes' || reach === 'all')) return 1;
      if (D.quick && p > 0) return 1;
      if (D.mat && mv.kind) return 1;
    }
    if (!d.guard) return 0;
    if (act.max || act.z) return d.guard === 'max' ? 1 : 2;
    if (mv.fx.pierce && d.guard !== 'max') { if (!mv.fx.charge) d.guard = ''; return 0; }
    if (a.ability === 'unseenfist' && mv.contact && d.guard !== 'max') return 0;
    if (a.ability === 'piercingdrill' && mv.contact && d.guard !== 'max') return 2;
    if (!mv.kind && (d.guard === 'king' || d.guard === 'obstruct' || d.guard === 'silk' || d.guard === 'bulwark')) return 0;
    return 1;
  }

  const O = { roll: 100, crit: false, spread: false, z: 0, max: 0, late: false, hit: 1, through: false, type: 0, e: 1, lucky: false, echo: false };

  function assault(F, o) {
    const { s, k, act, m: a } = o, S = F.sides[s], E = F.sides[1 - s], mv = act.mv, fx = mv.fx, whole = !!(act.max || act.z);
    const type = R.typeUsed(F, a, mv, act.z ? { z: act.z } : null), p = o.p, reach = R.covers(F, a, mv, whole);
    if ((a.ability === 'protean' || a.ability === 'libero') && !whole && type >= 0) { a.t0 = type; a.t1 = -1; a.t2 = -1; }
    const all = [];
    if (reach === 'foes' || reach === 'all') {
      for (let j = 0; j < 2; j++) { const d = at(E, j); if (d) all.push(d); }
      if (reach === 'all' && F.doubles) { const d = at(S, 1 - k); if (d) all.push(d); }
    } else if (reach === 'random') { const x = at(E, 0), y = at(E, 1), d = x && y ? (random() < 0.5 ? x : y) : x || y; if (d) all.push(d); }
    else { const d = target(F, s, k, act, mv, type); if (d) all.push(d); }
    if (fx.later && !whole) { const j = act.aim === 1 ? 1 : 0; if (!E['later' + j]) { E['later' + j] = 3; E['laterHp' + j] = all[0] ? R.damage(F, a, all[0], mv, { roll: 92 }) : 0; } return; }
    if (fx.focus && !whole && a.hurt && !a.sub) return;
    const spread = all.length > 1;
    let dealt = 0, landed = false, missed = false, knocked = 0;
    const helped = a.helped;
    for (const d of all) {
      if (d.hp <= 0 || a.hp <= 0) continue;
      if (R.reaches(F, a, d, mv, p, whole) !== 1) { missed = true; continue; }
      if (d.hiding && a.ability !== 'noguard' && !HITS_HIDDEN[mv.id]) { missed = true; continue; }
      const kept = shut(F, a, d, mv, act, p, reach);
      if (kept === 1) { rebuff(F, a, d, mv); missed = true; continue; }
      if (!whole && fx.ambush && (d.moved || d.plan < 2)) { missed = true; continue; }
      if (!whole && fx.upperhand && (d.moved || d.plan < 2 || d.rush <= 0)) { missed = true; continue; }
      if (!whole && (fx.onsleep && d.status !== SLEEP && d.ability !== 'comatose' || fx.needsitem && !d.item || fx.needsterrain && !F.terrain || fx.synchro && !(d.has(a.t0) || a.t1 >= 0 && d.has(a.t1)))) { missed = true; continue; }
      const e = R.effect(F, a, d, mv, type);
      if (!e) { absorb(F, d, type, mv); missed = true; continue; }
      if (random() >= R.accuracy(F, a, d, mv, whole)) { if (a.item === 'blunderpolicy') { raise(F, a, single(4, 2), null); use(a); } missed = true; continue; }
      landed = true;
      if (!whole && fx.shatter && d.fix.side !== s) { const D = F.sides[d.fix.side]; D.reflect = D.lightscreen = D.auroraveil = 0; }
      const n = whole ? 1 : times(a, mv, spread), late = !!d.moved || d.switching;
      const crit = R.critChance(F, a, d, mv, whole);
      let sum = 0;
      for (let hit = 1; hit <= n && d.hp > 0 && a.hp > 0; hit++) {
        if (hit > 1 && mv.id === 'populationbomb' && random() < 0.1 || hit > 1 && mv.depends === 'climb' && a.item !== 'loadeddice' && a.ability !== 'skilllink' && random() < 0.1) break;
        O.roll = 85 + Math.floor(random() * 16); O.crit = crit > 0 && random() < crit; O.spread = spread; O.z = act.z; O.max = act.max; O.late = late; O.hit = hit; O.through = kept === 2;
        O.type = type; O.e = e; O.lucky = random() < 0.3; O.echo = hit === 2 && !mv.hits;
        const dmg = R.damage(F, a, d, mv, O);
        sum += wound(F, a, d, mv, dmg, type, e, whole, O.crit);
      }
      a.helped = helped;
      dealt += sum;
      if (d.hp > 0) { if (!whole) consequences(F, a, d, mv, sum); else if (act.max) whirl(F, s, a, type); }
      else { knocked++; if (act.max) whirl(F, s, a, type); if (d.bonded && a.fix.side !== d.fix.side && !a.dynamax) faint(F, a); }
      if (d.hp > 0 && d.ability === 'cursedbody' && !a.disable && act.slot >= 0 && random() < 0.3 && !a.dynamax) { a.disable = 4; a.disableSlot = act.slot; }
    }
    a.charged = type === ELECTRIC ? 0 : a.charged;
    if (a.item === 'normalgem' && type === NORMAL && landed && !whole) use(a);
    if (missed && !landed) {
      if (fx.crash && !whole) wear(F, a, a.maxhp / 2);
      if (fx.faint && a.hp > 0) faint(F, a);
      a.streak = 0; a.raging = 0;
      return;
    }
    if (!all.length) { if (fx.faint) faint(F, a); return; }
    if (knocked && a.hp > 0) spoils(F, a, knocked, mv);
    if (a.hp > 0 && !whole) after(F, o, dealt, landed);
    else if (fx.faint && a.hp > 0 && !whole) faint(F, a);
  }
  const HITS_HIDDEN = { earthquake: 1, surf: 1, thunder: 1, hurricane: 1, gust: 1, twister: 1, skyuppercut: 1, smackdown: 1, thousandarrows: 1, magnitude: 1 };

  function times(a, mv, spread) {
    if (!mv.hits) return a.ability === 'parentalbond' && !spread && !mv.fx.charge && !mv.fx.faint ? 2 : 1;
    const [low, high] = mv.hits;
    if (low === high) return high;
    if (a.ability === 'skilllink') return high;
    if (a.item === 'loadeddice') return random() < 0.5 ? 4 : 5;
    const x = random();
    return x < 0.35 ? 2 : x < 0.7 ? 3 : x < 0.85 ? 4 : 5;
  }

  /* takes the damage of one hit off a target; what it really lost */
  function wound(F, a, d, mv, dmg, type, e, whole, crit) {
    const breaks = R.breaks(a, mv), physical = mv.kind === 1;
    if (d.sub && a !== d && !mv.sound && a.ability !== 'infiltrator') {
      const took = Math.min(d.sub, dmg);
      d.sub = Math.max(0, d.sub - dmg);
      return took;
    }
    if (d.disguise && !breaks && (d.ability === 'disguise' || physical && d.ability === 'iceface')) {
      d.disguise = 0;
      if (d.ability === 'disguise') lose(F, d, d.maxhp / 8);
      return 0;
    }
    const full = d.hp === d.maxhp;
    let n = Math.min(dmg, d.hp);
    if (dmg >= d.hp) {
      if (mv.fx.spare && !whole || d.enduring) n = d.hp - 1;
      else if (full && d.ability === 'sturdy' && !breaks) n = d.hp - 1;
      else if (d.item === 'focussash' && full || d.item === 'focusband' && dmg % 10 === 0) { n = d.hp - 1; use(d); }
    }
    if (n <= 0) return 0;
    if (R.RESIST_BERRIES[d.item] === type && (e > 1 || type === NORMAL)) use(d);
    d.hurt = 1; d.hurtBy = a.fix.entry; d.timesHit++;
    if (physical) d.hurtPhysical = n; else d.hurtSpecial = n;
    d.hp -= n;
    if (d.hp <= 0) faint(F, d);
    touchBack(F, a, d, mv, whole, type, e, crit);
    if (d.hp > 0) munch(F, d);
    return n;
  }

  /* what a hit sets off at the one who was hit */
  function touchBack(F, a, d, mv, whole, type, e, crit) {
    const contact = mv.contact && !whole && a.ability !== 'longreach' && a.item !== 'protectivepads' && !(a.item === 'punchingglove' && mv.punch);
    if (contact && a.hp > 0) {
      if (d.item === 'rockyhelmet') wear(F, a, a.maxhp / 6);
      switch (d.ability) {
      case 'roughskin': case 'ironbarbs': wear(F, a, a.maxhp / 8); break;
      case 'static': if (random() < 0.3) afflict(F, d, a, 'par', null); break;
      case 'flamebody': if (random() < 0.3) afflict(F, d, a, 'brn', null); break;
      case 'poisonpoint': if (random() < 0.3) afflict(F, d, a, 'psn', null); break;
      case 'effectspore': if (!a.has(GRASS) && random() < 0.3) afflict(F, d, a, 'dire', null); break;
      case 'gooey': case 'tanglinghair': raise(F, a, LESS_SPE, d); break;
      case 'aftermath': if (d.hp <= 0) wear(F, a, a.maxhp / 4); break;
      case 'perishbody': if (!a.perish && !d.perish) { a.perish = 4; d.perish = 4; } break;
      case 'mummy': case 'lingeringaroma': if (!UNIQUE[a.ability]) a.ability = d.ability; break;
      default:
      }
      if (a.ability === 'poisontouch' && d.hp > 0 && random() < 0.3) afflict(F, a, d, 'psn', null);
    }
    if (a.ability === 'toxicchain' && d.hp > 0 && random() < 0.3) afflict(F, a, d, 'tox', null);
    if (d.ability === 'spicyspray') afflict(F, d, a, 'brn', null);
    if (d.hp <= 0) { if (d.ability === 'innardsout' && a.hp > 0) wear(F, a, d.maxhp / 3); return; }
    const physical = mv.kind === 1;
    switch (d.ability) {
    case 'justified': if (type === DARK) raise(F, d, ATK1, null); break;
    case 'rattled': if (type === DARK || type === GHOST || type === 11) raise(F, d, SPE1, null); break;
    case 'stamina': raise(F, d, DEF1, null); break;
    case 'weakarmor': if (physical) raise(F, d, [0, -1, 0, 0, 2, 0, 0], null); break;
    case 'watercompaction': if (type === WATER) raise(F, d, [0, 2, 0, 0, 0, 0, 0], null); break;
    case 'steamengine': if (type === WATER || type === FIRE) raise(F, d, [0, 0, 0, 0, 6, 0, 0], null); break;
    case 'thermalexchange': if (type === FIRE) raise(F, d, ATK1, null); break;
    case 'berserk': case 'angershell': if (d.hp * 2 <= d.maxhp && (d.hp + dmgOf(d)) * 2 > d.maxhp) raise(F, d, d.ability === 'berserk' ? SPA1 : [1, -1, 1, -1, 1, 0, 0], null); break;
    case 'cottondown': raise(F, a, LESS_SPE, d); break;
    case 'electromorphosis': case 'windpower': if (d.ability === 'electromorphosis' || mv.wind) d.charged = 1; break;
    case 'sandspit': setWeather(F, SAND, d); break;
    case 'seedsower': setTerrain(F, 2, d); break;
    case 'toxicdebris': if (physical) { const A = F.sides[a.fix.side]; A.toxicspikes = Math.min(2, A.toxicspikes + 1); } break;
    case 'angerpoint': if (crit) d.boosts = [6].concat(d.boosts.slice(1)); break;
    default:
    }
    if (d.item === 'weaknesspolicy' && e > 1) { raise(F, d, [2, 0, 2, 0, 0, 0, 0], null); use(d); }
    else if (d.item === 'airballoon') use(d);
    else if (d.item === 'cellbattery' && type === ELECTRIC || d.item === 'snowball' && type === ICE) { raise(F, d, ATK1, null); use(d); }
    else if (d.item === 'absorbbulb' && type === WATER) { raise(F, d, SPA1, null); use(d); }
    else if (d.item === 'luminousmoss' && type === WATER || d.item === 'marangaberry' && !physical) { raise(F, d, SPD1, null); use(d); }
    else if (d.item === 'keeberry' && physical) { raise(F, d, DEF1, null); use(d); }
  }
  const dmgOf = d => (d.hurtPhysical || d.hurtSpecial);

  /* a move of a type its target takes in, or one that has no effect */
  function absorb(F, d, type, mv) {
    const ab = d.ability;
    if (R.ABSORB[ab] !== type || type < 0) { if (mv.wind && ab === 'windrider') raise(F, d, ATK1, null); return; }
    if (ab === 'waterabsorb' || ab === 'voltabsorb' || ab === 'dryskin' || ab === 'eartheater') heal(d, d.maxhp / 4);
    else if (ab === 'lightningrod' || ab === 'stormdrain') raise(F, d, SPA1, null);
    else if (ab === 'motordrive') raise(F, d, SPE1, null);
    else if (ab === 'sapsipper') raise(F, d, ATK1, null);
    else if (ab === 'wellbakedbody') raise(F, d, [0, 2, 0, 0, 0, 0, 0], null);
    else if (ab === 'flashfire') d.fired = 1;
  }
  /* what touching a guarded one costs */
  function rebuff(F, a, d, mv) {
    if (!mv.contact || a.ability === 'longreach' || a.item === 'protectivepads') return;
    if (d.guard === 'king') raise(F, a, LESS_ATK, d);
    else if (d.guard === 'spiky') wear(F, a, a.maxhp / 8);
    else if (d.guard === 'bunker') afflict(F, d, a, 'psn', null);
    else if (d.guard === 'bulwark') afflict(F, d, a, 'brn', null);
    else if (d.guard === 'obstruct') raise(F, a, [0, -2, 0, 0, 0, 0, 0], d);
    else if (d.guard === 'silk') raise(F, a, LESS_SPE, d);
  }

  /* what an attack does to a target that still stands, beyond its damage */
  function consequences(F, a, d, mv, dealt) {
    const fx = mv.fx, behind = d.sub && !mv.sound && a.ability !== 'infiltrator';
    if (a.ability !== 'sheerforce' || !mv.forced) {
      for (const x of mv.added) {
        if (x.who === 'foe' && (behind || d.ability === 'shielddust' && !R.breaks(a, mv) || d.item === 'covertcloak')) continue;
        if (x.chance < 1 && random() >= x.chance * (a.ability === 'serenegrace' ? 2 : 1)) continue;
        if (x.condition) afflict(F, a, d, x.condition, mv);
        else if (x.who === 'me') raise(F, a, x.boosts, null);
        else raise(F, d, x.boosts, a);
      }
    }
    if (behind || d.hp <= 0) return;
    if ((a.item === 'kingsrock' || a.item === 'razorfang' || a.ability === 'stench') && random() < 0.1) afflict(F, a, d, 'flinch', mv);
    if (fx.bind && !d.bind) d.bind = 4 + Math.floor(random() * 2);
    if (fx.hold && !d.has(GHOST)) d.held = 1;
    if (fx.salt) d.salt = 1;
    if (fx.seed && !d.has(GRASS)) d.seeded = 1;
    if (fx.nosound) d.silenced = 3;
    if (fx.healblock) d.healblock = 3;
    if (fx.exposed) a.exposed = 1;
    if (fx.grounds) d.grounded = 1;
    if (fx.wipe) d.boosts = R.FLAT;
    if (fx.take && d.item && !R.isFixedItem(d.item, d.fix.species.base) && d.ability !== 'stickyhold') use(d);
    if (fx.eat && /berry$/.test(d.item)) use(d);
    if (fx.burnberry && /berry$/.test(d.item)) use(d);
    if (fx.grab && d.item && !a.item && !R.isFixedItem(d.item, d.fix.species.base) && d.ability !== 'stickyhold') { a.item = d.item; use(d); }
    if (fx.curebrn && d.status === BURN) d.status = 0;
    if (mv.id === 'smellingsalts' && d.status === PARALYSIS || mv.id === 'wakeupslap' && d.status === SLEEP) d.status = 0;
    if (mv.type === FIRE && d.status === FREEZE) d.status = 0;
    if (fx.drag && dealt > 0) drag(F, d);
  }

  /* a knockout pays */
  function spoils(F, a, n, mv) {
    for (let i = 0; i < n; i++) switch (a.ability) {
    case 'moxie': case 'chillingneigh': case 'asoneglastrier': raise(F, a, ATK1, null); break;
    case 'grimneigh': case 'asonespectrier': raise(F, a, SPA1, null); break;
    case 'beastboost': case 'eelevate': { const v = [a.atk, a.def, a.spa, a.spd, a.spe]; raise(F, a, single(v.indexOf(Math.max(...v)), 1), null); break; }
    default:
    }
    if (mv.fx.killboost) raise(F, a, [3, 0, 0, 0, 0, 0, 0], null);
    for (const S of F.sides) for (let k = 0; k < 2; k++) { const m = at(S, k); if (m && m.ability === 'soulheart') raise(F, m, single(2, n), null); }
  }

  /* what an attack leaves its user with */
  function after(F, o, dealt, landed) {
    const { s, k, act, m: a } = o, S = F.sides[s], E = F.sides[1 - s], mv = act.mv, fx = mv.fx;
    if (fx.drain && dealt) {
      const d = at(E, act.aim === 1 ? 1 : 0), n = dealt * fx.drain / 100 * (a.item === 'bigroot' ? 1.3 : 1);
      if (d && d.ability === 'liquidooze') wear(F, a, n); else heal(a, n);
    }
    if (fx.recoil && dealt && a.ability !== 'rockhead') wear(F, a, dealt * fx.recoil / 100);
    if (mv.id === 'struggle') lose(F, a, a.maxhp / 4);
    else if (fx.cost) wear(F, a, a.maxhp * fx.cost / 100);
    if (fx.faint && a.hp > 0) { faint(F, a); return; }
    if (landed && fx.self) raise(F, a, fx.self, null);
    if (landed && a.item === 'lifeorb' && !(a.ability === 'sheerforce' && mv.forced)) wear(F, a, a.maxhp / 10);
    if (landed && a.item === 'shellbell') heal(a, dealt / 8);
    if (landed && a.item === 'throatspray' && mv.sound) { raise(F, a, SPA1, null); use(a); }
    if (a.hp <= 0) return;
    if (fx.rest) a.resting = 1;
    if (fx.rage && !a.raging) { a.raging = 2 + Math.floor(random() * 2); a.ragingSlot = act.slot; }
    if (a.raging && --a.raging === 0) { a.ragingSlot = -1; if (!a.confused && a.ability !== 'owntempo') a.confused = 2 + Math.floor(random() * 4); }
    if (mv.depends === 'rollout') { if (!a.raging) { a.raging = 5; a.ragingSlot = act.slot; } }
    if (landed && fx.spin) { S.stealthrock = S.spikes = S.toxicspikes = S.stickyweb = S.steelsurge = 0; a.seeded = 0; a.bind = 0; }
    if (landed && fx.foeside) lay(E, fx.foeside);
    if (landed && fx.side) screen(F, S, fx.side, a);
    if (landed && fx.wipeall) for (const T of F.sides) for (let i = 0; i < 2; i++) { const m = at(T, i); if (m) m.boosts = R.FLAT; }
    if (landed && fx.cureteam) cureTeam(S);
    if (landed && fx.clearterrain && F.terrain) { F.terrain = 0; tune(F); }
    if (landed && fx.losetype) { const t = mv.id === 'burnup' ? FIRE : ELECTRIC; if (a.t0 === t) { a.t0 = a.t1 >= 0 ? a.t1 : -1; a.t1 = -1; } else if (a.t1 === t) a.t1 = -1; }
    if (landed && fx.leave) step(F, s, k, false);
  }

  /* the user goes back in the middle of the turn, somebody else comes */
  function step(F, s, k, passes) {
    const S = F.sides[s], a = S.mons[S.active[k]];
    if (!S.mons.some((m, i) => m.hp > 0 && !S.active.includes(i))) return;
    const i = pick(F, s, k);
    if (i < 0) return;
    const passed = passes ? { boosts: a.boosts, sub: a.sub, seeded: a.seeded, confused: a.confused, focused: a.focused, ring: a.ring, perish: a.perish, cursed: a.cursed } : null;
    withdraw(F, s, k);
    enter(F, s, k, i, passed);
    const n = at(S, k);
    if (n) n.moved = 1;
  }
  /* somebody of the bench takes its place, by chance */
  function drag(F, d) {
    if (d.dynamax || d.ability === 'suctioncups' || d.ability === 'guarddog' || d.ring === 2) return false;
    const S = F.sides[d.fix.side], k = S.active[0] >= 0 && S.mons[S.active[0]] === d ? 0 : 1, list = [];
    S.mons.forEach((m, i) => { if (m.hp > 0 && !S.active.includes(i)) list.push(i); });
    if (!list.length) return false;
    withdraw(F, d.fix.side, k);
    enter(F, d.fix.side, k, list[Math.floor(random() * list.length)]);
    const n = at(S, k);
    if (n) n.moved = 1;
    return true;
  }

  const lay = (S, what) => { S[what] = Math.min(what === 'spikes' ? 3 : what === 'toxicspikes' ? 2 : 1, S[what] + 1); };
  function screen(F, S, what, a) {
    if (S[what]) return false;
    if (what === 'auroraveil' && R.weatherOf(F) !== HAIL) return false;
    S[what] = what === 'tailwind' ? 4 : a.item === 'lightclay' && (what === 'reflect' || what === 'lightscreen' || what === 'auroraveil') ? 8 : 5;
    return true;
  }
  function cureTeam(S) { for (let i = 0; i < S.mons.length; i++) if (S.mons[i].hp > 0 && S.mons[i].status) { const m = touch(S, i); m.status = 0; m.count = 0; } }

  /* what a Max Move does besides its damage: weather, terrain, stats of its side or of the target */
  const MAX_WEATHER = { 1: SUN, 2: RAIN, 12: SAND, 5: HAIL }, MAX_TERRAIN = { 3: 1, 4: 2, 17: 3, 10: 4 };
  const MAX_OWN = { 6: ATK1, 8: SPD1, 16: DEF1, 9: SPE1, 7: SPA1 }, MAX_FOE = { 11: LESS_SPA, 13: LESS_DEF, 14: LESS_ATK, 15: LESS_SPD, 0: LESS_SPE };
  function whirl(F, s, a, type) {
    if (MAX_WEATHER[type]) setWeather(F, MAX_WEATHER[type], a);
    else if (MAX_TERRAIN[type]) setTerrain(F, MAX_TERRAIN[type], a);
    else if (MAX_OWN[type]) { for (let k = 0; k < 2; k++) { const m = at(F.sides[s], k); if (m) raise(F, m, MAX_OWN[type], null); } }
    else if (MAX_FOE[type]) { for (let k = 0; k < 2; k++) { const m = at(F.sides[1 - s], k); if (m && !m.sub) raise(F, m, MAX_FOE[type], a); } }
  }

  /* ---- moves without damage: a function for each word of ai-moves.js that needs one ---- */

  /* The one a hostile move works on: null if it is kept off or misses, its own user if it comes back (Magic Bounce). */
  function victim(x, named) {
    const { F, s, k, act, mv, a } = x, d = named || target(F, s, k, act, mv, mv.type);
    if (!d || d.hp <= 0) return null;
    const p = R.priority(F, a, mv, 0), r = R.reaches(F, a, d, mv, p, false);
    if (r === -1) return random() < R.accuracy(F, d, a, mv, false) ? a : null;
    if (r !== 1 || (d.hiding && a.ability !== 'noguard')) return null;
    if (!mv.fx.perish && shut(F, a, d, mv, act, p, mv.reach) === 1) return null;
    if (F.sides[d.fix.side].crafty && d.fix.side !== s) return null;
    if (mv.id === 'thunderwave' && (d.has(GROUND) || R.ABSORB[d.ability] === ELECTRIC)) { absorb(F, d, ELECTRIC, mv); return null; }
    return random() < R.accuracy(F, a, d, mv, false) ? d : null;
  }
  /* everybody it is meant for */
  function victims(x) {
    const reach = x.mv.reach;
    if (reach !== 'foes' && reach !== 'all') { const d = victim(x, null); return d ? [d] : []; }
    const out = [], near = [at(x.E, 0), at(x.E, 1)];
    if (reach === 'all' && x.F.doubles) near.push(at(x.S, 1 - x.k));
    for (const d of near) if (d) { const hit = victim(x, d); if (hit) out.push(hit); }
    return out;
  }
  const sum = boosts => boosts.reduce((n, b) => n + b, 0);

  const DO = {
    condition: x => { for (const d of x.hits()) for (const what of String(x.fx.condition).split(' ')) afflict(x.F, x.a, d, what, x.mv); },
    me: x => {
      if (x.fx.pay) { if (x.a.hp * 100 <= x.a.maxhp * x.fx.pay || x.fx.me.every((n, s) => n <= 0 || x.a.boosts[s] >= 6)) return; lose(x.F, x.a, x.a.maxhp * x.fx.pay / 100); }
      raise(x.F, x.a, x.fx.grow && R.weatherFor(x.F, x.a) === SUN ? x.fx.me.map(n => n * 2) : x.fx.me, null);
      if (x.fx.allies) { const m = at(x.S, 1 - x.k); if (m) raise(x.F, m, x.fx.me, null); }
      if (x.mv.id === 'stockpile') x.a.stock = Math.min(3, x.a.stock + 1);
      if (x.mv.id === 'minimize') x.a.minimized = 1;
    },
    stay: x => { x.a.held = 1; },
    foe: x => { for (const d of x.hits()) if (!x.fx.onpoison || d.status === POISON || d.status === TOXIC) raise(x.F, d, x.fx.foe, x.a); },
    sap: x => { const d = x.hits()[0]; if (d) heal(x.a, R.staged(d.atk, clamp(d.boosts[0] + 1, -6, 6))); },
    heal: x => {
      const how = x.fx.heal, w = R.weatherFor(x.F, x.a);
      const part = typeof how === 'number' ? how / 100 : how === 'weather' ? (w === SUN ? 2 / 3 : w ? 1 / 4 : 1 / 2) : how === 'sand' ? (w === SAND ? 2 / 3 : 1 / 2) : [0, 1 / 4, 1 / 2, 1][x.a.stock];
      heal(x.a, x.a.maxhp * part);
      if (x.fx.allies) { const m = at(x.S, 1 - x.k); if (m) heal(m, m.maxhp * part); }
    },
    mend: x => { const m = x.act.aim === 2 ? at(x.S, 1 - x.k) : null; if (m) heal(m, m.maxhp * x.fx.mend / 100); },
    mendboost: x => { const m = x.act.aim === 2 ? at(x.S, 1 - x.k) : null; if (m) raise(x.F, m, x.fx.mendboost, null); },
    allyboost: x => { const m = at(x.S, 1 - x.k); if (m) raise(x.F, m, x.fx.allyboost, null); },
    rest: x => {
      const a = x.a;
      if (a.hp >= a.maxhp || a.ability === 'insomnia' || a.ability === 'vitalspirit' || x.F.terrain === 1 && R.grounded(x.F, a) || x.F.terrain === 3 && R.grounded(x.F, a)) return;
      a.hp = a.maxhp; a.status = SLEEP; a.count = 3;
      if (a.item === 'lumberry' || a.item === 'chestoberry') { a.status = 0; a.count = 0; use(a); }
    },
    wish: x => { if (!x.S['wish' + x.k]) { x.S['wish' + x.k] = 2; x.S['wishHp' + x.k] = Math.floor(x.a.maxhp / 2); } },
    ring: x => { x.a.ring = x.mv.id === 'ingrain' ? 2 : 1; },
    split: x => { const d = x.hits()[0]; if (d) { const n = Math.floor((x.a.hp + d.hp) / 2); x.a.hp = Math.min(x.a.maxhp, n); d.hp = Math.min(d.maxhp, n); } },
    cureteam: x => cureTeam(x.S),
    cureself: x => { x.a.status = 0; x.a.count = 0; },
    substitute: x => { const n = Math.floor(x.a.maxhp / 4); if (!x.a.sub && x.a.hp > n) { x.a.hp -= n; x.a.sub = n; } },
    side: x => screen(x.F, x.S, x.fx.side, x.a),
    foeside: x => { const back = [0, 1].some(j => { const d = at(x.E, j); return d && d.ability === 'magicbounce'; }); lay(back ? x.S : x.E, x.fx.foeside); },
    clear: x => {
      for (const what of ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb', 'steelsurge']) { x.S[what] = 0; x.E[what] = 0; }
      if (!x.fx.me) { x.E.reflect = x.E.lightscreen = x.E.auroraveil = x.E.safeguard = x.E.mist = 0; x.F.terrain = 0; tune(x.F); }
    },
    weather: x => setWeather(x.F, { sun: SUN, rain: RAIN, sandstorm: SAND, hail: HAIL, snow: HAIL, shadow_sky: SHADOW_SKY }[x.fx.weather], x.a),
    terrain: x => setTerrain(x.F, { electric: 1, grassy: 2, misty: 3, psychic: 4 }[x.fx.terrain], x.a),
    trickroom: x => { x.F.room = x.F.room > 0 ? 0 : 5; },
    gravity: x => { x.F.gravity = 5; },
    haze: x => { for (const T of x.F.sides) for (let i = 0; i < 2; i++) { const m = at(T, i); if (m) m.boosts = R.FLAT; } },
    invert: x => { const d = x.hits()[0]; if (d) d.boosts = d.boosts.map(b => -b); },
    drag: x => { const d = x.hits()[0]; if (d) drag(x.F, d); },
    seed: x => { const d = x.hits()[0]; if (d && !d.has(GRASS)) d.seeded = 1; },
    yawn: x => { const d = x.hits()[0]; if (d && !d.yawn && R.takes(x.F, x.a, d, 'slp', x.mv)) d.yawn = 2; },
    attract: x => { const d = x.hits()[0]; if (d && x.a.fix.gender !== 2 && d.fix.gender !== 2 && x.a.fix.gender !== d.fix.gender && d.ability !== 'oblivious') d.attracted = 1; },
    curse: x => {
      if (!x.a.has(GHOST)) { raise(x.F, x.a, [1, 1, 0, 0, -1, 0, 0], null); return; }
      const d = x.hits()[0];
      if (d && !d.cursed) { d.cursed = 1; lose(x.F, x.a, x.a.maxhp / 2); }
    },
    nightmare: x => { const d = x.hits()[0]; if (d && d.status === SLEEP) d.nightmare = 1; },
    perish: x => { for (const T of x.F.sides) for (let i = 0; i < 2; i++) { const m = at(T, i); if (m && !m.perish && m.ability !== 'soundproof') m.perish = 4; } },
    bond: x => { if (x.before !== x.act.slot) x.a.bonded = 1; },
    taunt: x => { const d = x.hits()[0]; if (d && d.ability !== 'oblivious' && d.ability !== 'aromaveil') d.taunt = d.moved ? 4 : 3; },
    encore: x => { const d = x.hits()[0]; if (d && d.last >= 0 && !d.encore && !d.dynamax && R.left(d, d.last)) { d.encore = d.moved ? 4 : 3; d.encoreSlot = d.last; } },
    disable: x => { const d = x.hits()[0]; if (d && d.last >= 0 && !d.disable && !d.dynamax) { d.disable = d.moved ? 5 : 4; d.disableSlot = d.last; } },
    torment: x => { const d = x.hits()[0]; if (d) d.torment = 1; },
    healblock: x => { for (const d of x.hits()) d.healblock = 5; },
    embargo: x => { const d = x.hits()[0]; if (d) d.embargo = 5; },
    gastroacid: x => { const d = x.hits()[0]; if (d && !UNIQUE[d.ability]) d.ability = ''; },
    take: x => { for (const d of x.hits()) if (d.item && !R.isFixedItem(d.item, d.fix.species.base)) d.item = ''; },
    trick: x => {
      const d = x.hits()[0], a = x.a;
      if (!d || R.isFixedItem(a.item, a.fix.species.base) || R.isFixedItem(d.item, d.fix.species.base) || d.ability === 'stickyhold') return;
      const item = a.item; a.item = d.item; d.item = item; a.lock = -1; d.lock = -1;
    },
    redirect: x => { x.a.redirect = x.mv.powder ? 2 : 1; },
    help: x => { const m = at(x.S, 1 - x.k); if (m && !m.moved) m.helped++; },
    allyfocus: x => { const m = at(x.S, 1 - x.k); if (m) m.focused = Math.max(m.focused, 1); },
    focus: x => { x.a.focused = 2; },
    charged: x => { x.a.charged = 1; },
    float: x => { x.a.float = 5; },
    transform: x => { const d = x.hits()[0]; if (d) copyLook(x.a, d); },
    call: x => {
      if (!x.fx.whileasleep) return;
      const open = [0, 1, 2, 3].filter(i => x.a.fix.moves[i] && !x.a.fix.moves[i].fx.call && !x.a.fix.moves[i].fx.charge && x.a.fix.moves[i] !== x.mv);
      if (!open.length) return;
      const slot = open[Math.floor(random() * open.length)], mv = x.a.fix.moves[slot], act = { slot: -1, mv, aim: at(x.E, 0) ? 0 : 1, mega: 0, z: 0, max: 0, to: -1 };
      if (mv.kind) assault(x.F, { s: x.s, k: x.k, act, m: x.a, p: 0 }); else support(Object.assign({}, x, { act, mv, fx: mv.fx }));
    },
    revive: x => {
      const i = x.S.mons.reduce((best, m, j) => (m.hp <= 0 && (best < 0 || sum(m.fix.species.stats) > sum(x.S.mons[best].fix.species.stats)) ? j : best), -1);
      if (i >= 0) { const m = touch(x.S, i); m.reset(); m.hp = Math.floor(m.maxhp / 2); m.status = 0; x.S.fallen--; }
    },
    passheal: x => { x.S['passheal' + x.k] = 1; },
    passstatus: x => { const d = x.hits()[0]; if (d && x.a.status && !d.status) { d.status = x.a.status; d.count = 0; x.a.status = 0; } },
    shedtail: x => { x.a.hp -= Math.min(x.a.hp - 1, Math.floor(x.a.maxhp / 2)); x.shed = Math.floor(x.a.maxhp / 4); },
    courtchange: x => { for (const what of ['spikes', 'toxicspikes', 'stealthrock', 'stickyweb', 'reflect', 'lightscreen', 'auroraveil', 'tailwind']) { const n = x.S[what]; x.S[what] = x.E[what]; x.E[what] = n; } },
    random: x => raise(x.F, x.a, single(Math.floor(random() * 7), 2), null),
    halveall: x => { for (const T of x.F.sides) for (let i = 0; i < 2; i++) { const m = at(T, i); if (m) m.hp = Math.max(1, Math.floor(m.hp / 2)); } },
    octolock: x => { const d = x.hits()[0]; if (d) d.held = 1; },
    faint: x => { if (x.a.hp > 0) faint(x.F, x.a); },
    leave: x => {
      if (x.shed) x.a.sub = x.shed;
      step(x.F, x.s, x.k, !!(x.fx.pass || x.fx.shedtail));
    }
  };
  /* (these come last, whatever else a move does) */
  const LAST = ['faint', 'leave'];

  function support(x) {
    let list = null;
    x.hits = () => list || (list = victims(x));
    for (const word in x.fx) if (DO[word] && !LAST.includes(word)) DO[word](x);
    for (const word of LAST) if (x.fx[word] && x.a.hp > 0) DO[word](x);
  }

  /* ---- the end of a turn ---- */

  const COUNTED = ['reflect', 'lightscreen', 'auroraveil', 'tailwind', 'safeguard', 'mist', 'luckychant'];
  function evening(F) {
    if (F.weather && F.weather < WINDS && --F.weatherTurns <= 0) { F.weather = 0; tune(F); }
    const w = R.weatherOf(F), all = [];
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) { const m = at(F.sides[s], k); if (m) all.push([s, m]); }
    if (all.length > 1) all.sort((x, y) => R.speed(F, y[1]) - R.speed(F, x[1]));
    for (const [, m] of all) {
      if (w === SAND && !m.has(ROCK) && !m.has(GROUND) && !m.has(STEEL) && m.ability !== 'sandveil' && m.ability !== 'sandrush' && m.ability !== 'sandforce' && !weatherproof(m)) wear(F, m, m.maxhp / 16);
      else if (w === HAIL && !m.has(ICE) && m.ability !== 'snowcloak' && m.ability !== 'slushrush' && m.ability !== 'icebody' && !weatherproof(m)) wear(F, m, m.maxhp / 16);
      else if (w === SHADOW_SKY && !m.fix.shadow) wear(F, m, m.maxhp / 16);
      if (m.hp <= 0) continue;
      if (w === RAIN && (m.ability === 'raindish' || m.ability === 'dryskin')) heal(m, m.maxhp / (m.ability === 'dryskin' ? 8 : 16));
      else if (w === SUN && (m.ability === 'solarpower' || m.ability === 'dryskin')) wear(F, m, m.maxhp / 8);
      else if (w === HAIL && m.ability === 'icebody') heal(m, m.maxhp / 16);
      if (m.ability === 'hydration' && w === RAIN || m.ability === 'shedskin' && m.status && random() < 0.33) { m.status = 0; m.count = 0; }
    }
    for (let s = 0; s < 2; s++) {
      const S = F.sides[s];
      for (let k = 0; k < 2; k++) {
        const m = at(S, k);
        if (S['wish' + k] && --S['wish' + k] === 0 && m) heal(m, S['wishHp' + k]);
        if (S['later' + k] && --S['later' + k] === 0 && m) lose(F, m, S['laterHp' + k]);
      }
      if (S.burning) { S.burning--; for (let k = 0; k < 2; k++) { const m = at(S, k); if (m && !m.has([0, FIRE, GRASS, WATER, ROCK][S.burningKind])) wear(F, m, m.maxhp / 6); } }
    }
    for (const [s, m] of all) if (m.hp > 0) suffer(F, s, m);
    for (const S of F.sides) for (const what of COUNTED) if (S[what] > 0) S[what]--;
    if (F.room > 0) F.room--;
    if (F.gravity > 0) F.gravity--;
    if (F.terrain && --F.terrainTurns <= 0) { F.terrain = 0; tune(F); }
  }
  const weatherproof = m => m.ability === 'overcoat' || m.ability === 'magicguard' || m.item === 'safetygoggles' || m.hiding;

  function suffer(F, s, m) {
    const item = R.hold(m), max = m.maxhp;
    if (F.terrain === 2 && R.grounded(F, m) && m.hp < max) heal(m, max / 16);
    if (m.hp < max) {
      if (item === 'leftovers' || item === 'blacksludge' && m.has(POISON_TYPE)) heal(m, max / 16);
      if (m.ring) heal(m, max / 16);
    }
    if (item === 'blacksludge' && !m.has(POISON_TYPE)) wear(F, m, max / 8);
    if (m.hp > 0 && m.seeded) {
      const n = Math.min(m.hp, Math.floor(max / 8)), E = F.sides[1 - s], d = at(E, 0) || at(E, 1);
      if (m.ability !== 'magicguard') { lose(F, m, n); if (d) { if (m.ability === 'liquidooze') wear(F, d, n); else heal(d, n); } }
    }
    if (m.hp <= 0) return;
    if (m.status === POISON || m.status === TOXIC) {
      if (m.status === TOXIC) m.count = Math.min(15, m.count + 1);
      if (m.ability === 'poisonheal') heal(m, max / 8);
      else wear(F, m, m.status === TOXIC ? max * m.count / 16 : max / 8);
    } else if (m.status === BURN) wear(F, m, max / (m.ability === 'heatproof' ? 32 : 16));
    if (m.hp <= 0) return;
    if (m.nightmare) { if (m.status === SLEEP) wear(F, m, max / 4); else m.nightmare = 0; }
    if (m.cursed) wear(F, m, max / 4);
    if (m.salt) wear(F, m, max / (m.has(WATER) || m.has(STEEL) ? 4 : 8));
    if (m.bind) { wear(F, m, max / 8); m.bind--; }
    if (m.status === SLEEP) { const E = F.sides[1 - s]; for (let j = 0; j < 2; j++) { const d = at(E, j); if (d && d.ability === 'baddreams') wear(F, m, max / 8); } }
    if (m.hp <= 0) return;
    if (m.yawn && --m.yawn === 0) afflict(F, null, m, 'slp', null);
    if (m.perish && --m.perish === 0) { faint(F, m); return; }
    if (item === 'flameorb' || item === 'toxicorb') { if (R.takes(F, null, m, item === 'flameorb' ? 'brn' : 'tox', null)) { m.status = item === 'flameorb' ? BURN : TOXIC; m.count = 0; } }
    if (m.taunt) m.taunt--;
    if (m.encore && --m.encore === 0) m.encoreSlot = -1;
    if (m.disable && --m.disable === 0) m.disableSlot = -1;
    if (m.healblock) m.healblock--;
    if (m.embargo) m.embargo--;
    if (m.float) m.float--;
    if (m.slow) m.slow--;
    if (m.dynamax && --m.dynamax === 0) shrink(m);
    if (m.ability === 'speedboost' && !m.came) raise(F, m, SPE1, null);
    else if (m.ability === 'moody') { raise(F, m, single(Math.floor(random() * 5), 2), null); raise(F, m, single(Math.floor(random() * 5), -1), null); }
    if (!m.came) m.turns++;                       /* (the turn it came in does not count: Fake Out works in the next) */
  }

  /* ---- the end ---- */

  function winner(F) {
    const stands = S => S.mons.some(m => m.hp > 0) || S.unknown > 0;
    const x = stands(F.sides[0]), y = stands(F.sides[1]);
    return x ? (y ? -1 : 0) : y ? 1 : 2;
  }

  const api = { copy, touch, at, choices, trapped, turn, settle, winner, raise, afflict, enter, withdraw, arrive, setWeather, setTerrain, NOTHING };
  if (node) module.exports = api; else root.OrreAIBattle = api;
})(typeof globalThis === 'object' ? globalThis : this);
