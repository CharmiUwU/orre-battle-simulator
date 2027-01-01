/* Battle 100: the mountain, where a climb begins and goes on. The rules are OrreHundred's; here they get their buttons.
 *
 *   UI.go('hundred')        the mountain: the next trainer, the own team, the zones with all who were met
 *   UI.go('hundredstart')   style, level, what a loss means, team size and team → true when a climb has begun
 *   Climb                   what the screens of Battle 100 share: the save, the next battle, small parts
 */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);
  const SIX = 6;

  const Climb = {
    save: () => OrreHundred.fix(Core.get('hundred', null)),
    keep(save) { Core.put('hundred', save); return save; },
    hero: () => Battles.me().trainer,
    status: () => OrreHundred.status(Climb.save(), Climb.hero()),
    zones: () => OrreHundred.zones(Climb.hero()),
    choice(key, id) { const option = OrreHundred.options.find(o => o.key === key); return option.choices.find(c => c.id === String(id)) || option.choices[0]; },
    /* what speaks against a team up there, or '' */
    problem(team, format) {
      if (team.members.length < SIX) return 'A climb needs six Pokémon.';
      const found = OrreTeams.check(team, OrreHundred.teamRules(format));
      return found.length ? found[0].text : '';
    },
    /* one of the saved teams that keeps to the rules → six members, or nothing */
    async team(format, title) {
      const got = await UI.go('teams', { choose: true, title, format, check: team => Climb.problem(team, format) });
      return got && got.team.members;
    },
    /* at the start of a zone: the team that goes on → true when there is another one */
    async relieve() {
      const team = await Climb.team(Climb.status().format, 'WHO TAKES OVER?');
      if (team) Climb.keep(OrreHundred.setTeam(Climb.save(), team));
      return !!team;
    },

    time(seconds) { const two = n => String(n).padStart(2, '0'), m = Math.floor(seconds / 60), s = two(Math.floor(seconds % 60)); return m < 60 ? m + ':' + s : Math.floor(m / 60) + ':' + two(m % 60) + ':' + s; },
    fact: (name, value) => h('span.fact', h('span', { text: name }), h('b', { text: value })),
    balls: (count, of = SIX) => h('span.climb-balls', Array.from({ length: of }, (_, i) => h('i' + (i < count ? '' : '.none'), { html: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.500"/><path d="M1.500 12a10.500 10.500 0 0 1 21 0z"/><path d="M1.500 10.800h21v2.400h-21z"/><circle cx="12" cy="12" r="3.600"/></svg>' }))),
    /* the six in their order; those who wait are dark */
    six: (team, size) => h('span.climb-six', team.map((m, i) => Kit.face(m, { gone: i >= size }))),
    rank: t => (t.champion ? 'Champion' : t.master ? 'Zone Master' : ''),
    /* the colour of the page follows the zone */
    tone(look) { UI.top.el.dataset.tone = document.documentElement.dataset.tone = look; },
    /* the songs up there, by their numbers in the game; without a name the menu has its own again */
    song(name) { Core.send({ cmd: 'music', id: { way: 1068, camp: 1193, desk: 1194 }[name] || 0 }); },

    /* The battle against the next trainer, from the first word to the entry in the save → what OrreHundred.result says and { foe, own, end }, or null */
    async fight() {
      const before = Climb.save(), save = Climb.keep(OrreHundred.begin(before)), me = Battles.me(), s = OrreHundred.status(save, me.trainer), foe = s.next, own = s.team.slice(0, s.size);
      let began = Date.now();
      const deaf = Core.on('battle_start', () => { began = Date.now(); });
      const end = await UI.fight(OrreHundred.toBattle(save, me), {
        title: 'Battle ' + s.n, note: OrreHundred.zones()[s.zone - 1].name,
        sides: [{ name: me.name, who: 'human', trainer: me.trainer, team: own }, { name: foe.name.toUpperCase(), title: foe.class, who: 'cpu', trainer: foe.trainer, team: foe.team, hidden: true }],
      });
      deaf();
      if (!end) { Climb.keep(before); return null; }
      const got = OrreHundred.result(save, { winner: end.winner, reason: end.reason, turns: end.turns, seconds: (Date.now() - began) / 1000, now: Date.now() });
      Climb.keep(got.save);
      Battles.note('hundred', end.winner);
      return Object.assign(got, { foe, own, end });
    },
    /* one trainer after the other, until the player wants to see the mountain again */
    async on() {
      for (;;) {
        if (!await UI.go('hundredfoe')) return;
        const got = await Climb.fight(), next = got && await UI.go('hundredafter', got);
        if (next === 'hall') UI.go('hundredhall');
        if (next !== 'on') return;
      }
    },
  };
  globalThis.Climb = Climb;

  // ---- the mountain ----

  UI.screen('hundred', {
    title: 'BATTLE 100', tone: 'teal', hints: [['b', 'Back']],
    open(root, args, screen) {
      const zones = Climb.zones(), panel = h('div.plate.climb-panel'), buttons = h('div.climb-buttons', { 'data-group': '' });
      const mountain = Mountain.create({ zones, chosen: showZone });
      let status = null, save = null;
      buttons.onNav = name => { if (name !== 'right' || Nav.current !== buttons.lastElementChild) return false; mountain.focus(status ? status.zone : 1); Core.sound('move'); return true; };
      buttons.addEventListener('chosen', () => { mountain.light(0); showNext(); });

      function read() {
        save = Climb.save();
        status = Climb.status();
        const zone = zones[(status ? status.zone : 1) - 1];
        mountain.show({ met: save.met, at: status ? status.n : 0 });
        Climb.tone(zone.look);
        Climb.song(status && status.change ? 'camp' : 'way');
        UI.title('BATTLE 100', status ? zone.name : 'Mt. Battle');
        const button = (text, click, o) => UI.button(Object.assign({ text, click }, o));
        buttons.replaceChildren(...(status ? [
          button(status.again ? 'Fight again' : 'Battle', () => Climb.on(), { kind: 'main', say: status.again ? 'The last battle did not come to its end.' : 'Meet the next trainer.' }),
          status.change ? button('Team', change, { pad: 'y', say: 'At the start of a zone another team may take over.' }) : null,
          button('Records', records, { pad: 'z', say: 'Your best climbs and the hall of fame.' })]
          : [button('Start a climb', start, { kind: 'main', say: 'Choose the rules and six Pokémon.' }), button('Records', records, { pad: 'z', say: 'Your best climbs and the hall of fame.' })]).filter(Boolean));
        UI.hints([['a', 'Choose'], ['b', 'Back'], ...(status ? [['x', 'More']] : [])]);
        showNext();
        Nav.focus(buttons.firstElementChild, { quiet: true });
      }

      function showNext() {
        if (!status) {
          const records = OrreHundred.records(save);
          UI.exchange(panel, h('div.climb-head', h('b.cap', { text: 'A hundred trainers' })),
            h('p.climb-text', { text: 'Ten zones lead to the crater of Mt. Battle, and ten trainers stand in each. The tenth is the master of the zone. On the summit the champion waits.' }),
            h('p.climb-text', { text: 'Bring six Pokémon. Everybody is healed after each battle.' }),
            h('div.facts', Climb.fact('Trainers beaten', records.beaten + ' of 100'), Climb.fact('Summits', records.hall.length), Climb.fact('Battles won', records.total.wins)));
          return;
        }
        const t = status.next;
        UI.exchange(panel,
          h('div.climb-head', h('b.cap', { text: status.again ? 'Fight again' : t.master ? Climb.rank(t) : 'Next battle' }), h('span.climb-count', h('b.num', { text: status.n }), ' of 100')),
          h('div.climb-foe', UI.trainer(t.trainer), h('div.climb-who',
            h('span.climb-class', { text: t.class }), h('span.climb-name', UI.fit(h('b', { text: t.name }))), h('span.climb-class', Climb.balls(status.size), h('span', { text: 'Level ' + t.level })))),
          h('div.climb-own', h('div.climb-title', h('b.cap', { text: 'Your team' }), h('span.small', { text: status.size < SIX ? `the first ${status.size} fight` : 'all six fight' })), Climb.six(status.team, status.size)),
          h('div.facts', Climb.fact('Won', status.wins), Climb.fact('Lost', status.losses), Climb.fact('Time', Climb.time(status.seconds)), Climb.fact('Highest', status.best)));
      }

      function showZone(n) {
        const zone = zones[n - 1], beaten = zone.trainers.filter(t => save.met[t.n - 1] === '2').length;
        UI.exchange(panel,
          h('div.climb-head', h('span.climb-zone-sign', h('b', { text: n })), h('b.cap', UI.fit(h('b', { text: zone.name }))), h('span.climb-count', h('b.num', { text: beaten }), ' of 10')),
          h('div.climb-zone-list', zone.trainers.map(t => {
            const met = save.met[t.n - 1];
            return h('div.climb-zone-line' + (met === '2' ? '.won' : '') + (status && status.n === t.n ? '.here' : ''), h('span.num', { text: t.n }), h('b', { text: met === '0' ? '– – –' : t.name }),
              h('span', { text: met === '0' ? Climb.rank(t) : t.class }), h('i.climb-zone-mark' + (t.master ? '.master' : '')));
          })));
      }

      async function start() { if (await UI.go('hundredstart')) Climb.on(); }
      const records = () => UI.go('hundredhall');
      const change = () => Climb.relieve();
      async function more() {
        const rules = { format: status.format, level: status.levels, loss: status.loss, size: status.sizes };
        const what = await UI.dialog({ title: 'THIS CLIMB', body: h('div.facts.climb-rules', OrreHundred.options.map(o => Climb.fact(o.name, Climb.choice(o.key, rules[o.key]).name))),
          items: [['on', 'Go on climbing'], ['up', 'Give up the climb']] });
        if (what === 'up' && await UI.ask(`Give up at trainer ${status.n}? The next climb begins at the foot of the mountain.`, 'GIVE UP', 'GO ON')) { Climb.keep(OrreHundred.giveUp(Climb.save())); read(); }
      }

      root.append(h('div.climb-sky'), h('div.climb', panel, buttons), mountain.el);
      screen.state = { read, change: () => status && status.change && change(), records, more: () => status && more() };
      read();
      UI.reveal(root);
    },
    show() { UI.top.state.read(); },
    close() { Climb.song(); },
    key(name) {
      const act = { x: 'more', y: 'change', z: 'records' }[name];
      if (!act) return false;
      UI.top.state[act]();
      return true;
    },
  });

  // ---- the start of a climb ----

  UI.screen('hundredstart', {
    title: 'START OF A CLIMB', sub: 'Everybody is healed after each battle.', tone: 'teal',
    open(root) {
      const wish = Object.assign({ format: 'doubles', level: '50', loss: 'zone', size: 'zone' }, Core.get('last', {}).climb);
      let members = wish.team && wish.team.length === SIX ? wish.team : null;
      const said = h('div.climb-start-said'), six = h('div.climb-start-six');
      const lines = OrreHundred.options.map(o => UI.choice({ label: o.name, items: o.choices.map(c => [c.id, c.name, c.text]), value: Climb.choice(o.key, wish[o.key]).id, change: v => { wish[o.key] = v; paint(); } }));
      const other = UI.button({ text: 'Choose a team', pad: 'y', click: choose, say: 'Six Pokémon. No species and no item twice.' });
      const go = UI.button({ text: 'To the mountain', kind: 'main', click: begin, say: 'The first trainer waits.' });

      const problem = () => (members ? Climb.problem({ format: wish.format, members }, wish.format) : 'Choose the six who climb with you.');
      function paint() {
        const text = problem();
        six.replaceChildren(...Array.from({ length: SIX }, (_, i) => Kit.face(members && members[i], members ? { name: Kit.memberName(members[i]) } : {})));
        said.replaceChildren(...(text ? [members ? Kit.mark() : null, h('span', { text })] : [h('span', { text: 'Ready for the mountain.' })]).filter(Boolean));
        go.disabled = !!text;
      }
      async function choose() {
        const got = await Climb.team(wish.format, 'WHO CLIMBS?');
        if (!got) return;
        members = got;
        paint();
        Nav.focus(go, { quiet: true });
      }
      function begin() {
        Core.put('last', Object.assign(Core.get('last', {}), { climb: Object.assign({}, wish, { team: members }) }));
        Climb.keep(OrreHundred.start(Climb.save(), Object.assign({}, wish, { team: members, seed: Battles.seed(), now: Date.now() })));
        UI.back(true);
      }
      root.append(h('div.climb-sky'), h('div.climb-start', h('div.plate.climb-start-rules', { 'data-group': '' }, lines), h('div.plate.climb-start-team', { 'data-group': '' }, six, h('div.climb-start-foot', said, other, go))));
      paint();
      (go.disabled ? other : go).dataset.first = '';
      Climb.song('desk');
      UI.top.state = { choose };
      UI.reveal(root);
    },
    key(name) { if (name !== 'y') return false; Core.sound('ok'); UI.top.state.choose(); return true; },
  });
})();
