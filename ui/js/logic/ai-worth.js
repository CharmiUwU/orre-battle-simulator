/* What a position is worth: how likely each side is to win from here, without playing on.
 *
 * Counted are the Pokemon and HP left, who beats whom (from what each does to each of the other side with its best attack, and
 * who is faster), and what lies ahead: conditions, stat changes, hazards, screens, special moves not used yet. How much each of
 * these counts was measured: the numbers in WEIGHTS come from the positions and results of some thousand battles that the computer
 * opponent played against itself (tests/ai/weigh.js makes them anew). */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const R = node ? require('./ai-rules.js') : root.OrreAIRules, Judge = node ? require('./ai-judge.js') : root.OrreAIJudge;

  /* ---- who does how much to whom ---- */

  /* what is left of an attack's worth if it is used turn after turn */
  function lasting(a, mv) {
    const fx = mv.fx;
    if (fx.first || fx.faint || fx.focus || fx.onsleep || fx.whileasleep || fx.lastresort || fx.belch || typeof fx.fixed === 'string' && fx.fixed !== 'level' && fx.fixed !== 'half') return 0;
    let v = 1;
    if (fx.charge || fx.rest) v *= 0.5;
    if (fx.self && a.ability !== 'contrary' && fx.self.some(n => n < 0)) v *= 0.8;
    if (fx.ambush) v *= 0.8;
    if (fx.later || fx.fixed === 'half' || fx.cost) v *= 0.6;
    return v;
  }

  /* For every member of each side (and, from the number of members on, for the Mega Evolutions they can have): the part of the full HP
   * of each of the others that its best attack takes in a turn, physical and special apart, and its Speed. Weather and terrain as they
   * are now; screens, stat changes and conditions are for `worth` to add. */
  function table(F) {
    const G = Object.assign({}, F, { doubles: false, sides: F.sides.map(S => { const T = new R.Side(); T.mons = S.mons; T.fallen = S.fallen; return T; }) });
    const forms = F.sides.map(S => {
      const n = S.mons.length, list = new Array(n * 2).fill(null);
      S.mons.forEach((m, i) => {
        if (m.hp <= 0) return;
        const plain = m.copy();
        plain.boosts = R.FLAT; plain.sub = 0; plain.status = 0;
        if (plain.hp === plain.maxhp) plain.hp = Math.max(1, Math.floor(plain.maxhp * 0.9));      /* (Multiscale and the like help only once) */
        list[i] = plain;
        const sp = !S.megaUsed && F.can.mega && m.fix.may.mega ? R.megaOf(m) : null;
        if (sp) { const big = R.become(plain.copy(), sp); big.mega = 1; list[n + i] = big; }
      });
      return list;
    });
    const T = { n: [F.sides[0].mons.length, F.sides[1].mons.length], width: [forms[0].length, forms[1].length], physical: [], special: [], speed: [], mega: [] };
    for (let s = 0; s < 2; s++) {
      const mine = forms[s], theirs = forms[1 - s], w = theirs.length;
      const physical = new Float64Array(mine.length * w), special = new Float64Array(mine.length * w);
      mine.forEach((a, i) => {
        if (!a) return;
        theirs.forEach((d, j) => {
          if (!d) return;
          for (let k = 0; k < 4; k++) {
            const mv = a.fix.moves[k], keep = mv && mv.kind && R.left(a, k) ? lasting(a, mv) : 0;
            if (!keep || R.reaches(G, a, d, mv, 0, false) !== 1) continue;
            const x = Judge.strike(G, a, d, mv, {}), part = keep * x.acc * x.mean / d.maxhp, to = mv.kind === 1 ? physical : special;
            if (part > to[i * w + j]) to[i * w + j] = part;
          }
        });
      });
      T.physical.push(physical); T.special.push(special);
      T.speed.push(mine.map(m => (m ? R.speed(G, m) : 0)));
      T.mega.push(mine.map((m, i) => i >= T.n[s] && !!m));
    }
    return T;
  }

  /* How one Pokemon does against another if both only attack, -1 to 1: `x`, `y`: the part of the other's HP that each takes in a turn, `q`: 1
   * if the first is faster, -1 if slower. (Measured in some thousand such fights.) */
  function duel(x, y, q) {
    const ratio = Math.min(1.15, Math.max(0.04, x)) / Math.min(1.15, Math.max(0.04, y));
    return Math.tanh(1.215 * Math.log(ratio) + 0.465 * q * Math.min(1, x, y));
  }

  /* ---- what counts in a position ---- */

  const STAGE = [2 / 8, 2 / 7, 2 / 6, 2 / 5, 2 / 4, 2 / 3, 1, 3 / 2, 4 / 2, 5 / 2, 6 / 2, 7 / 2, 8 / 2];
  const NAMES = ['hp', 'number', 'hpShare', 'numberShare', 'duels', 'out', 'outAll', 'answers', 'best', 'poison', 'toxic', 'burn', 'paralysis', 'sleep', 'freeze', 'hazards', 'walls', 'wind',
    'doll', 'seeded', 'confused', 'doomed', 'mega', 'zmove', 'dynamax', 'giant', 'boosts', 'held', 'quick', 'priority'];
  const COUNT = NAMES.length;
  const x = new Float64Array(COUNT);
  const own = [[], []];

  /* how much each of these counts, in the order of NAMES */
  const WEIGHTS = {
    singles: [0.6, 0.3, 0.6, 2.6, 1.75, 0.35, -0.35, 0.1, 0.55, -0.05, -0.5, -0.6, -0.15, 0, -0.1, 1.4, 0.7, 0.3, 0.35, 0.6, 0.1, 0.35, 0.4, 0.1, 1.35, -0.3, 0.02, 0.1, 0.9, 0.27],
    doubles: [0.45, 0, 1.4, 5.2, 1.4, 0.6, -0.2, 0.2, 0.45, -0.3, -0.2, -0.3, -0.5, -0.3, -0.2, 0.5, 1, 0.35, 0.3, 0.8, 0.5, 0.4, 0.3, 0.25, 1.4, 0, 0.02, 0.1, 0.5, 0.12]
  };

  /* Who of a side will have its Mega Evolution, if that is still to come: one that is out before the others; -1 for nobody. It is measured as
   * if it had evolved already, and the Mega Evolution itself counts for a little less than one that is there: waiting gains nothing. */
  const TO_COME = 0.6;
  function evolver(F, T, s) {
    const S = F.sides[s], n = T.n[s];
    let who = -1;
    if (!S.megaUsed) for (let i = 0; i < n; i++) if (T.mega[s][n + i] && S.mons[i].hp > 0 && (who < 0 || S.active[0] === i || S.active[1] === i)) who = i;
    return who;
  }

  /* what `features` needs to know of a member: its row in the table, HP, and by how much its state changes its attacks, defenses and Speed */
  const blank = () => ({ row: 0, hp: 0, out: false, physical: 1, special: 1, def: 1, spd: 1, speed: 0, sum: 0, worst: 1 });
  function measure(F, T, s, i, m, out, who, it) {
    it.row = T.mega[s][T.n[s] + i] && (m.mega || i === who) ? T.n[s] + i : i;
    it.hp = m.hp / m.maxhp; it.out = out; it.sum = 0; it.worst = 1;
    let physical = 1, special = 1, def = 1, spd = 1, speed = T.speed[s][it.row], able = 1;
    if (out) {
      const b = m.boosts;
      if (b !== R.FLAT) { physical = STAGE[b[0] + 6]; def = STAGE[b[1] + 6]; special = STAGE[b[2] + 6]; spd = STAGE[b[3] + 6]; speed *= STAGE[b[4] + 6]; }
      if (m.confused) able *= 0.8;
      if (m.dynamax) { physical *= 1.25; special *= 1.25; def *= 2; spd *= 2; }
      if (F.sides[s].tailwind > 1) speed *= 2;
    }
    if (m.status === 1 && m.ability !== 'guts') physical *= 0.5;
    else if (m.status === 2) { able *= 0.75; if (m.ability !== 'quickfeet') speed *= 0.5; }
    else if (m.status === 5) able *= m.count > 1 ? 0.35 : 0.65;
    else if (m.status === 6) able *= 0.25;
    it.physical = physical * able; it.special = special * able; it.def = def; it.spd = spd; it.speed = speed;
  }

  const OF_STATUS = [0, 11, 12, 9, 10, 13, 14];

  /* side 0's lead over side 1 in everything that counts (always the same array) */
  function features(F, T) {
    x.fill(0);
    const hp = [0, 0], number = [0, 0];
    for (let s = 0; s < 2; s++) {
      const S = F.sides[s], sign = s ? -1 : 1, list = own[s], who = evolver(F, T, s);
      let crystal = false, able = 0;
      for (let i = 0; i < S.mons.length; i++) {
        const m = S.mons[i];
        if (m.hp <= 0) continue;
        const out = S.active[0] === i || S.active[1] === i, n = number[s]++;
        measure(F, T, s, i, m, out, who, list[n] || (list[n] = blank()));
        hp[s] += list[n].hp;
        if (m.mega === 1) x[22] += sign;
        if (m.fix.may.dynamax) able += m.hp / m.maxhp;
        if (m.fix.moves.some((mv, k) => mv && mv.kind && mv.priority > 0 && !mv.fx.first && R.left(m, k))) x[29] += sign;
        if (m.status) x[OF_STATUS[m.status]] += sign * (m.ability === 'poisonheal' || m.ability === 'guts' ? -0.3 : 1);
        if (!out) x[15] -= sign * Judge.entry(F, S, m);
        else {
          if (m.sub) x[18] += sign * Math.min(1, 4 * m.sub / m.maxhp);
          if (m.seeded) x[19] -= sign;
          if (m.confused) x[20] -= sign;
          if (m.perish && m.perish < 3 || m.yawn || m.cursed) x[21] -= sign;
          if (m.dynamax) x[25] += sign * m.dynamax / 3;
          if (m.held || m.bind) x[27] -= sign;
          for (let b = 0; b < 5; b++) x[26] += sign * m.boosts[b];
        }
        crystal = crystal || !S.zUsed && F.can.zmove && m.fix.may.zmove && /iumz$/.test(m.item);
      }
      if (who >= 0) x[22] += sign * TO_COME;
      if (crystal) x[23] += sign;
      if (!S.dynamaxUsed && F.can.dynamax) x[24] += sign * Math.min(1, able / 2);      /* (one that has only one healthy Pokemon for it has half a chance) */
      x[16] += sign * (Math.min(5, S.reflect) + Math.min(5, S.lightscreen) + 2 * Math.min(5, S.auroraveil)) / 10;
      x[17] += sign * Math.min(4, S.tailwind) / 4;
    }
    x[0] = hp[0] - hp[1]; x[1] = number[0] - number[1];
    x[2] = x[0] / Math.max(0.01, hp[0] + hp[1]); x[3] = x[1] / Math.max(1, number[0] + number[1]);
    if (number[0] && number[1]) everybody(F, T, number);
    return x;
  }

  /* everybody against everybody */
  function everybody(F, T, number) {
    const room = F.room > 1 ? -1 : 1;
    let all = 0, out = 0, outs = 0, wide = 0, wides = 0, quick = 0;
    for (let k = 0; k < number[0]; k++) {
      const a = own[0][k];
      for (let l = 0; l < number[1]; l++) {
        const d = own[1][l], v = against(F, T, 0, a, d);
        all += v; a.sum += v; d.sum -= v;
        if (a.speed !== d.speed) quick += a.speed > d.speed ? room : -room;
        if (v < a.worst) a.worst = v;
        if (-v < d.worst) d.worst = -v;
        if (a.out && d.out) { out += v; outs++; }
        if (a.out || d.out) { wide += v; wides++; }
      }
    }
    /* who has an answer to each of the others, and who has the one that does best against all of them */
    let ours = 0, theirs = 0, best = -1, best1 = -1;
    for (let k = 0; k < number[0]; k++) { theirs -= own[0][k].worst; best = Math.max(best, own[0][k].sum / number[1]); }
    for (let l = 0; l < number[1]; l++) { ours -= own[1][l].worst; best1 = Math.max(best1, own[1][l].sum / number[0]); }
    x[4] = all / (number[0] * number[1]);
    x[5] = outs ? out / outs : 0;
    x[6] = wides ? wide / wides : 0;
    x[7] = ours / number[1] - theirs / number[0];
    x[8] = best - best1;
    x[28] = quick / (number[0] * number[1]);
  }

  /* what one of side `s` (measured in `a`) does against one of the other side (`d`), -1 to 1 */
  function against(F, T, s, a, d) {
    const w = T.width[s], v = T.width[1 - s], there = a.row * v + d.row, back = d.row * w + a.row, room = F.room > 1 ? -1 : 1;
    const deals = Math.max(T.physical[s][there] * a.physical / d.def, T.special[s][there] * a.special / d.spd) / d.hp;
    const takes = Math.max(T.physical[1 - s][back] * d.physical / a.def, T.special[1 - s][back] * d.special / a.spd) / a.hp;
    return duel(deals, takes, a.speed === d.speed ? 0 : a.speed > d.speed ? room : -room);
  }

  /* who of a side does best against the foes that are out, for a place that has become free: a member, or -1 if nobody is left */
  const one = blank(), other = blank();
  function sendIn(F, T, s) {
    const S = F.sides[s], E = F.sides[1 - s];
    let best = -1, most = -Infinity;
    const out = E.mons.some((m, j) => m.hp > 0 && E.active.includes(j)), who = evolver(F, T, s), who1 = evolver(F, T, 1 - s);
    for (let i = 0; i < S.mons.length; i++) {
      const m = S.mons[i];
      if (m.hp <= 0 || S.active[0] === i || S.active[1] === i) continue;
      measure(F, T, s, i, m, false, who, one);
      let v = 0, n = 0;
      for (let j = 0; j < E.mons.length; j++) {
        const d = E.mons[j], there = E.active[0] === j || E.active[1] === j;
        if (d.hp <= 0 || out && !there) continue;
        measure(F, T, 1 - s, j, d, there, who1, other);
        v += against(F, T, s, one, other);
        n++;
      }
      const price = Judge.entry(F, S, m);
      v = (n ? v / n : 0) - price - (price >= one.hp ? 1 : 0);
      if (v > most) { most = v; best = i; }
    }
    return best;
  }

  /* Quick answers from the table for ai-judge.js, for the members of side `s`: how one stands against the foes that are out (-1 to 1), and
   * what part of its HP (of what it has now) the best attack of a foe takes. */
  function quick(F, T, s) {
    const S = F.sides[s], E = F.sides[1 - s], foes = [], who = evolver(F, T, s), who1 = evolver(F, T, 1 - s);
    for (const j of E.active) if (j >= 0 && E.mons[j].hp > 0) { const it = blank(); measure(F, T, 1 - s, j, E.mons[j], true, who1, it); foes.push({ m: E.mons[j], it }); }
    const about = m => { const i = S.mons.indexOf(m); measure(F, T, s, i, m, S.active[0] === i || S.active[1] === i, who, one); return one; };
    return {
      stand(m) {
        const a = about(m);
        let v = 0;
        for (const d of foes) v += against(F, T, s, a, d.it);
        return foes.length ? v / foes.length : 0;
      },
      harm(m, d) {
        const a = about(m), e = foes.find(x => x.m === d).it, back = e.row * T.width[s] + a.row;
        return Math.max(T.physical[1 - s][back] * e.physical / a.def, T.special[1 - s][back] * e.special / a.spd) / a.hp;
      }
    };
  }

  /* the chance that side 0 wins */
  function value(F, T) {
    const f = features(F, T), w = F.doubles ? WEIGHTS.doubles : WEIGHTS.singles;
    let z = 0;
    for (let k = 0; k < COUNT; k++) z += w[k] * f[k];
    return 1 / (1 + Math.exp(-z));
  }

  const api = { table, duel, features, value, sendIn, quick, NAMES, WEIGHTS };
  if (node) module.exports = api; else root.OrreAIWorth = api;
})(typeof globalThis === 'object' ? globalThis : this);
