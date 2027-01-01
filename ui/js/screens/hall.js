/* Battle 100: the hall of fame with every team that has stood on the summit, and the records of each kind of climb.
 *
 *   UI.go('hundredhall')      opens with the latest entry */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);
  const SUMMIT = 37;                    // the stage in the crater
  const day = when => (when ? new Date(when).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' }) : '');
  const kindOf = o => ['format', 'level', 'loss', 'size'].map(key => Climb.choice(key, o[key]).name);

  UI.screen('hundredhall', {
    title: 'HALL OF FAME', tone: 'violet', hints: [['b', 'Back']],
    open(root, args, screen) {
      const all = OrreHundred.records(Climb.save()), body = h('div.hall-body');
      const tabs = UI.tabs({ items: [['hall', 'Hall of fame'], ['records', 'Records']], value: all.hall.length ? 'hall' : 'records', change: show });
      root.append(h('div.climb-sky'), h('div.hall', tabs, body));
      show(tabs.value);
      function show(tab) {
        Nav.blur();
        if (tab === 'hall') hall(); else records();
        UI.title(tab === 'hall' ? 'HALL OF FAME' : 'RECORDS', tab === 'hall' ? '' : `${all.beaten} of 100 trainers, ${all.total.wins.toLocaleString('en')} ${all.total.wins === 1 ? 'win' : 'wins'}`);
        if (UI.top === screen) Nav.first();
      }

      function hall() {
        if (!all.hall.length) { body.replaceChildren(h('div.hall-none', Climb.balls(6), h('b.cap', { text: 'Nobody has reached the summit yet' }), h('p', { text: 'The team that beats all hundred trainers stands here for good.' }))); return; }
        const view = h('div.plate.hall-view'), list = Rows.create({
          name: 'longlist-hall', rows: 6, gap: 0.3, tabs: true,
          make: () => h('div.plate.hall-line', h('b.num'), h('span')),
          draw(cell, one, i) { cell.children[0].textContent = all.hall.length - i; cell.children[1].replaceChildren(h('b', { text: day(one.when) }), h('small', { text: (one.format === 'singles' ? 'Singles' : 'Doubles') + ' · ' + kindOf(one)[1] })); },
          moved: one => {
            UI.exchange(view, UI.stage(SUMMIT), h('div.hall-team', one.team.map(m => h('div', Kit.body(m), h('b', UI.fit(h('b', { text: Kit.memberName(m) })))))),
              h('div.facts', Climb.fact('Lost battles', one.losses), Climb.fact('Turns', one.turns.toLocaleString('en')), Climb.fact('Time', Climb.time(one.seconds)), Climb.fact('Rules', kindOf(one).slice(2).join(', '))));
          },
        });
        list.el.dataset.first = '';
        body.replaceChildren(list.el, view);
        list.set(all.hall, 0);
      }

      /* The kinds of climb with the numbers of the chosen one, and the mountain with the flag where its best climb ended. */
      function records() {
        if (!all.kinds.length) { body.replaceChildren(h('div.hall-none', h('b.cap', { text: 'No climb yet' }), h('p', { text: 'Every kind of climb has records of its own.' }))); return; }
        const facts = h('div.plate.hall-facts'), mountain = Mountain.create({ zones: OrreHundred.zones() }), rows = Math.min(3, all.kinds.length), list = Rows.create({
          name: 'longlist-kinds', rows, gap: 0.3, tabs: true,
          make: () => h('div.plate.hall-line', h('span'), h('b.num')),
          draw(cell, kind) {
            const names = kindOf(kind);
            cell.children[0].replaceChildren(h('b', { text: names.slice(0, 2).join(', ') }), h('small', { text: names.slice(2).join(', ') }));
            cell.children[1].textContent = kind.best;
          },
          moved(kind) {
            const top = kind.summits > 0;
            facts.replaceChildren(Climb.fact('Highest', kind.best), Climb.fact('Streak', kind.streak), Climb.fact('Climbs', kind.climbs),
              Climb.fact('Summits', kind.summits), Climb.fact('Lost battles', top ? kind.losses : '–'), Climb.fact('Time', top ? Climb.time(kind.seconds) : '–'));
            mountain.show({ met: '2'.repeat(kind.best), at: kind.best });
          },
        });
        list.el.style.height = `${rows * 4.2 - 0.3}rem`;
        list.el.dataset.say = 'Lost battles and time: the best of your climbs to the summit.';
        body.replaceChildren(h('div.hall-kinds', list.el, facts), mountain.el);
        list.set(all.kinds.sort((a, b) => b.best - a.best), 0);
      }
    },
  });
})();
