/* After a battle: who won, what is left of both teams, the record, and what comes next.
 *   await UI.go('results', { battle, sides, result, record }) → 'again', 'stage' or undefined (back) */
(function () {
  'use strict';
  const h = UI.h;
  const WHY = { forfeit: 'The other side gave in.', left: 'The other side left.', draw: 'Nobody is left standing.', time: 'Time is up.' };

  let since = 0;
  UI.screen('results', {
    tone: 'teal', hints: [['a', 'Choose'], ['b', 'Back']],
    /* Who was still pressing A for the last message of the battle does not start the next one with it. */
    key: () => performance.now() - since < 700,
    open(root, { battle, sides, result, record }) {
      const stage = World.stage(battle.arena) || { name: 'Result' }, winner = result.winner, won = winner === 0 || winner === 1;
      const human = sides.map(side => side.who === 'human'), alone = human[0] !== human[1];
      const word = n => (!won ? 'DRAW' : winner === n ? 'WIN' : 'LOSE');
      const fact = (name, value) => h('span.fact', h('span', { text: name }), h('b', { text: value }));
      const button = (text, value, say, first) => { const el = UI.button({ text, say, click: () => UI.back(value) }); if (first) el.dataset.first = ''; return el; };
      const mine = human[0] ? 0 : 1;
      UI.title(!won ? 'Draw' : alone ? (winner === mine ? 'You win!' : 'You lose') : sides[winner].name + ' wins!',
        (result.reason === 'forfeit' && alone && winner !== mine ? 'You gave in.' : WHY[result.reason]) || stage.name);
      root.classList.add('results');
      root.append(
        ...sides.map((side, n) => UI.band(n, Object.assign({}, side, { party: (result.party || [])[n], out: (result.left || [])[n] === 0 }), h('b.verdict.verdict-' + word(n).toLowerCase(), { text: word(n) }))),
        h('div.results-foot',
          h('div.facts', fact('Turns', result.turns || 0), fact('Pokémon', (result.left || [0, 0]).join(' : ')), record && fact('Wins', record.wins), record && fact('Streak', record.streak), record && fact('Best', record.best)),
          h('div.row', button('Again', 'again', 'The same rules once more.', true), button('Other stage', 'stage', 'Choose another stage, then battle again.'), button('Back', undefined, 'To the rules and teams.'))));
      if (alone && won) Core.sound(winner === mine ? 'start' : 'back');
      UI.reveal(root, 600);
      since = performance.now();
    },
  });
})();
