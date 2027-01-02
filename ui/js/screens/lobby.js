/* Online battles: the lobby of a room of Orre Launcher, the choice of who fights, and how the evening stands. The game tells
 * how the room is (net_state) and carries what the two pages say to each other (net); what both players agree on is worked
 * out in logic/lobby.js. Here it is shown, and what the player does is passed on.
 *   UI.go('lobby')                        with a room: the lobby, which a waiting host already has; without one: how to get a room
 *   lobby-rules, lobby-fighters, lobby-score    the rest of the rules, who fights, the end of a battle */
(function () {
  'use strict';
  const h = UI.h, SIDES = [0, 1];

  /* ---- the rules in words: [label, [value, name, meaning]…] ---- */

  const POWERS = ['mega', 'zmove', 'dynamax'];
  const WORDS = {
    stage: ['Stage', [['new', 'New each battle', 'New each time, until all have been seen.'], ['one', 'One stage', 'Every battle on the stage that is chosen.'], ['each', 'Each names one', 'Both name a stage, and chance picks one of the two.']]],
    format: ['Battle style', [['singles', 'Single Battle', 'One Pokémon on each side.'], ['doubles', 'Double Battle', 'Two Pokémon on each side, as Orre likes it.']]],
    pick: ['Pokémon', [1, 2, 3, 4, 5, 6].map(n => [n, n === 6 ? 'All six fight' : n === 1 ? 'One fights' : n + ' fight', n === 6 ? 'The whole team fights.' : 'Bring up to six and choose who of them fights.'])],
    level: ['Level', [[50, 'Level 50', 'Everybody fights at level 50.'], [100, 'Level 100', 'Everybody fights at level 100.'], [0, 'As they are', 'Every Pokémon keeps its own level.']]],
    power: ['Special moves', [['mega zmove dynamax', 'Everything', 'Mega Evolution, Z-Moves and Dynamax, once each.'], ['mega zmove', 'Mega and Z-Moves', 'No Dynamax.'], ['mega dynamax', 'Mega and Dynamax', 'No Z-Moves.'],
      ['zmove dynamax', 'Z-Moves and Dynamax', 'No Mega Evolution.'], ['mega', 'Mega Evolution', 'Only Mega Evolution.'], ['zmove', 'Z-Moves', 'Only Z-Moves.'], ['dynamax', 'Dynamax', 'Only Dynamax and Gigantamax.'], ['', 'None', 'Moves, items and abilities, nothing else.']]],
    teams: ['Teams', [['own', 'Own teams', 'Everybody brings a team, or lets chance decide.'], ['random', 'Random teams', 'A new team for both in every battle, strong Pokémon a little lower in level.']]],
    preview: ['Before the battle', [[true, 'Team preview', 'Both see both teams, then choose in secret who fights.'], [false, 'No preview', 'The first of each team fight, and nobody has seen them.']]],
    turn: ['Time to choose', [[0, 'No limit', 'Take the time you need.'], ...[30, 45, 60, 90].map(n => [n, n + ' s', n + ' seconds for every choice.'])]],
    legends: ['Legends', [[true, 'Allowed', 'Legendary Pokémon may fight.'], [false, 'No legends', 'No legendary and mythical Pokémon.']]],
    items: ['Items', [[false, 'Any', 'Everybody holds what they like.'], [true, 'Each only once', 'No item twice in a team.']]],
  };
  const MORE = ['teams', 'preview', 'turn', 'legends', 'items'];
  const value = (rules, key) => (key === 'power' ? POWERS.filter(one => rules[one]).join(' ') : rules[key]);
  const changes = (key, to) => (key === 'power' ? Object.fromEntries(POWERS.map(one => [one, to.split(' ').includes(one)]))
    : key === 'stage' && to === 'one' && !view().stages.includes(view().rules.arena) ? { stage: to, arena: Battles.any(view().stages) } : { [key]: to });
  const entry = (rules, key) => WORDS[key][1].find(one => one[0] === value(rules, key)) || WORDS[key][1][0];
  const stageWord = rules => (rules.stage === 'one' ? (World.stage(rules.arena) || { name: 'One stage' }).name : entry(rules, 'stage')[1]);
  const songWord = rules => (World.song(rules.bgm) || { name: "The stage's own" }).name;
  /* "Double Battle, 4 fight": what `set` would make of the rules */
  function wished(rules, set) {
    const all = Object.assign({}, rules, set), keys = new Set(Object.keys(set).map(key => (POWERS.includes(key) ? 'power' : key === 'arena' ? 'stage' : key)));
    return [...keys].map(key => (key === 'stage' ? 'Stage: ' + stageWord(all) : key === 'bgm' ? 'Music: ' + songWord(all) : MORE.includes(key) && key !== 'teams' ? WORDS[key][0] + ': ' + entry(all, key)[1] : entry(all, key)[1])).join(', ');
  }

  /* ---- the room ---- */

  const room = { info: null, lobby: null, early: [], end: null, state: '' };
  const on = name => UI.top && UI.top.name === name;
  const view = () => room.lobby.view();
  const act = action => room.lobby.input(action);
  const callName = side => view().players[side].name;
  const leave = () => Core.send({ cmd: 'leave', played: Boolean(room.end && room.end.played), winner: room.end ? room.end.winner : null });
  function show() {
    if (on('lobby')) UI.top.def.paint();
    if (on('lobby-fighters')) UI.top.def.paint();
  }

  Core.on('net', message => {
    if (!room.lobby) { room.early.push(message); return; }
    let data;
    try { data = JSON.parse(message.data); } catch (error) { return; }
    room.lobby.receive(message.from, data);
  });
  Core.on('net_state', message => {
    const waits = Boolean(room.lobby) && view().phase === 'wait';
    if (room.lobby) room.lobby.net(message.state);
    if (waits || !room.lobby) room.state = message.state;
    if (message.state === 'waiting' || message.state === 'lobby') { room.info = message; if (UI.ready) enter(); }
    if (message.ends || (waits && message.state === 'closed')) leave();      // the launcher waits for the game to end, or has gone; what was changed is saved first
    else show();
  });

  /* The lobby's own logic begins, with what has already come: when both are there, or for a host who waits. */
  function enter() {
    const { info } = room, waits = room.state === 'waiting';
    if (!(waits || room.state === 'lobby') || (room.lobby && (waits || view().phase !== 'wait'))) return;
    const settings = Core.get('settings', {}), kinds = ['species', 'moves', 'items', 'abilities'], me = Battles.me();
    const lobby = room.lobby = OrreLobby.create({
      side: info.side, code: info.code, seed: info.seed, names: info.names || [me.name], room: info.rules, parties: (info.members || []).map(list => OrreLobby.party(list, OrreData)), waits,
      trainer: settings.trainer || (info.trainers || [])[info.side] || me.trainer, stages: World.stages.map(one => one.id), data: OrreTeams.sum(kinds.map(OrreData.list)), saved: Core.get('room'),
    });
    lobby.on('send', message => Core.send({ cmd: 'net', data: JSON.stringify(message) }))
      .on('keep', kept => Core.put('room', kept))
      .on('notice', ({ text, kind }) => { if (!(on('lobby') && view().phase === 'left')) UI.toast(text, kind === 'warn' ? 'bad' : 'ok'); })
      .on('say', speak)
      .on('ask', set => { if (!on('lobby')) UI.toast(`${callName(1)} asks for ${wished(view().rules, set)}.`); })
      .on('left', end => { room.end = end; if (on('lobby')) Nav.clear(); if (end.next || !end.text) leave(); })
      .on('go', fight)
      .on('change', change);
    clearInterval(room.clock);
    room.clock = setInterval(() => { lobby.tick(); if (on('lobby-fighters')) UI.top.def.paint(); }, 250);
    lobby.open();
    room.early.splice(0).forEach(message => lobby.receive(message.from, JSON.parse(message.data)));
  }
  function change() {
    const { phase, watching, choice } = view();
    if (phase === 'choose' && !watching && choice && on('lobby')) UI.go('lobby-fighters');
    else if (on('lobby-fighters') && !['choose', 'check'].includes(phase)) UI.back();
    show();
  }

  /* ---- a battle, and how it went ---- */

  async function fight(battle) {
    if (on('lobby-fighters')) UI.back();
    const { players } = view(), { info } = room, stage = World.stage(battle.arena), most = info.rules.size;
    const teams = battle.plain ? info.members.map(list => list.slice(0, most)) : battle.teams;
    const sides = SIDES.map(n => {
      const trainer = battle.plain ? info.trainers[n] : battle.trainers[n];
      return { name: players[n].name, who: n ? 'remote' : 'human', trainer, title: (World.trainer(trainer) || {}).title, team: OrreLobby.party(teams[n], OrreData) };
    });
    if (stage && !battle.bgm) battle.bgm = stage.bgm || 0;
    const shown = battle.plain ? { format: info.rules.double ? 'doubles' : 'singles' } : battle;
    const result = await UI.fight(Object.assign({}, battle, shown), { cmd: 'go', sides, title: stage ? stage.name : 'Battle ' + battle.n, note: stage ? '' : 'With the parties of the launcher.' });
    room.lobby.over(result || { winner: null, reason: 'failed' });
    const { last, phase } = view();
    if (phase === 'left') return;
    if (!result || !last || !last.counts) {
      UI.dialog({ title: 'No result', text: result && result.reason === 'parted' ? 'The two games did not see the same battle any more. It does not count.' : 'The battle could not start in one of the games. It does not count.' });
      return;
    }
    const next = await UI.go('lobby-score', { battle, sides, result });
    if (view().phase !== 'lobby' || view().watching) return;
    if (next === 'again') act({ do: 'ready' });
    if (next === 'next') act({ do: 'next' });
    if (next === 'stage') pickStage();
    if (next === 'team') pickTeam();
  }

  const WHY = { left: 'The other player left.', draw: 'Nobody is left standing.', time: 'Time is up.' };
  let since = 0;
  UI.screen('lobby-score', {
    tone: 'teal', hints: [['a', 'Choose'], ['b', 'Lobby']],
    /* Who was still pressing A for the last message of the battle is not ready for the next one with it. */
    key: () => performance.now() - since < 700,
    open(root, { battle, sides, result }) {
      const { side, watching, score, draws, rules, set } = view(), { winner } = result, won = winner === 0 || winner === 1, stage = World.stage(battle.arena);
      const verdict = n => (!won ? 'DRAW' : winner === n ? 'WIN' : 'LOSE'), fact = (name, text) => h('span.fact', h('span', { text: name }), h('b', { text }));
      const button = (text, next, say) => UI.button({ text, say, click: () => UI.back(next) });
      const why = result.reason === 'forfeit' ? (winner === side ? 'The other side gave in.' : watching ? sides[1 - winner].name + ' gave in.' : 'You gave in.') : WHY[result.reason] || '';
      UI.title(!won ? 'Draw' : watching ? sides[winner].name + ' wins!' : winner === side ? 'You win!' : 'You lose', why || (stage ? stage.name : ''));
      root.classList.add('results', 'evening');
      /* In a set of the launcher each of its games has one battle, and the launcher starts the next one. */
      const again = set > 1 ? button('Next game', 'next', 'On to the next game of the set. Orre Launcher starts it.') : button('Again', 'again', 'Ready for the next one: the same rules, the same team.');
      again.dataset.first = '';
      root.append(
        ...sides.map((one, n) => UI.band(n, Object.assign({}, one, { party: (result.party || [])[n], out: (result.left || [])[n] === 0 }), h('b.verdict.verdict-' + verdict(n).toLowerCase(), { text: verdict(n) }))),
        h('div.evening-score', h('span', { text: 'Score' }), h('b', { text: score.join(' : ') })),
        h('div.results-foot', h('div.facts', fact('Turns', result.turns || 0), fact('Pokémon', (result.left || [0, 0]).join(' : ')), fact('Battles', score[0] + score[1] + draws)),
          h('div.row', !watching && again, !watching && set === 1 && button('Stage', 'stage', side && rules.stage !== 'each' ? 'Ask for a stage for the next battle.' : 'Choose where the next battle is.'),
            !watching && set === 1 && rules.teams === 'own' && button('Team', 'team', 'Bring another team to the next one.'), button('Lobby', undefined, 'Back to the lobby.'))));
      if (won && !watching) Core.sound(winner === side ? 'start' : 'back');
      UI.reveal(root, 600);
      since = performance.now();
    },
  });

  /* ---- what the player chooses ---- */

  const host = () => view().side === 0;
  /* The host decides, the guest asks. */
  function wish(set) {
    if (host()) return act({ do: 'rule', set });
    act({ do: 'ask', set });
    if (view().ask) UI.toast(`You asked ${callName(0)} for ${wished(view().rules, view().ask)}.`);
    return undefined;
  }
  async function pickRule(key) {
    const [title, list] = WORDS[key], to = await UI.dialog({ title: host() ? title : 'Ask for: ' + title, items: list.map(one => [one[0], one[1]]), says: list.map(one => one[2]), first: value(view().rules, key) });
    if (to !== null) wish(changes(key, to));
  }
  function turnRule(key, by) {
    const list = WORDS[key][1], at = list.indexOf(entry(view().rules, key));
    wish(changes(key, list[(at + by + list.length) % list.length][0]));
  }
  /* The stage selector: the host chooses for the room, the guest asks for one. Where each names one, both choose their own. */
  async function pickStage() {
    const { rules, side, players } = view(), each = rules.stage === 'each', choice = UI.go('stages', { value: each ? players[side].stage : rules.arena, random: true });
    UI.title('Stage Select', each ? 'Chance picks yours or theirs.' : host() ? 'For all battles here.' : `Ask ${callName(0)} for one.`);
    const id = await choice;
    if (id === undefined) return;
    if (id !== 'random' && !view().stages.includes(id)) UI.toast('The other game does not have this stage.', 'bad');
    else if (each) act({ do: 'stage', id: id === 'random' ? 0 : id });
    else wish(id === 'random' ? { stage: 'new' } : { stage: 'one', arena: id });
  }
  async function pickSong() {
    const songs = [{ id: 0, name: "The stage's own", text: 'What is always played there.' }, ...World.music];
    const to = await UI.dialog({ title: 'Music', items: songs.map(one => [one.id, one.name]), says: songs.map(one => one.text), first: view().rules.bgm, body: h('i.in-two') });
    if (to !== null) wish({ bgm: to });
  }
  async function pickTeam() {
    const party = !room.info.members || OrreLobby.party(room.info.members[view().side], OrreData).length > 0;
    const items = [['own', 'Saved team'], party && ['party', 'Party of the launcher'], ['random', 'Random team'], ['trainer', 'Trainer']].filter(Boolean);
    const what = await UI.dialog({ title: 'What you bring', items, first: 'own' });
    if (what === 'party' || what === 'random') act({ do: 'team', team: { kind: what } });
    if (what === 'own') {
      const got = await UI.go('teams', { choose: true, title: 'Which team?', format: view().rules.format, check: team => (room.lobby.check(team.members.filter(Boolean))[0] || {}).text || '' });
      if (got && got.team) act({ do: 'team', team: { kind: 'own', name: got.team.name, members: got.team.members.filter(Boolean) } });
    }
    if (what === 'trainer') { const id = await UI.go('cast', { value: view().players[view().side].trainer }); if (id) act({ do: 'trainer', id }); }
  }
  async function say() {
    const i = await UI.dialog({ title: 'Say', items: OrreLobby.SAYINGS.map((text, n) => [n, text]), body: h('i.in-two') });
    if (i !== null) act({ do: 'say', i });
  }
  async function answer() {
    const { ask, rules } = view();
    if (!ask || !host()) return;
    const ok = await UI.dialog({ title: callName(1) + ' asks', text: wished(rules, ask), items: [[true, 'Yes'], [false, 'No']] });
    if (ok !== null) act({ do: 'answer', ok });
  }
  async function goodbye() {
    if (room.end || room.state === 'closed') return leave();
    const v = room.lobby && view();
    if (v && v.set > 1 && v.played && !v.watching) {
      const how = await UI.dialog({ title: 'The set', text: 'Orre Launcher goes on with the next game.', items: [['next', 'Next game'], ['leave', 'End the set'], ['stay', 'Stay']] });
      if (how === 'next') act({ do: 'next' });
      return how === 'leave' ? act({ do: 'leave', set: true }) : undefined;
    }
    const waits = !v || v.phase === 'wait', text = waits ? 'Close the room? Nobody can come in then.' : v.watching ? 'Stop watching?' : v.set > 1 ? 'Leave the room? The set ends for both of you.' : 'Leave the room? It closes for both of you.';
    if (!await UI.ask(text, waits ? 'CLOSE' : 'LEAVE', 'STAY')) return undefined;
    return waits ? leave() : act({ do: 'leave' });
  }

  /* ---- the lobby ---- */

  /* What a player has said stands beside their trainer for a while. */
  function speak({ from, text }) {
    const bubble = on('lobby') && UI.top.root.querySelector('.corner-' + (from ? 'two' : 'one') + ' .speech');
    if (!bubble) { if (from !== view().side) UI.toast(callName(from) + ': ' + text); return; }
    bubble.replaceChildren(h('b', { text }));
    bubble.classList.add('is');
    clearTimeout(bubble.over);
    bubble.over = setTimeout(() => bubble.classList.remove('is'), 5000);
  }

  function table(root) {
    const { side, watching, phase, code } = view(), mine = side === 0, waits = phase === 'wait', fields = [];
    /* A rule: the host turns it with left and right, the guest asks for another one with A. */
    const field = (label, say, text, click, change) => {
      const el = UI.field({ label, change: mine ? change : null, click: watching ? null : click });
      fields.push(rules => { el.set(text(rules)); el.dataset.say = say(rules); if (Nav.current === el) UI.say(el.dataset.say); });
      return el;
    };
    const rule = key => field(WORDS[key][0], rules => entry(rules, key)[2], rules => entry(rules, key)[1], () => pickRule(key), by => turnRule(key, by));
    const stage = field('Stage', rules => (rules.stage !== 'each' ? entry(rules, 'stage')[2] : 'Chance picks yours or the other one. Yours: ' + (World.stage(view().players[side].stage) || { name: 'any' }).name + '.'), stageWord, pickStage, by => turnRule('stage', by));
    const more = rules => MORE.filter(key => entry(rules, key) !== WORDS[key][1][0]).map(key => entry(rules, key)[1]).join(', ') || 'Standard';

    const scene = h('div.poster-scene'), place = h('div.poster-place'), asked = h('div.asked', { onclick: answer }), middle = h('span.versus-sign'), games = h('span.games'), cut = h('div.cut-off');
    const corners = SIDES.map(n => {
      const own = n === side, el = h('div.corner.corner-' + (n ? 'two' : 'one') + (own ? '.mine' : waits ? '.awaited' : ''), { tabindex: own ? 0 : null, onclick: own ? pickTeam : null, data: {} });
      el.figure = h('div.figures'); el.plate = h('div.corner-plate.plate');
      el.append(el.figure, h('span.speech'), h('b.ready-sign', { text: 'Ready' }), el.plate);
      return el;
    });
    const says = UI.button({ text: 'Say', pad: 'y', say: 'A few words to the other player.', click: say }), ready = UI.button({ text: 'Ready', kind: 'main', say: 'The battle starts when both are ready.', click: getReady });
    const plain = UI.button({ text: 'Battle at once', say: 'With both parties of the launcher and its rules, without this lobby.', click: () => act({ do: 'plain' }) }), out = UI.button({ text: 'Leave', kind: 'main', say: 'Back to Orre Launcher.', click: leave });
    const loading = h('span.making', UI.loading()), builder = UI.button({ text: 'Team Builder', say: 'Work on your teams until somebody comes. They are kept.', click: () => UI.go('teams') });
    ready.classList.add('ready');
    (watching ? out : mine ? stage : corners[side]).dataset.first = ''; ready.dataset.sound = 'start';
    const form = h('div.fields', { inert: watching, data: { group: 'fields' } }, stage, rule('format'), rule('pick'), rule('level'), rule('power'), field('More rules', () => 'Teams, time, items, music.', more, () => UI.go('lobby-rules'), null));
    root.append(form,
      h('div.poster-column', h('div.poster.plate', h('div.poster-inside', scene, place, middle, games, asked), corners, cut), h('div.poster-foot', waits ? builder : !watching && says, h('span.grow'), loading, plain, out, !watching && ready)));
    if (waits) {
      corners[1].figure.append(h('div.awaiting', UI.loading(), h('b.cap', { text: 'Waiting for a challenger' })));
      corners[1].plate.append(h('span.pill.remote', { text: 'P2' }), h('span', { text: 'Room' }), h('b.awaited-code', { text: code }), h('span.corner-team', { text: 'Tell a friend this code.' }));
    }

    function getReady() {
      const { players } = view();
      act({ do: players[side].ready ? 'wait' : 'ready' });
    }

    let slices = null, hinted = '', over = false;
    function backdrop(v) {
      const { stage, arena } = v.rules, ids = stage === 'one' ? [arena] : stage === 'each' ? v.players.map(one => one.stage) : [], known = ids.map(id => World.stage(id)), key = ids.join() || 'any';
      if (scene.dataset.showing === key) return;
      scene.dataset.showing = key;
      const any = () => (slices = slices || UI.slices(World.stages));
      UI.exchange(scene, ...(ids.length === 2 ? known.map((one, n) => h('div.half.half-' + (n ? 'two' : 'one'), one ? UI.stage(one.id) : UI.icon('dice'))) : [known[0] ? UI.stage(known[0].id) : any()]));
      place.replaceChildren(h('span.place-name', UI.fit(h('b.cap', { text: ids.length === 2 ? known.map(one => (one ? one.name : '?')).join(' or ') : known[0] ? known[0].name : 'New stage each battle' }))), ids.length === 1 && known[0] ? UI.marks(known[0]) : '');
    }
    const KINDS = { party: 'Party of the launcher', own: 'Own team', random: 'Random team' };
    function corner(n, v) {
      if (waits && n) return;
      const one = v.players[n], own = n === side, el = corners[n], random = one.team.kind === 'random', size = Math.min(6, one.team.size || 6), trouble = !one.team.fits && !random;
      const members = own && !random ? v.team.members : null, title = (World.trainer(one.trainer) || {}).class;
      const secret = waits && one.team.kind === 'party', line = !one.here ? 'On the way …' : own && trouble ? (members.length ? 'Does not fit the rules' : 'Choose a team') : trouble ? 'Still choosing a team' : own && v.team.kind === 'own' ? v.team.name : KINDS[one.team.kind];
      const state = JSON.stringify([one, members, line]);
      el.classList.toggle('is-ready', one.ready);
      if (own) { el.dataset.say = trouble ? v.problems[0].text : 'Choose your team and your trainer.'; if (Nav.current === el) UI.say(el.dataset.say); }
      el.classList.toggle('trouble', trouble && one.here);
      if (el.dataset.state === state) return;
      el.dataset.state = state;
      if (el.figure.dataset.of !== one.trainer) { el.figure.dataset.of = one.trainer; UI.exchange(el.figure, ...(one.trainer ? [UI.trainer(World.stands(one.trainer, n))] : [])); }
      UI.exchange(el.plate, h('span.pill' + (n ? '.remote' : ''), { text: 'P' + (n + 1) }), h('span.you', { text: own ? 'You' : '' }), h('span.corner-name', UI.fit(h('b', { text: one.name }))), h('span.corner-team', { text: [!trouble && one.here && title !== 'Trainer' && title, line].filter(Boolean).join(' · ') }),
        h('span.corner-six', Array.from({ length: size }, (_, i) => (members && !secret ? UI.face(members[i] && UI.looks(members[i])) : h('span.face.unknown', h('span.octa', h('b', { text: '?' })))))));
    }

    return function paint() {
      const v = view(), other = v.players[watching ? 1 : 1 - side], me = watching ? null : v.players[side], free = v.phase === 'lobby', ended = v.phase === 'left', battles = v.score[0] + v.score[1] + v.draws;
      fields.forEach(each => each(v.rules));
      backdrop(v);
      SIDES.forEach(n => corner(n, v));
      middle.textContent = battles ? v.score.join(' : ') : 'VS';
      middle.classList.toggle('score', battles > 0);
      games.textContent = v.phase === 'left' ? '' : v.set > 1 ? 'Game ' + v.set : battles ? 'Battle ' + v.n : '';
      middle.classList.toggle('below', Boolean(games.textContent));
      asked.replaceChildren(...(v.ask ? [h('b', { text: watching ? v.players[1].name + ' asks for' : mine ? v.players[1].name + ' asks for' : 'You asked for' }), h('span', UI.fit(h('span', { text: wished(v.rules, v.ask) }))), mine ? h('span.asked-key', UI.pad('x'), 'Answer') : ''] : []));
      asked.classList.toggle('is', Boolean(v.ask));
      cut.classList.toggle('is', v.lost);
      if (v.lost && !cut.childElementCount) cut.append(UI.loading(), h('b.cap', { text: 'Connection lost' }), h('span', { text: `The room holds the place. Waiting for ${other.name}.` }));
      const making = v.phase === 'open' || v.phase === 'check' || (watching && v.phase === 'choose');
      loading.hidden = !making && v.phase !== 'meet';
      plain.hidden = !v.plain || watching;
      out.hidden = !ended;
      if (!watching) { says.hidden = ended; ready.hidden = ended || !free; ready.querySelector('b').textContent = me.ready ? 'Cancel' : 'Ready'; }
      if (ended && !over) { over = true; for (const el of [form, ...corners]) el.inert = true; Nav.focus(out); } else if (Nav.current && !Nav.current.getClientRects().length) Nav.first();
      UI.title('Online Battle', waits ? 'Choose the stage and the rules while you wait.' : ended ? room.end.text : v.phase === 'meet' ? `${other.name} is on the way.` : making ? (watching ? 'They choose who fights.' : 'Here we go!') : watching ? 'You are watching.' : v.lost ? 'Connection lost.'
        : me.ready ? `Waiting for ${other.name}.` : other.ready ? `${other.name} is ready. And you?` : mine ? 'You set the rules.' : `${v.players[0].name} sets the rules. Ask with A.`);
      const hints = waits ? [['a', 'Choose'], ['b', 'Close']] : ended ? [['a', 'Leave']] : watching ? [['b', 'Leave']] : [['a', 'Choose'], ['b', 'Leave'], ['start', me.ready ? 'Cancel' : 'Ready']];
      if (hinted !== JSON.stringify(hints)) { hinted = JSON.stringify(hints); UI.hints(hints); }
      if (watching) UI.say(ended ? '' : 'The players decide here. Their battles start by themselves.');
    };
  }

  function opening(root) {
    root.append(UI.loading(), h('b.cap', { text: 'Opening the room' }));
    UI.hints([['b', 'Close']]);
    return () => UI.title('Online Battle');
  }

  /* From the menu, without a room. */
  function guide(root) {
    const STEPS = [['Open Orre Launcher', 'Close this game first. In the launcher choose Pokémon XD, then Online and Battles.'], ['Create a room or join one', 'A room has a short code. Whoever knows it can come in, or watch.'], ['Meet in the lobby', 'Both games start by themselves. Rules, stage and teams are chosen here, and you battle as often as you like.']];
    root.append(h('ol.steps', STEPS.map(([title, text], i) => h('li.step.plate', h('b.step-number', { text: i + 1 }), h('div', h('b.cap', { text: title }), h('p', { text }))))),
      h('div.row.steps-foot', UI.button({ text: 'Team Builder', kind: 'main', say: 'Have a team ready before you meet.', click: () => UI.go('teams') })));
    UI.hints([['a', 'Choose'], ['b', 'Back']]);
    return () => UI.title('Online Battle', 'Battles through the rooms of Orre Launcher.');
  }

  UI.screen('lobby', {
    tone: 'blue',
    open(root) {
      this.root = root;
      this.mode = '';
      if (Core.hello.online) enter();      // (may paint at once)
    },
    show() { this.paint(); },
    paint() {
      const mode = !Core.hello.online ? 'guide' : !room.lobby ? 'opening' : view().phase === 'wait' ? 'waiting' : 'table', make = { guide, opening }[mode] || table, over = mode === 'table' && view().phase === 'left';
      if (this.mode !== mode) {
        this.mode = mode;
        Nav.blur();
        this.root.className = 'body ' + ({ guide: 'lobby-guide', opening: 'lobby-opening' }[mode] || 'setup lobby');
        this.root.replaceChildren();
        this.draw = make(this.root);
        if (mode === 'table' && view().code && !over) this.root.parentElement.querySelector('.head').append(this.code = h('span.room-code', h('span', { text: 'Room' }), h('b', { text: view().code })));
        this.draw();
        Nav.first();
      } else {
        if (over && this.code) this.code.hidden = true;      // (the room is no more)
        this.draw();
      }
    },
    key(name) {
      if (!Core.hello.online) return false;
      if (name === 'b') { goodbye(); return true; }
      if (!room.lobby || view().phase === 'wait' || view().watching || room.end) return false;
      if (name === 'start') { Core.sound('start'); act({ do: view().players[view().side].ready ? 'wait' : 'ready' }); return true; }
      if (name === 'y') { say(); return true; }
      if (name === 'x') { answer(); return true; }
      return false;
    },
  });

  /* ---- the rest of the rules ---- */

  UI.screen('lobby-rules', {
    tone: 'blue', hints: [['a', 'Change'], ['b', 'Back']],
    open(root) {
      const { rules, watching } = view(), mine = host(), set = {}, clauses = room.info.rules;
      const change = (key, to) => { if (mine) wish(changes(key, to)); else Object.assign(set, changes(key, to)); };
      const music = UI.field({ label: 'Music', value: songWord(rules), say: 'What is played during the battle.', click: async () => { await pickSong(); music.set(songWord(view().rules)); } });
      const fixed = [[clauses.sleep, 'Sleep clause'], [clauses.freeze, 'Freeze clause'], [clauses.selfko, 'Self-KO clause'], [clauses.battle, clauses.battle + ' minutes for a battle']].filter(one => one[0]).map(one => one[1]);
      UI.title('More Rules', mine ? 'They count for all battles of this room.' : watching ? '' : `${callName(0)} decides. Change what you would like, then ask.`);
      root.classList.add('lobby-rules');
      root.append(h('section.settings-lines', ['stage', ...MORE].map(key => UI.choice({ label: WORDS[key][0], items: WORDS[key][1], value: value(rules, key), change: to => change(key, to) })),
        h('div.row.lobby-rules-foot', music, h('p.dim.grow', { text: fixed.length ? 'From the launcher: ' + fixed.join(' · ') + '.' : '' }),
          !mine && !watching ? UI.button({ text: 'Ask', kind: 'main', say: 'The host says yes or no.', click: () => { UI.back(); if (Object.keys(set).length) wish(set); } }) : UI.button({ text: 'Done', kind: 'main', click: () => UI.back() }))));
      if (watching) root.inert = true;
    },
  });

  /* ---- who fights ---- */

  UI.screen('lobby-fighters', {
    tone: 'clear', hints: [],
    open(root) {
      const v = view(), { choice, side, rules } = v, they = 1 - side, theirs = choice.teams[they], ours = choice.teams[side], lead = rules.format === 'doubles' ? 2 : 1;
      const order = this.order = [], stage = World.stage(choice.arena), types = one => (OrreData.species(one.id) || { types: [] }).types, called = one => one.name || (OrreData.species(one.id) || { name: '?' }).name;
      const seen = theirs.map((one, i) => h('div.seen', { tabindex: 0, data: { say: [called(one), types(one).map(type => type[0].toUpperCase() + type.slice(1)).join(' and '), 'level ' + one.level].join(', ') } }, UI.body(UI.looks(one)), h('span.seen-name', UI.fit(h('b', { text: called(one) })))));
      const cards = ours.map((one, i) => h('div.fighter.plate', { tabindex: 0, onclick: () => toggle(i), data: { say: [one.item && OrreData.item(one.item).name, OrreData.ability(one.ability) && OrreData.ability(one.ability).name, one.moves.map(id => (OrreData.move(id) || {}).name).join(', ')].filter(Boolean).join(' · ') } },
        h('span.fighter-place'), h('span.fighter-picture', UI.body(UI.looks(one)), one.item && UI.item(one.item)), h('span.fighter-name', UI.fit(h('b', { text: called(one) }))), UI.types(types(one))));
      const clock = h('b.num.clock'), fight = UI.button({ text: 'Fight', kind: 'main', click: () => this.fight() }), state = h('span.making', UI.loading(), h('b.cap'));
      cards[0].dataset.first = '';
      fight.dataset.sound = 'start';
      root.classList.add('fighters');
      root.parentElement.querySelector('.head').append(clock);
      root.append(UI.stage(choice.arena), h('div.seen-band', h('i.band-stripes'), h('i.band-face'), h('div.band-words', h('span.pill' + (they ? '.remote' : ''), { text: 'P' + (they + 1) }), h('span.band-name', UI.fit(h('b', { text: v.players[they].name })))), h('div.seen-row', { data: { group: 'seen' } }, seen)),
        h('div.fighter-row', { data: { group: 'fighters' } }, cards), h('div.fighter-foot', h('b.cap', { text: stage ? stage.name : '' }), stage && UI.marks(stage), h('span.grow'), state, fight));
      const toggle = i => { if (view().choice.order) return; const at = order.indexOf(i); if (at >= 0) order.splice(at, 1); else if (order.length < choice.want) order.push(i); else Core.sound('error'); this.paint(); };
      this.fight = () => { if (order.length === choice.want) act({ do: 'choose', order }); else Core.sound('error'); };
      this.clear = () => { if (!view().choice.order) { order.length = 0; this.paint(); } };
      this.paint = () => {
        const now = view(), { choice: c } = now, done = Boolean(!c || c.order || now.phase === 'check'), chosen = (c && c.order) || order;
        cards.forEach((card, i) => { const at = chosen.indexOf(i); card.classList.toggle('chosen', at >= 0); card.classList.toggle('not', done && at < 0); card.querySelector('.fighter-place').textContent = at >= 0 ? at + 1 : ''; });
        fight.hidden = done;
        fight.disabled = order.length !== choice.want;
        fight.querySelector('b').textContent = order.length === choice.want ? 'Fight' : order.length + ' of ' + choice.want;
        state.hidden = !done;
        state.querySelector('b').textContent = now.phase === 'check' ? 'Here we go' : 'Waiting for ' + now.players[they].name;
        if (this.hinted !== String(done)) { this.hinted = String(done); UI.hints(done ? [['b', 'Lobby']] : [['a', 'Choose'], ['b', 'Lobby'], ['x', 'Clear'], ['start', 'Fight']]); }
        clock.textContent = done || !c ? '' : c.left;
        clock.classList.toggle('soon', Boolean(c) && c.left <= 10);
        if (Nav.current && !Nav.current.getClientRects().length) Nav.first();
      };
      this.hinted = '';
      UI.title('Who fights?', `Choose ${choice.want} of your ${ours.length}. ${lead === 2 ? 'The first two begin.' : 'The first one begins.'}`);
      this.paint();
    },
    key(name) {
      if (name === 'start') { this.fight(); return true; }
      if (name === 'x') { Core.sound('back'); this.clear(); return true; }
      if (name === 'b') { UI.ask('Back to the lobby? Both of you choose again then.', 'LOBBY', 'STAY').then(yes => { if (yes) act({ do: 'back' }); }); return true; }
      return false;
    },
  });
})();
