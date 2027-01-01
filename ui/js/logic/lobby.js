/* The lobby of an online battle: what both players see and decide before and between their battles.
 *
 * A pure state machine: it knows nothing of the page, the game or the network. Each player's game runs one, and so does
 * every spectator's. It says what to send, takes what comes, and says when a battle starts, the same battle in every game.
 *
 *   const lobby = OrreLobby.create({ side, code, seed, names, room, parties, trainer, stages, data, saved, waits });
 *   lobby.on('send', message => ...)           to the other games
 *        .on('change', () => draw(lobby.view()))
 *        .on('go', battle => ...)              start this battle
 *        .open();                              says hello
 *   lobby.input({ do: 'ready' });              what this player does (DO below)
 *   lobby.receive(from, message);              what a player's game says (HEAR below)
 *   lobby.net('lost');                         what the room says: lost, back, left, closed
 *   lobby.over({ winner, reason, turns });     how the battle went here
 *   lobby.tick();                              a few times a second
 *
 * How a battle comes about. Each player owns what they bring (trainer, team, the stage they name). The host owns the
 * rules, and the guest can ask for others. A player who is ready sends only a fingerprint of what they bring. Once both
 * are ready for the same rules the host's game opens a round: both show what they bring, checked against the fingerprint.
 * With team preview both choose who fights, again a fingerprint first, and the choice once both have chosen. From all
 * that, the rules and the shared seed each game makes the battle by itself and says its fingerprint; the battle starts
 * when both are the same. A battle that was begun this way is begun in both games.
 *
 * A host who still waits for somebody has a lobby too (`waits`): what is chosen in it goes into the room's lobby later.
 *
 * If the other game never answers, both play a plain battle instead: the parties and the rules of the launcher, made by
 * the game itself (`go` with `plain`).
 *
 * Messages are numbered: one that comes twice is dropped, one that is missing is asked for again. */
(function (root) {
  'use strict';

  const VERSION = 1;
  const SIDES = [0, 1];
  const TIMES = {
    answer: 10000,      // ms: a game that is there but doesn't answer gets a plain battle
    silence: 60000,     // ms: and so does one that never says a word (it may only be slow to start)
    choice: 90000,      // ms to choose who fights
    settle: 1000        // ms without a word before a spectator's battle starts: the next one may be on its way already
  };
  const ASK_AGAIN = [5000, 10000];   // ms of waiting before the other game is asked for what it said last, and before each time after that
  const FLUSH = 250;    // ms a change waits for the next, so that stepping through a list sends one message
  const KEPT = 64;      // sent messages kept, to send again
  const EVENING = 900000;   // ms after which a room without a code is another one than the last
  const SAYINGS = ['Hello!', 'Good luck!', 'One moment, please.', 'I\'m ready!', 'Nice team!', 'That was close!',
    'Well played!', 'One more?', 'Another stage?', 'Other teams?', 'Thank you!', 'I have to go. See you!'];
  const SAY = { every: 1500, burst: 5, window: 20000 };
  const GIVEN_UP = ['parted', 'failed', 'left'];    // ends of a battle that doesn't count: the games no longer agreed, one couldn't start it, or one has gone
  const KINDS = ['party', 'own', 'random'];   // a player's team: the launcher's party, one of the Team Builder, or one by chance

  // The rules a room can have, and the usual ones.
  const RULES = {
    format: ['singles', 'doubles'],
    pick: [1, 2, 3, 4, 5, 6],            // how many of the team fight
    preview: [true, false],              // both see the teams and choose; without it the first of the team fight
    level: [50, 100, 0],                 // 0: each as it is
    mega: [true, false], zmove: [true, false], dynamax: [true, false],
    legends: [true, false],              // legendary Pokemon allowed
    items: [true, false],                // each item only once in a team
    turn: [0, 30, 45, 60, 90],           // seconds for each choice, 0: no limit
    stage: ['new', 'one', 'each'],       // another one each battle, the one in `arena`, or each player names one
    teams: ['own', 'random']
  };
  const USUAL = { format: 'singles', pick: 3, preview: true, level: 50, mega: true, zmove: true, dynamax: true, legends: true, items: false,
    turn: 0, stage: 'new', teams: 'own', arena: 0, bgm: 0 };
  const allowed = (key, value) => RULES[key] ? RULES[key].includes(value) : (key === 'arena' || key === 'bgm') && Number.isInteger(value) && value >= 0 && value < 65536;

  // `rules` with those of `changes` that can be. A double battle needs two Pokemon a side, and usually has four.
  function changed(rules, changes) {
    const next = Object.assign({}, rules);
    for (const [key, value] of Object.entries(changes || {})) if (allowed(key, value)) next[key] = value;
    const usual = { singles: 3, doubles: 4 };
    if (next.format !== rules.format && next.pick === usual[rules.format] && !allowed('pick', changes.pick)) next.pick = usual[next.format];
    if (next.format === 'doubles') next.pick = Math.max(2, next.pick);
    return next;
  }
  // The rules a room starts with: as its host made it in the launcher.
  function roomRules(room) {
    const seconds = Number(room.turn) || 0, limits = RULES.turn.filter(Boolean);
    return changed(USUAL, { format: room.double ? 'doubles' : 'singles', pick: Number(room.size), level: Number(room.level),
      turn: seconds ? limits.find(limit => limit >= seconds) || limits[limits.length - 1] : 0 });
  }
  const difference = (from, to) => Object.fromEntries(Object.entries(to).filter(([key, value]) => from[key] !== value));

  /* ---- fingerprints and chance ---- */

  // The same text for equal objects, in whatever order their keys were made.
  function canonical(value) {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (value && typeof value === 'object')
      return '{' + Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
    return JSON.stringify(value === undefined ? null : value);
  }

  const PRIMES = [];
  for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every(prime => n % prime)) PRIMES.push(n);
  const fraction = x => Math.floor((x - Math.floor(x)) * 0x100000000) | 0;
  const ROUND = PRIMES.map(prime => fraction(Math.cbrt(prime))), START = PRIMES.slice(0, 8).map(prime => fraction(Math.sqrt(prime)));
  // SHA-256, as hex: nobody can find another text with the same one.
  function sha256(text) {
    const bytes = Array.from(new TextEncoder().encode(text)), bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bits / 2 ** (8 * i)) & 255);
    const state = START.slice(), w = new Int32Array(64), turn = (x, n) => x >>> n | x << 32 - n;
    for (let at = 0; at < bytes.length; at += 64) {
      for (let i = 0; i < 16; i++) w[i] = bytes[at + i * 4] << 24 | bytes[at + i * 4 + 1] << 16 | bytes[at + i * 4 + 2] << 8 | bytes[at + i * 4 + 3];
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        w[i] = w[i - 16] + (turn(a, 7) ^ turn(a, 18) ^ a >>> 3) + w[i - 7] + (turn(b, 17) ^ turn(b, 19) ^ b >>> 10);
      }
      let [a, b, c, d, e, f, g, h] = state;
      for (let i = 0; i < 64; i++) {
        const one = h + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + (e & f ^ ~e & g) + ROUND[i] + w[i] | 0;
        const two = (turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
        h = g; g = f; f = e; e = d + one | 0; d = c; c = b; b = a; a = one + two | 0;
      }
      [a, b, c, d, e, f, g, h].forEach((x, i) => { state[i] = state[i] + x | 0; });
    }
    return state.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const sum = value => sha256(canonical(value)).slice(0, 16);
  // A fingerprint of what is told later. The salt keeps the few possible choices from being tried one by one.
  const seal = (salt, text) => sha256(salt + '\n' + text).slice(0, 32);
  function newSalt() {
    const words = new Uint32Array(4);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(words);
    else for (let i = 0; i < 4; i++) words[i] = Math.floor(Math.random() * 0x100000000);
    return Array.from(words, word => word.toString(16).padStart(8, '0')).join('');
  }
  // Numbers by chance, from a seed and a word: the same ones in every game.
  const number = (seed, word) => parseInt(sha256(seed + ' ' + word).slice(0, 8), 16);
  const dice = (seed, word, below) => Math.floor(number(seed, word) / 0x100000000 * below);
  function shuffled(list, seed) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = dice(seed, 'shuffle ' + i, i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }

  /* ---- teams and stages in messages ---- */

  const clean = (text, most) => String(text === undefined || text === null ? '' : text).replace(/[|\n]/g, ' ').slice(0, most || 24);
  // A Pokemon a line, its fields in this order.
  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const FIELDS = ['id', 'name', 'level', 'item', 'ability', 'nature', 'gender', 'shiny', 'moves', 'evs', 'ivs'];
  function pack(members) {
    return members.slice(0, 6).map(member => FIELDS.map(field => {
      const value = member[field];
      return field === 'shiny' ? (value ? '1' : '') : Array.isArray(value) ? value.slice(0, 6).map(each => clean(each)).join(' ') : clean(value);
    }).join('|')).join('\n');
  }
  function unpack(text) {
    if (!text || text.length > 3000) return [];
    return text.split('\n').slice(0, 6).map(line => {
      const parts = line.split('|'), of = field => parts[FIELDS.indexOf(field)] || '';
      const member = { id: of('id'), shiny: of('shiny') === '1', moves: of('moves').split(' ').filter(Boolean).slice(0, 4) };
      for (const field of ['name', 'item', 'ability', 'nature', 'gender']) if (of(field)) member[field] = of(field);
      if (of('level')) member.level = Math.min(100, Math.max(1, parseInt(of('level'), 10) || 50));
      for (const field of ['evs', 'ivs']) {
        const values = of(field).split(' ').map(Number);
        if (values.length === 6 && values.every(value => Number.isInteger(value) && value >= 0 && value <= 255)) member[field] = values;
      }
      return member;
    });
  }
  // The launcher's parties as the game tells them, in its own numbers (`net_state`), as members of a team.
  function party(list, data) {
    const number = kind => new Map(data.list(kind).map(([id, entry]) => [entry.engine, id])), moves = number('moves'), items = number('items');
    const species = new Map(data.list('species').map(([id, entry]) => [entry.engine.row + '.' + entry.engine.form, id])), six = values => STATS.map(stat => values[stat]);
    return list.map(one => {
      const id = species.get(one.species + '.' + one.form) || species.get(one.species + '.0'), known = data.species(id);
      return known && { id, name: '', level: one.level, item: items.get(one.item) || null, ability: known.abilities[one.ability] || known.abilities[0], nature: data.toId(one.nature), gender: one.gender,
        shiny: one.shiny, moves: one.moves.map(move => moves.get(move)).filter(Boolean), evs: six(one.evs), ivs: six(one.ivs) };
    }).filter(Boolean);
  }
  // [5, 7, 8, 9] as "5,7-9", and back
  function ranged(ids) {
    const out = [];
    for (let i = 0; i < ids.length; i++) {
      const from = ids[i];
      while (ids[i + 1] === ids[i] + 1) i++;
      out.push(from === ids[i] ? String(from) : from + '-' + ids[i]);
    }
    return out.join(',');
  }
  function ranges(text) {
    const out = new Set();
    for (const part of clean(text, 600).split(',')) {
      const [from, to] = part.split('-').map(part => part === '' ? NaN : Number(part));
      if (Number.isInteger(from) && from >= 0) for (let id = from; id <= Math.min(to || from, from + 1023); id++) out.add(id);
    }
    return [...out].sort((a, b) => a - b);
  }

  /* ---- the lobby ---- */

  function create(options) {
    const me = options.side === 0 || options.side === 1 ? options.side : null, watching = me === null, they = watching ? null : 1 - me;
    const teams = options.teams || root.OrreTeams, random = options.random || root.OrreRandom;
    const now = options.now || (() => root.performance.now()), times = Object.assign({}, TIMES, options.times);
    const seed = Number(options.seed) >>> 0;
    const names = SIDES.map(side => String((options.names || [])[side] || '').replace(/_/g, ' ').replace(/[^ -~]/g, '').trim().slice(0, 10) || ['HOST', 'GUEST'][side]);
    const parties = SIDES.map(side => ((options.parties || [])[side] || []).slice(0, 6));
    const stages = (options.stages || []).slice().sort((a, b) => a - b);
    // The launcher starts the program again when somebody comes into a waiting host's room, and for each game of a set (best
    // of 3 or 5). The room is the same then, and the evening goes on: `set` is the number of the launcher's game. Not every
    // start says the room's code. Without it, it is the same players a little later, with the same rules of the launcher.
    const date = options.date || Date.now, room = JSON.stringify(options.room || {}), kept = options.saved || {};
    const same = kept.code && options.code ? kept.code === options.code
      : kept.side === me && date() - kept.at < EVENING && (kept.waits || (kept.names === names.join('/') && kept.room === room));
    const saved = same ? kept : {}, code = options.code || saved.code || '';
    let set = (saved.set || 0) + (options.waits ? 0 : 1), evening = saved.evening || '';   // (evening: its mark, the same in both games)

    let phase = options.waits ? 'wait' : 'meet';   // wait, meet, lobby, open, choose, check, battle, left
    let rules = changed(roomRules(options.room || {}), saved.rules), revision = 1;
    const players = SIDES.map(side => ({ here: false, trainer: '', stages: null, data: '', kind: 'party', size: parties[side].length, fits: true, stage: 0 }));
    let team = { kind: 'party', name: '', members: watching ? [] : parties[me] }, problems = [];   // this player's
    const ready = [null, null];          // of a player who is ready: { commit, revision }
    let mine = null;                     // and what is behind this player's fingerprint: { salt, trainer, stage, text }
    let ask = null;                      // the rules the guest would like: { id, set }
    let round = null, rounds = 0;        // the battle being made, and how many times the host's game has begun one
    let games = (saved.games || []).slice();   // the evening's battles that count: { n, winner, reason, arena }
    let before = games.length;           // those of the set's games before this one
    let next = games.reduce((most, game) => Math.max(most, game.n), 0) + 1;   // the number of the next battle
    let playing = null, last = null;     // the battle that runs: { n, arena }, and how the last one ended
    const results = {};                  // each battle's end as both games saw it
    let sayings = [], said = [], lost = false, plainOffered = false, plainPlayed = false, leaving = null;
    const began = now();

    if (!watching) {
      Object.assign(players[me], { here: true, trainer: clean(options.trainer, 40), stages, data: clean(options.data), evening });
      if (saved.team && saved.team.kind !== 'party') team = saved.team;
      if (saved.trainer) players[me].trainer = saved.trainer;
      if (stages.includes(saved.stage)) players[me].stage = saved.stage;
    }

    const listeners = {};
    const tell = (name, value) => { for (const listen of listeners[name] || []) listen(value); };
    const change = () => tell('change');
    const notice = (text, kind) => tell('notice', { text, kind: kind || 'info' });

    /* ---- messages: each once, and in order ---- */

    let sent = 0, dirty = {}, dirtyAt = 0;
    const log = [], got = [0, 0], held = [{}, {}];
    let early = [], after = [];          // a spectator's: messages of a round, or from after a battle, it has not come to yet
    let heardAt = 0, quietFrom = began, waitFrom = began, asked = 0;

    function send(t, fields) {
      if (watching || phase === 'left' || phase === 'wait') return;
      flush();
      const message = Object.assign({ q: ++sent, t }, fields);
      log.push(message);
      if (log.length > KEPT) log.shift();
      tell('send', message);
    }
    // The rules and what this player shows go out a moment later, only the newest of each, and always before anything else.
    function later(what) { dirty[what] = true; dirtyAt = now(); }
    function flush() {
      const what = dirty, player = players[me];
      dirty = {};
      if (what.rules) send('ru', { r: revision, s: rules });
      if (what.me) send('me', { tr: player.trainer, tk: player.kind, ts: player.size, ok: player.fits, sg: player.stage });
    }
    const askAgain = () => tell('send', { t: 're', a: got[they] });

    function receive(from, message) {
      if (!message || typeof message !== 'object' || (from !== 0 && from !== 1) || from === me || phase === 'left') return;
      quietFrom = now();
      heardAt = heardAt || quietFrom;
      if (message.t === 're') {
        if (!watching) for (const each of log) if (each.q > message.a) tell('send', each);
        return;
      }
      if (!Number.isInteger(message.q) || message.q <= got[from]) return;
      const hole = message.q > got[from] + 1 && !Object.keys(held[from]).length;
      held[from][message.q] = message;
      if (hole && !watching) askAgain();
      deliver(from);
    }
    function deliver(from) {
      while (held[from][got[from] + 1]) {
        const message = held[from][++got[from]];
        delete held[from][got[from]];
        waitFrom = now();
        asked = 0;
        take(from, message);
      }
    }
    function take(from, message) {
      // a spectator's game may still show a battle that the players have finished: what came after it waits for its end
      if (watching && playing) { after.push([from, message]); return; }
      if (phase === 'left' || !Object.prototype.hasOwnProperty.call(HEAR, message.t)) return;
      if (Number.isInteger(message.k) && message.t !== 'rn' && message.k > rounds) { early.push([from, message]); return; }
      HEAR[message.t](from, message);
      if (message.t === 'rn') for (const [side, each] of early.splice(0)) take(side, each);
      change();
    }
    const inRound = message => Boolean(round) && message.k === round.k;

    const HEAR = {
      // hello
      hi(from, m) {
        if (m.v !== VERSION) { notice(names[from] + ' has another version of the simulator. Both need the same one.', 'warn'); return; }
        Object.assign(players[from], { here: true, trainer: clean(m.tr, 40), stages: ranges(m.ar), data: clean(m.da), evening: clean(m.e, 12) });
        next = Math.max(next, Number(m.n) || 1);
        if (!watching && players[from].data !== players[me].data) notice('The two games were built from different files. If a battle does not start, build both again.', 'warn');
        if (phase !== 'meet' || !players[0].here || !players[1].here) return;
        phase = 'lobby';
        // an evening goes on if both remember the same one; otherwise it begins here
        if (!players[0].evening || players[0].evening !== players[1].evening) { evening = String(seed); games = []; before = 0; set = next = 1; }
        plainOffered = false;
        keep();
        tell('met');
      },
      // what a player shows
      me(from, m) {
        Object.assign(players[from], { trainer: clean(m.tr, 40), kind: KINDS.includes(m.tk) ? m.tk : 'own', size: Number(m.ts) || 0, fits: Boolean(m.ok), stage: Number(m.sg) || 0 });
      },
      // the rules, from the host
      ru(from, m) {
        if (from !== 0 || !Number.isInteger(m.r)) return;
        const old = rules;
        rules = changed(USUAL, m.s);
        revision = m.r;
        if (ask && !Object.keys(difference(rules, changed(rules, ask.set))).length) ask = null;
        if (me === 1) {
          fit();
          if (ready[1]) { unready(); notice('The rules have changed.'); }
        }
        tell('rules', Object.keys(difference(old, rules)));
      },
      // the guest would like other rules, and the host says no (yes: the rules change)
      ask(from, m) {
        if (from !== 1 || phase !== 'lobby') return;
        const wish = difference(rules, changed(rules, m.s));
        ask = Object.keys(wish).length ? { id: m.a, set: wish } : null;
        if (ask) tell('ask', wish);
      },
      no(from, m) {
        if (from !== 0 || !ask || ask.id !== m.a) return;
        ask = null;
        if (me === 1) notice(names[0] + ' would rather not.');
      },
      // ready, or not any more
      rd(from, m) {
        ready[from] = m.c ? { commit: String(m.c), revision: m.r } : null;
        if (me === 0) openRound();
      },
      // the host's game begins a round
      rn(from, m) {
        if (from !== 0 || !Number.isInteger(m.k) || !Array.isArray(m.c)) return;
        rounds = m.k;
        if (me === 1 && !(phase === 'lobby' && ready[1] && ready[1].commit === m.c[1])) {   // not ready any more
          ready[0] = null;
          send('cx', { k: m.k, y: 'back' });
        } else begin(m.n, m.c);
      },
      // what a player brings
      tm(from, m) {
        if (!inRound(m) || round.open[from]) return;
        const open = { salt: String(m.s), trainer: clean(m.tr, 40), stage: Number(m.sg) || 0, text: String(m.m) };
        if (sealOf(open) !== round.commit[from]) { cancel('seal'); return; }
        round.open[from] = open;
        step();
      },
      // the fingerprint of who fights, and who fights
      pk(from, m) { if (inRound(m) && !round.picked[from]) { round.picked[from] = String(m.c); step(); } },
      pr(from, m) {
        if (!inRound(m) || round.order[from]) return;
        const order = Array.isArray(m.o) ? m.o : [];
        if (seal(m.s, order.join(' ')) !== round.picked[from]) { cancel('seal'); return; }
        round.order[from] = order;
        step();
      },
      // the fingerprint of the battle
      go(from, m) { if (inRound(m)) { round.go[from] = String(m.h); step(); } },
      // the round is off
      cx(from, m) { if (inRound(m)) back(m.y, from); },
      // how a battle ended
      rs(from, m) { result(from, Number(m.n), m.w === 0 || m.w === 1 ? m.w : null, clean(m.y)); },
      say(from, m) { if (SAYINGS[m.i]) heard(from, m.i); },
      // a plain battle, without the lobby
      pl(from, m) { const n = Number(m.n); if (n && !playing && !(results[n] && results[n][me])) plainBattle(n); },
      // leaving, and on to the next game of the launcher's set
      by(from) { gone(names[from] + ' has left the room.'); },
      nx() { gone('', true); }
    };

    /* ---- ready ---- */

    const sealOf = open => seal(open.salt, [open.trainer, open.stage, open.text].join('\n'));
    // a team as it fights by these rules
    const brought = text => unpack(text).map(member => Object.assign({}, teams.fix(member), rules.level ? { level: rules.level } : {}));
    // What is wrong with a team by these rules. A launcher's party was checked by the launcher: only what this room's rules add counts.
    function wrong(text, side) {
      const members = brought(text), asked = { format: rules.format, legends: rules.legends, itemClause: rules.items };
      if (!members.length) return [{ slot: null, text: 'Choose a team first.' }];
      if (rules.format === 'doubles' && members.length < 2) return [{ slot: null, text: 'A double battle needs two Pokémon.' }];
      if (text !== pack(parties[side])) return teams.check({ members }, asked);
      const same = each => each.slot + each.text, anyway = teams.check({ members }, { format: rules.format, speciesClause: false }).map(same);
      return teams.check({ members }, Object.assign(asked, { speciesClause: false })).filter(each => !anyway.includes(same(each)));
    }
    function fit() {
      const player = players[me], kind = rules.teams === 'random' ? 'random' : team.kind;
      problems = kind === 'random' || (phase === 'wait' && kind === 'party') ? [] : wrong(pack(team.members), me);   // (the launcher tells its parties only with the battle)
      const shown = { kind, size: kind === 'random' ? 6 : team.members.length, fits: !problems.length };
      if (Object.keys(difference(player, Object.assign({}, player, shown))).length) { Object.assign(player, shown); later('me'); }
    }
    function unready() {
      if (!ready[me]) return;
      ready[me] = mine = null;
      send('rd', { c: '', r: revision });
    }
    // the host's game alone begins a round, so that there is one place where the two readies meet
    function openRound() {
      if (phase !== 'lobby' || !SIDES.every(side => ready[side] && ready[side].revision === revision)) return;
      const commit = ready.map(each => each.commit), n = next;
      send('rn', { k: ++rounds, n, c: commit });
      begin(n, commit);
    }

    /* ---- a round: from both ready to the battle ---- */

    function begin(n, commit) {
      round = { k: rounds, n, commit, open: [null, null], picked: ['', ''], own: null, order: [null, null], go: ['', ''], seed: 0, arena: 0, teams: null, until: 0, battle: null, sum: '' };
      phase = 'open';
      ask = null;
      if (watching) return;
      round.open[me] = mine;
      send('tm', { k: round.k, s: mine.salt, tr: mine.trainer, sg: mine.stage, m: mine.text });
      step();
    }
    // The round goes on as far as it can with what has come. (Each step may end it, back in the lobby.)
    function step() {
      if (phase === 'open' && round.open[0] && round.open[1]) show();
      if (phase === 'choose' && round.own && round.picked[0] && round.picked[1] && !round.order[me]) {
        round.order[me] = round.own.order;
        send('pr', { k: round.k, s: round.own.salt, o: round.own.order });
      }
      if (phase === 'choose' && round.order[0] && round.order[1]) make();
      if (phase === 'check' && round.go[0] && round.go[1]) start();
    }

    // both have shown what they bring: the stage, the teams, and who of them fights
    function show() {
      const [host, guest] = round.open;
      round.seed = number(seed, [round.n, host.salt, guest.salt].join(' '));
      round.arena = stage();
      round.teams = round.open.map((open, side) => open.text ? brought(open.text)
        : random.team({ format: rules.format, size: 6, level: rules.level || 50, legends: rules.legends, mega: rules.mega, zmove: rules.zmove, dynamax: rules.dynamax, seed: number(round.seed, 'team ' + side) }));
      const bad = SIDES.find(side => round.open[side].text && wrong(round.open[side].text, side).length);
      if (bad !== undefined) { cancel('team', bad); return; }
      phase = 'choose';
      round.until = now() + times.choice;
      if (!rules.preview) round.order = SIDES.map(side => filled([], side));
    }
    const common = () => { const [host, guest] = players.map(player => player.stages || stages); return host.filter(id => guest.includes(id)); };
    // The host's stage, one of the two that were named, or the next of all of them in an order of this room's own: none comes
    // twice before all have been seen.
    function stage() {
      const all = common(), named = rules.stage === 'one' ? rules.arena : rules.stage === 'each' ? round.open[dice(round.seed, 'whose stage', 2)].stage : 0;
      return all.includes(named) ? named : shuffled(all, seed)[(round.n - 1) % all.length] || 0;
    }

    const wanted = side => Math.min(rules.pick, round.teams[side].length);
    const filled = (order, side) => order.concat(round.teams[side].map((_, slot) => slot).filter(slot => !order.includes(slot))).slice(0, wanted(side));
    const fighters = (order, side) => order.length === wanted(side) && order.every((slot, i) => Number.isInteger(slot) && slot >= 0 && slot < round.teams[side].length && order.indexOf(slot) === i);
    function choose(some) {
      if (phase !== 'choose' || round.own) return;
      const order = filled(some, me);
      if (!fighters(order, me)) return;
      round.own = { salt: newSalt(), order };
      round.picked[me] = seal(round.own.salt, order.join(' '));
      send('pk', { k: round.k, c: round.picked[me] });
      step();
    }

    // the battle, made alike in every game
    function make() {
      if (!SIDES.every(side => fighters(round.order[side], side))) { cancel('seal'); return; }
      phase = 'check';
      round.battle = {
        tag: 'online', n: round.n, format: rules.format, seed: round.seed, arena: round.arena, bgm: rules.bgm, names, trainers: round.open.map(open => open.trainer),
        rules: { mega: rules.mega, zmove: rules.zmove, dynamax: rules.dynamax, turnSeconds: rules.turn },
        teams: SIDES.map(side => round.order[side].map(slot => teams.toBattle(round.teams[side][slot])))
      };
      round.sum = sum(round.battle);
      if (!watching) round.go[me] = round.sum;
      send('go', { k: round.k, h: round.sum });
    }
    function start() {
      if (round.go.some(each => each !== round.sum)) {
        back('sum');
        plainOffered = true;
        notice('The two games do not make the same battle. Both need the same version, built from the same files.', 'warn');
      } else if (!watching) play(round.battle);   // (a spectator's: tick)
    }
    function play(battle) {
      phase = 'battle';
      playing = { n: battle.n, arena: battle.arena || 0 };
      next = battle.n + 1;
      ready[0] = ready[1] = mine = round = ask = last = null;
      tell('go', Object.assign({}, battle, { sides: SIDES.map(side => side === me ? 'human' : 'remote'), level: [0, 0] }));
    }
    // both launcher parties by the launcher's rules: the game makes this battle by itself, alike in both
    function plainBattle(n) {
      plainPlayed = true;
      send('pl', { n });
      play({ tag: 'online', n, plain: true });
    }

    // this game ends the round: the player's wish, or something in it is wrong (with `side`'s team)
    function cancel(why, side) {
      send('cx', { k: round.k, y: why });
      back(why, side === undefined ? me : side);
    }
    function back(why, side) {
      for (const each of SIDES) if (ready[each] && ready[each].commit === round.commit[each]) ready[each] = null;   // (a newer one stays)
      mine = null;
      round = null;
      phase = 'lobby';
      if (why === 'team') notice((side === me ? 'Your' : names[side] + '\'s') + ' team does not fit the rules.', 'warn');
      else if (why === 'seal') notice('Something in this battle did not match. Try again.', 'warn');
      else if (why === 'back' && side !== me) notice(names[side] + ' went back to the lobby.');
    }

    /* ---- after a battle ---- */

    // how it ended here: { winner: 0, 1 or null, reason, turns }
    function over(end) {
      if (!playing) return;
      const { n, arena } = playing, winner = end.winner === 0 || end.winner === 1 ? end.winner : null, reason = end.reason || 'won', counts = !GIVEN_UP.includes(reason);
      playing = null;
      last = { n, winner, reason, turns: end.turns || 0, arena, counts };
      if (counts) games.push({ n, winner, reason, arena });
      phase = players[0].here && players[1].here ? 'lobby' : 'meet';
      waitFrom = now();
      send('rs', { n, w: winner, y: reason });
      if (!watching) result(me, n, winner, reason);
      keep();
      for (const [from, message] of after.splice(0)) take(from, message);
      if (leaving && phase !== 'left') gone(leaving.text, leaving.next);
      change();
    }
    function result(from, n, winner, reason) {
      const both = results[n] = results[n] || [null, null], arena = round && round.n === n ? round.arena : 0, at = games.findIndex(game => game.n === n);
      both[from] = { winner, reason };
      if (watching && round && round.n === n) back('seen');   // over before this game came to it
      if (!both[0] || !both[1]) return;
      next = Math.max(next, n + 1);
      if (both[0].winner !== both[1].winner) {
        if (at >= 0) games.splice(at, 1);
        if (last && last.n === n) last.counts = false;
        notice('The two games saw different ends. That battle does not count.', 'warn');
        keep();
      } else if (watching && at < 0 && !both.some(each => GIVEN_UP.includes(each.reason))) games.push({ n, winner, reason, arena });
    }
    const score = from => SIDES.map(side => games.slice(from).filter(game => game.winner === side).length);
    const keep = () => {
      if (!watching) tell('keep', { code, side: me, names: names.join('/'), room, at: date(), waits: phase === 'wait', evening, set, rules, games: games.slice(-200),
        team: team.kind === 'party' ? { kind: 'party' } : team, trainer: players[me].trainer, stage: players[me].stage });
    };

    // The room is left. The launcher hears who won most of the battles since this program started, if any counted, and goes on
    // with the next game of a set; without a result (`broken`) the set ends, too.
    function gone(text, onward, broken) {
      if (playing) { leaving = { text, next: onward }; return; }   // (the battle comes to its end first)
      const [host, guest] = score(before);
      keep();
      phase = 'left';
      round = ask = null;
      lost = false;
      if (text) notice(text);
      tell('left', { text, next: Boolean(onward), played: games.length > before && !broken, winner: host > guest ? 0 : guest > host ? 1 : null });
    }
    function net(state) {
      if (phase === 'left') return;
      if (phase === 'wait') { keep(); return; }   // somebody has come: the launcher starts the program again
      if (state === 'lost' || state === 'back') {
        lost = state === 'lost';
        waitFrom = now();
        asked = 0;
        if (!lost && !watching) askAgain();
      } else if (state === 'left') {      // (without a goodbye: a closed game, or a connection that broke, and that may be this player's own)
        gone(watching ? 'A player has left the room.' : lost ? names[they] + '\'s connection did not come back.' : 'The connection to ' + names[they] + ' has ended.');
      }
      else if (state === 'closed') { playing = null; gone('The room is closed.'); }
      change();
    }

    /* ---- what players do ---- */

    function heard(from, i) {
      const saying = { from, i, text: SAYINGS[i] };
      sayings = sayings.concat(saying).slice(-12);
      tell('say', saying);
    }
    const wish = action => difference(rules, changed(rules, action.set || { [action.key]: action.value }));
    const DO = {
      // the host: other rules, { key, value } or { set: { ... } }
      rule(action) {
        const news = wish(action);
        if (me !== 0 || (phase !== 'lobby' && phase !== 'wait') || !Object.keys(news).length) return;
        rules = Object.assign({}, rules, news);
        revision++;
        if (ask && !Object.keys(wish(ask)).length) ask = null;
        later('rules');
        fit();
        unready();
        keep();
      },
      // the guest: would like other rules; and the host's answer, { ok }
      ask(action) {
        const news = wish(action);
        if (me !== 1 || phase !== 'lobby' || !Object.keys(news).length) return;
        ask = { id: sent + 1, set: news };
        send('ask', { a: ask.id, s: news });
      },
      answer(action) {
        if (me !== 0 || !ask) return;
        const { id, set } = ask;
        ask = null;
        if (action.ok) DO.rule({ set }); else send('no', { a: id });
      },
      // { team: { kind: 'party', 'own' or 'random', name, members } }
      team(action) {
        const { kind, name, members } = action.team;
        if (!['lobby', 'meet', 'wait'].includes(phase)) return;
        unready();
        team = { kind, name: name || '', members: kind === 'own' ? members.slice(0, 6) : kind === 'party' ? parties[me] : [] };
        fit();
        keep();
      },
      trainer(action) { unready(); players[me].trainer = clean(action.id, 40); later('me'); keep(); },
      // the stage this player would like where each names one, 0 for any
      stage(action) { if (!action.id || stages.includes(action.id)) { unready(); players[me].stage = action.id || 0; later('me'); keep(); } },
      ready() {
        if (phase !== 'lobby' || ready[me]) return;
        fit();
        if (problems.length) { notice(problems[0].text, 'warn'); return; }
        mine = { salt: newSalt(), trainer: players[me].trainer, stage: players[me].stage, text: players[me].kind === 'random' ? '' : pack(team.members) };
        ready[me] = { commit: sealOf(mine), revision };
        send('rd', { c: ready[me].commit, r: revision });
        if (me === 0) openRound();
      },
      wait() { if (phase === 'lobby') unready(); },
      // { order: [slots] }: who fights, the first of them first; missing ones are filled up
      choose(action) { choose(action.order); },
      // back to the lobby: possible until this game has said the battle's fingerprint
      back() { if (phase === 'open' || phase === 'choose') cancel('back'); },
      // { i }: one of the ready-made greetings
      say(action) {
        const time = now();
        said = said.filter(at => time - at < SAY.window);
        if (!SAYINGS[action.i] || phase === 'meet' || said.length >= SAY.burst || (said.length && time - said[said.length - 1] < SAY.every)) return;
        said.push(time);
        send('say', { i: action.i });
        heard(me, action.i);
      },
      plain() { if (plainOffered && (phase === 'meet' || phase === 'lobby')) plainBattle(next); },
      // the next game of the launcher's set, once this one has a result
      next() { if (set > 1 && phase === 'lobby' && games.length > before) { send('nx', {}); gone('', true); } },
      // { set: true }: and out of the launcher's set
      leave(action) { if (!playing) { send('by', {}); gone('', false, Boolean(action.set)); } }
    };
    function input(action) {
      if (!Object.prototype.hasOwnProperty.call(DO, action.do) || phase === 'left' || (action.do !== 'leave' && (lost || watching))) return;
      DO[action.do](action);
      change();
    }

    /* ---- time ---- */

    function tick() {
      const time = now();
      if (phase === 'left') return;
      if (Object.keys(dirty).length && time - dirtyAt >= FLUSH) flush();
      if (watching) {
        if (playing) return;
        // a spectator's game can't ask for what it missed: it goes on with what it has
        if (time - quietFrom >= 3 * times.settle) for (const from of SIDES) {
          const numbers = Object.keys(held[from]).map(Number);
          if (numbers.length) { got[from] = Math.min(...numbers) - 1; deliver(from); }
        }
        if (phase === 'check' && round.go[0] && round.go[1] && time - quietFrom >= times.settle) {
          if (results[round.n]) back('seen'); else play(round.battle);
          change();
        }
        return;
      }
      if (lost || playing) return;
      if (phase === 'meet') {
        if (!plainOffered && time - began >= times.answer) { plainOffered = true; change(); }
        if (!plainPlayed && (heardAt ? time - heardAt >= times.answer : time - began >= times.silence)) { plainBattle(next); change(); return; }
      }
      if (phase === 'choose' && !round.own && time >= round.until) { choose([]); change(); }
      // the room loses nothing, but no battle should hang on that
      const waits = ['meet', 'open', 'check'].includes(phase) || (phase === 'choose' && round.own) || (phase === 'lobby' && ready[me]) || Object.keys(held[they]).length;
      if (waits && time - waitFrom >= ASK_AGAIN[Math.min(asked, ASK_AGAIN.length - 1)]) { asked++; waitFrom = time; askAgain(); }
    }

    /* ---- what a screen shows ---- */

    // of the other player's Pokemon only what a team preview shows
    const seen = member => ({ id: member.id, level: member.level, gender: member.gender, shiny: Boolean(member.shiny) });
    function view() {
      return {
        phase, side: me, watching, code, set, played: games.length > before, lost, n: playing ? playing.n : next, rules: Object.assign({}, rules),
        players: players.map((player, side) => ({ name: names[side], here: player.here, trainer: player.trainer, stage: player.stage,
          team: { kind: player.kind, size: player.size, fits: player.fits }, ready: Boolean(round) || Boolean(ready[side] && ready[side].revision === revision) })),
        team: watching ? null : { kind: players[me].kind, name: team.name, members: team.members }, problems, stages: common(), ask: ask && ask.set,
        choice: round && round.teams ? { teams: round.teams.map((members, side) => side === me ? members : members.map(seen)), want: watching ? 0 : wanted(me), order: round.own && round.own.order,
          done: round.picked.map(Boolean), left: Math.max(0, Math.ceil((round.until - now()) / 1000)), arena: round.arena } : null,
        score: score(0), draws: games.filter(game => game.winner === null).length, games: games.slice(), last,
        plain: plainOffered && (phase === 'meet' || phase === 'lobby'), sayings: sayings.slice()
      };
    }

    const api = {
      on(name, listen) { (listeners[name] = listeners[name] || []).push(listen); return api; },
      open() {
        if (phase === 'wait') { fit(); keep(); }
        else if (!watching) {
          fit();
          send('hi', { v: VERSION, e: evening, n: next, tr: players[me].trainer, ar: ranged(stages), da: players[me].data });
          if (me === 0) later('rules');
          later('me');
          flush();
        }
        change();
        return api;
      },
      // what is wrong with a team by the rules of now: [{ slot, field, index, text }]
      check: members => wrong(pack(members), me),
      input, receive, net, over, tick, view
    };
    return api;
  }

  const api = { VERSION, RULES, SAYINGS, create, party, pack, unpack, sum, sha256 };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OrreLobby = api;
})(typeof globalThis === 'object' ? globalThis : this);
