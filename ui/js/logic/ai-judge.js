/* What each possible choice is worth right now, as an experienced player would put it.
 *
 * The unit is one Pokemon at full HP: a hit that takes half of its target's HP is worth 0.5, a knockout more. What the other side
 * can do in return counts too: who moves first, who is about to be knocked out. There is no looking ahead in here;
 * ai-search.js does that, guided by these values.
 *
 * A choice is an object { slot, mv, aim, mega, z, max, to }: `mv` the move, `aim` 0 or 1 for a foe's place, 2 for the
 * partner, -1 for none; `z` and `max` the power as a Z-Move or Max Move (1: a status move used so), 0 otherwise; or `to`, the
 * member to change to (-1 for a move). */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const R = node ? require('./ai-rules.js') : root.OrreAIRules;

  const NEVER = -9;
  const KNOCKOUT = 0.6;              /* what a knockout is worth beyond the HP it takes: that Pokemon does nothing any more */
  const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

  /* ---- one attack ---- */

  const ONCE = [[1, 1]], TWO_TO_FIVE = [[2, 0.35], [3, 0.35], [4, 0.15], [5, 0.15]];
  function hitsOf(a, mv) {
    const [low, high] = mv.hits;
    if (a.ability === 'skilllink') return [[high, 1]];
    if (high === 10) return a.item === 'loadeddice' ? [[7, 1]] : [[3, 0.3], [6, 0.35], [10, 0.35]];
    if (low === high) return [[high, 1]];
    return a.item === 'loadeddice' ? [[4, 0.5], [5, 0.5]] : TWO_TO_FIVE;
  }
  /* the chance that a damage between 85 % and 100 % of `top` is enough */
  const enough = (top, hp, fixed) => (fixed ? (top >= hp ? 1 : 0) : hp <= top * 0.85 ? 1 : hp > top ? 0 : (top - hp + top * 0.01) / (top * 0.16));

  /* What an attack does to a target: `part` of the target's full HP it takes on average if it hits (not more than there is),
   * `mean` the same in HP without that limit, `ko` the chance that this ends it, `acc` the chance to hit. */
  function strike(F, a, d, mv, use) {
    const single = !!(use.z || use.max);
    const crit = R.critChance(F, a, d, mv, single);
    const top = R.damage(F, a, d, mv, { roll: 100, crit: crit >= 1, spread: R.spreads(F, a, mv, single), z: use.z || 0, max: use.max || 0, late: !!use.late, hit: 2 });
    const s = { part: 0, ko: 0, acc: 0, mean: 0, e: R.last.e };
    if (!top) return s;
    s.acc = R.accuracy(F, a, d, mv, single);
    const fixed = !single && !!(mv.fx.fixed || mv.fx.ohko);
    let counts = mv.hits && !single ? hitsOf(a, mv) : ONCE, ko = 0, mean = 0;
    if (a.ability === 'parentalbond' && counts === ONCE && !single && !R.spreads(F, a, mv, single)) counts = [[1.25, 1]];
    const full = d.hp === d.maxhp && (R.facing(a, d, mv) === 'sturdy' || R.hold(d) === 'focussash');
    for (const [n, chance] of counts) {
      mean += chance * top * n * (fixed ? 1 : 0.925);
      if (full && n < 2) continue;
      let k = enough(top * n, d.hp, fixed);
      if (crit > 0 && crit < 1 && !fixed) k = k * (1 - crit) + crit * enough(top * n * 1.5, d.hp, false);
      ko += chance * k;
    }
    if (crit > 0 && crit < 1 && !fixed) mean *= 1 + crit / 2;
    s.mean = mean;
    s.ko = ko;
    s.part = Math.min(mean, full && counts === ONCE ? d.hp - 1 : d.hp) / d.maxhp;
    if (mv.fx.spare) { s.ko = 0; s.part = Math.min(mean, d.hp - 1) / d.maxhp; }
    if (d.sub && !mv.sound && a.ability !== 'infiltrator') { s.ko = 0; s.part = 0.5 * Math.min(mean, d.sub) / d.maxhp; s.doll = true; }
    else if (d.disguise && !R.breaks(a, mv) && (d.ability === 'disguise' || mv.kind === 1)) { s.ko = 0; s.part = counts === ONCE ? 0.12 : s.part * 0.5; }
    return s;
  }

  /* ---- what the other side threatens ---- */

  const NO_THREAT = { part: 0, ko: 0, mv: null, q: 0 };
  /* the worst that `d` can do to `a` in one turn: `part` of a's full HP, `ko` the chance that it is the end, `q` its priority */
  function danger(F, d, a) {
    let best = NO_THREAT, most = 0, share = 1;
    if (d.resting) return NO_THREAT;
    if (d.status === R.ST.sleep) share = d.count > 1 ? 0.1 : 0.5; else if (d.status === R.ST.freeze) share = 0.2; else if (d.status === R.ST.paralysis) share = 0.75;
    for (let k = 0; k < 4; k++) {
      const mv = d.fix.moves[k];
      if (!mv || !mv.kind || !R.usable(F, d, k)) continue;
      const fx = mv.fx;
      if (fx.first && d.turns > 0 || fx.fixed === 'counter' || fx.fixed === 'mirrorcoat' || fx.fixed === 'metalburst' || fx.fixed === 'bide') continue;
      const max = d.dynamax ? R.maxPower(mv, R.typeUsed(F, d, mv)) : 0;
      const q = R.priority(F, d, mv, max);
      if (R.reaches(F, d, a, mv, q, max) !== 1) continue;
      const s = strike(F, d, a, mv, { max });
      if (!s.acc) continue;
      let now = s.acc * share;
      if (!max && (fx.charge && d.charging !== k || fx.focus || fx.onsleep && a.status !== R.ST.sleep)) now *= 0.3;
      const t = { part: now * Math.min(1.5 * a.hp, s.mean) / a.maxhp, ko: now * s.ko, mv, q };
      const worth = t.part + t.ko;
      if (worth > most) { most = worth; best = t; }
    }
    return best;
  }

  /* the chance that `a` acts before `d` (`p`, `q`: the priorities of their moves). A foe's Speed is only an estimate. */
  function first(F, a, d, p, q) {
    if (p !== q) return p > q ? 1 : 0;
    let x = R.speed(F, a), y = R.speed(F, d);
    if (F.room > 0) [x, y] = [y, x];
    if (a.fix.known && d.fix.known) return x > y ? 1 : x < y ? 0 : 0.5;
    return clamp((x / Math.max(1, y) - 0.9) / 0.2, 0, 1);
  }

  /* ---- one side's view of the field ---- */

  /* `quick`: the quick answers of ai-worth.js, to be used for those on the bench instead of working everything out (when looking ahead) */
  function view(F, side, quick) {
    const S = F.sides[side], E = F.sides[1 - side];
    const V = { F, side, S, E, me: [null, null], foes: [null, null], danger: [[NO_THREAT, NO_THREAT], [NO_THREAT, NO_THREAT]], lose: [0, 0], die: [0, 0],
      out: [0, 0], hit: [[null, null], [null, null]], quick: quick || null };
    for (let k = 0; k < 2; k++) {
      const m = S.active[k] >= 0 ? S.mons[S.active[k]] : null, e = E.active[k] >= 0 ? E.mons[E.active[k]] : null;
      V.me[k] = m && m.hp > 0 ? m : null;
      V.foes[k] = e && e.hp > 0 ? e : null;
    }
    const focus = F.doubles && V.me[0] && V.me[1] ? 0.6 : 0.95;
    V.focus = focus;
    for (let k = 0; k < 2; k++) if (V.me[k]) {
      let live = 1;
      for (let j = 0; j < 2; j++) if (V.foes[j]) {
        const t = V.danger[k][j] = danger(F, V.foes[j], V.me[k]);
        V.lose[k] += focus * t.part;
        live *= 1 - focus * t.ko;
      }
      V.die[k] = 1 - live;
      const have = V.me[k].hp / V.me[k].maxhp;
      V.lose[k] = Math.min(V.lose[k], have);
      V.out[k] = clamp(V.lose[k] > 0.02 ? have / V.lose[k] : 5, 0.5, 5);     /* (the turns it will still be there) */
    }
    V.foesLeft = E.mons.filter(m => m.hp > 0).length + (E.unknown || 0);
    V.left = S.mons.filter(m => m.hp > 0).length;
    V.bench = S.mons.filter(m => m.hp > 0 && !V.me.includes(m));
    return V;
  }

  /* the best that `a` can do to a foe now: { part (as if the foe had full HP to give), ko, physical } */
  function bestHit(F, a, d) {
    let best = { part: 0, ko: 0, physical: 0, special: 0 };
    let physical = 0, special = 0, most = 0;
    for (let k = 0; k < 4; k++) {
      const mv = a.fix.moves[k];
      if (!mv || !mv.kind || !R.usable(F, a, k) || (mv.fx.first && a.turns > 0) || (mv.fx.fixed && typeof mv.fx.fixed === 'string' && mv.fx.fixed !== 'level' && mv.fx.fixed !== 'half')) continue;
      const max = a.dynamax ? R.maxPower(mv, R.typeUsed(F, a, mv)) : 0;
      if (R.reaches(F, a, d, mv, R.priority(F, a, mv, max), max) !== 1) continue;
      const s = strike(F, a, d, mv, { max });
      let part = s.acc * s.mean / d.maxhp;
      if (mv.fx.charge && !max || mv.fx.focus) part *= 0.4;
      if (mv.kind === 1) physical = Math.max(physical, part); else special = Math.max(special, part);
      if (part > most) { most = part; best = { part, ko: s.acc * s.ko, physical: 0, special: 0 }; }
    }
    best.physical = physical; best.special = special;
    return best;
  }
  const hit = (V, k, j) => V.hit[k][j] || (V.hit[k][j] = V.me[k] && V.foes[j] ? bestHit(V.F, V.me[k], V.foes[j]) : { part: 0, ko: 0, physical: 0, special: 0 });

  /* ---- conditions and stat changes ---- */

  /* a condition for the foe in place j, given by the Pokemon in place k */
  function conditionValue(V, k, j, what, quick) {
    const { F } = V, d = V.foes[j], t = V.danger[k][j];
    const left = 0.35 + 0.65 * d.hp / d.maxhp, long = V.foesLeft > 1 || d.hp > d.maxhp / 3 ? 1 : 0.5;
    const physical = t.mv ? (t.mv.kind === 1 ? 1 : 0.2) : d.atk > d.spa ? 0.8 : 0.3;
    const guarded = d.ability === 'magicguard';
    let v = 0;
    switch (what) {
    case 'brn': v = d.ability === 'guts' || d.ability === 'flareboost' ? -0.3 : (guarded ? 0 : 0.14) + 0.38 * physical; break;
    case 'psn': v = d.ability === 'poisonheal' || d.ability === 'toxicboost' || d.ability === 'guts' ? -0.3 : guarded ? 0 : 0.22; break;
    case 'tox': v = d.ability === 'poisonheal' || d.ability === 'toxicboost' || d.ability === 'guts' ? -0.3 : guarded ? 0 : 0.42; break;
    case 'par': v = (d.ability === 'guts' || d.ability === 'quickfeet' ? -0.2 : 0.22) + (F.room > 0 ? 0 : 0.26 * (1 - first(F, V.me[k], d, 0, 0))); break;
    case 'slp': v = d.ability === 'earlybird' ? 0.45 : 0.75; break;
    case 'frz': v = 0.8; break;
    case 'conf': v = 0.2; break;
    case 'tri': case 'dire': v = 0.35; break;
    case 'flinch': return quick * Math.min(1, t.part) * 0.8;
    default:
    }
    if (d.ability === 'naturalcure' || d.ability === 'shedskin' || d.item === 'lumberry') v *= 0.5;
    return v * left * long;
  }

  const STAGE_LEFT = b => (b >= 6 ? 0 : b >= 4 ? 0.25 : b >= 2 ? 0.55 : b >= 1 ? 0.8 : 1);
  /* stat changes of the Pokemon in place k itself */
  function ownBoosts(V, k, a, boosts) {
    const { F } = V, sign = a.ability === 'contrary' ? -1 : 1, twice = a.ability === 'simple' ? 2 : 1;
    const h = [hit(V, k, 0), hit(V, k, 1)], stay = clamp(V.out[k] - 1, 0, 3) * (1 - V.die[k]);
    const physical = Math.max(h[0].physical, h[1].physical), special = Math.max(h[0].special, h[1].special), all = physical + special || 1;
    let v = 0;
    for (let s = 0; s < 7; s++) {
      let n = boosts[s] * sign * twice;
      if (!n) continue;
      n = clamp(a.boosts[s] + n, -6, 6) - a.boosts[s];
      const less = n > 0 ? STAGE_LEFT(a.boosts[s]) : 1, more = V.foesLeft > 1 ? 1 : 0.6;
      if (s === 0 || s === 2) {
        const share = (s === 0 ? physical : special) / all;
        v += n > 0 ? 0.19 * Math.min(n, 3) * share * less * Math.min(1.6, stay) * more : 0.1 * n * share;
      } else if (s === 1 || s === 3) {
        const kind = s === 1 ? 1 : 2, ts = V.danger[k].filter(t => t.mv && t.mv.kind === kind);
        const share = ts.length ? Math.min(1, ts.reduce((x, t) => x + t.part, 0) + 0.3) : 0.12;
        v += n > 0 ? 0.13 * n * share * less * Math.min(1.5, stay) : 0.09 * n * share * Math.min(1, V.left);
      } else if (s === 4) {
        if (F.room > 0) { v -= 0.05 * n; continue; }
        let gain = 0;
        for (const d of V.foes) if (d) {
          const now = first(F, a, d, 0, 0), then = first(F, Object.assign(a.copy(), { boosts: raised(a.boosts, s, n) }), d, 0, 0);
          gain += (then - now) * (F.doubles ? 0.25 : 0.38);
        }
        v += n > 0 ? (gain + 0.05) * Math.min(1, stay) * less : gain - 0.03;
      } else if (s === 5) v += 0.04 * n * less * Math.min(1, stay);
      else v += 0.13 * n * less * Math.min(1.3, stay);
    }
    return v;
  }
  const raised = (boosts, s, n) => { const out = boosts.slice(); out[s] = clamp(out[s] + n, -6, 6); return out; };

  const STEADY = { clearbody: 1, whitesmoke: 1, fullmetalbody: 1, mirrorarmor: 1 };
  /* stat changes that the Pokemon in place k gives the foe in place j */
  function foeBoosts(V, k, j, boosts) {
    const { F } = V, d = V.foes[j], a = V.me[k], ab = R.facing(a, d, null), t = V.danger[k][j];
    const lowers = boosts.some(b => b < 0);
    if (lowers && (STEADY[ab] || R.hold(d) === 'clearamulet' || F.sides[1 - V.side].mist)) return 0;
    if (lowers && (ab === 'defiant' || ab === 'competitive')) return -0.5;
    const sign = ab === 'contrary' ? -1 : 1, stay = clamp(V.out[k] - 1, 0.3, 2);
    const h = hit(V, k, j);
    let v = 0;
    for (let s = 0; s < 7; s++) {
      let n = boosts[s] * sign;
      if (!n) continue;
      n = clamp(d.boosts[s] + n, -6, 6) - d.boosts[s];
      if (n < 0 && ((s === 0 && ab === 'hypercutter') || (s === 1 && ab === 'bigpecks') || (s === 5 && (ab === 'keeneye' || ab === 'illuminate' || ab === 'mindseye')))) continue;
      if (s === 0) v -= 0.14 * n * (t.mv && t.mv.kind === 1 ? Math.min(1, t.part + 0.2) : 0.1) * stay;
      else if (s === 2) v -= 0.14 * n * (t.mv && t.mv.kind === 2 ? Math.min(1, t.part + 0.2) : 0.1) * stay;
      else if (s === 1) v -= 0.16 * n * Math.min(1, h.physical) * stay;
      else if (s === 3) v -= 0.16 * n * Math.min(1, h.special) * stay;
      else if (s === 4) {
        const now = first(F, a, d, 0, 0), then = first(F, a, Object.assign(d.copy(), { boosts: raised(d.boosts, s, n) }), 0, 0);
        v += (then - now) * (F.doubles ? 0.3 : 0.35) - 0.02 * n;
      } else v -= 0.07 * n * stay;
    }
    return v;
  }

  /* ---- attacks ---- */

  const places = V => (V.foes[0] ? (V.foes[1] ? [0, 1] : [0]) : V.foes[1] ? [1] : []);

  function attack(V, k, act, a) {
    const { F } = V, mv = act.mv, fx = mv.fx, single = !!(act.z || act.max);
    const p = R.priority(F, a, mv, act.max), reach = R.covers(F, a, mv, single);
    if (!single && fx.first && a.turns > 0) return NEVER;
    if (!single && (fx.onsleep || fx.needsitem || fx.needsterrain || fx.whileasleep || fx.lastresort || fx.belch || fx.synchro) && !can(V, a, act)) return NEVER;
    let targets = reach === 'foes' || reach === 'all' ? places(V) : reach === 'random' ? places(V) : act.aim === 1 && V.foes[1] ? [1] : act.aim === 0 && V.foes[0] ? [0] : act.aim === 2 ? [] : places(V).slice(0, 1);
    const share = reach === 'random' ? 1 / Math.max(1, targets.length) : 1;
    const part = !single && slow(F, a, mv) ? 0.5 : 1;           /* (two turns for one hit) */
    let sum = 0, dealt = 0, reached = false, hits = 0;
    act.ko = [0, 0];
    for (const j of targets) {
      const d = V.foes[j], t = V.danger[k][j];
      if (R.reaches(F, a, d, mv, p, single) !== 1) continue;
      const quick = first(F, a, d, p, t.q), s = strike(F, a, d, mv, { z: act.z, max: act.max, late: quick < 0.5 });
      if (!s.acc || !(s.part > 0)) continue;
      reached = true;
      const gone = V.focus * 0.85 * (1 - quick) * t.ko;        /* (knocked out before its turn comes) */
      let v = s.part + s.ko * (KNOCKOUT + quick * 0.5 * Math.min(t.part, a.hp / a.maxhp));
      if (fx.ambush) v *= t.mv ? 0.75 : 0.3;
      if (fx.upperhand) v *= t.q > 0 ? 0.6 : 0.1;
      if (fx.focus) v *= 0.35;
      if (!s.doll && s.ko < 0.95 && !single) v += (1 - s.ko) * added(V, k, j, a, mv, quick);
      if (act.max) v += maxEffect(V, k, j, a, mv, s);
      if (d.protects === 0 && fx.pierce) v += 0.02;
      v *= s.acc * (1 - gone) * share;
      act.ko[j] = part < 1 ? 0 : s.acc * s.ko * (1 - gone) * share;
      sum += part * v;
      dealt += s.acc * Math.min(s.mean, d.hp) * share;
      hits++;
    }
    if (reach === 'all' && V.me[1 - k]) {                       /* its own partner stands in the way */
      const ally = V.me[1 - k];
      if (R.reaches(F, a, ally, mv, 0, single) === 1) {
        const s = strike(F, a, ally, mv, {});
        act.ally = s.acc * (s.part + s.ko * (KNOCKOUT + 0.2));
        if (ally.ability === 'telepathy') act.ally = 0;
      }
    } else if (act.aim === 2) {
      const ally = V.me[1 - k];
      if (!ally || single) return NEVER;
      if (fx.mendally) return ally.hp < ally.maxhp * 0.7 ? 0.8 * Math.min(0.5, 1 - ally.hp / ally.maxhp) : NEVER;
      const s = strike(F, a, ally, mv, {});
      return -0.5 - s.acc * (s.part + s.ko);
    }
    if (!reached) return NEVER / 2 - (act.ally || 0);
    if (single) return sum - (act.ally || 0);
    return sum - (act.ally || 0) + aftermath(V, k, act, a, mv, dealt, hits);
  }

  /* the added effects of an attack that hits: conditions, stat changes */
  function added(V, k, j, a, mv, quick) {
    if (a.ability === 'sheerforce') return 0;
    const { F } = V, d = V.foes[j], lucky = a.ability === 'serenegrace' ? 2 : 1;
    let v = 0;
    for (const x of mv.added) {
      const chance = Math.min(1, x.chance * lucky);
      if (x.condition) { if (R.takes(F, a, d, x.condition, mv)) v += chance * conditionValue(V, k, j, x.condition, quick); }
      else if (x.who === 'me') v += chance * ownBoosts(V, k, a, x.boosts);
      else if (R.facing(a, d, mv) !== 'shielddust') v += chance * foeBoosts(V, k, j, x.boosts);
    }
    const fx = mv.fx;
    if (fx.condition && R.takes(F, a, d, fx.condition, mv)) v += conditionValue(V, k, j, fx.condition, quick);
    if (fx.bind && !d.bind && !d.has(R.typeOf('ghost'))) v += 0.12;
    if (fx.hold && V.foesLeft > 1) v += 0.06;
    if (fx.take && d.item) v += 0.12;
    if (fx.seed && !d.seeded && !d.has(R.typeOf('grass'))) v += 0.3;
    if (fx.salt && !d.salt) v += 0.15;
    if (fx.drag && V.foesLeft > 1) v += 0.05 * d.boosts.reduce((n, b) => n + Math.max(0, b), 0);
    if (fx.wipe) v += 0.12 * d.boosts.reduce((n, b) => n + b, 0);
    return v;
  }

  /* whether it only begins with this attack now and hits in the next turn */
  const slow = (F, a, mv) => !!mv.fx.charge && a.charging < 0 && !sunny(F, a, mv.fx.charge) && a.item !== 'powerherb';

  /* what an attack costs or brings its user */
  function aftermath(V, k, act, a, mv, dealt, hits) {
    const { F, S } = V, fx = mv.fx, tough = a.ability === 'magicguard';
    let v = 0;
    if (fx.recoil && a.ability !== 'rockhead' && !tough) v -= 0.8 * Math.min(a.hp, dealt * fx.recoil / 100) / a.maxhp + (dealt * fx.recoil / 100 >= a.hp ? 0.35 : 0);
    if (fx.drain && !a.healblock) v += 0.8 * Math.min(a.maxhp - a.hp, dealt * fx.drain / 100) / a.maxhp;
    if (fx.cost && !tough) v -= a.hp * 2 <= a.maxhp ? a.hp / a.maxhp + KNOCKOUT * 0.7 : 0.4;
    if (fx.crash && mv.accuracy) v -= (1 - mv.accuracy / 100) * 0.4;
    if (fx.faint) v -= a.hp / a.maxhp + KNOCKOUT * (V.left > 1 ? 0.75 : 3);
    if (fx.self) v += ownBoosts(V, k, a, fx.self) * (fx.leave ? 0.5 : 1) - (V.foesLeft > 1 ? 0.03 : 0);
    if (slow(F, a, mv)) v -= 0.35 * Math.min(1, V.lose[k] + 0.4);
    if (fx.rest) v -= 0.25 + 0.3 * Math.min(1, V.lose[k]) * (V.foesLeft > 1 || hits === 0 ? 1 : 0.3);
    if (fx.rage) v -= 0.07;
    if (fx.exposed) v -= 0.15;
    if (fx.later) v -= 0.15;
    if (fx.leave && V.bench.length) v += 0.08 + 0.35 * Math.max(0, bestSwitch(V, k));
    if (fx.spin) v += hazards(S) * 0.12 * V.bench.length;
    if (fx.foeside) v += layer(V, fx.foeside) * 0.6;
    if (fx.side) v += screen(V, k, fx.side) * 0.7;
    if (fx.shatter) v += (V.E.reflect || V.E.lightscreen || V.E.auroraveil ? 0.2 : 0);
    if (fx.cureteam) v += 0.15 * V.S.mons.filter(m => m.hp > 0 && m.status).length;
    if (mv.contact && a.ability !== 'longreach' && hits) {
      const d = V.foes[act.aim === 1 ? 1 : 0];
      if (d && (d.item === 'rockyhelmet' || d.ability === 'roughskin' || d.ability === 'ironbarbs') && !tough) v -= 0.12;
    }
    if (a.item === 'lifeorb' && !tough && !(a.ability === 'sheerforce' && mv.forced)) v -= 0.05;
    if (a.last >= 0 && mv.fx.notwice && a.fix.moves[a.last] === mv) return NEVER;
    /* a Choice item holds it to this move */
    if (/^choice/.test(R.hold(a)) && !a.dynamax && V.foesLeft > 1) v -= mv.fx.first ? 0.3 : 0.03;
    return v;
  }
  const sunny = (F, a, when) => (when === 'sun' && (R.weatherFor(F, a) === 1 || a.ability === 'megasol')) || (when === 'rain' && R.weatherFor(F, a) === 2);

  /* what a Max Move leaves behind */
  const MAX_WEATHER = { fire: 1, water: 2, rock: 3, ice: 4 }, MAX_TERRAIN = { electric: 1, grass: 2, fairy: 3, psychic: 4 };
  function maxEffect(V, k, j, a, mv, s) {
    const { F } = V, type = R.TYPES[R.typeUsed(F, a, mv)];
    if (!type) return 0;
    const own = { fighting: 0, ground: 3, steel: 1, flying: 4, poison: 2 }[type], low = { bug: 2, ghost: 1, dragon: 0, dark: 3, normal: 4 }[type];
    if (own !== undefined) { const b = [0, 0, 0, 0, 0, 0, 0]; b[own] = 1; return ownBoosts(V, k, a, b) + (F.doubles ? 0.05 : 0); }
    if (low !== undefined) { const b = [0, 0, 0, 0, 0, 0, 0]; b[low] = -1; return (1 - s.ko) * foeBoosts(V, k, j, b); }
    if (MAX_WEATHER[type]) return F.weather === MAX_WEATHER[type] ? 0 : 0.6 * weatherValue(V, k, a, MAX_WEATHER[type]);
    if (MAX_TERRAIN[type]) return F.terrain === MAX_TERRAIN[type] ? 0 : 0.6 * terrainValue(V, k, a, MAX_TERRAIN[type]);
    return 0;
  }

  /* moves that only work under a condition */
  function can(V, a, act) {
    const fx = act.mv.fx, d = V.foes[act.aim === 1 ? 1 : 0] || V.foes[0] || V.foes[1];
    if (fx.whileasleep) return a.status === R.ST.sleep && a.count > 0;
    if (fx.onsleep) return !!d && d.status === R.ST.sleep;
    if (fx.needsitem) return !!d && !!d.item;
    if (fx.needsterrain) return V.F.terrain > 0;
    if (fx.belch) return !!a.lostItem;
    if (fx.synchro) return !!d && (d.has(a.t0) || (a.t1 >= 0 && d.has(a.t1)));
    return !fx.lastresort || a.fix.moves.every((mv, k) => !mv || mv === act.mv || R.left(a, k) < mv.pp);
  }

  /* ---- the field: screens, hazards, weather, terrain ---- */

  const hazards = S => S.spikes + S.toxicspikes + S.stealthrock * 1.5 + S.stickyweb + S.steelsurge * 1.5;
  function layer(V, what) {
    const E = V.E, rest = Math.max(0, V.foesLeft - places(V).length);
    if (!rest || (E[what] >= (what === 'spikes' ? 3 : what === 'toxicspikes' ? 2 : 1))) return 0;
    const early = V.F.turn < 4 ? 1.2 : 1;
    return early * rest * { stealthrock: 0.13, spikes: 0.09, toxicspikes: 0.08, stickyweb: 0.1 }[what];
  }
  function screen(V, k, what) {
    const { S, F } = V;
    if (S[what]) return 0;
    const share = kind => { let n = 0, all = 0.001; for (const t of V.danger[k].concat(V.danger[1 - k])) if (t.mv) { all += t.part; if (t.mv.kind === kind) n += t.part; } return n / all; };
    const long = Math.min(1, 0.4 + 0.2 * V.left);
    switch (what) {
    case 'reflect': return 0.4 * share(1) * long;
    case 'lightscreen': return 0.4 * share(2) * long;
    case 'auroraveil': return R.weatherOf(F) === 4 && !(S.reflect && S.lightscreen) ? 0.55 * long : NEVER;
    case 'tailwind': {
      let slower = 0, n = 0;
      for (const a of V.me) for (const d of V.foes) if (a && d) { n++; slower += 1 - first(F, a, d, 0, 0); }
      return F.room > 0 ? -0.2 : (F.doubles ? 0.62 : 0.2) * (n ? slower / n : 0) + (F.doubles ? 0.08 : 0);
    }
    case 'safeguard': return 0.06;
    default: return 0.03;
    }
  }
  const WEATHER_FRIENDS = [null,
    { chlorophyll: 1, solarpower: 1, flowergift: 1, leafguard: 0.3, orichalcumpulse: 1, protosynthesis: 1, harvest: 0.5 },
    { swiftswim: 1, raindish: 0.5, hydration: 0.4, dryskin: 0.4 },
    { sandrush: 1, sandforce: 1, sandveil: 0.5 },
    { slushrush: 1, snowcloak: 0.5, icebody: 0.4, iceface: 0.4 }];
  /* what a weather would do for the Pokemon in place k and its team */
  function weatherValue(V, k, a, w) {
    const { F } = V;
    if (F.weather === w) return NEVER;
    if (F.weather >= 6) return NEVER;
    const good = m => {
      if (!m) return 0;
      let v = (WEATHER_FRIENDS[w] || {})[m.ability] || 0;
      for (const mv of m.fix.moves) if (mv) {
        if (w === 1) v += mv.kind && mv.type === 1 ? 0.5 : mv.kind && mv.type === 2 ? -0.4 : mv.fx.charge === 'sun' ? 0.5 : mv.fx.heal === 'weather' ? 0.2 : 0;
        else if (w === 2) v += mv.kind && mv.type === 2 ? 0.5 : mv.kind && mv.type === 1 ? -0.4 : mv.id === 'thunder' || mv.id === 'hurricane' ? 0.4 : mv.fx.heal === 'weather' ? -0.2 : 0;
        else if (w === 4) v += mv.id === 'blizzard' ? 0.5 : mv.fx.side === 'auroraveil' ? 0.6 : 0;
      }
      if (w === 3) v += m.has(12) || m.has(8) || m.has(16) ? 0.25 : -0.15;
      if (w === 4) v += m.has(5) ? 0.2 : -0.1;
      return clamp(v, -0.6, 1.2);
    };
    let v = 0.16 * good(a) * Math.min(1.5, V.out[k]) + (V.me[1 - k] ? 0.16 * good(V.me[1 - k]) : 0) + 0.05 * V.bench.reduce((n, m) => n + Math.max(0, good(m)), 0);
    for (const d of V.foes) if (d) v -= 0.12 * good(d);
    if (F.weather) for (const d of V.foes) if (d) { const w0 = F.weather; if ((WEATHER_FRIENDS[w0] || {})[d.ability]) v += 0.2; }
    return v;
  }
  const TERRAIN_FRIENDS = [null, { surgesurfer: 1, hadronengine: 1, quarkdrive: 1 }, { grasspelt: 0.5 }, {}, {}];
  function terrainValue(V, k, a, t) {
    const { F } = V;
    if (F.terrain === t) return NEVER;
    const type = [0, 3, 4, 17, 10][t];
    const good = m => {
      if (!m) return 0;
      let v = TERRAIN_FRIENDS[t][m.ability] || 0;
      if (t !== 3) for (const mv of m.fix.moves) if (mv && mv.kind && mv.type === type && R.grounded(F, m)) v += 0.5;
      if (t === 2 && R.grounded(F, m)) v += 0.15;
      return Math.min(1.2, v);
    };
    let v = 0.14 * good(a) + (V.me[1 - k] ? 0.12 * good(V.me[1 - k]) : 0) + 0.03 * V.bench.reduce((n, m) => n + good(m), 0);
    for (const d of V.foes) if (d) v -= 0.1 * good(d);
    if (F.terrain) v += 0.05;
    return v;
  }

  /* ---- moves without damage ---- */

  const missing = m => 1 - m.hp / m.maxhp;
  function healing(F, a, how) {
    if (a.healblock) return 0;
    if (typeof how === 'number') return how / 100;
    if (how === 'weather') { const w = R.weatherFor(F, a); return w === 1 ? 2 / 3 : w ? 0.25 : 0.5; }
    if (how === 'sand') return R.weatherOf(F) === 3 ? 2 / 3 : 0.5;
    if (how === 'stock') return [0, 0.25, 0.5, 1][Math.min(3, a.stock)];
    return 0.5;
  }
  /* what getting back a part of its HP is worth to the Pokemon in place k */
  function healValue(V, k, a, part) {
    const room = missing(a), gain = Math.min(part, room);
    if (room < 0.12) return NEVER;
    const lose = V.lose[k] || 0, order = V.foes.reduce((x, d, j) => (d ? x * first(V.F, a, d, 0, V.danger[k][j].q) : x), 1);
    if (V.die[k] > 0.6 && order < 0.5) return -0.2;                       /* it does not live to see it */
    const lasting = gain > lose ? 1 : 0.45;
    return gain * lasting * (room > 0.3 ? 1 : 0.55);
  }

  function chanceAgain(m) { return m.protects > 0 ? Math.pow(1 / 3, m.protects) : 1; }

  /* one entry for each word of ai-moves.js; `x` = { V, k, a, act, fx, j (the foe aimed at), d } */
  const WORTH = {
    condition: x => {
      let v = 0, any = false;
      for (const j of x.targets) {
        const d = x.V.foes[j];
        if (!through(x, d)) continue;
        for (const what of String(x.fx.condition).split(' ')) if (R.takes(x.F, x.a, d, what, x.mv)) {
          any = true;
          const gone = (1 - first(x.F, x.a, d, x.p, x.V.danger[x.k][j].q)) * x.V.danger[x.k][j].ko * x.V.focus;
          v += conditionValue(x.V, x.k, j, what, 0) * R.accuracy(x.F, x.a, d, x.mv, false) * (1 - gone);
        }
      }
      return any ? v : NEVER;
    },
    me: x => {
      const full = x.fx.me.every((n, s) => n <= 0 || x.a.boosts[s] >= 6);
      if (full) return NEVER;
      if (x.fx.pay && x.a.hp * 100 <= x.a.maxhp * (x.fx.pay + 5)) return NEVER;
      const b = x.fx.grow && R.weatherFor(x.F, x.a) === 1 ? x.fx.me.map(n => n * 2) : x.fx.me;
      return ownBoosts(x.V, x.k, x.a, b) * (x.fx.charge ? 0.55 : 1) + (x.fx.allies && x.V.me[1 - x.k] ? ownBoosts(x.V, 1 - x.k, x.V.me[1 - x.k], b) : 0);
    },
    pay: x => -x.fx.pay / 100 * 0.6 - (x.V.lose[x.k] * 100 >= x.a.hp / x.a.maxhp * 100 - x.fx.pay ? 0.6 : 0),
    stay: x => (x.a.held ? NEVER : 0),
    foe: x => {
      let v = 0, any = false;
      for (const j of x.targets) {
        const d = x.V.foes[j];
        if (!through(x, d) || (x.fx.onpoison && d.status !== R.ST.poison && d.status !== R.ST.toxic)) continue;
        if (x.fx.opposite && (x.a.fix.gender === 2 || d.fix.gender === 2 || x.a.fix.gender === d.fix.gender)) continue;
        any = any || x.fx.foe.some((n, s) => n && clamp(d.boosts[s] + n, -6, 6) !== d.boosts[s]);
        v += foeBoosts(x.V, x.k, j, x.fx.foe) * R.accuracy(x.F, x.a, d, x.mv, false);
      }
      return any ? v : x.fx.leave || x.fx.clear || x.fx.sap ? 0 : NEVER;
    },
    sap: x => (x.d ? healValue(x.V, x.k, x.a, x.d.atk / x.a.maxhp) : NEVER),
    heal: x => {
      const own = healValue(x.V, x.k, x.a, healing(x.F, x.a, x.fx.heal));
      const ally = x.fx.allies ? x.V.me[1 - x.k] : null;
      return ally ? Math.max(own, 0) + Math.max(0, healValue(x.V, 1 - x.k, ally, healing(x.F, ally, x.fx.heal))) || NEVER : own;
    },
    mend: x => {
      const ally = x.V.me[1 - x.k];
      return x.act.aim === 2 && ally ? healValue(x.V, 1 - x.k, ally, x.fx.mend / 100) : NEVER;
    },
    mendboost: x => (x.act.aim === 2 && x.V.me[1 - x.k] ? 1.1 * ownBoosts(x.V, 1 - x.k, x.V.me[1 - x.k], x.fx.mendboost) : NEVER),
    allyboost: x => (x.V.me[1 - x.k] ? ownBoosts(x.V, 1 - x.k, x.V.me[1 - x.k], x.fx.allyboost) : NEVER),
    rest: x => {
      if (missing(x.a) < 0.2 && !x.a.status) return NEVER;
      if (x.a.ability === 'insomnia' || x.a.ability === 'vitalspirit' || (x.F.terrain === 1 && R.grounded(x.F, x.a))) return NEVER;
      const talks = x.a.fix.moves.some(m => m && m.fx.whileasleep) || x.a.item === 'lumberry' || x.a.item === 'chestoberry' || x.a.ability === 'shedskin';
      return healValue(x.V, x.k, x.a, 1) * (talks ? 1 : 0.6) - (talks ? 0 : 0.8 * Math.min(0.7, x.V.lose[x.k]));
    },
    wish: x => (x.V.S['wish' + x.k] ? NEVER : 0.06 + 0.5 * missing(x.a) + 0.05 * x.V.bench.filter(m => missing(m) > 0.4).length),
    ring: x => (x.a.ring ? NEVER : 0.18 * Math.min(1, x.V.out[x.k] - 1)),
    split: x => (x.d && through(x, x.d) ? 0.8 * (((x.a.hp + x.d.hp) / 2 - x.a.hp) / x.a.maxhp + (x.d.hp - (x.a.hp + x.d.hp) / 2) / x.d.maxhp) : NEVER),
    cureteam: x => { const n = x.V.S.mons.filter(m => m.hp > 0 && m.status).length; return n ? 0.22 * n : NEVER; },
    cureself: x => (x.a.status ? 0.2 : x.fx.me || x.fx.heal ? 0 : NEVER),
    protect: x => shield(x),
    endure: x => shield(x) * 0.3 - 0.05,
    guard: x => {
      const kind = x.fx.guard;
      if (!x.F.doubles || (x.fx.first && x.a.turns > 0)) return NEVER;
      const ts = [].concat(x.V.danger[0], x.V.danger[1]).filter(t => t.mv);
      const near = ts.filter(t => (kind === 'wide' ? t.mv.reach === 'foes' || t.mv.reach === 'all' : kind === 'quick' ? t.q > 0 : kind === 'mat'));
      return near.length ? 0.35 * near.reduce((n, t) => n + Math.min(1, t.part), 0) : -0.1;
    },
    substitute: x => {
      const { a, V, k } = x;
      if (a.sub || a.hp * 4 <= a.maxhp) return NEVER;
      const holds = V.lose[k] < 0.25, idle = V.foes.some(d => d && (d.status === R.ST.sleep || d.status === R.ST.freeze || d.resting));
      return (idle ? 0.35 : holds ? 0.3 : -0.1) - (a.hp * 2 < a.maxhp ? 0.1 : 0);
    },
    side: x => screen(x.V, x.k, x.fx.side) || NEVER,
    foeside: x => { if (x.V.foes.some(d => d && d.ability === 'magicbounce')) return NEVER; return layer(x.V, x.fx.foeside) || NEVER; },
    clear: x => {
      const own = hazards(x.V.S) * 0.12 * (x.V.bench.length + 0.2), theirs = hazards(x.V.E) * 0.09 * Math.max(0, x.V.foesLeft - 1);
      const walls = x.V.E.reflect || x.V.E.lightscreen || x.V.E.auroraveil ? 0.25 : 0;
      return own - theirs + walls || (x.fx.me ? 0 : NEVER);
    },
    weather: x => weatherValue(x.V, x.k, x.a, { sun: 1, rain: 2, sandstorm: 3, hail: 4, snow: 4, shadow_sky: 5 }[x.fx.weather]) + (x.fx.leave ? 0.1 : 0),
    terrain: x => terrainValue(x.V, x.k, x.a, { electric: 1, grassy: 2, misty: 3, psychic: 4 }[x.fx.terrain]),
    trickroom: x => {
      let slower = 0, n = 0;
      const { F, V } = x;
      for (const a of V.me.concat(V.bench)) for (const d of V.foes) if (a && d) { n++; slower += R.speed(F, a) < R.speed(F, d) ? 1 : -1; }
      const v = n ? slower / n : 0;
      return F.room > 0 ? -0.7 * v : 0.7 * v - 0.05;
    },
    gravity: x => (x.F.gravity ? NEVER : 0.05),
    haze: x => {
      const sum = m => (m ? m.boosts.reduce((n, b) => n + b, 0) : 0);
      const v = 0.14 * (sum(x.V.foes[0]) + sum(x.V.foes[1]) - sum(x.V.me[0]) - sum(x.V.me[1]));
      return v > 0 ? v : NEVER;
    },
    invert: x => (x.d ? 0.2 * x.d.boosts.reduce((n, b) => n + b, 0) || NEVER : NEVER),
    swapstats: x => (x.d ? 0.1 * (x.d.boosts.reduce((n, b) => n + b, 0) - x.a.boosts.reduce((n, b) => n + b, 0)) - 0.02 : NEVER),
    drag: x => {
      if (!x.d || x.V.foesLeft < 2 || !through(x, x.d) || x.d.dynamax || x.d.ability === 'suctioncups' || x.d.ability === 'guarddog') return NEVER;
      return 0.16 * x.d.boosts.reduce((n, b) => n + Math.max(0, b), 0) + (x.d.sub ? 0.2 : 0) + 0.05 * hazards(x.V.E) * (x.V.foesLeft - 1) - 0.05;
    },
    leave: x => (x.V.bench.length ? 0.04 + 0.8 * bestSwitch(x.V, x.k) : x.fx.foe ? 0 : NEVER),
    seed: x => (x.d && through(x, x.d) && !x.d.seeded && !x.d.has(4) ? 0.36 * Math.min(1.2, x.V.out[x.k] - 0.5) * (0.4 + 0.6 * x.d.hp / x.d.maxhp) * R.accuracy(x.F, x.a, x.d, x.mv, false) : NEVER),
    yawn: x => (x.d && through(x, x.d) && !x.d.yawn && R.takes(x.F, x.a, x.d, 'slp', x.mv) ? 0.4 * Math.min(1, x.V.out[x.k] - 0.5) : NEVER),
    attract: x => (x.d && through(x, x.d) && !x.d.attracted && x.a.fix.gender !== 2 && x.d.fix.gender !== 2 && x.a.fix.gender !== x.d.fix.gender && x.d.ability !== 'oblivious' ? 0.25 : NEVER),
    curse: x => {
      if (x.a.has(13)) return x.d && !x.d.cursed && x.a.hp * 2 > x.a.maxhp ? 0.4 * x.d.hp / x.d.maxhp - 0.35 : NEVER;
      return ownBoosts(x.V, x.k, x.a, [1, 1, 0, 0, -1, 0, 0]);
    },
    nightmare: x => (x.d && x.d.status === R.ST.sleep && !x.d.nightmare ? 0.35 : NEVER),
    perish: x => {
      if (x.V.foes.some(d => d && d.perish) || x.a.perish) return NEVER;
      if (!x.V.bench.length) return x.V.foesLeft <= places(x.V).length && missing(x.a) > 0.6 ? 0.1 : NEVER;
      return x.V.foesLeft <= places(x.V).length ? 0.75 : 0.18;
    },
    bond: x => (x.a.last >= 0 && x.a.fix.moves[x.a.last] === x.mv ? -0.3 : 0.75 * x.V.die[x.k] * order(x) - 0.05),
    grudge: () => -0.1,
    spite: () => 0.02,
    taunt: x => (x.d && through(x, x.d) && !x.d.taunt && x.d.ability !== 'oblivious' && x.d.ability !== 'aromaveil' ? 0.09 * x.d.fix.moves.filter(m => m && !m.kind).length * (x.V.danger[x.k][x.j].part < 0.3 ? 1.6 : 0.7) : NEVER),
    encore: x => {
      const d = x.d, mv = d && d.last >= 0 ? d.fix.moves[d.last] : null;
      if (!mv || !through(x, d) || d.encore || d.dynamax) return NEVER;
      return (mv.kind ? 0.05 : 0.5) * (0.3 + 0.7 * first(x.F, x.a, d, x.p, 0)) + (d.last === undefined ? NEVER : 0);
    },
    disable: x => {
      const d = x.d, mv = d && d.last >= 0 ? d.fix.moves[d.last] : null;
      if (!mv || !through(x, d) || d.disable || d.dynamax) return NEVER;
      return mv === x.V.danger[x.k][x.j].mv ? 0.35 * Math.min(1, x.V.danger[x.k][x.j].part + 0.2) : 0.08;
    },
    torment: x => (x.d && !x.d.torment ? 0.1 : NEVER),
    imprison: x => 0.03 * x.a.fix.moves.filter(m => m && x.d && x.d.fix.moves.includes(m)).length - 0.02,
    healblock: x => (x.d && !x.d.healblock && x.d.fix.moves.some(m => m && (m.fx.heal || m.fx.rest || m.fx.drain)) ? 0.15 : -0.05),
    embargo: () => 0.02,
    gastroacid: x => (x.d && !x.d.noAbility && through(x, x.d) ? 0.12 : NEVER),
    swapability: () => 0.04,
    take: x => (x.d && x.d.item && !x.mv.kind ? 0.1 : NEVER),
    trick: x => {
      const own = R.hold(x.a), d = x.d;
      if (!d || !through(x, d) || R.isFixedItem(x.a.item, x.a.fix.species.base) || R.isFixedItem(d.item, d.fix.species.base) || d.ability === 'stickyhold' || (!x.a.item && !d.item)) return NEVER;
      return /^choice/.test(own) ? 0.35 : own === 'flameorb' || own === 'toxicorb' || own === 'laggingtail' || own === 'ironball' ? 0.4 : x.a.item ? -0.05 : 0.15;
    },
    redirect: x => {
      const ally = V2(x);
      if (!x.F.doubles || !ally) return NEVER;
      return 0.55 * x.V.die[1 - x.k] + 0.3 * x.V.lose[1 - x.k] - 0.35 * x.V.die[x.k];
    },
    help: x => (x.F.doubles && V2(x) ? 0.5 * Math.min(0.8, Math.max(hit(x.V, 1 - x.k, 0).part, hit(x.V, 1 - x.k, 1).part)) : NEVER),
    allyfocus: x => (x.F.doubles && V2(x) ? 0.15 : NEVER),
    order: () => -0.05,
    focus: x => (x.a.focused ? NEVER : 0.16 * Math.min(1.3, x.V.out[x.k] - 1)),
    charged: () => 0.06,
    float: x => (x.a.float || !R.grounded(x.F, x.a) ? NEVER : 0.7 * x.V.danger[x.k].reduce((n, t) => n + (t.mv && t.mv.type === 8 ? Math.min(1, t.part) : 0), 0)),
    transform: () => 0.6,
    call: x => (x.fx.whileasleep ? (x.a.status === R.ST.sleep && x.a.count > 0 ? 0.6 : NEVER) : 0.2),
    revive: x => (x.V.S.mons.some(m => m.hp <= 0) ? 0.85 : NEVER),
    passheal: x => (x.V.bench.some(m => missing(m) > 0.5 || m.status) ? 0.6 - x.a.hp / x.a.maxhp : NEVER),
    passstatus: x => (x.a.status && x.d && !x.d.status ? 0.4 : NEVER),
    shedtail: x => (x.a.hp * 2 > x.a.maxhp ? 0.2 : NEVER),
    courtchange: x => 0.12 * (hazards(x.V.S) - hazards(x.V.E)) - 0.02,
    random: x => 0.15 * Math.min(1.5, x.V.out[x.k] - 1),
    plusminus: () => -0.1,
    purify: x => (x.d && x.d.status ? healValue(x.V, x.k, x.a, 0.5) - 0.2 : NEVER),
    octolock: x => (x.d && !x.d.held ? 0.3 : NEVER),
    halveall: x => 0.4 * (V2(x) ? 0.5 : 1) * V2sum(x),
    retype: () => 0.03,
    tar: () => 0.05,
    needsberry: x => (/berry$/.test(x.a.item) ? 0 : NEVER),
    odd: () => -0.05,
    nothing: () => NEVER
  };
  const V2 = x => x.V.me[1 - x.k];
  const V2sum = x => x.V.foes.reduce((n, d) => n + (d ? d.hp / d.maxhp / 2 : 0), 0) - x.V.me.reduce((n, d) => n + (d ? d.hp / d.maxhp / 2 : 0), 0);
  const order = x => (x.d ? first(x.F, x.a, x.d, x.p, x.V.danger[x.k][x.j].q) : 1);

  /* whether a move without damage gets at the foe at all */
  function through(x, d) {
    if (!d) return false;
    if (R.reaches(x.F, x.a, d, x.mv, x.p, false) !== 1) return false;
    if (x.mv.id === 'thunderwave' && d.has(8)) return false;
    return !(x.mv.sound && d.ability === 'soundproof');
  }

  /* Protect and its like: keeps off what is coming, wins a turn for what works by itself */
  function shield(x) {
    const { V, k, a, F } = x;
    if (V.foes.some(d => d && d.ability === 'unseenfist')) return -0.1;
    const lose = Math.min(V.lose[k], a.hp / a.maxhp), ally = V.me[1 - k];
    let v = F.doubles ? 0.3 * (lose + 0.6 * V.die[k]) : 0.1 * lose;
    if (ally && V.die[k] > 0.4) v += 0.3 * Math.min(1, Math.max(hit(V, 1 - k, 0).ko, hit(V, 1 - k, 1).ko));
    for (const d of V.foes) if (d) {
      if (d.status === R.ST.toxic || d.status === R.ST.burn || d.status === R.ST.poison || d.seeded || d.cursed) v += 0.1;
      if (d.dynamax) v += 0.3;
      if (d.perish === 1) v += 0.8;
      if (d.fix.moves[d.charging >= 0 ? d.charging : 9]) v += 0.4;
    }
    if (V.S['wish' + k]) v += 0.3;
    if (a.ability === 'speedboost' && a.boosts[4] < 3) v += 0.25 * (1 - 0.3 * a.boosts[4]);
    if (R.hold(a) === 'leftovers' || R.hold(a) === 'blacksludge' || a.ability === 'poisonheal' && a.status) v += missing(a) > 0.1 ? 0.06 : 0;
    if ((a.status === R.ST.toxic || a.status === R.ST.burn || a.seeded) && a.ability !== 'poisonheal') v -= 0.12;
    if (F.sides[1 - V.side].tailwind || F.room > 0 && F.doubles) v += 0.08;
    return v * chanceAgain(a) - 0.04;
  }

  function status(V, k, act, a) {
    const { F } = V, mv = act.mv, fx = mv.fx;
    const j = act.aim === 1 && V.foes[1] ? 1 : V.foes[0] ? 0 : 1;
    const reach = R.covers(F, a, mv, false);
    const x = { V, F, k, a, act, mv, fx, j, d: V.foes[j], p: R.priority(F, a, mv, 0), targets: reach === 'foes' || reach === 'all' ? places(V) : V.foes[j] ? [j] : [] };
    if (fx.first && a.turns > 0) return NEVER;
    if (act.aim === 2 && !fx.mend && !fx.mendboost && !fx.allyboost && !fx.help && !fx.swapability) return NEVER;
    let v = 0, words = 0;
    for (const word in fx) {
      const f = WORTH[word];
      if (!f || fx[word] === undefined) continue;
      const one = f(x);
      words++;
      if (one <= NEVER) { if (words === 1 || !(v > 0)) { v = NEVER; break; } continue; }
      v += one;
    }
    if (!words) return -0.1;
    if (v <= NEVER) return NEVER;
    if (act.z) v += zStatus(mv);
    return v;
  }
  const zStatus = mv => (mv.fx.trick || mv.fx.haze ? 0.1 : 0.2);

  /* ---- changing Pokemon ---- */

  const TYPE_CHART = (type, m) => R.against(type, m.t0) * (m.t1 >= 0 ? R.against(type, m.t1) : 1);
  /* what coming in costs a Pokemon: the part of its HP that lies in wait on its side of the field */
  function entry(F, S, m) {
    if (m.ability === 'magicguard' || R.hold(m) === 'heavydutyboots') return 0;
    let v = 0;
    if (S.stealthrock) v += TYPE_CHART(12, m) / 8;
    if (S.steelsurge) v += TYPE_CHART(16, m) / 8;
    if (R.grounded(F, m)) {
      if (S.spikes) v += [0, 1 / 8, 1 / 6, 1 / 4][S.spikes];
      if (S.toxicspikes && !m.status && !m.has(16)) v += m.has(7) ? -0.05 : 0.12;
      if (S.stickyweb) v += 0.08;
    }
    return v;
  }

  const ALIKE = 0.4;                /* (the quick answer on the same scale, measured) */
  /* how well a Pokemon stands against the foes that are out: about -1 to 1 */
  function matchup(V, m) {
    const { F } = V;
    if (V.quick) return ALIKE * V.quick.stand(m);
    let v = 0, n = 0;
    const have = m.hp / m.maxhp;
    for (const d of V.foes) if (d) {
      const we = bestHit(F, m, d), they = danger(F, d, m);
      const quick = first(F, m, d, 0, they.q);
      v += 0.55 * Math.min(1, we.part / Math.max(0.25, d.hp / d.maxhp)) - 0.6 * Math.min(1, they.part / Math.max(0.1, have)) + 0.3 * (quick - 0.5);
      if (we.ko > 0.5 && quick > 0.5) v += 0.15;
      if (they.ko > 0.5 && quick < 0.5) v -= 0.15;
      n++;
    }
    return n ? v / n : 0;
  }

  const feared = (harm, m) => ({ part: Math.min(1.5, harm) * m.hp / m.maxhp, ko: clamp((harm - 0.9) / 0.2, 0, 1) });

  const lifted = m => m.boosts.reduce((n, b, s) => n + (s < 5 ? b : b * 0.5), 0);

  /* changing the Pokemon in place k for `m` in the middle of a turn */
  function change(V, k, m) {
    const { F, S } = V, a = V.me[k];
    const into = matchup(V, m) - V.stand(k);
    let lose = 0, live = 1;
    for (let j = 0; j < 2; j++) if (V.foes[j]) {
      const d = V.foes[j], t = V.danger[k][j];
      if (!t.mv) continue;
      /* the foe most likely does what is best against the one that leaves; sometimes it sees the change coming */
      const p = R.priority(F, d, t.mv, d.dynamax), same = R.reaches(F, d, m, t.mv, p, d.dynamax) === 1 ? strike(F, d, m, t.mv, { max: d.dynamax ? R.maxPower(t.mv, R.typeUsed(F, d, t.mv)) : 0 }) : null;
      const worst = V.quick ? feared(V.quick.harm(m, d), m) : danger(F, d, m), one = same ? same.acc * Math.min(same.mean, m.hp) / m.maxhp : 0;
      lose += V.focus * (0.7 * one + 0.3 * Math.min(worst.part, m.hp / m.maxhp));
      live *= 1 - V.focus * (0.7 * (same ? same.acc * same.ko : 0) + 0.3 * worst.ko);
    }
    let v = 0.8 * into + V.lose[k] + KNOCKOUT * V.die[k] - lose - KNOCKOUT * (1 - live) - entry(F, S, m) - 0.14;
    v -= 0.12 * Math.max(0, lifted(a)) - 0.05 * Math.min(0, lifted(a)) * -1;
    if (a.sub) v -= 0.15;
    if (a.dynamax) v -= 0.6;
    if (a.perish === 1) v += 1.5;
    if (a.yawn) v += 0.35;
    if (a.seeded) v += 0.1;
    if (a.confused || a.attracted) v += 0.08;
    if (a.status === R.ST.toxic) v += 0.03 * Math.min(5, a.count);
    if (a.ability === 'regenerator') v += Math.min(1 / 3, missing(a)) * 0.7;
    if (a.ability === 'naturalcure' && a.status) v += 0.2;
    if (a.turns === 0) v -= 0.12;                                          /* (not to and fro) */
    if (m.status === R.ST.sleep || m.status === R.ST.freeze) v -= 0.3;
    if (m.ability === 'intimidate') v += 0.08;
    if (m.hp * 4 < m.maxhp) v -= 0.15;
    return v;
  }
  /* the best change there is for the Pokemon in place k, of those who may come in */
  function bestSwitch(V, k) {
    if (V.best && V.best[k] !== undefined) return V.best[k];
    let best = -1;
    for (const m of V.bench) { const v = matchup(V, m) - V.stand(k) - entry(V.F, V.S, m); if (v > best) best = v; }
    (V.best || (V.best = {}))[k] = best;
    return best;
  }

  /* after a knockout: who comes in (the foe acts only in the turn after) */
  function sendIn(V, m) {
    let v = matchup(V, m) - entry(V.F, V.S, m);
    if (entry(V.F, V.S, m) * m.maxhp >= m.hp) v -= 3;
    if (m.status === R.ST.sleep || m.status === R.ST.freeze) v -= 0.3;
    return v;
  }

  /* ---- all choices of the Pokemon in place k ---- */

  /* what keeping the Z-Move for later is worth, by how many foes are left: little, and less than nothing towards the end or to a Pokemon that
   * is about to fall */
  const KEEP_Z = [0, -0.1, -0.05, 0.03, 0.08], LAST_Z = -0.08;

  function rank(V, k, acts) {
    const { F } = V, a = V.me[k];
    const stands = {};
    V.stand = i => (stands[i] !== undefined ? stands[i] : (stands[i] = V.me[i] ? matchup(V, V.me[i]) : 0));
    let changed = null, better = 0;
    for (const act of acts) if (act.mega && !changed) {
      /* a Mega Evolution also changes what the foes can do to it: sometimes for the worse */
      const sp = R.megaOf(a);
      changed = sp ? R.become(a.copy(), sp) : a;
      changed.mega = 1;
      better = 0.1;
      for (let j = 0; j < 2; j++) if (V.foes[j]) {
        const now = V.danger[k][j], then = danger(F, V.foes[j], changed);
        better += V.focus * 0.8 * (Math.min(now.part, 1) - Math.min(then.part, 1) + 0.5 * (now.ko - then.ko));
      }
    }
    for (const act of acts) {
      if (act.to >= 0) { act.score = change(V, k, V.S.mons[act.to]); continue; }
      const who = act.mega ? changed : a;
      if (act.max && !a.dynamax) act.score = grow(V, k, act, a);
      else {
        act.score = act.mv.kind ? attack(V, k, act, who) : act.max ? shield({ V, k, a, F }) : status(V, k, act, who);
        if (act.mega) act.score += better;
        if (act.z) act.score -= KEEP_Z[Math.min(V.foesLeft, KEEP_Z.length - 1)] * (1 - V.die[k]) + LAST_Z * V.die[k];
      }
    }
    return acts;
  }

  /* Dynamaxing with this move: twice the HP and three turns of strong moves, once in a battle */
  function grow(V, k, act, a) {
    const big = a.copy();
    big.dynamax = 3; big.hp *= 2; big.maxhp *= 2;
    let v = act.mv.kind ? attack(V, k, act, big) : shield({ V, k, a: big, F: V.F }) - 0.2;
    const have = a.hp / a.maxhp;
    /* the added HP keep off what the foes would do */
    v += Math.min(V.lose[k], have) * 0.5 + 0.45 * V.die[k] * (V.lose[k] < 1.6 * have ? 1 : 0.4);
    const able = V.S.mons.filter(m => m.hp > 0 && m.fix.may.dynamax).length;
    v -= 0.42 + 0.25 * (1 - have) + (able > 1 ? 0.05 * Math.min(4, able) : -0.3);
    if (V.foesLeft === 1 && V.foes.some(d => d && d.hp * 3 < d.maxhp)) v -= 0.1;
    if (a.fix.gmax) v += 0.08;
    if (V.left > 1 && hasOwn(V, a)) v -= 0.15;
    return v;
  }
  /* has a Mega Stone or a Z-Crystal that it can still use: the others need the Dynamax more */
  function hasOwn(V, a) {
    const { F, S } = V;
    return F.can.mega && !S.megaUsed && a.fix.may.mega && !!R.megaOf(a) || F.can.zmove && !S.zUsed && a.fix.may.zmove && a.fix.moves.some((mv, k) => mv && R.left(a, k) > 0 && R.crystalFits(a, mv));
  }

  /* What two choices of the same turn are worth together (doubles). `x`, `y`: the choices of places 0 and 1. */
  function pair(V, x, y) {
    let v = x.score + y.score;
    if (x.to >= 0 && x.to === y.to) return NEVER * 2;
    if ((x.mega && y.mega) || (x.z && y.z) || (x.max && y.max && !(V.me[0].dynamax || V.me[1].dynamax))) return NEVER * 2;
    const both = [x, y];
    for (let i = 0; i < 2; i++) {
      const one = both[i], other = both[1 - i];
      if (one.ally) {
        /* its own Earthquake: harmless if the partner is behind Protect or makes room for one that does not mind */
        const safe = other.mv && other.mv.fx.protect && chanceAgain(V.me[1 - i]) === 1;
        if (safe) v += one.ally;
        else if (other.to >= 0) { const s = strike(V.F, V.me[i], V.S.mons[other.to], one.mv, {}); v += one.ally - s.acc * (s.part + s.ko); }
      }
      if (one.mv && one.mv.fx.help && !(other.mv && (other.mv.kind || other.max))) v -= Math.max(0.3, one.score) + 0.1;
      if (one.mv && one.mv.fx.redirect && other.mv && !other.mv.kind) v += other.mv.fx.protect ? -0.5 : 0.1;
    }
    if (x.ko && y.ko) for (let j = 0; j < 2; j++) {                /* the same foe is knocked out only once */
      const twice = x.ko[j] * y.ko[j];
      if (twice > 0) v -= twice * (KNOCKOUT + V.foes[j].hp / V.foes[j].maxhp);
      else continue;
    }
    if (x.ko && y.ko && x.aim === y.aim && x.aim >= 0 && x.aim < 2 && !x.ko[x.aim] && !y.ko[y.aim]) v += 0.12;     /* two hits on one are more likely to end it */
    if (x.mv && y.mv) {
      if (x.mv.fx.protect && y.mv.fx.protect) v -= 0.25;
      const same = w => x.mv.fx[w] !== undefined && x.mv.fx[w] === y.mv.fx[w] && !x.mv.kind && !y.mv.kind;
      if (same('side') || same('weather') || same('terrain') || same('trickroom') || same('redirect') || same('foeside') || same('guard') || same('cureteam') || same('perish')) v -= 0.5;
      if (x.mv.fx.condition && y.mv.fx.condition && x.aim === y.aim && !x.mv.kind && !y.mv.kind) v -= 0.5;
      if (x.mv.fx.first && y.mv.fx.first && x.aim === y.aim) v -= 0.25;
    }
    return v;
  }

  const api = { NEVER, KNOCKOUT, view, rank, pair, strike, danger, first, bestHit, matchup, sendIn, entry, hazards };
  if (node) module.exports = api; else root.OrreAIJudge = api;
})(typeof globalThis === 'object' ? globalThis : this);
