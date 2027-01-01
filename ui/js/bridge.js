/* The page's line to the game: commands go out through Core.send, events come in through Core.on, and saved values are
 * kept with Core.get and Core.put. In the game the messages pass through the web view's handler "orre"; in a plain
 * browser, or with ?mock in the address, js/mock.js plays the game's part. */
(function () {
  'use strict';
  const port = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.orre;
  const played = !port || /[?&]mock\b/.test(location.search);
  const listeners = new Map();
  const unsaved = new Set();
  let saving = 0, lastSound = 0;

  const copy = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

  function post(message) {
    if (!played) port.postMessage(message);
    else if (Core.game) setTimeout(() => Core.game(copy(message)), 0);
  }
  function save() {
    clearTimeout(saving);
    saving = 0;
    for (const key of unsaved) post({ cmd: 'save', key, value: Core.saved[key] });
    unsaved.clear();
  }

  const Core = {
    real: !played,
    hello: null,                /* the last hello of the game */
    saved: {},                  /* everything that is saved, by key */
    game: null,                 /* mock.js: the stand-in for the game */

    send(message) {
      if (unsaved.size && message.cmd !== 'sound') save();
      post(message);
    },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);
    },
    once(event, fn) {
      const end = Core.on(event, message => { end(); fn(message); });
      return end;
    },
    receive(message) {
      if (!message || !message.ev) return;
      if (message.ev === 'hello') {
        Core.hello = message;
        Core.saved = Object.assign({}, message.save);
      }
      for (const fn of [...(listeners.get(message.ev) || []), ...(listeners.get('*') || [])]) {
        try { fn(message); } catch (error) { console.error(message.ev + ': ' + (error && error.stack || error)); }
      }
    },
    get(key, fallback) {
      const value = Core.saved[key];
      return value === undefined || value === null ? fallback : copy(value);
    },
    /* Several changes in a row become one file. */
    put(key, value) {
      Core.saved[key] = copy(value);
      unsaved.add(key);
      if (!saving) saving = setTimeout(save, 250);
    },
    sound(name) {
      const now = Date.now();
      if (name === 'move' && now - lastSound < 45) return;
      lastSound = now;
      post({ cmd: 'sound', name });
    },
    start() {
      if (!played) return post({ cmd: 'ready' });
      const script = document.createElement('script');
      script.src = 'js/mock.js';
      script.onload = () => post({ cmd: 'ready' });
      document.head.appendChild(script);
    },
  };

  addEventListener('pagehide', save);
  window.Core = Core;
  window.OrreCore = { receive: Core.receive };
})();
