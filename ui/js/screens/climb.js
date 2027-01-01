/* A trainer of Battle 100 face to face: before the battle, with a word and the order of the own team, and after it.
 *
 *   UI.go('hundredfoe')              → true when the battle may begin
 *   UI.go('hundredafter', result)    result of Climb.fight() → 'on' for the next trainer, nothing for the mountain
 */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);

  /* the place of the battle behind everything, the trainer at the right, and what the trainer says */
  const scene = foe => [h('div.climb-scene', UI.stage(foe.arena)), h('div.climb-scene-foe', UI.trainer(foe.trainer, { flip: true }))];
  const speech = (foe, text, hint) => h('div.plate.climb-speech', h('div.climb-speech-name', foe.master ? UI.icon('star') : null, h('span', { text: foe.class }), h('b', { text: foe.name })), h('p', { text }), hint ? h('p.climb-speech-hint', { text: hint }) : null);

  UI.screen('hundredfoe', {
    title: 'BATTLE', tone: 'blue',
    open(root) {
      let status = Climb.status(), held = -1;
      const foe = status.next, zone = Climb.zones()[status.zone - 1], known = Climb.save().met[status.n - 1] !== '0';
      const list = h('div.climb-order', { 'data-group': '' }), lines = status.team.map((_, i) => h('div.climb-order-line', { tabindex: 0, onclick: () => press(i) }));
      lines.forEach((line, i) => { line.onNav = name => walk(name, i); });

      function press(i) {
        if (held < 0) held = i; else { swap(i); held = -1; }
        paint();
      }
      /* the one that is held goes up and down with its line */
      function walk(name, i) {
        if (held < 0) return false;
        const to = i + ({ up: -1, down: 1 }[name] || 0);
        if (name === 'b') { held = -1; Core.sound('back'); paint(); return true; }
        if (name === 'a' || to === i) return name !== 'a';
        if (to < 0 || to >= lines.length) return true;
        swap(to);
        held = to;
        Nav.focus(lines[to]);
        paint();
        return true;
      }
      function swap(to) {
        const order = status.order.slice(), [one] = order.splice(held, 1);
        order.splice(to, 0, one);
        Climb.keep(OrreHundred.setOrder(Climb.save(), order));
        status = Climb.status();
      }
      function paint() {
        lines.forEach((line, i) => {
          const m = status.team[i], fights = i < status.size;
          line.replaceChildren(h('span.num', { text: fights ? i + 1 : '–' }), Kit.face(m), h('b', UI.fit(h('b', { text: Kit.memberName(m) }))), UI.types(Kit.species(m.id).types));
          line.classList.toggle('waits', !fights);
          line.classList.toggle('held', i === held);
          line.dataset.say = held >= 0 ? 'Up and down move it.' : !fights ? 'Waits at the camp this time.' : status.format === 'doubles' && i < 2 ? 'Is sent out first.' : i ? '' : 'Is sent out first.';
        });
        UI.hints(held >= 0 ? [['a', 'Put it here'], ['b', 'Stop']] : [['a', 'Choose'], ['b', 'Mountain']]);
        if (lines.includes(Nav.current)) UI.say(Nav.current.dataset.say);
      }

      const go = UI.button({ text: 'Battle', kind: 'main', click: () => UI.back(true), say: `${status.size} against ${status.size}, everybody at level ${status.level === foe.level ? foe.level : status.level + ', the other side at ' + foe.level}.` });
      go.dataset.first = '';
      // the way into the list leads to the one who goes first; later to where it was left
      let been = false;
      go.onNav = name => { if (been || name !== 'left') return false; been = true; Nav.focus(lines[0]); return true; };
      list.append(h('div.climb-order-head', h('b.cap', { text: 'Your order' }), h('span.small', { text: status.size < 6 ? `the first ${status.size} fight` : 'all six fight' })), ...lines);
      root.append(...scene(foe), h('div.plate.climb-order-plate', list), h('div.climb-meeting', speech(foe, foe.lines.before, known ? 'You have met before: ' + foe.theme + '.' : ''), h('div.climb-meeting-foot', Climb.balls(foe.size), h('span', { text: 'Level ' + foe.level }), go)));
      Climb.tone(zone.look);
      Climb.song('way');
      UI.title(foe.champion ? 'THE CHAMPION' : foe.master ? 'ZONE MASTER' : 'BATTLE ' + status.n, foe.master ? 'Battle ' + status.n : zone.name);
      paint();
      UI.reveal(root);
    },
  });

  // ---- after the battle ----

  const ENDS = {
    next: { word: 'WIN', on: 'Next trainer', say: 'Straight on to the next one.' },
    zone: { word: 'WIN', on: 'Next zone', say: 'Rest, then go on.' },
    summit: { word: 'WIN' },
    back: { word: 'LOSE', on: 'From the camp', say: 'Back to the first trainer of the zone.' },
    over: { word: 'LOSE' },
    again: { word: 'DRAW', on: 'Fight again', say: 'Nobody won, so the battle does not count.' },
  };

  let since = 0;
  UI.screen('hundredafter', {
    title: 'BATTLE', tone: 'blue',
    /* Who was still pressing A for the last message of the battle does not skip the result with it. */
    key: () => performance.now() - since < 700,
    open(root, got) {
      const { event, foe, own, end, zone } = got, kind = ENDS[event], zones = Climb.zones(), won = kind.word === 'WIN', here = zones[zone - 1];
      const party = (end.party || [])[0] || [];
      const tell = {
        next: got.record ? 'You have never been this high up before.' : '',
        zone: zones[zone] ? `Next comes zone ${zone + 1}: ${zones[zone].name}. Another team may take over now.` : '',
        summit: 'A hundred battles. Nobody stands higher than you now.',
        back: `You wake up at the camp of zone ${zone}. Another team may take over now.`,
        over: `The climb ends at trainer ${got.n}.`,
        again: 'Nobody has won.',
      }[event];
      const camp = event === 'zone' || event === 'back';
      const other = UI.button({ text: 'Other team', say: 'Another six go on from here.', click: async () => { if (await Climb.relieve()) UI.back('on'); } });
      const button = (text, value, say, main) => { const el = UI.button({ text, say, kind: main ? 'main' : '', click: () => UI.back(value) }); if (main) el.dataset.first = ''; return el; };
      root.append(...scene(foe),
        h('div.climb-after', h('div.climb-after-word.climb-word-' + kind.word.toLowerCase(), h('b', { text: event === 'zone' ? 'ZONE ' + zone : event === 'summit' ? 'SUMMIT' : kind.word }), event === 'zone' ? h('span.cap', { text: 'conquered' }) : null),
          tell ? h('p.climb-after-tell', { text: tell }) : null,
          h('div.climb-after-team' + (own.length > 4 ? '.many' : ''), own.map((m, i) => { const p = party[i], left = p ? p.hp / (p.max || 1) : undefined; return Kit.face(m, { hp: left, gone: left === 0 }); })),
          h('div.facts', Climb.fact('Turns', end.turns || 0), Climb.fact('Pokémon', (end.left || [0, 0]).join(' : ')), Climb.fact('Trainers beaten', OrreHundred.records(got.save).beaten))),
        h('div.climb-meeting', speech(foe, won ? foe.lines.lose : event === 'again' ? foe.lines.before : foe.lines.win),
          h('div.climb-meeting-foot', ...(event === 'summit' ? [button('Hall of fame', 'hall', 'Your team takes its place there.', true)] : event === 'over' ? [button('To the mountain', undefined, 'A new climb begins at its foot.', true)]
            : [camp ? other : button('Mountain', undefined, 'Look at the way so far.'), button(kind.on, 'on', kind.say, true)]))));
      Climb.tone(here.look);
      Climb.song(camp ? 'camp' : 'way');
      UI.title('BATTLE ' + got.n, foe.champion ? 'Champion of Mt. Battle' : foe.master ? 'Zone Master of ' + here.name : here.name);
      UI.hints([['a', 'Choose'], ['b', 'Mountain']]);
      if (event !== 'again') Core.sound(won ? 'start' : 'back');
      UI.reveal(root);
      since = performance.now();
    },
  });
})();
