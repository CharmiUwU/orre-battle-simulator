/* The on-screen keyboard: names and search words with the pad, with the mouse, and with real keys at any time.
 *
 *   Keyboard.ask({ title: 'NAME', value: '', max: 10, kind: 'name' })  → Promise of the text, null when it was left
 *   Keyboard.create({ columns: 7, value: '', max: 20, kind: 'search', open: true, change: text => …, done: text => …, leave: () => …, hints: list => … })
 *     → { el, value, set(text), signs() } for a panel of a screen; `open` gives up and down back at the edges; hints gets what the buttons do, and
 *       signs() has it told once more
 *
 * kind: 'name' (a capital first, then small letters), 'search' (letters and digits), 'code' (capitals and digits), 'number'.
 * Pad: A sets the letter, B takes the last one back (with nothing left it leaves), X changes to capitals, Y is the space, Start is the end.
 * Keys: letters are typed, Backspace takes one back, Return is the end, Esc leaves. */
(function (root) {
  'use strict';

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DIGITS = '1234567890';
  const SIGNS = { name: "-'.!", search: "-'", code: '', number: '' };

  function create(o) {
    const kind = o.kind || 'name', columns = o.columns || 10, max = o.max || 24;
    const el = document.createElement('div'), keys = [];
    let value = o.value || '', capital = kind !== 'search', forced = false, at = 0, typed = false, sought = false, device = '';
    el.className = 'keyboard keyboard-' + kind;
    el.tabIndex = 0;
    el.style.setProperty('--board-columns', columns);

    function put(face, act, span, name) {
      const k = document.createElement('div');
      k.className = 'keyboard-key' + (name ? ' keyboard-' + name : '');
      k.style.gridColumn = `span ${span || 1}`;
      k.textContent = face;
      k.board = { face, act, span: span || 1 };
      k.addEventListener('mousemove', e => { if (e.movementX || e.movementY) point(keys.indexOf(k)); });
      k.addEventListener('click', () => { el.focus(); point(keys.indexOf(k)); act(); });
      keys.push(k);
      el.appendChild(k);
    }
    const chars = [...(kind === 'number' ? '' : LETTERS), ...SIGNS[kind], ...DIGITS];
    for (const c of chars) put(c, () => type(c), 1, 'char');
    const rest = (columns - chars.length % columns) % columns;
    if (rest) put('', () => {}, rest, 'gap');
    const third = Math.floor(columns / 3);
    if (kind === 'name' || kind === 'search') put('Space', () => type(' '), columns - 2 * third, 'wide');
    put('Delete', erase, kind === 'name' || kind === 'search' ? third : columns - third, 'wide');
    put(kind === 'search' ? 'Close' : 'Done', finish, third, 'wide');

    // where every key stands, for moving up and down over keys of different width
    let col = 0, row = 0;
    for (const k of keys) { if (col + k.board.span > columns) { col = 0; row++; } Object.assign(k.board, { row, from: col, to: col + k.board.span }); col += k.board.span; }
    const rows = row + 1;

    function faces() {
      for (const k of keys) if (k.classList.contains('keyboard-char')) k.textContent = capital || kind === 'search' ? k.board.face : k.board.face.toLowerCase();
      el.classList.toggle('keyboard-capital', capital);
    }
    function point(i) {
      if (i < 0) return;
      keys[at].classList.remove('on');
      at = i;
      keys[at].classList.add('on');
    }
    function changed() {
      if (kind === 'name' && !forced) capital = !value || /[\s-]$/.test(value);
      faces();
      if (o.change) o.change(value);
    }
    function type(c) {
      if (value.length >= max || (c === ' ' && (!value || value.endsWith(' ')))) return;
      value += kind === 'code' ? c.toUpperCase() : /[a-z]/i.test(c) && !typed ? (capital && kind !== 'search' ? c.toUpperCase() : c.toLowerCase()) : c;
      changed();
    }
    const allowed = c => kind === 'number' ? /[0-9]/.test(c) : kind === 'code' ? /[a-z0-9]/i.test(c) : kind === 'search' ? /[a-z0-9 .'-]/i.test(c) : c >= ' ';
    function erase() { value = value.slice(0, -1); changed(); }
    function finish() { if (o.done) o.done(value.trim()); }

    function step(dx, dy) {
      const k = keys[at].board;
      if (dx) {
        const line = keys.filter(q => q.board.row === k.row && !q.classList.contains('keyboard-gap')), i = line.indexOf(keys[at]);
        point(keys.indexOf(line[(i + dx + line.length) % line.length]));
        return;
      }
      const middle = (k.from + k.to - 1) / 2;
      for (let r = k.row + dy, n = 0; n < rows; n++, r += dy) {
        r = (r + rows) % rows;
        const line = keys.filter(q => q.board.row === r && !q.classList.contains('keyboard-gap'));
        if (!line.length) continue;
        line.sort((a, b) => far(a) - far(b));
        point(keys.indexOf(line[0]));
        return;
      }
      function far(q) { return middle >= q.board.from && middle < q.board.to ? 0 : Math.min(Math.abs(middle - q.board.from), Math.abs(middle - q.board.to + 1)); }
    }

    /* what the buttons do differs between pad and keys */
    function signs(again) {
      const now = document.documentElement.dataset.device, end = kind === 'search' ? 'Close' : 'Done';
      if (!o.hints || (now === device && !again)) return;
      device = now;
      o.hints(now === 'key' ? [['a', end], ...(kind === 'search' ? [] : [['b', 'Back']])]
        : [['a', 'Letter'], ['b', 'Delete'], ...(kind === 'name' ? [['x', 'Capitals']] : []), ...(kind === 'name' || kind === 'search' ? [['y', 'Space']] : []), ['start', end]]);
    }

    /* Real keys come as 'text' and 'erase', a few signs as the button they stand for elsewhere. Return ends the input unless a letter was looked for with
     * the arrows. */
    el.onNav = function (name, info = {}) {
      signs();
      const real = info.from === 'key' && info.event ? info.event.key : '', letter = name === 'text' ? info.text : !o.open && real.length === 1 && name !== 'start' ? real : '';
      if (letter) { typed = true; for (const c of letter) if (allowed(c)) type(c); return true; }
      if (name === 'erase') { typed = true; erase(); return true; }
      if (name === 'a' && (typed || (real && !sought))) { finish(); return true; }
      if (name === 'b' && real) { Core.sound('back'); if (o.leave) o.leave(); return true; }
      typed = false;
      sought = true;
      const k = keys[at].board;
      if (name === 'up' || name === 'down' || name === 'left' || name === 'right') Core.sound('move');
      else if (name === 'a' || name === 'start') Core.sound('ok');
      else if (name === 'b') Core.sound('back');
      switch (name) {
        case 'left': step(-1, 0); return true;
        case 'right': step(1, 0); return true;
        case 'up': if (o.open && k.row === 0) return !!info.repeat; step(0, -1); return true;
        case 'down': if (o.open && k.row === rows - 1) return !!info.repeat; step(0, 1); return true;
        case 'a': k.act(); return true;
        case 'b': if (value) erase(); else if (!info.repeat && o.leave) o.leave(); return true;
        case 'x': if (kind !== 'name') return kind !== 'search'; capital = !capital; forced = true; faces(); return true;
        case 'y': if (kind === 'name' || kind === 'search') type(' '); return true;
        case 'start': finish(); return true;
        default: return false;
      }
    };
    keys[0].classList.add('on');
    start();
    signs();
    function start() { if (kind === 'name') capital = !value || /[\s-]$/.test(value); faces(); }
    return { el, signs: () => signs(true), get value() { return value; }, set(text) { value = text || ''; start(); } };
  }

  /* the keyboard as a question of its own; `done` is called too when it is given */
  function ask(o) {
    return new Promise(answer => {
      const line = UI.h('div.keyboard-line', UI.h('span.keyboard-text'), UI.h('i.keyboard-caret')), before = Nav.typing, foot = UI.top.hints, hints = [...foot.childNodes];
      const show = text => { line.firstChild.textContent = text; };
      const board = create(Object.assign({ columns: o.kind === 'number' ? 5 : 10 }, o, { change: show, done: end, leave: () => end(null), hints: UI.hints }));
      const layer = UI.h('div.kit-sheet-layer', UI.h('div.plate.kit-sheet.kit-sheet-board', UI.h('div.well', UI.h('div.kit-sheet-head', UI.h('span.cap', { text: o.title || '' })), line, board.el)));
      function end(text) {
        Nav.free(layer);
        layer.remove();
        UI.typing(before);
        foot.replaceChildren(...hints);
        if (o.done) o.done(text);
        answer(text);
      }
      show(board.value);
      UI.typing(true);
      document.getElementById('over').appendChild(layer);
      Nav.trap(layer, () => true, () => end(null));
    });
  }

  root.Keyboard = { create, ask };
})(globalThis);
