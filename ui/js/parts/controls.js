/* What the buttons of a battle do, for the controller and for the keys. The keys are not quite those of the menu (nav.js):
 * in a battle Esc and P are the pause, and C goes back. */
(function () {
  'use strict';
  const h = UI.h;
  const KEYS = { a: ['Return'], b: ['C'], r: ['E'], start: ['Esc', 'P'] };
  const POWERS = [['mega', 'Mega Evolution', 'Mega'], ['zmove', 'Z-Move', 'Z-Move'], ['dynamax', 'Dynamax', 'Dynamax']];

  const Controls = {
    /* The special moves a battle allows, short enough for a line of buttons. */
    powers(rules) {
      const may = POWERS.filter(([id]) => !rules || rules[id]);
      return may.length === 1 ? may[0][1] : may.map(one => one[2]).join(', ');
    },
    /* The buttons of this battle. Who only watches has nothing to choose. */
    line(battle) {
      const plays = battle.sides.includes('human'), powers = Controls.powers(battle.rules);
      const all = [...(plays ? [['a', 'Choose'], ['b', 'Back'], ...(powers ? [['r', powers]] : [])] : []), ['start', 'Pause']];
      return h('div.hints', all.map(([button, text]) => h('span.hint', UI.pad(button, KEYS[button]), h('span', { text }))));
    },
  };

  /* ---- the page with all of them ---- */

  const ARROWS = ['←', '↑', '↓', '→'];
  const MENU = [
    ['move', ARROWS, 'Move'],
    ['a', ['Return'], 'Choose'],
    ['b', ['Esc', '⌫'], 'Back'],
    ['xyz', ['X', 'Y', 'Z'], 'Shown at the bottom'],
    ['lr', ['Q', 'E'], 'Turn the page'],
    ['start', ['Space'], 'Start the battle'],
  ];
  const BATTLE = [
    ['move', ARROWS, 'Move'],
    ['a', ['Return', 'Space'], 'Choose'],
    ['b', ['C', '⌫'], 'Back'],
    ['r', ['E'], 'Mega Evolution, Z\u2011Move, Dynamax'],
    ['start', ['Esc', 'P'], 'Pause, give in'],
  ];
  const signs = name => (name === 'xyz' || name === 'lr' ? name.split('') : [name]).map(one => UI.pad(one));
  const row = ([button, keys, text]) => h('div.controls-row', h('span.controls-pad', signs(button)), h('span.controls-keys', keys.map(key => h('span.sign-key', { text: key }))), h('span', { text }));
  const plate = (title, rows, last) => h('section.controls-plate.plate', h('b.cap', { text: title }), h('div.well', rows.map(row), last && h('div.controls-row.controls-last', h('span', { text: last }))));

  UI.screen('controls', {
    title: 'CONTROLS', sub: 'What the buttons and keys do.', tone: 'ember', hints: [['b', 'Back']],
    open(root) {
      root.classList.add('controls');
      root.append(plate('In the menu', MENU), plate('In a battle', BATTLE, 'The mouse is only for the menu.'),
        h('p.controls-more', { text: 'On Xbox and PlayStation controllers L and R are the triggers, Z is the right shoulder button. Keys you have changed in Orre Launcher count in a battle.' }));
      UI.say('The mouse works everywhere in the menu. Its right button goes back.');
      UI.reveal(root);
    },
  });

  window.Controls = Controls;
})();
