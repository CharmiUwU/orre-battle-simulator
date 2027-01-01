/* Focus and input. Keys, pad buttons and the mouse all end in Nav.press(name, info), which asks the focused element
 * (el.onNav) and its parents, then the screen, and at last moves by position. The focused element has the class "on";
 * :focus is not used because it does not match while the window is behind another one. */
(function () {
  'use strict';
  const FOCUSABLE = '[tabindex="0"],button,input,textarea';
  const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'a', Escape: 'b', PageUp: 'l', PageDown: 'r' };
  const LETTERS = { x: 'x', y: 'y', z: 'z', q: 'l', e: 'r' };
  const MARKS = { ',': 'x', '.': 'y', '-': 'z' };

  const traps = [];
  const memory = new WeakMap();           /* group -> its last chosen entry */
  let mouse = { x: -1, y: -1 };

  const Nav = {
    current: null,
    typing: false,                        /* letters are text, not buttons */
    root: () => document.body,            /* app.js: the running screen */
    key: null,                            /* app.js: the running screen's own answer to a button */
    said: null,                           /* app.js: shows data-say of the focused element */
  };

  const scope = () => (traps.length ? traps[traps.length - 1].el : Nav.root());
  const usable = el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert]');
  const list = root => [...root.querySelectorAll(FOCUSABLE)].filter(usable);
  const isText = el => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range)$/.test(el.type)));
  const groupOf = el => el.closest('[data-group]');

  /* An entry scrolled out of its list lies under other parts of the screen: it only counts for moves inside that list. */
  function shown(el, from) {
    const box = el.closest('.scroll');
    if (!box || box.contains(from)) return true;
    const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    return a.bottom > b.top + 1 && a.top < b.bottom - 1 && a.right > b.left + 1 && a.left < b.right - 1;
  }

  function nearest(from, way, entries) {
    const [dx, dy] = WAYS[way], a = from.getBoundingClientRect();
    let best = null, least = Infinity;
    for (const el of entries) {
      if (el === from || el.contains(from) || from.contains(el) || !shown(el, from)) continue;
      const b = el.getBoundingClientRect();
      const ahead = dx > 0 ? b.left - a.right : dx < 0 ? a.left - b.right : dy > 0 ? b.top - a.bottom : a.top - b.bottom;
      const depth = dx ? Math.min(a.width, b.width) : Math.min(a.height, b.height);
      if (ahead < -depth / 2) continue;
      const low = dx ? Math.max(a.top, b.top) : Math.max(a.left, b.left);
      const high = dx ? Math.min(a.bottom, b.bottom) : Math.min(a.right, b.right);
      const aside = Math.max(0, low - high);
      if (aside > 0 && ahead < 0) continue;
      const off = Math.abs(dx ? a.top + a.bottom - b.top - b.bottom : a.left + a.right - b.left - b.right) / 2;
      const cost = Math.max(0, ahead) + aside * 3 + off * 0.3;
      if (cost < least) { least = cost; best = el; }
    }
    return best;
  }

  /* At the end of a list the other end follows. */
  function around(from, way, entries) {
    const [dx, dy] = WAYS[way], a = from.getBoundingClientRect();
    let best = null, most = 1;
    for (const el of entries) {
      if (el === from) continue;
      const b = el.getBoundingClientRect();
      const line = dx ? Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) : Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const back = dx ? (a.left - b.left) * dx : (a.top - b.top) * dy;
      if (line > 1 && back > most) { most = back; best = el; }
    }
    return best;
  }

  Nav.move = function (way, repeat) {
    const from = Nav.current;
    if (!from) return Nav.first();
    const all = list(scope()), group = groupOf(from);
    const inside = group ? all.filter(el => group.contains(el)) : all;
    let to = nearest(from, way, inside);
    if (!to && group) {
      to = nearest(from, way, all.filter(el => !group.contains(el)));
      const other = to && groupOf(to), last = other && memory.get(other);
      if (last && other.contains(last) && usable(last) && shown(last, from)) to = last;
    }
    if (!to && !repeat) to = around(from, way, inside);
    if (!to) return false;
    Nav.focus(to, { quick: repeat });
    return true;
  };

  Nav.focus = function (el, how = {}) {
    if (!el || el === Nav.current) return;
    if (!scope().contains(el)) {          // only what is in front can have it; the screen below an overlay gets it afterwards
      if (traps.length && Nav.root().contains(el)) traps[0].before = el;
      return;
    }
    if (Nav.current) Nav.current.classList.remove('on');
    Nav.current = el;
    el.classList.add('on');
    for (let group = groupOf(el); group; group = group.parentElement && groupOf(group.parentElement)) memory.set(group, el);
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    if (!how.still) Nav.reveal(el, how.quick);
    if (Nav.said) { const told = el.closest('[data-say]'); Nav.said(told ? told.dataset.say : ''); }
    el.dispatchEvent(new CustomEvent('chosen', { bubbles: true }));
    if (!how.quiet) Core.sound('move');
  };
  Nav.blur = function () {
    if (Nav.current) Nav.current.classList.remove('on');
    Nav.current = null;
  };
  Nav.first = function (root = scope()) {
    const entries = list(root);
    const to = entries.find(el => el.closest('[data-first]')) || entries.find(el => !isText(el)) || entries[0];
    if (!to) return false;
    Nav.focus(to, { quiet: true, quick: true });
    return true;
  };

  /* Brings an entry into view with room for a neighbour, in about a tenth of a second. */
  const moving = new WeakMap();
  Nav.reveal = function (el, quick) {
    const box = el.closest('.scroll');
    if (!box) return;
    const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    for (const [place, from, to, start, end] of [['scrollTop', a.top, a.bottom, b.top, b.bottom], ['scrollLeft', a.left, a.right, b.left, b.right]]) {
      const room = Math.max(0, Math.min((to - from) * 0.75, (end - start - (to - from)) / 2));
      const by = from - room < start ? from - room - start : to + room > end ? to + room - end : 0;
      if (Math.abs(by) > 1) scroll(box, place, box[place] + by, quick);
    }
  };
  function scroll(box, place, to, quick) {
    const runs = moving.get(box) || {}, mine = runs[place] = {};
    moving.set(box, runs);
    if (quick || document.hidden) { box[place] = to; return; }
    const from = box[place], start = performance.now();
    const step = now => {
      if (runs[place] !== mine) return;
      const part = Math.min(1, Math.max(0, now - start) / 130);
      box[place] = from + (to - from) * (1 - (1 - part) ** 3);
      if (part < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* Overlays (dialogs) keep the focus to themselves until they are closed. `leave()` closes one without an answer. */
  Nav.trap = function (el, key, leave) {
    traps.push({ el, key, leave, before: Nav.current });
    Nav.blur();
    Nav.first(el);
  };
  Nav.free = function (el) {
    const at = traps.findIndex(trap => trap.el === el);
    if (at < 0) return;
    const [trap] = traps.splice(at, 1);
    Nav.blur();
    if (trap.before && trap.before.isConnected) Nav.focus(trap.before, { quiet: true, still: true });
  };
  Nav.clear = () => traps.slice().reverse().forEach(trap => trap.leave());

  /* Which signs a page shows. Who has no controller sees the keys, also with a hand on the mouse. */
  function device(name) {
    if (name === 'mouse' && Core.hello && Core.hello.pads === 0) name = 'key';
    if (document.documentElement.dataset.device !== name) document.documentElement.dataset.device = name;
  }

  function press(name, info) {
    if (info.from) device(info.from);
    const root = scope();
    if (!Nav.current || !Nav.current.isConnected || !root.contains(Nav.current)) {
      Nav.current = null;
      if (WAYS[name] && Nav.first()) return true;
      if (!traps.length && Nav.key) return !!Nav.key(name, info);
    }
    for (let el = Nav.current; el && el !== root.parentElement; el = el.parentElement)
      if (el.onNav && el.onNav(name, info)) return true;
    const trap = traps[traps.length - 1];
    if (trap ? trap.key && trap.key(name, info) : Nav.key && Nav.key(name, info)) return true;
    if (WAYS[name]) return Nav.move(name, info.repeat);
    if ((name === 'a' || name === 'start') && !info.repeat && Nav.current) { Nav.current.click(); return true; }
    return false;
  }
  /* Backspace takes a letter away where something is typed; everywhere else it goes back. */
  Nav.press = (name, info = {}) => press(name, info) || (name === 'erase' && press('b', info));

  addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const writing = isText(Nav.current) && document.activeElement === Nav.current;
    const letter = event.key.length === 1 ? event.key.toLowerCase() : '';
    const info = { repeat: event.repeat, from: 'key', event };
    let name = event.key === 'Tab' ? (event.shiftKey ? 'l' : 'r') : KEYS[event.key];
    if (writing) {
      if (letter || event.key === 'Backspace' || event.key === 'Delete' || name === 'left' || name === 'right' || (name === 'a' && Nav.current.tagName === 'TEXTAREA')) return;
    } else if (!name) {
      if (event.key === 'Backspace') name = 'erase';
      else if (letter) name = Nav.typing ? MARKS[letter] : letter === ' ' ? 'start' : LETTERS[letter] || MARKS[letter];
      if (!name && letter) { name = 'text'; info.text = event.key; }
    }
    if (!name) return;
    event.preventDefault();
    event.stopPropagation();
    Nav.press(name, info);
  }, true);

  /* The mouse chooses what it moves over; a list that scrolls under a resting mouse changes nothing. */
  addEventListener('mousemove', event => {
    if (event.screenX === mouse.x && event.screenY === mouse.y) return;
    mouse = { x: event.screenX, y: event.screenY };
    device('mouse');
    const el = event.target.closest && event.target.closest(FOCUSABLE);
    if (el && usable(el) && scope().contains(el) && !isText(el)) Nav.focus(el, { still: true });
  }, { passive: true });
  addEventListener('mousedown', event => {
    device('mouse');
    const el = event.target.closest && event.target.closest(FOCUSABLE);
    if (el && usable(el) && scope().contains(el)) Nav.focus(el, { quiet: true, still: true });
    if (!isText(el)) event.preventDefault();
  });
  addEventListener('contextmenu', event => { event.preventDefault(); Nav.press('b', { from: 'mouse', event }); });

  Core.on('pad', event => { if (event.down) Nav.press(event.button, { repeat: !!event.repeat, from: 'pad' }); });

  window.Nav = Nav;
})();
