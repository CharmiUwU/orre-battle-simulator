/* Looking ahead.
 *
 * The battle is played forward in the head, some thousand times: both sides choose, the turn is played with the chances it has
 * (ai-battle.js), and so on for a few turns; then the position is judged (ai-worth.js), and every choice on the way learns how it
 * went. The better a choice has done, and the more an experienced player would think of it (ai-judge.js), the more often it is
 * tried. Both sides choose at the same time and do not see the other's choice, so each side keeps its own account.
 *
 * What the other side has in hiding is guessed, several times over and each time a little differently (ai-guess.js). Every guess has
 * its own tree of positions; only the account of the choice that has to be made now is common to all, because that choice cannot
 * depend on what is not known. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const need = (file, name) => (node ? require('./' + file + '.js') : root[name]);
  const Data = need('data', 'OrreData'), R = need('ai-rules', 'OrreAIRules'), Guess = need('ai-guess', 'OrreAIGuess'), Judge = need('ai-judge', 'OrreAIJudge'), Battle = need('ai-battle', 'OrreAIBattle'),
    Worth = need('ai-worth', 'OrreAIWorth');

  const WIDE = 0.5;                  /* how much is tried beyond what has done best so far */
  const SHARP = 0.22;                /* how far apart the first impressions of two choices are for this difference of their scores */
  const DEEP = 10;                   /* turns, at most */
  const SOON = 0.004;                /* what winning a turn sooner is worth */
  const MANY = { singles: 9, doubles: 9 };       /* choices looked at in each position after the first */

  /* ---- guesses of what the other side has ---- */

  /* a species that could be among the members not seen yet */
  function somebody(E, random) {
    const shelf = R.shelf('strangers');
    if (!shelf.has(0)) {
      const all = Data.ids('species').map(R.species).filter(sp => sp.kind === '' && !sp.battleOnly && !sp.evolves), strong = all.filter(sp => total(sp) >= 470 && total(sp) <= 600);
      shelf.set(0, strong.length ? strong : all);
    }
    const pool = shelf.get(0);
    for (let tries = 0; tries < 8; tries++) {
      const sp = pool[Math.floor(random() * pool.length)];
      if (!E.mons.some(m => m.fix.species.num === sp.num)) return sp;
    }
    return pool[0];
  }
  const total = sp => sp.stats.reduce((n, x) => n + x, 0);
  const EVERYBODY = { mega: true, zmove: true, dynamax: true }, NOBODY = { mega: false, zmove: false, dynamax: false };
  const UNSEEN = { moves: {}, item: null, ability: null };

  /* the field with one possible truth about the other side in place of what is not known */
  function imagine(F, side, random) {
    const G = Battle.copy(F), E = G.sides[1 - side];
    const level = Math.max(...G.sides[side].mons.map(m => m.fix.level));
    for (let i = 0; i < E.mons.length; i++) {
      if (E.mons[i].hp <= 0 || E.mons[i].fix.known) continue;
      const m = Battle.touch(E, i), seen = m.fix.seen || UNSEEN;
      dress(m, Guess.drawn(m.fix.species, m.fix.level, Guess.shown(seen), random, F.doubles));
      if (m.item === 'boosterenergy' && !m.paradox && E.active.includes(i)) m.item = '';      /* (it would have used it when it came) */
    }
    for (; E.unknown > 0; E.unknown--) {
      const sp = somebody(E, random), i = E.mons.length;
      const m = new R.Mon({ side: 1 - side, entry: 100 + i, pos: 100 + i, species: sp, level, gender: 2, moves: [], shadow: false, hiddenPower: -1, known: false, may: EVERYBODY, plan: NOBODY });
      [m.t0, m.t1 = -1] = sp.types;
      dress(m, Guess.drawn(sp, level, Guess.shown(UNSEEN), random, F.doubles));
      if (m.ability === 'disguise' || m.ability === 'iceface') m.disguise = 1;
      m.pp = R.packed([16, 16, 16, 16]);
      E.mons.push(m);
      E.fresh |= 1 << i;
    }
    return G;
  }
  /* gives a Pokemon a set; its HP keep their share */
  function dress(m, set) {
    const part = m.maxhp > 1 ? m.hp / m.maxhp : 1, hp = set.stats[0] * (m.dynamax ? 2 : 1);
    m.fix = Object.assign({}, m.fix, { moves: set.moves });
    m.maxhp = hp; m.hp = Math.max(1, Math.round(hp * part));
    [, m.atk, m.def, m.spa, m.spd, m.spe] = set.stats;
    m.ability = set.ability; m.item = set.item;
  }

  /* ---- the tree ---- */

  /* one side's choices in a position: how likely they look at first, how often each was tried and what came of it */
  class Account {
    constructor(acts, scores, price) {
      const top = Math.max(...scores);
      this.acts = acts;
      this.price = price || scores.map(() => 0);      /* what a choice costs besides what comes of it */
      this.p = scores.map(x => Math.exp(Math.max(-12, (x - top) / SHARP)));
      const sum = this.p.reduce((n, x) => n + x, 0), few = 0.06 / acts.length;
      this.p = this.p.map(x => 0.94 * x / sum + few);
      this.n = acts.map(() => 0);
      this.w = acts.map(() => 0);
      this.sum = 0;
    }
    /* what to try next; `base`: what a choice that was never tried is thought to be worth */
    next(base) {
      const wide = WIDE * Math.sqrt(this.sum + 1);
      let best = 0, most = -1;
      for (let i = 0; i < this.p.length; i++) {
        const n = this.n[i], v = (n ? this.w[i] / n : base) + wide * this.p[i] / (1 + n);
        if (v > most) { most = v; best = i; }
      }
      return best;
    }
    learn(i, v) { this.n[i]++; this.w[i] += v - this.price[i]; this.sum++; }
  }
  const FORCED = new Account([[null, null]], [0]);

  class Position {
    constructor() { this.visits = 0; this.sum = 0; this.accounts = null; this.after = null; }
    /* the position that follows on the choices i and j, when the field looks like `sign` */
    child(i, j, sign) {
      const key = i * this.accounts[1].acts.length + j, list = this.after[key] || (this.after[key] = []);
      for (let n = 0; n < list.length; n += 2) if (list[n] === sign) return list[n + 1];
      const next = new Position();
      list.push(sign, next);
      return next;
    }
  }

  /* what makes two outcomes of a turn different positions: who is out, in what condition, with about how much HP */
  function look(F) {
    let sign = 0;
    for (let s = 0; s < 2; s++) for (let k = 0; k < 2; k++) {
      const S = F.sides[s], i = S.active[k], m = i >= 0 ? S.mons[i] : null;
      sign = sign * 128 + (m && m.hp > 0 ? 1 + i * 16 + Math.min(3, Math.floor(4 * m.hp / m.maxhp)) * 4 + (m.status ? 2 : 0) : 0);
    }
    return sign;
  }

  /* the choices of one side, the likeliest first, each as [choice of place 0, choice of place 1] */
  function account(F, side) {
    const V = Judge.view(F, side, Worth.quick(F, table, side)), lists = [];
    for (let k = 0; k < 2; k++) {
      let acts = Battle.choices(F, side, k);
      if (!acts.length) { lists.push(null); continue; }
      if (acts[0] !== Battle.NOTHING) acts = sensible(Judge.rank(V, k, acts)); else acts[0].score = 0;
      lists.push(acts);
    }
    if (!lists[0] && !lists[1]) return FORCED;
    if (!lists[0] || !lists[1]) {
      const k = lists[0] ? 0 : 1, few = lists[k].slice(0, MANY.singles);
      return new Account(few.map(x => (k ? [null, x] : [x, null])), few.map(x => x.score));
    }
    const both = [];
    for (const x of lists[0].slice(0, 6)) for (const y of lists[1].slice(0, 6)) both.push({ acts: [x, y], score: Judge.pair(V, x, y) });
    both.sort((x, y) => y.score - x.score);
    const few = both.slice(0, MANY.doubles);
    return new Account(few.map(x => x.acts), few.map(x => x.score));
  }
  /* sorted by score, without what cannot work, and a move with a Mega Evolution only where that is better (or worse) than without */
  function sensible(acts) {
    acts.sort((x, y) => y.score - x.score);
    const seen = new Set(), out = [];
    for (const act of acts) {
      if (act.score <= Judge.NEVER / 2 && out.length) break;
      if (act.mv && !act.z && !act.max) { const key = act.slot * 4 + act.aim; if (seen.has(key)) continue; seen.add(key); }
      out.push(act);
    }
    return out;
  }

  let table = null, chance = Math.random;
  /* who comes in after a knockout */
  const send = (F, side) => Worth.sendIn(F, table, side);

  /* What a position counts for: above all how likely side 0 wins (`p`), and a little how much more it has left than the other side, so that
   * a battle that is as good as won or lost is still played with sense. */
  const LEFT = 0.15;
  function counts(F, p) {
    let lead = 0;
    for (let s = 0; s < 2; s++) {
      const { mons } = F.sides[s];
      let left = 0;
      for (const m of mons) if (m.hp > 0) left += 1 + m.hp / m.maxhp;
      lead += (s ? -0.5 : 0.5) * left / mons.length;
    }
    return (1 - LEFT) * p + LEFT * (0.5 + 0.5 * lead);
  }

  /* one way through the tree, from the choice that has to be made now to a position that is new */
  function walk(guess, begin) {
    const F = Battle.copy(guess.field), path = [];
    let at = guess.start, v = 0.5;
    table = guess.table;
    for (let depth = 0; ; depth++) {
      const w = Battle.winner(F);
      if (w >= 0) { v = counts(F, w === 0 ? 1 - SOON * depth : w === 1 ? SOON * depth : 0.5); at.visits++; at.sum += v; break; }
      if (depth > 0 && !at.visits || depth >= DEEP) { v = counts(F, Worth.value(F, table)); at.visits++; at.sum += v; break; }
      if (!at.accounts) { at.accounts = [account(F, 0), account(F, 1)]; at.after = []; }
      const base = at.visits ? at.sum / at.visits : 0.5, i = at.accounts[0].next(base), j = at.accounts[1].next(1 - base);
      path.push(at, i, j);
      if (depth === 0 && begin) begin(F, [i, j]); else Battle.turn(F, [at.accounts[0].acts[i], at.accounts[1].acts[j]], chance, send);
      at = at.child(i, j, look(F));
    }
    for (let n = 0; n < path.length; n += 3) {
      path[n].visits++; path[n].sum += v;
      path[n].accounts[0].learn(path[n + 1], v);
      path[n].accounts[1].learn(path[n + 2], 1 - v);
    }
  }

  const GUESSING = 0.4;              /* the part of the time in which new guesses are made */
  const clock = typeof performance === 'object' && performance.now ? () => performance.now() : () => Date.now();

  /* Thinks about the choices `mine`: [{ acts: [choice of place 0, choice of place 1], score }] or, after a knockout, [{ enter: [member for
   * place 0, member for place 1], score }] (-1 or null: nobody). Returns for each { n: how often it was tried, value: how likely it wins,
   * less its `price` if it has one }.
   * options: { random, guesses, rounds, ms }, each of them at most; `rounds` of the answer: how many there were. */
  function think(F, side, mine, options) {
    const { random } = options, start = clock(), until = start + options.ms, early = start + GUESSING * options.ms;
    chance = random;
    const own = new Account(mine.map(x => x.acts || null), mine.map(x => x.score), mine.map(x => x.price || 0)), guesses = [];
    const enter = mine[0].enter ? (G, chosen) => { arrive(G, side, mine[chosen[side]].enter); } : null;
    let rounds = 0;
    for (; rounds < options.rounds; rounds++) {
      const now = clock();
      if (now > until || (rounds & 63) === 63 && settled(own, options.rounds - rounds)) break;
      let guess = guesses[rounds % guesses.length];
      if (!guess || guesses.length < options.guesses && now < early) {
        const field = imagine(F, side, random);
        guess = { field, table: Worth.table(field), start: new Position() };
        table = guess.table;
        const other = enter ? FORCED : account(field, 1 - side);
        guess.start.accounts = side ? [other, own] : [own, other];
        guess.start.after = [];
        guesses.push(guess);
      }
      walk(guess, enter);
    }
    return { rounds, choices: mine.map((x, i) => ({ n: own.n[i], value: own.n[i] ? own.w[i] / own.n[i] : 0 })) };
  }
  /* the choice that leads can no longer be caught up with */
  function settled(own, left) {
    let first = 0, second = 0;
    for (const n of own.n) if (n > first) { second = first; first = n; } else if (n > second) second = n;
    return first - second > left;
  }

  /* fills the places after a knockout: ours as chosen, the other side's as it does best */
  function arrive(F, side, who) {
    for (let k = 0; k < 2; k++) if (who[k] >= 0 && who[k] !== null) { Battle.withdraw(F, side, k); Battle.enter(F, side, k, who[k]); }
    Battle.settle(F, chance, send);
  }

  const api = { think, imagine };
  if (node) module.exports = api; else root.OrreAISearch = api;
})(typeof globalThis === 'object' ? globalThis : this);
