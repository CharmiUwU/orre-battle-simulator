/* The title: the living battle, the logo over it, and the wish to press Start as soon as the game is ready. */
(function () {
  'use strict';
  const h = UI.h;
  let end = null;

  UI.screen('title', {
    tone: 'clear', bare: true, hints: [],
    open(root) {
      const wish = h('div.title-band'), version = h('span');
      const wake = () => { wish.replaceChildren(h('span.title-press.cap', { text: 'Press Start' })); version.textContent = 'Version ' + Core.hello.version; };
      root.append(
        h('img.title-logo', { src: 'art/logo.png', alt: 'Orre Battle Simulator', decoding: 'sync' }),
        h('div.title-foot', wish, h('div.title-small', h('span', { text: 'Made by fans, from your own games' }), version)));
      root.addEventListener('click', enter);
      if (UI.ready) wake();
      else { wish.append(UI.loading()); end = Core.once('page_ready', wake); }
      UI.reveal(root);
    },
    close() { if (end) end(); end = null; },
    key(name) {
      if (name === 'a' || name === 'start') enter();
      return true;
    },
  });
  function enter() {
    if (!UI.ready) return;
    Core.sound('start');
    UI.home('menu');
  }
})();
