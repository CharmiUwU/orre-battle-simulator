/* Settings: the trainer card with name and looks, sound, speed and picture; and what the simulator is built on. */
(function () {
  'use strict';
  const h = UI.h;
  const SPEEDS = [[1, 'Normal'], [2, 'Fast'], [4, 'Turbo']];
  const fact = (name, value) => h('span.fact', h('span', { text: name }), h('b', { text: value }));

  UI.screen('settings', {
    title: 'SETTINGS', tone: 'ember', hints: [['a', 'Change'], ['b', 'Back']],
    open(root) {
      const saved = Object.assign({ musicVolume: 80, soundVolume: 90, battleSpeed: 1, fullscreen: false }, Core.hello.settings, Core.get('settings', {}));
      const me = Battles.me(), records = Object.values(Core.get('records', {})), sum = key => records.reduce((all, one) => all + (one[key] || 0), 0);
      function set(key, value, told) {
        const all = Core.get('settings', {});
        all[key] = value;
        Core.put('settings', all);
        if (told) Core.send({ cmd: 'setting', key, value });
      }
      /* The player with the first Pokémon of the team chosen last, or of the first one that is saved. */
      const picture = h('div.id-picture'), partner = (Battles.own() || { members: [] }).members[0];
      const pose = () => UI.exchange(picture, UI.trainer(me.trainer), ...(partner ? [UI.troop([partner])] : []));
      pose();
      const name = UI.field({ label: 'Name', value: me.name, say: 'Your name in battle, at most ten letters.', click: async () => {
        const text = window.Keyboard && await Keyboard.ask({ title: 'Your name?', value: me.name, max: 10, kind: 'name' });
        if (text) { me.name = World.short(text) || me.name; set('name', me.name); name.set(me.name); }
      } });
      const trainer = UI.field({ label: 'Trainer', value: (World.trainer(me.trainer) || {}).name, say: 'Who stands there for you in battle.', click: async () => {
        const id = await UI.go('cast', { value: me.trainer });
        if (id) { me.trainer = id; set('trainer', id); me.name = Battles.me().name; name.set(me.name); trainer.set((World.trainer(id) || {}).name); pose(); }
      } });
      root.classList.add('settings');
      root.append(
        h('section.id-card.plate', h('b.cap.id-title', { text: 'Trainer Card' }), picture,
          h('div.facts', fact('Battles', sum('battles')), fact('Wins', sum('wins')), fact('Best streak', records.reduce((best, one) => Math.max(best, one.best || 0), 0))), name, trainer),
        h('section.settings-lines',
          h('b.cap.settings-head', { text: 'Sound' }),
          UI.slider({ label: 'Music', value: saved.musicVolume, step: 10, say: 'How loud the music is.', change: v => set('musicVolume', v, true) }),
          UI.slider({ label: 'Effects', value: saved.soundVolume, step: 10, say: 'How loud moves and cries are.', change: v => set('soundVolume', v, true) }),
          h('b.cap.settings-head', { text: 'Battle' }),
          UI.choice({ label: 'Speed', items: SPEEDS, value: saved.battleSpeed, say: 'How fast moves and messages go by.', change: v => set('battleSpeed', v, true) }),
          h('b.cap.settings-head', { text: 'Picture' }),
          UI.toggle({ label: 'Full screen', value: saved.fullscreen, sayOn: 'The game fills the screen.', sayOff: 'The game runs in a window.', change: v => set('fullscreen', v, true) }),
          UI.toggle({ label: 'Menu battles', value: saved.behind !== false, sayOn: 'Two trainers of the computer battle behind the menu.', sayOff: 'A picture of a stage stands behind the menu.', change: v => { set('behind', v); UI.living(v); } }),
          h('div.row.settings-foot', UI.button({ text: 'Controls', say: 'The buttons and keys of the menu and of a battle.', click: () => UI.go('controls') }), UI.button({ text: 'About', say: 'What the simulator is built on.', click: () => UI.go('about') }))));
      UI.reveal(root);
    },
  });

  const ABOUT = [
    ['The game', 'Your own Pokémon XD as a program for the Mac: the native port and the decompilation its community made.'],
    ['Orre Launcher', 'By Chase Myers. Builds and starts the game, reads its models, and keeps the rooms for online battles.'],
    ['Orre Spectacle', 'Pokémon, moves, Mega Evolution, Z-Moves, Dynamax and stages, made on this Mac from your own games.'],
    ['Fonts', 'Inter and Barlow Condensed, both under the SIL Open Font License.'],
    ['A fan project', 'Free of charge, and not made or endorsed by Nintendo, Creatures, GAME FREAK or Genius Sonority. All names belong to their owners.'],
  ];
  UI.screen('about', {
    title: 'ABOUT', sub: 'What the simulator is built on.', tone: 'ember', hints: [['b', 'Back']],
    open(root) {
      root.classList.add('about');
      root.append(h('img.about-logo', { src: 'art/logo.png', alt: '', decoding: 'sync' }), h('div.about-words', ABOUT.map(([name, text]) => h('div.about-one', h('b.cap', { text: name }), h('p', { text })))));
      UI.say('Version ' + Core.hello.version);
      UI.reveal(root);
    },
  });
})();
