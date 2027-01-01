/* The main menu: seven plates at the left, a card with Pokémon and numbers of the chosen one at the lower right, and
 * between them the battle that is running behind the page. */
(function () {
  'use strict';
  const h = UI.h;

  const SIGNS = {
    online: '<path d="M7 1l5.500 3.200v6.300L7 13.700l-5.500-3.200V4.200zM17 10.300l5.500 3.200v6.300L17 23l-5.500-3.200v-6.300z"/><path d="M14.500 1.500H22V9h-3V6.600L16.200 9.400l-2.100-2.100 2.800-2.800h-2.400zM9.500 22.500H2V15h3v2.400l2.800-2.800 2.100 2.100-2.800 2.800h2.400z"/>',
    random: '<path d="M12 0l11 6v12l-11 6L1 18V6zM12 3.400L6 6.700 12 10l6-3.300zM4 9.200v7.200l6.500 3.500v-7.200zM20 9.200l-6.500 3.500v7.200l6.500-3.500z" fill-rule="evenodd"/>',
    hundred: '<path d="M0 22.500L8 8l3.500 5.500L15 7.500l9 15z"/><path d="M13.700 0h2.300v1.500l6.500 2.300L16 6.500V9h-2.300z"/>',
    free: '<path d="M0 3h6l6 9-6 9H0l5-9zM24 3h-6l-3.700 5.500L17 12l-2.700 3.500L18 21h6l-5-9z"/>',
    teams: '<path d="M7 0l4.300 2.500v5L7 10 2.700 7.500v-5zM17 0l4.300 2.500v5L17 10l-4.300-2.500v-5zM12 8.800l4.300 2.500v5L12 18.800l-4.300-2.500v-5zM2.500 13.500l4 2.300v5l-4 2.300L0 21.500v-6.600zM21.500 13.500l2.500 1.400v6.600l-2.500 1.600-4-2.300v-5z"/>',
    settings: '<path d="M1 3.500h9v3.400H1zM17 3.500h6v3.400h-6zM11.200 1.500h4.300v7.400h-4.300zM1 10.400h3v3.400H1zM11 10.400h12v3.400H11zM5.200 8.400h4.300v7.400H5.200zM1 17.300h12v3.400H1zM20 17.300h3v3.400h-3zM14.200 15.300h4.300v7.400h-4.300z"/>',
    quit: '<path d="M2 1h12v6h-3.300V4.300H5.300v15.400h5.400V17H14v6H2z"/><path d="M14.500 5.500L23 12l-8.500 6.500v-4.700H8v-3.600h6.500z"/>',
  };
  const record = kind => (Core.get('records', {})[kind] || {});
  const last = () => Core.get('last', {});
  const fact = (name, value) => h('span.fact', h('span', { text: name }), h('b', UI.fit(h('b', { text: value }))));

  /* ---- the pictures of the card ---- */

  const STARS = ['charizard', 'gengar', 'tyranitar', 'umbreon', 'metagross', 'lucario', 'garchomp', 'greninja', 'sylveon', 'mimikyu', 'dragapult', 'corviknight', 'kingambit', 'dragonite', 'gyarados', 'scizor',
    'blaziken', 'gardevoir', 'milotic', 'infernape', 'togekiss', 'zoroark', 'hydreigon', 'aegislash', 'decidueye', 'toxtricity', 'ceruledge', 'meowscarada', 'baxcalibur', 'tinkaton'];
  const few = (list, count) => { const pool = list.slice(), out = []; while (out.length < count && pool.length) out.push({ id: pool.splice(Math.floor(Math.random() * pool.length), 1)[0] }); return out; };
  const crew = (team, o) => { const el = UI.troop(team, o); if (team.length > 3) el.classList.add('many'); return el; };
  /* The first of the own team; without one, those who could be in it, as outlines. */
  const mine = (count, o) => { const team = Battles.own(); return crew(team ? team.members.slice(0, count) : few(STARS, count), Object.assign({ dark: !team }, o)); };
  function faceOff() {
    const four = few(STARS, 4), team = Battles.own();
    return h('div.face-off', crew(team ? team.members.slice(0, 2) : four.slice(2), { flip: true, dark: !team }), h('b', { text: 'VS' }), crew(four.slice(0, 2), { dark: true }));
  }
  function chosenStage() {
    const id = (last().free || {}).stage;
    return World.stage(id) ? UI.stage(id) : UI.slices(World.stages);
  }
  const standing = () => (window.OrreHundred ? OrreHundred.status(Core.get('hundred', null)) : null);

  /* Mt. Battle with its ten zones as steps; the ones behind the player are lit. */
  const STEPS = [[47, 88], [70, 82], [93, 87], [117, 80], [98, 69], [120, 60], [142, 65], [156, 53], [135, 43], [146, 29]];
  function mountain() {
    const now = standing(), zone = now ? now.zone : 1;
    const hex = (x, y, r, look) => '<path class="' + look + '" d="M' + x + ' ' + (y - r) + 'l' + r * 0.87 + ' ' + r / 2 + 'v' + r + 'l' + -r * 0.87 + ' ' + r / 2 + 'l' + -r * 0.87 + ' ' + -r / 2 + 'v' + -r + 'z"/>';
    return h('span.peak', { html: '<svg viewBox="0 0 220 98" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<path class="far" d="M-40 98L22 44l26 20L78 34l40 64zM150 98l44-52 22 18 44-26v60z"/><path class="light" d="M-10 98L66 62l24-8 54-44 6 30-14 22 10 36z"/><path class="dark" d="M144 10l28 34 22 10 40 44h-88l-10-36 14-22z"/>' +
      '<path class="snow" d="M144 10l28 34-13-3-9 6-6-8-9 5-12-2z"/><path class="way" d="M' + STEPS.map(step => step.join(' ')).join('L') + 'L144 10"/><path class="pole" d="M143 11V-6h2.500v17z"/><path class="flag" d="M145.500-6l17 5-17 5z"/>' +
      STEPS.map(([x, y], i) => hex(x, y, i + 1 === zone ? 6.5 : 4.2, i + 1 < zone ? 'done' : i + 1 === zone ? 'here' : 'open')).join('') + '</svg>' });
  }

  const ENTRIES = [
    { id: 'online', name: 'Online Battle', say: 'Battle a friend through a room of Orre Launcher.', go: () => UI.go('lobby'),
      scene: () => [UI.stage(88), faceOff()],
      facts: () => { const r = record('online'); return [fact('Wins', r.wins || 0), fact('Battles', r.battles || 0)]; } },
    { id: 'random', name: 'Random Battle', say: 'New teams for both sides, from every generation.', go: () => UI.go('setup', { mode: 'random' }),
      scene: () => [UI.stage(106), crew(few(STARS, 3))],
      facts: () => { const r = record('random'); return [fact('Wins', r.wins || 0), fact('Streak', r.streak || 0), fact('Best', r.best || 0)]; } },
    { id: 'hundred', name: 'Battle 100', say: 'A hundred trainers wait on Mt. Battle.', go: () => UI.go('hundred'),
      scene: () => [mountain()],
      facts: () => { const now = standing(); return [fact('Trainer', (now ? now.n : 1) + ' of 100'), fact('Zone', now ? now.zone : 1)]; } },
    { id: 'free', name: 'Free Battle', say: 'Your own teams: against the computer, two players, or just watch.', go: () => UI.go('setup', { mode: 'free' }),
      scene: () => [chosenStage(), mine(3)],
      facts: () => { const stage = World.stage((last().free || {}).stage); return [fact('Stage', stage ? stage.name : 'Random'), fact('Wins', record('free').wins || 0)]; } },
    { id: 'teams', name: 'Team Builder', say: 'Build, change and check your teams.', go: () => UI.go('teams'),
      scene: () => [mine(6)],
      facts: () => { const team = Battles.own(); return [team && fact('Team', team.name || 'No name'), fact('Teams', Core.get('teams', []).length)]; } },
    { id: 'settings', name: 'Settings', say: 'Your name and trainer, sound, speed and picture.', go: () => UI.go('settings'),
      scene: () => [UI.stage(18), crew([{ id: 'porygonz' }, { id: 'rotom' }])],
      facts: () => { const me = Battles.me(); return [fact('Name', me.name), fact('Trainer', (World.trainer(me.trainer) || { name: '-' }).name)]; } },
    { id: 'quit', name: 'Exit', say: 'Leave the simulator. See you at the next battle!', go: quit,
      scene: () => [UI.stage(5), crew([{ id: 'wobbuffet' }])],
      facts: () => [fact('Version', Core.hello.version)] },
  ];

  async function quit() {
    if (await UI.ask('Leave the simulator?', 'EXIT', 'STAY')) Core.send({ cmd: 'quit' });
  }

  /* The pictures of all cards are made while the title stands there, and again when somebody comes back from another screen. */
  let chosen = 'random', scenes = null, draw = null;
  const prepare = () => { scenes = new Map(ENTRIES.map(entry => [entry.id, entry.scene()])); };
  Core.on('page_ready', prepare);

  UI.screen('menu', {
    title: 'MAIN MENU', tone: 'clear', hints: [['a', 'Choose'], ['b', 'Title']],
    open(root) {
      const picture = h('div.card-scene'), facts = h('div.facts');
      const plates = ENTRIES.map((entry, i) => h('div.entry.plate', { tabindex: 0, style: { '--at': i }, data: Object.assign({ say: entry.say, id: entry.id }, entry.id === chosen ? { first: '' } : {}), onclick: entry.go, onchosen: () => show(entry) },
        h('span.entry-sign', { html: '<svg viewBox="0 0 24 24" aria-hidden="true">' + SIGNS[entry.id] + '</svg>' }), h('span.entry-well', h('b', { text: entry.name }))));
      function show(entry) {
        chosen = entry.id;
        if (scenes) UI.exchange(picture, ...scenes.get(chosen));
        facts.replaceChildren(...entry.facts().filter(Boolean));
      }
      draw = () => show(ENTRIES.find(entry => entry.id === chosen));
      root.classList.add('menu');
      root.append(h('nav.entries', { data: { group: 'entries' } }, plates), h('aside.card.plate', picture, facts));
    },
    show() { if (!scenes) prepare(); draw(); },
    hide() { scenes = null; },
    key(name) {
      if (name !== 'b') return false;
      Core.sound('back');
      UI.home('title');
      return true;
    },
  });
})();
