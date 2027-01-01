/* The computer opponent.
 *
 *   OrreAI.choose({ state, requests, side, level, rules, special, seed, memory, messages }) -> [{ id, action }]
 *   OrreAI.quick(the same) -> the same at once, without looking ahead: for a caller that wants an answer in hand while `choose` thinks
 *   OrreAI.lead({ mine, foe, format, size, level, seed }) -> the slots of `mine` in the order they go out
 *
 * `state` and `requests` are the game's own events; `rules`: { mega, zmove, dynamax }, false for what the battle does not allow.
 * `memory` is an object ({} at first) that the caller keeps for the whole battle and gives back every time, one for each side: what has
 * been seen of the other side is noted there (`quick` leaves it as it is). `messages` are the lines of battle text since the last call,
 * if there are any. `level`: 0 easy, 1 normal, 2 hard, 3 expert. `special`: which slots of its own team may use which special move,
 * { mega: [0], zmove: [], dynamax: [3] }; without it everybody may.
 *
 * How it chooses: ai-judge.js gives every choice a value from what it does this turn; the upper two strengths then look ahead from the best
 * of them (ai-search.js, which plays on with ai-battle.js and judges where that leads with ai-worth.js). What the other side has is
 * known only as far as it has been seen (ai-see.js); the rest is guessed (ai-guess.js).
 *
 * To be loaded in this order: data, sets, ai-moves, ai-rules, ai-guess, ai-see, ai-judge, ai-battle, ai-worth, ai-search, ai. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const R = node ? require('./ai-rules.js') : root.OrreAIRules, See = node ? require('./ai-see.js') : root.OrreAISee, Judge = node ? require('./ai-judge.js') : root.OrreAIJudge,
    Battle = node ? require('./ai-battle.js') : root.OrreAIBattle, Search = node ? require('./ai-search.js') : root.OrreAISearch;

  /* How each strength plays. simple: in how many of its turns it only sees how strong its attacks look, as a beginner does (see `simply`);
   * types: how often it then still thinks of what a type does to the target; noise: how far its feeling for the worth of a choice is off;
   * change, extra: what it adds to switching and to moves without damage; miss: how often it does not think of its Mega Evolution, Z-Move
   * or Dynamax at all; ahead: how much it looks ahead (see ai-search.js) and how long that may take in ms: then it answers with what it has
   * found so far. */
  const LEVELS = [
    { simple: 0.9, types: 0.35, noise: 0.25, change: -0.45, extra: -0.12, miss: 0.5, ahead: null },
    { simple: 0.2, types: 1, noise: 0.09, change: -0.15, extra: -0.03, miss: 0.15, ahead: null },
    { simple: 0, types: 1, noise: 0.025, change: 0, extra: 0, miss: 0, ahead: { rounds: 400, ms: 200, guesses: 6 } },
    { simple: 0, types: 1, noise: 0.01, change: 0, extra: 0, miss: 0, ahead: { rounds: 20000, ms: 800, guesses: 16 } }
  ];

  /* an error of the usual size, now and then a large one */
  const error = (random, size) => size * (Math.log(1 / Math.max(1e-9, random())) - Math.log(1 / Math.max(1e-9, random())));

  /* ---- what a request allows ---- */

  const AIM = { foe0: 0, foe1: 1, ally: 2 };
  const NAMES = ['foe0', 'foe1', 'ally'];

  /* every allowed choice as { slot, mv, aim, mega, z, max, to, send }: `send` is the action for the game */
  function options(F, side, k, request) {
    const S = F.sides[side], a = S.mons[S.active[k]], out = [];
    const put = (slot, mv, targets, more) => {
      for (const target of targets && targets.length ? targets : [null]) {
        const send = { type: 'move', slot: slot.slot };
        if (target) send.target = target;
        if (more.mega) send.mega = true; else if (more.z) send.zmove = true; else if (more.dynamax) send.dynamax = true;
        if (slot.revive_targets && slot.revive_targets.length && !more.dynamax && !request.dynamaxed) send.revive_pos = revived(F, side, slot.revive_targets);
        out.push({ slot: slot.slot, mv, aim: target ? AIM[target] : -1, mega: more.mega ? 1 : 0, z: more.z || 0, max: more.max || 0, to: -1, send });
      }
    };
    const may = kind => F.can[kind] && (!a || a.fix.may[kind]);
    for (const slot of request.moves || []) {
      const mv = slot.slot < 0 ? R.move('struggle') : (a && a.fix.moves[slot.slot]) || See.moveOf(slot);
      if (!mv) continue;
      if (slot.revive_targets && !slot.revive_targets.length && !request.dynamaxed) continue;
      const max = slot.maxmove && a ? (mv.kind ? slot.max_power || R.maxPower(mv, R.typeUsed(F, a, mv)) : 1) : 0;
      if (request.dynamaxed) {
        if (!slot.disabled && !slot.max_disabled) put(slot, mv, slot.targets, { max });
        continue;
      }
      if (!slot.disabled) {
        put(slot, mv, slot.targets, {});
        if (request.can_mega && may('mega')) put(slot, mv, slot.targets, { mega: true });
        if (request.can_zmove && slot.zmove && may('zmove')) put(slot, mv, slot.ztargets || slot.targets, { z: mv.kind ? R.zPower(mv) : 1 });
      }
      if (request.can_dynamax && may('dynamax') && slot.maxmove && !slot.max_disabled) put(slot, mv, slot.maxtargets, { max, dynamax: true });
    }
    if (!request.trapped) for (const pos of request.switches || []) {
      const to = S.mons.findIndex(m => m.fix.pos === pos);
      out.push({ slot: -1, mv: null, aim: -1, mega: 0, z: 0, max: 0, to, send: { type: 'switch', pos } });
    }
    return out;
  }
  /* the best of those who can be called back */
  function revived(F, side, list) {
    const value = pos => { const m = F.sides[side].mons.find(x => x.fix.pos === pos); return m ? m.fix.species.stats.reduce((n, x) => n + x, 0) : 0; };
    return list.slice().sort((x, y) => value(y) - value(x))[0];
  }

  /* ---- choosing ---- */

  /* the index of the best score, each off by a small error */
  function best(list, random, noise) {
    let at = -1, most = -Infinity;
    list.forEach((x, i) => { const v = x.score <= Judge.NEVER / 2 ? x.score : x.score + error(random, noise); if (v > most) { most = v; at = i; } });
    return at;
  }

  /* How a beginner sees its choices: an attack is as good as it looks, by its power and its type; that the type also has to suit the
   * target does not always come to mind. A move without damage is tried now and then, a change hardly ever. Abilities, items, Speed and
   * what the other side may do play no part. What plainly does harm or nothing keeps its bad score, and a change that is pressing its
   * good one: these are mistakes, not nonsense. */
  const HARM = -0.2, PRESSING = 0.9;
  function simply(V, acts, a, notices) {
    for (const act of acts) {
      if (act.score < HARM && act.to < 0 || act.to >= 0 && act.score > PRESSING) continue;
      const good = Math.max(0, Math.min(1, act.score)), { mv } = act;
      if (act.to >= 0) act.score = 0.3 * good - 0.5;
      else if (!mv.kind) act.score = 0.1 + 0.4 * good;
      else {
        const at = act.aim === 1 || !V.foes[0] ? 1 : 0, d = V.foes[at];
        let power = act.z > 1 ? act.z : act.max > 1 ? act.max : (mv.power || 80) * (mv.hits ? (mv.hits[0] + mv.hits[1]) / 2 : 1);
        if (a.has(mv.type)) power *= 1.5;
        if (notices) power *= R.against(mv.type, d.t0) * R.against(mv.type, d.t1) * (mv.fx.charge && !act.z && !act.max ? 0.4 : 1);
        act.score = 0.5 * Math.min(2, power / 150) + 0.2 * (act.ko ? act.ko[at] || 0 : 0) + (act.mega ? 0.2 : 0);
      }
    }
  }

  /* What it costs to change again before the one that came in has done anything, as a part of the battle won or lost: nothing the first
   * time, something the second, and a third time only if nothing else is possible. Two that cannot be hurt by turns would otherwise
   * change places for ever. */
  const AGAIN = [0, 0.06, 1], FEELS = 4;      /* (at first sight a value counts about four times as much) */
  const again = n => AGAIN[Math.min(n || 0, AGAIN.length - 1)];

  /* how a strength sees the values: what it does not think of, what it shies away from */
  function temper(V, a, acts, how, random) {
    const forgets = { mega: random() < how.miss, z: random() < how.miss, max: random() < how.miss }, simple = a && random() < how.simple;
    if (simple) simply(V, acts, a, random() < how.types);
    for (const act of acts) {
      if (act.to >= 0) act.score += simple ? 0 : how.change;
      else if (!act.mv.kind) act.score += simple ? 0 : how.extra;
      if ((act.mega && forgets.mega) || (act.z && forgets.z) || (act.send.dynamax && forgets.max)) act.score -= 0.5;
    }
    return acts;
  }

  /* What the team's plan keeps for this Pokemon alone is not spent on the first turn, unless nothing else comes near it (a Mega
   * Evolution lasts for the whole battle, so there is nothing to wait for). */
  const FIRST_TURN = 1, REASON = 0.25;
  function save(acts, a, turn) {
    if (!a || turn > FIRST_TURN || !(a.fix.plan.zmove || a.fix.plan.dynamax)) return acts;
    const ordinary = acts.reduce((most, x) => (x.z || x.send.dynamax ? most : Math.max(most, x.score)), Judge.NEVER);
    for (const x of acts) if ((x.z && a.fix.plan.zmove || x.send.dynamax && a.fix.plan.dynamax) && x.score < ordinary + REASON) x.score -= 1;
    return acts;
  }

  /* every way to answer the requests of a side together: [{ acts or enter (see `think` in ai-search.js), score, price, sends: [action of each
   * request] }]; `swaps`: how often each place has changed without acting after it */
  function ways(F, side, V, asked, how, random, swaps) {
    const price = acts => acts.reduce((n, x, k) => n + (x && x.to >= 0 ? again(swaps[k]) : 0), 0);
    const lists = asked.map(r => {
      const k = placeOf(F, side, r), acts = options(F, side, k, r);
      const ranked = V.me[k] ? Judge.rank(V, k, acts) : acts.map(x => Object.assign(x, { score: 0 }));
      for (const x of ranked) if (x.to >= 0) x.score -= FEELS * again(swaps[k]);
      return { k, acts: temper(V, V.me[k], save(ranked, V.me[k], F.turn), how, random) };
    });
    const acts = [[], []], order = [];
    for (const l of lists) { acts[l.k] = l.acts.sort((x, y) => y.score - x.score); order.push(l.k); }
    if (lists.length < 2) {
      /* the other one, if there is one, goes on with what it has begun */
      const k = lists[0].k, other = Battle.choices(F, side, 1 - k)[0] || null;
      return acts[k].map(x => ({ acts: k ? [other, x] : [x, other], score: x.score, price: x.to >= 0 ? again(swaps[k]) : 0, sends: [x.send] }));
    }
    const both = [];
    for (const x of acts[0].slice(0, 14)) for (const y of acts[1].slice(0, 14)) both.push({ acts: [x, y], score: Judge.pair(V, x, y), price: price([x, y]), sends: order[0] ? [y.send, x.send] : [x.send, y.send] });
    return both.filter(w => w.score > 2 * Judge.NEVER);
  }
  /* the same for who comes in after a knockout or in the middle of a turn */
  function entries(F, side, V, asked) {
    const S = F.sides[side], free = [0, 1].filter(k => (k === 0 || F.doubles) && !V.me[k]), out = [];
    const fill = (n, enter, sends, score) => {
      if (n === asked.length) { out.push({ enter, score, sends }); return; }
      for (const pos of asked[n].switches || []) {
        const i = S.mons.findIndex(m => m.fix.pos === pos);
        if (enter.includes(i)) continue;
        const now = enter.slice();
        now[free.length > n ? free[n] : n] = i;
        fill(n + 1, now, sends.concat({ type: 'switch', pos }), score + (i >= 0 ? Judge.sendIn(V, S.mons[i]) : 0));
      }
    };
    fill(0, [-1, -1], [], 0);
    return out;
  }

  /* the best few by score: no more than are worth a thought, and nothing that cannot work unless there is nothing else */
  function promising(list) {
    list.sort((x, y) => y.score - x.score);
    const good = list.filter(x => x.score > Judge.NEVER / 2);
    return (good.length ? good : list).slice(0, 24);
  }

  /* what looking ahead has found best; of several that are about as good now this one, now that one */
  function found(list, results, random, planned) {
    const most = Math.max(...results.map(x => x.n)), value = i => results[i].value;
    let left = list.map((_, i) => i).filter(i => results[i].n >= 0.5 * most);
    const plainest = Math.max(...left.filter(i => !planned(list[i])).map(value));
    if (plainest > -Infinity) left = left.filter(i => !planned(list[i]) || value(i) > plainest + CLEARLY);
    const top = Math.max(...left.map(value));
    left = left.filter(i => value(i) >= top - 0.01);
    let at = random() * left.reduce((n, i) => n + results[i].n, 0);
    let pick = left[0];
    for (const i of left) { pick = i; at -= results[i].n; if (at <= 0) break; }
    return evolved(list, results, pick);
  }
  const CLEARLY = 0.08;
  const ENOUGH = 40;                 /* rounds: after fewer the first impression is the better guide */

  /* The same choice with the Mega Evolution, if that is there and has not turned out worse: it lasts for the whole battle, so there is
   * nothing to wait for. */
  function evolved(list, results, i) {
    const x = list[i];
    for (let k = 0; x.acts && k < 2; k++) {
      const a = x.acts[k];
      if (!a || !a.mv || a.mega || a.z || a.max) continue;
      const j = list.findIndex(y => y.acts[k] && y.acts[k].mega && y.acts[k].slot === a.slot && y.acts[k].aim === a.aim && y.acts[1 - k] === x.acts[1 - k]);
      if (j >= 0 && list[j].score > x.score - 0.1 && (results[j].n < 10 || results[j].value > results[i].value - 0.03)) return j;
    }
    return i;
  }

  function decide(F, side, asked, level, random, input, swaps) {
    const how = LEVELS[level], V = Judge.view(F, side), change = asked[0].kind === 'switch';
    const list = change ? entries(F, side, V, asked) : ways(F, side, V, asked, how, random, swaps);
    if (!list.length) return [];
    let pick = -1, few = list;
    if (how.ahead && !(change && [0, 1].every(k => V.me[k]))) {
      few = promising(list);
      if (few.length > 1) {
        const o = Object.assign({}, how.ahead, { random });
        for (const k of ['ms', 'rounds']) if (input[k] !== undefined) o[k] = input[k];
        const { rounds, choices } = Search.think(F, side, few, o);
        if (rounds < ENOUGH) pick = evolved(few, choices, best(few, random, how.noise));
        else pick = found(few, choices, random, w => F.turn <= FIRST_TURN && !!w.acts && w.acts.some((x, k) => x && V.me[k] && (x.z && V.me[k].fix.plan.zmove || x.max && !V.me[k].dynamax && V.me[k].fix.plan.dynamax)));
      } else pick = 0;
    }
    if (pick < 0) pick = best(few, random, how.noise);
    return asked.map((r, n) => ({ id: r.id, action: few[pick].sends[n] }));
  }

  function placeOf(F, side, r) {
    const S = F.sides[side], k = S.active.findIndex(i => i >= 0 && S.mons[i].fix.pos === r.pos);
    return k >= 0 ? k : r.slot || 0;
  }

  /* An answer that is always allowed: used if anything above fails, so that a battle never stands still. */
  function plain(asked) {
    const taken = [];
    return asked.map(r => {
      const change = (r.switches || []).find(pos => !taken.includes(pos));
      if (r.kind !== 'switch') {
        const slot = (r.moves || []).find(m => !m.disabled && !(r.dynamaxed && m.max_disabled) && !(m.revive_targets && !m.revive_targets.length));
        if (slot) {
          const action = { type: 'move', slot: slot.slot };
          if (slot.targets && slot.targets.length) action.target = slot.targets[0];
          if (slot.revive_targets && !r.dynamaxed) action.revive_pos = slot.revive_targets[0];
          return { id: r.id, action };
        }
      }
      if (change !== undefined) taken.push(change);
      return { id: r.id, action: { type: 'switch', pos: change === undefined ? 0 : change } };
    });
  }

  const choose = input => answer(input, input.memory || {});
  const quick = input => answer(Object.assign({}, input, { rounds: 0 }), JSON.parse(JSON.stringify(input.memory || {})));

  function answer(input, kept) {
    const side = input.side || 0, asked = (input.requests || []).filter(r => r.side === undefined || r.side === side);
    if (!asked.length) return [];
    try {
      const level = Math.max(0, Math.min(3, input.level === undefined ? 1 : input.level | 0)), state = input.state;
      const memory = See.remember(kept, state, input.messages);
      const doubles = input.format ? input.format === 'doubles' : undefined;
      const F = See.look(state, side, memory, { doubles, level, rules: input.rules, places: places(state, side, asked), special: Array.isArray(input.special) ? input.special[side] : input.special,
        preview: input.rules && input.rules.preview });
      spent(F.sides[side], asked, memory.sides[side]);
      const random = R.dice(R.mix(input.seed === undefined ? 1 : input.seed, state.turn, side, asked.map(r => r.id).join()));
      const own = memory.sides[side], swaps = own.swaps || [0, 0], answers = decide(F, side, asked, level, random, input, swaps);
      api.trouble = null;
      if (answers.length !== asked.length) return plain(asked);
      own.swaps = swaps.slice();
      asked.forEach((r, n) => { const k = placeOf(F, side, r); own.swaps[k] = r.kind === 'switch' ? 0 : Math.max(0, swaps[k] + (answers[n].action.type === 'switch' ? 1 : -1)); });
      return answers;
    } catch (trouble) {
      api.trouble = trouble;
      return plain(asked);
    }
  }

  /* The one Z-Move of a battle is gone when somebody with a crystal for one of its moves may not use it. */
  function spent(S, asked, kept) {
    for (const r of asked) {
      const a = r.kind === 'move' && S.mons.find(m => m.fix.pos === r.pos);
      if (a && r.can_zmove === false && a.fix.may.zmove && a.fix.moves.some((mv, k) => mv && R.left(a, k) > 0 && R.crystalFits(a, mv))) S.zUsed = kept.z = 1;
    }
  }

  /* in which place the only Pokemon of a side stands, as far as the requests tell */
  function places(state, side, asked) {
    const out = [undefined, undefined], one = asked.find(r => r.kind !== 'switch');
    if (one && one.slot !== undefined) out[side] = one.slot;
    const aims = new Set();
    for (const r of asked) for (const m of r.moves || []) for (const t of m.targets || []) aims.add(t);
    if (aims.has('foe1') !== aims.has('foe0')) out[1 - side] = aims.has('foe1') ? 1 : 0;
    return out;
  }

  /* ---- the first Pokemon of a battle ---- */

  /* mine: the team's members; foe: the species of the other side (ids), or nothing if they are not shown. */
  function lead(input) {
    const mine = input.mine || [], count = Math.min(input.size || mine.length, mine.length);
    try {
      const random = R.dice(R.mix(input.seed === undefined ? 1 : input.seed, 'lead')), how = LEVELS[Math.max(0, Math.min(3, input.level === undefined ? 1 : input.level | 0))];
      const doubles = input.format === 'doubles';
      const foes = (input.foe || []).map(f => R.species(R.idOf(f && f.id ? f.id : f))).filter(Boolean);
      const score = mine.map((m, slot) => ({ slot, score: opener(m, foes, doubles) + error(random, how.noise * 1.5) }));
      score.sort((x, y) => y.score - x.score);
      api.trouble = null;
      return score.slice(0, count).map(x => x.slot);
    } catch (trouble) {
      api.trouble = trouble;
      return mine.map((_, slot) => slot).slice(0, count);
    }
  }

  const OPENING = { stealthrock: 0.35, spikes: 0.25, stickyweb: 0.35, toxicspikes: 0.15, fakeout: 0.25, taunt: 0.12, uturn: 0.15, voltswitch: 0.15, tailwind: 0.15,
    spore: 0.25, sleeppowder: 0.12, thunderwave: 0.05, reflect: 0.12, lightscreen: 0.12, auroraveil: 0.12, trickroom: 0.12, followme: 0.15, ragepowder: 0.15 };
  const OPENING_DOUBLES = { fakeout: 0.45, tailwind: 0.4, trickroom: 0.3, followme: 0.25, ragepowder: 0.25, spore: 0.3, stealthrock: 0.05, spikes: 0, stickyweb: 0.05 };
  const OPENING_ABILITY = { intimidate: 0.2, drizzle: 0.25, drought: 0.25, sandstream: 0.2, snowwarning: 0.2, electricsurge: 0.25, grassysurge: 0.25, psychicsurge: 0.25,
    mistysurge: 0.15, prankster: 0.1, magicbounce: 0.1 };
  /* how good a member is at the start of a battle, against the foes known */
  function opener(m, foes, doubles) {
    const sp = R.species(R.idOf(m.id));
    if (!sp) return 0;
    const moves = (m.moves || []).map(id => R.move(R.idOf(id))).filter(Boolean);
    let v = 0;
    for (const mv of moves) v += (doubles && OPENING_DOUBLES[mv.id] !== undefined ? OPENING_DOUBLES[mv.id] : OPENING[mv.id]) || 0;
    v = Math.min(v, 0.6) + (OPENING_ABILITY[R.idOf(m.ability)] || 0) + sp.stats[5] / 700;
    if (/ite[xyz]?$/.test(R.idOf(m.item)) && R.idOf(m.item) !== 'eviolite') v -= 0.08;
    if (moves.some(mv => mv.fx.me && !mv.kind)) v -= 0.05;
    for (const foe of foes) {
      let ours = 0, theirs = 0;
      for (const mv of moves) if (mv.kind) {
        let e = 1;
        for (const t of foe.types) e *= R.against(mv.type, t);
        ours = Math.max(ours, e * (sp.types.includes(mv.type) ? 1.5 : 1) * Math.min(mv.power || 60, 130) / 90);
      }
      for (const t of foe.types) { let e = 1; for (const own of sp.types) e *= R.against(t, own); theirs = Math.max(theirs, e * 1.5); }
      v += (Math.min(3, ours) - Math.min(4, theirs)) * 0.35 / foes.length;
    }
    return v;
  }

  const api = { choose, quick, lead, trouble: null };
  if (node) module.exports = api; else root.OrreAI = api;
})(typeof globalThis === 'object' ? globalThis : this);
