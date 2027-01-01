/* Before a battle: a few choices at the left, the battle as a poster at the right. The last choices are remembered.
 *   UI.go('setup', { mode: 'random' })   new teams for both sides, against the computer
 *   UI.go('setup', { mode: 'free' })     own or random teams: against the computer, two players, or watching */
(function () {
  'use strict';
  const h = UI.h;

  const STYLES = [['singles', 'Single Battle', 'One Pokémon on each side.'], ['doubles', 'Double Battle', 'Two Pokémon on each side, as Orre likes it.']];
  /* Two players choose one after the other. With a second controller each has his own, otherwise both use the same. */
  const CONTROLLERS = [['Keys for both', 'Two players take turns at the keys.'], ['One for both', 'Two players take turns with one controller.'], ['One each', 'Two players with a controller each.']];
  const SIZES = [3, 4, 5, 6].map(n => [n, n + ' Pokémon', 'Each side brings ' + n + ' Pokémon.']);
  const LEVELS = [[50, 'Level 50', 'Level 50. Strong Pokémon of a random team are a little lower.'], [100, 'Level 100', 'Level 100. Strong Pokémon of a random team are a little lower.']];
  const STRENGTHS = [[0, 'Easy', 'Chooses what comes to mind.'], [1, 'Normal', 'Knows the types and uses them.'], [2, 'Hard', 'Thinks about your next move.'], [3, 'Expert', 'Forgives nothing.']];
  const POWERS = [['all', 'Everything', 'Mega Evolution, Z-Moves and Dynamax, once each.'], ['mega', 'Mega Evolution', 'Only Mega Evolution.'], ['zmove', 'Z-Moves', 'Only Z-Moves.'], ['dynamax', 'Dynamax', 'Only Dynamax and Gigantamax.'], ['none', 'None', 'Moves, items and abilities, nothing else.']];
  const FIRST = {
    random: { style: 'singles', size: 6, level: 50, strength: 1, power: 'all', stage: 'random', rival: 'random' },
    free: { players: 'cpu', style: 'singles', level: 0, strength: 1, power: 'all', stage: 'random', rival: 'random', teams: [-1, -1] },
  };

  const row = (list, id) => list.find(one => one[0] === id) || list[0];
  let end = null;
  const step = (list, id, by) => list[(list.findIndex(one => one[0] === id) + by + list.length) % list.length][0];

  UI.screen('setup', {
    tone: 'violet', hints: [['a', 'Choose'], ['b', 'Back'], ['start', 'Battle']],
    open(root, { mode }) {
      const chosen = Object.assign({}, FIRST[mode], Core.get('last', {})[mode]);
      const free = mode === 'free';
      UI.title(free ? 'Free Battle' : 'Random Battle', free ? 'Your teams, your rules.' : 'Nobody knows the teams. Not even you.');

      const fields = [], two = ['two', 'Two Players'];
      const players = [['cpu', 'You VS Computer', 'You against the computer.'], two, ['watch', 'Watch', 'The computer plays both sides. Lean back.']];
      const levels = free ? [[0, 'As they are', 'Every Pokémon keeps its own level.'], ...LEVELS] : LEVELS;
      /* A field whose value turns with left and right; A shows all values with their meaning. */
      function field(label, key, list) {
        chosen[key] = row(list, chosen[key])[0];
        const el = UI.field({ label, change: by => set(step(list, chosen[key], by)), click: async () => {
          const value = await UI.dialog({ title: label, items: list.map(one => [one[0], one[1]]), first: chosen[key], says: list.map(one => one[2]) });
          if (value !== null) set(value);
        } });
        function set(value) { chosen[key] = value; keep(); }
        fields.push(() => { const one = row(list, chosen[key]); el.set(one[1]); el.dataset.say = one[2]; if (Nav.current === el) UI.say(one[2]); });
        return el;
      }
      const stage = UI.field({ label: 'Stage', say: 'All stages with their pictures.', click: pickStage, change: by => {
        const ids = ['random', ...World.stages.map(one => one.id)], at = ids.findIndex(id => String(id) === String(chosen.stage));
        chosen.stage = ids[(at + by + ids.length) % ids.length]; keep();
      } });
      async function pickStage() {
        const id = await UI.go('stages', { value: chosen.stage, random: true });
        if (id !== undefined) { chosen.stage = id; keep(); }
      }
      fields.push(() => stage.set(chosen.stage === 'random' ? 'Random' : (World.stage(chosen.stage) || {}).name));

      const scene = h('div.poster-scene'), place = h('div.poster-place'), corners = [h('div.corner.corner-one', { tabindex: 0 }), h('div.corner.corner-two', { tabindex: 0 })];
      corners.forEach((corner, n) => corner.addEventListener('click', () => ask(n)));
      const slices = UI.slices(World.stages);
      const start = UI.button({ text: 'Start battle', kind: 'main', say: 'Start with these rules.', click: battle });
      start.dataset.first = ''; start.dataset.sound = 'start';

      root.classList.add('setup');
      const opponent = field('Opponent', 'strength', STRENGTHS), controllers = UI.field({ label: 'Controllers' });
      controllers.inert = true;
      fields.unshift(() => {
        const [value, say] = CONTROLLERS[Math.min(2, Core.hello.pads || 0)];
        two[2] = say;
        opponent.hidden = chosen.players === 'two';
        controllers.hidden = !opponent.hidden;
        controllers.set(value);
      });
      end = Core.on('pads', paint);
      const list = h('div.fields', { data: { group: 'fields' } }, free && field('Players', 'players', players), field('Battle style', 'style', STYLES), !free && field('Pokémon', 'size', SIZES),
          field('Level', 'level', levels), stage, field('Special moves', 'power', POWERS), opponent, controllers);
      root.append(list, h('div.poster-column', h('div.poster.plate', h('div.poster-inside', scene, place), corners, h('span.versus-sign', { text: 'VS' })), h('div.poster-foot', start)));

      /* The fields need left and right for themselves, so the way to the button leads over their ends. */
      let used = list.firstChild;
      const last = () => (opponent.hidden ? opponent.previousSibling : opponent);
      const goto = (el, info) => { if (!info.repeat) Nav.focus(el); return true; };
      list.addEventListener('chosen', () => { used = Nav.current; });
      list.onNav = (name, info) => (name === 'down' && Nav.current === last()) || (name === 'up' && Nav.current === list.firstChild) ? goto(start, info) : false;
      start.onNav = (name, info) => (name === 'left' ? goto(used, info) : name === 'down' ? goto(list.firstChild, info) : false);

      /* ---- the two sides ---- */

      const own = n => (chosen.teams && chosen.teams[n] >= 0 && window.TeamStore ? TeamStore.get(chosen.teams[n]) : null);
      const somebody = Battles.rival('random', Battles.me().trainer).trainer;       // the outline of anybody
      function people() {
        const me = Battles.me(), rival = chosen.rival === 'random' ? { who: 'cpu', trainer: somebody, dark: true, name: 'Random trainer', title: '' } : Battles.rival(chosen.rival);
        if (chosen.players === 'two') return [me, Object.assign(rival, { who: 'human' })];
        if (chosen.players === 'watch') return [Object.assign(me, { who: 'cpu' }), rival];
        return [me, rival];
      }
      const PILL = { 0: { human: 'P1', cpu: 'COM' }, 1: { human: 'P2', cpu: 'COM' } };
      function paint() {
        fields.forEach(show => show());
        const known = chosen.stage !== 'random' && World.stage(chosen.stage);
        const showing = known ? String(known.id) : 'any';
        if (scene.dataset.showing !== showing) UI.exchange(scene, known ? UI.stage(known.id) : slices);
        scene.dataset.showing = showing;
        place.replaceChildren(h('b.cap', { text: known ? known.name : 'Random stage' }), known ? UI.marks(known) : '');
        people().forEach((one, n) => {
          const team = own(n), count = free ? 6 : chosen.size, lead = team && team.members.filter(Boolean).slice(0, chosen.style === 'doubles' ? 2 : 1);
          corners[n].dataset.say = free ? 'Choose the trainer and the team of this side.' : n ? 'Choose who you battle.' : 'Your name and trainer are in the settings.';
          const state = JSON.stringify([one, count, team, lead]);
          if (corners[n].dataset.state === state) return;
          corners[n].dataset.state = state;
          UI.exchange(corners[n], h('div.figures' + (count < 5 ? '.few' : ''), UI.trainer(one.trainer, { flip: !!n, dark: one.dark }), lead && UI.troop(lead, { flip: !n })),
            h('div.corner-plate.plate', h('span.pill.' + one.who, { text: PILL[n][one.who] }), h('span.corner-name', UI.fit(h('b', { text: one.name }))), h('span.corner-team', UI.fit(h('span', { text: [one.title, team ? team.name : 'Random team'].filter(Boolean).join(' · ') }))),
              h('span.corner-six' + (count === 4 ? '.four' : ''), Array.from({ length: count }, (_, i) => { const mon = team && team.members[i]; return team ? UI.face(mon && UI.looks(mon)) : h('span.face.unknown', h('span.octa', h('b', { text: '?' }))); }))));
        });
      }
      function keep() {
        const all = Core.get('last', {});
        all[mode] = chosen;
        Core.put('last', all);
        paint();
      }
      async function ask(n) {
        const items = [];
        if (n) items.push(['trainer', 'Trainer']);
        if (free) items.push(['team', 'Saved team'], ['random', 'Random team']);
        if (!n) items.push(['me', 'Name and trainer']);
        const what = items.length > 1 ? await UI.dialog({ title: n ? 'Second side' : 'First side', items }) : items[0][0];
        if (what === 'trainer') { const id = await UI.go('cast', { value: chosen.rival, random: true }); if (id !== undefined) { chosen.rival = id; keep(); } }
        if (what === 'me') { await UI.go('settings', { tab: 'you' }); paint(); }
        if (what === 'random') { chosen.teams[n] = -1; keep(); }
        if (what === 'team') { const got = await UI.go('teams', { choose: true, title: 'Which team?', format: chosen.style }); if (got) { chosen.teams[n] = got.index; keep(); } }
      }

      /* ---- the battle, and the next one ---- */

      function make() {
        const [me, rival] = people();
        const other = Object.assign(Battles.rival(chosen.rival, me.trainer), { who: rival.who });
        const sides = [me, other].map((side, n) => {
          const team = own(n);
          const members = team ? team.members.map(m => Object.assign({}, m, chosen.level ? { level: chosen.level } : {})) : Battles.team({ format: chosen.style, size: free ? 6 : chosen.size, level: chosen.level || 50, power: chosen.power });
          return Object.assign(side, { team: members });
        });
        return Battles.make({ tag: chosen.players === 'watch' ? 'watch' : mode, format: chosen.style, stage: chosen.stage, power: chosen.power, strength: chosen.strength, sides });
      }
      let busy = false;
      async function battle() {
        if (busy) return;
        busy = true;
        for (let next = 'again'; next === 'again' || next === 'stage';) {
          if (next === 'stage') { const id = await UI.go('stages', { value: chosen.stage, random: true }); if (id === undefined) break; chosen.stage = id; keep(); }
          let made;
          try { made = make(); } catch (error) { console.error(error && error.stack || error); UI.toast('This battle could not be set up. Try other rules.', 'bad'); break; }
          const result = await UI.fight(made.battle, { sides: made.sides });
          if (!result) break;
          const record = made.battle.tag === 'watch' || chosen.players === 'two' ? null : Battles.note(mode, result.winner);
          next = await UI.go('results', { battle: made.battle, sides: made.sides, result, record });
        }
        busy = false;
      }
      this.start = battle;
      paint();
      UI.reveal(root);
    },
    close() { end(); },
    key(name) {
      if (name !== 'start') return false;
      Core.sound('start');
      this.start();
      return true;
    },
  });
})();
