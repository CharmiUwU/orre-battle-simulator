/* Start or Escape in a battle against the computer: the battle waits behind this window. */
(function () {
  'use strict';
  const h = UI.h;

  /* The press that opened this window is not meant for it. A key that is held repeats itself. A button of the pad that is
   * still down may be told once more as a new press, as the first thing here; it counts again when it has been let go. */
  const FIRST = { start: 1000, b: 250, a: 250 };      // ms: how soon after the opening a press is still that old one
  const BATTLE = { p: 'start', c: 'b' };              // keys of a battle that are only letters in the menu
  const free = new Set();
  let opened = 0, end = null;
  const old = (name, info) => info.repeat || (info.from === 'pad' && !free.has(name) && performance.now() - opened < FIRST[name]);

  UI.screen('pause', {
    tone: 'clear', bare: true, hints: [],
    open(root, { battle }) {
      opened = performance.now();
      free.clear();
      end = Core.on('pad', event => { if (!event.down) free.add(event.button); });
      const stage = World.stage(battle.arena) || { name: '' };
      const pick = (text, click) => h('div.pick', { tabindex: 0, onclick: click }, h('b', { text }));
      root.classList.add('pause');
      root.append(h('div.dialog-box.plate', h('div.well',
        h('div.dialog-title.cap', { text: 'Pause' }),
        h('div.facts', h('span.fact', h('span', { text: 'Stage' }), h('b', { text: stage.name })), h('span.fact', h('span', { text: 'Battle style' }), h('b', { text: battle.format === 'doubles' ? 'Double Battle' : 'Single Battle' }))),
        h('div.dialog-items', pick('Back to battle', () => UI.unpause('resume')), pick('Give in', give)), Controls.line(battle))));
    },
    close() { end(); },
    key(name, info) {
      if (name === 'text') name = BATTLE[info.text.toLowerCase()] || name;
      if (FIRST[name] && old(name, info)) return true;
      if (name !== 'b' && name !== 'start') return false;
      Core.sound('ok');
      UI.unpause('resume');
      return true;
    },
  });
  async function give() {
    if (await UI.ask('Give in? This battle counts as lost.', 'GIVE IN', 'FIGHT ON')) UI.unpause('forfeit');
  }
})();
