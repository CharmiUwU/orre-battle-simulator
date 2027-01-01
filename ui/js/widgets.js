/* The parts every screen is built from. Each function returns an element; its look is in css/base.css. */
(function () {
  'use strict';
  const UI = window.UI = window.UI || {};

  /* UI.h('div.plate.big', {props}, …children) builds an element. */
  UI.h = function (spec, ...rest) {
    const [name, ...classes] = spec.split('.');
    const el = document.createElement(name || 'div');
    if (classes.length) el.className = classes.join(' ');
    rest.forEach(part => put(el, part));
    return el;
  };
  function put(el, part) {
    if (part === undefined || part === null || part === false || part === true) return;
    if (Array.isArray(part)) part.forEach(one => put(el, one));
    else if (part.nodeType) el.appendChild(part);
    else if (typeof part === 'object') Object.entries(part).forEach(([name, value]) => set(el, name, value));
    else el.appendChild(document.createTextNode(part));
  }
  function set(el, name, value) {
    if (value === undefined || value === null || value === false) return;
    if (name === 'text') el.textContent = value;
    else if (name === 'html') el.innerHTML = value;
    else if (name === 'class') el.classList.add(...String(value).split(' ').filter(Boolean));
    else if (name === 'data') Object.assign(el.dataset, value);
    else if (name === 'onNav') el.onNav = value;
    else if (typeof value === 'function') el.addEventListener(name.replace(/^on/, '').toLowerCase(), value);
    else if (name === 'style' && typeof value === 'object')
      for (const [key, text] of Object.entries(value)) key.startsWith('--') ? el.style.setProperty(key, text) : el.style[key] = text;
    else el.setAttribute(name, value === true ? '' : value);
  }
  const h = UI.h;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  /* A line longer than its box gets narrower letters, as in the game. Its box has a width of its own and shows nothing else. */
  function fit(el) {
    const box = el.parentElement;
    if (!box) return;
    el.style.transform = '';
    const style = getComputedStyle(box), room = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), wide = el.offsetWidth;
    if (room > 0 && wide > room) el.style.transform = 'scaleX(' + room / wide + ')';
  }
  UI.fit = function (el) {
    el.classList.add('fit');
    if (el.isConnected) fit(el); else setTimeout(fit, 0, el);
    return el;
  };
  UI.refit = root => root.querySelectorAll('.fit').forEach(fit);
  addEventListener('resize', () => UI.refit(document));

  /* ---- signs and small drawings ---- */

  const ICONS = {
    chevron: '<path d="M7 3h5l7 9-7 9H7l7-9z"/>',
    double: '<path d="M2 4l8 8-8 8zM12 4h4l6 8-6 8h-4l6-8z"/>',
    star: '<path d="M12 2l3 7 7 .6-5.400 4.700L18.300 22 12 17.800 5.700 22l1.700-7.700L2 9.600 9 9z"/>',
    dice: '<path d="M12 1l10 5.500v11L12 23 2 17.500v-11zM12 4.200L6.300 7.300 12 10.400l5.700-3.100zM4.500 9.600v6.500l6.200 3.400v-6.500zM19.500 9.600L13.300 13v6.500l6.200-3.400z" fill-rule="evenodd"/>',
    search: '<path d="M10 2a8 8 0 1 0 4.900 14.300L20.600 22 22.500 20l-5.800-5.700A8 8 0 0 0 10 2zm0 3.200A4.800 4.800 0 1 1 10 14.800 4.800 4.800 0 0 1 10 5.200z" fill-rule="evenodd"/>',
    lock: '<path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10zm3 0h6V7a3 3 0 0 0-6 0z" fill-rule="evenodd"/>',
    check: '<path d="M2 12.500l3-3 5 5L19 4l3 3-12 13z"/>',
    cross: '<path d="M5 2l7 7 7-7 3 3-7 7 7 7-3 3-7-7-7 7-3-3 7-7-7-7z"/>',
    plus: '<path d="M9.500 2h5v7.500H22v5h-7.500V22h-5v-7.500H2v-5h7.500z"/>',
    minus: '<path d="M2 9.500h20v5H2z"/>',
    warning: '<path d="M12 2l11 19H1zm-1.500 7v6h3V9zm0 7.500v2.500h3v-2.500z" fill-rule="evenodd"/>',
    place: '<path d="M12 1l8 5v7l-8 10-8-10V6zM12 6L8.500 8v4l3.500 2 3.500-2V8z" fill-rule="evenodd"/>',
    song: '<path d="M8 3l13-2v16.500l-3 2.500h-3.500v-4l3-1.500V7.500L11 8.700V20l-3 2.500H4.500v-4L8 17z"/>',
    stadium: '<path d="M1 9l5-4h12l5 4v7l-5 4H6l-5-4zM7.500 10L5 12v1l2.500 2h9l2.500-2v-1l-2.500-2z" fill-rule="evenodd"/>',
    indoor: '<path d="M12 2l11 8v3h-3v9h-5.500v-6h-5v6H4v-9H1v-3z"/>',
    outdoor: '<path d="M1 21L8.500 6l4 7.500L15 9l8 12z"/>',
    cave: '<path d="M1 22V12l5-8h12l5 8v10h-6v-7l-2.500-4h-5L7 15v7z"/>',
    water: '<path d="M1 8l5.500-4L12 8l5.500-4L23 8v4l-5.500-4L12 12 6.500 8 1 12zM1 16l5.500-4 5.500 4 5.500-4 5.500 4v4l-5.500-4-5.500 4-5.500-4L1 20z"/>',
    sky: '<path d="M12 1l9 9h-5v5H8v-5H3zM8 17h8v2H8zM8 21h8v2H8z"/>',
    day: '<path d="M12 7l4.300 2.500v5L12 17l-4.300-2.500v-5zM11 1h2v4h-2zM11 19h2v4h-2zM1 11h4v2H1zM19 11h4v2h-4zM3.500 5L5 3.500 7.800 6.300 6.300 7.800zM16.200 17.700l1.500-1.500 2.800 2.800-1.500 1.500zM19 3.500L20.500 5l-2.800 2.800-1.500-1.500zM6.300 16.200l1.500 1.500L5 20.500 3.500 19z"/>',
    evening: '<path d="M4 15.500L6 11l6-3 6 3 2 4.500zM11 1.500h2V6h-2zM1.500 8L3 6.500 6 9.300 4.500 10.800zM18 9.300l3-2.800L22.500 8l-3 2.800zM1 17.500h22v2.200H1zM5 21.500h14v2H5z"/>',
    night: '<path d="M14 1.500L8.500 7v7l5.500 5.500 8-1L17.500 22h-9L2 16.500v-10L8 1.500z"/>',
    inside: '<path d="M9 1h6v3l6 9v2H3v-2l6-9zM8 17h8l-4 6z"/>',
  };
  UI.icon = name => h('span.icon', { html: '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>' });

  /* The buttons of the GameCube pad; the keys that do the same are shown when the keyboard was used last. */
  const PAD = {
    a: ['0 0 40 40', '<circle cx="20" cy="20" r="18.500"/>', 20, 'A'],
    b: ['0 0 40 40', '<circle cx="20" cy="20" r="15.500"/>', 20, 'B'],
    x: ['0 0 34 40', '<path d="M17 3c8 0 14 7 14 17s-6 17-14 17c-5 0-8-3-8-7 0-3 2-6 2-10s-2-7-2-10c0-4 3-7 8-7z"/>', 20, 'X'],
    y: ['0 0 46 40', '<path d="M4 23C4 13 12 6 23 6s19 7 19 17c0 6-3 10-8 10-4 0-7-3-11-3s-7 3-11 3c-5 0-8-4-8-10z"/>', 23, 'Y'],
    l: ['0 0 48 40', '<path d="M12 6h32v28H4V20z"/>', 26, 'L'],
    r: ['0 0 48 40', '<path d="M4 6h32l8 14v14H4z"/>', 22, 'R'],
    z: ['0 0 48 40', '<path d="M4 11h40v18H4z"/>', 24, 'Z'],
    move: ['0 0 40 40', '<path d="M14.500 4h11v10.500H36v11H25.500V36h-11V25.500H4v-11h10.500z"/>'],
    start: ['0 0 78 40', '<path d="M12 7h54l8 13-8 13H12L4 20z"/>', 39, 'START'],
  };
  const KEYS = { a: ['Return'], b: ['Esc'], x: ['X', ','], y: ['Y', '.'], z: ['Z', '-'], l: ['Q', '⇧Tab'], r: ['E', 'Tab'], start: ['Space', 'Return'] };
  /* `keys`: the keys for it where the menu's own do not count (in a battle). */
  UI.pad = function (name, keys) {
    const [box, shape, x, letter] = PAD[name], [key, typed] = KEYS[name] || [], wide = +box.split(' ')[2];
    return h('span.sign.sign-' + name,
      h('span.sign-pad', { style: { '--w': wide / 40 }, html: '<svg viewBox="' + box + '" aria-hidden="true">' + shape + (letter ? '<text x="' + (letter === 'X' ? 20 : x) + '" y="' + (letter === 'START' ? 26.5 : letter === 'Y' ? 28 : 28.5) + '" text-anchor="middle">' + letter + '</text>' : '') + '</svg>' }),
      keys ? keys.map(text => h('span.sign-key', { text })) : [h('span.sign-key', { text: key }), typed && h('span.sign-key.sign-typed', { text: typed })]);
  };


  UI.emblem = () => h('span.emblem', { html:
    '<svg viewBox="0 0 120 104" aria-hidden="true"><path class="rim" d="M22.500 14.500L31 0H89L97.500 14.500zM22.500 89.500L31 104H89L97.500 89.500z"/><path class="ground" d="M26 14.500L32.700 3H87.300L94 14.500V89.500L87.300 101H32.700L26 89.500z"/>' +
    '<path class="sign-half" d="M38 14H82L95 38H66L73 24 49 48H25Z"/><path class="sign-half" d="M82 90H38L25 56H54L47 80 71 56H95Z"/></svg>' });

  UI.loading = () => h('span.loading', h('i'), h('i'), h('i'));

  /* ---- buttons and fields ---- */

  UI.button = o => h('button.btn.plate.' + (o.kind || 'plain'), { type: 'button', disabled: o.disabled, data: o.say ? { say: o.say } : {}, onclick: o.click },
    h('span.well', o.icon && UI.icon(o.icon), o.pad && UI.pad(o.pad), h('b', { text: o.text })));

  const arrows = side => h('i.arrow.' + side, { data: { side } });
  function stepper(el, change) {
    el.onNav = name => {
      if (name !== 'left' && name !== 'right') return false;
      change(name === 'left' ? -1 : 1);
      return true;
    };
    el.addEventListener('click', event => {
      const arrow = event.target.closest('.arrow');
      if (arrow) { event.stopImmediatePropagation(); change(arrow.dataset.side === 'left' ? -1 : 1); }
    });
  }

  /* The folder-tab field of the original's VS MODE: a label on the metal, its value in the dark inset. */
  UI.field = function (o) {
    const words = h('b'), value = h('span.value', words), note = h('span.field-note');
    const el = h('div.field.plate' + (o.change ? '.turns' : ''), { tabindex: 0, data: o.say ? { say: o.say } : {} },
      h('span.field-label', { text: o.label }), h('span.field-well', o.change && arrows('left'), value, note, o.change && arrows('right')));
    el.set = (text, small) => { words.textContent = text === undefined || text === null ? '' : text; note.textContent = small || ''; UI.fit(words); };
    el.set(o.value, o.note);
    if (o.change) stepper(el, step => { o.change(step); Core.sound('move'); });
    if (o.click) el.addEventListener('click', o.click);
    else if (o.change) el.addEventListener('click', () => o.change(1));
    return el;
  };

  /* One of a few words, all of them in sight: left and right move along them. */
  UI.choice = function (o) {
    const options = o.items.map(([id, text, say]) => h('span.option', { text, data: { say: say || '' }, onclick: event => { event.stopPropagation(); Core.sound('ok'); pick(id); } }));
    const el = h('div.line.choice', { tabindex: 0 }, h('span.line-label', { text: o.label }), h('span.options', options));
    const at = () => o.items.findIndex(item => item[0] === el.value);
    function show() {
      const now = at();
      options.forEach((option, i) => option.classList.toggle('is', i === now));
      const say = (o.items[now] && o.items[now][2]) || o.say;
      if (say) el.dataset.say = say;
      if (Nav.current === el && UI.say) UI.say(say || '');
    }
    function pick(id) { if (id === el.value) return; el.value = id; show(); if (o.change) o.change(id); }
    el.set = id => { el.value = id; show(); };
    el.set(o.value === undefined ? o.items[0][0] : o.value);
    el.onNav = name => {
      if (name !== 'left' && name !== 'right' && name !== 'a') return false;
      const next = name === 'a' ? (at() + 1) % o.items.length : clamp(at() + (name === 'left' ? -1 : 1), 0, o.items.length - 1);
      if (next !== at()) { Core.sound(name === 'a' ? 'ok' : 'move'); pick(o.items[next][0]); }
      return true;
    };
    return el;
  };
  UI.toggle = o => UI.choice(Object.assign({}, o, { value: !!o.value, items: [[true, o.on || 'On', o.sayOn], [false, o.off || 'Off', o.sayOff]] }));

  /* A row of bars that fill up. */
  UI.slider = function (o) {
    const low = o.min || 0, high = o.max === undefined ? 100 : o.max, step = o.step || 1;
    const bars = h('span.bars', h('i.bars-full')), shown = h('b.num');
    const el = h('div.line.slider', { tabindex: 0, data: o.say ? { say: o.say } : {} },
      h('span.line-label', { text: o.label }), arrows('left'), bars, arrows('right'), shown);
    const paint = () => { bars.style.setProperty('--part', (el.value - low) / (high - low || 1)); shown.textContent = o.text ? o.text(el.value) : el.value; };
    const change = value => {
      const next = clamp(Math.round((value - low) / step) * step + low, low, high);
      if (next === el.value) return;
      el.value = next; paint();
      if (o.change) o.change(next);
    };
    el.set = value => { el.value = clamp(+value || 0, low, high); paint(); };
    el.set(o.value === undefined ? low : o.value);
    stepper(el, way => { change(el.value + way * step); Core.sound('move'); });
    const drag = event => { const box = bars.getBoundingClientRect(); change(low + (high - low) * clamp((event.clientX - box.left) / box.width, 0, 1)); };
    bars.addEventListener('pointerdown', event => { bars.setPointerCapture(event.pointerId); drag(event); });
    bars.addEventListener('pointermove', event => { if (event.buttons & 1) drag(event); });
    return el;
  };

  /* Tabs belong to L and R, wherever the focus is (app.js passes them on). */
  UI.tabs = function (o) {
    const items = o.items.map(([id, text, count]) => h('span.tab', { onclick: () => { Core.sound('ok'); pick(id); } }, text, count !== undefined && h('small', { text: count })));
    const row = h('div.tab-row', items);
    const el = h('div.tabs', h('span.tab-end', { onclick: () => el.step(-1) }, UI.pad('l')), row, h('span.tab-end', { onclick: () => el.step(1) }, UI.pad('r')));
    const at = () => o.items.findIndex(item => item[0] === el.value);
    /* Where not all of them have room, as many as fit stand in equal widths around the chosen one. No tab is cut. */
    function lay() {
      if (!el.isConnected) return;
      row.classList.remove('few', 'even');
      items.forEach(item => { item.hidden = false; item.style.order = ''; });
      const all = items.length, gap = parseFloat(getComputedStyle(row).columnGap) || 0, room = row.clientWidth + gap;
      const widths = () => items.map(item => item.offsetWidth + gap);
      if (widths().reduce((sum, wide) => sum + wide, 0) <= room + 1) return;
      row.classList.add('few');
      const count = Math.max(1, Math.min(all, Math.floor(room / Math.max(...widths())))), before = (count - 1) >> 1, now = at();
      row.classList.add('even');
      items.forEach((item, i) => { const place = (i - now + before + all) % all; item.hidden = place >= count; item.style.order = place; });
    }
    function show() { items.forEach((item, i) => item.classList.toggle('is', i === at())); if (el.isConnected) lay(); else setTimeout(lay, 0); }
    const resized = () => { if (el.isConnected) lay(); else removeEventListener('resize', resized); };
    addEventListener('resize', resized);
    function pick(id) { if (id === el.value) return; el.value = id; show(); if (o.change) o.change(id); }
    el.step = way => { Core.sound('move'); pick(o.items[(at() + way + o.items.length) % o.items.length][0]); };
    el.set = id => { el.value = id; show(); };
    el.set(o.value === undefined ? o.items[0][0] : o.value);
    return el;
  };

  /* ---- questions and messages ---- */

  UI.dialog = o => new Promise(done => {
    const close = value => { Nav.free(el); el.remove(); done(value); };
    const said = o.says && h('p.dialog-say');
    const items = (o.items || [[true, 'OK']]).map(([value, text, kind], i) =>
      h('div.pick' + (kind ? '.' + kind : ''), { tabindex: 0, onclick: () => close(value), onchosen: () => { if (said) said.textContent = o.says[i] || ''; } }, h('b', { text })));
    const el = h('div.dialog', h('div.dialog-box.plate', h('div.well', o.title && h('div.dialog-title.cap', { text: o.title }),
      o.text && h('p.dialog-text', { text: o.text }), o.body, h('div.dialog-items', items), said)));
    document.getElementById('over').appendChild(el);
    const leave = () => close(o.cancel === undefined ? null : o.cancel);
    Nav.trap(el, name => {
      if (name === 'b' || name === 'erase') { Core.sound('back'); leave(); return true; }
      return name === 'l' || name === 'r' || name === 'start';
    }, leave);
    if (o.first !== undefined) Nav.focus(items[(o.items || []).findIndex(item => item[0] === o.first)], { quiet: true });
  });
  UI.ask = (text, yes = 'YES', no = 'NO', title) => UI.dialog({ title, text, items: [[true, yes], [false, no]], cancel: false });

  UI.toast = function (text, kind = 'ok') {
    const el = h('div.toast.' + kind, UI.icon(kind === 'bad' ? 'warning' : 'check'), h('span', { text }));
    const over = document.getElementById('over');
    over.querySelectorAll('.toast').forEach(old => old.remove());
    over.appendChild(el);
    if (kind === 'bad') Core.sound('error');
    setTimeout(() => el.classList.add('leaves'), 2600);
    setTimeout(() => el.remove(), 2800);
  };

  /* ---- pictures ---- */

  /* A picture with a drawn stand-in for a missing file. It is painted together with what stands around it, never a moment later. */
  UI.picture = function (path, kind = '') {
    const img = h('img', { alt: '', draggable: 'false', decoding: 'sync' }), el = h('span.pic' + (kind && '.' + kind), img);
    img.addEventListener('error', () => el.classList.add('none'));
    img.addEventListener('load', () => el.classList.remove('none'));
    el.set = to => { if (to) img.src = '../pictures/' + to; else { img.removeAttribute('src'); el.classList.add('none'); } };
    el.set(path);
    return el;
  };
  const outside = img => { const box = img.getBoundingClientRect(); return img.isConnected && (box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth); };
  /* Resolves when every picture in these elements can be drawn, after `most` milliseconds at the latest. Those outside the window do not count. */
  UI.drawn = (list, most = 600) => Promise.race([
    Promise.all(list.flatMap(el => [...el.querySelectorAll('img[src]')]).filter(img => !outside(img)).map(img => img.decode().catch(() => {}))),
    new Promise(end => setTimeout(end, most))]);
  /* New pictures take the place of the old ones as soon as they can be drawn; until then the old ones stay. Lines that must fit are measured in their place. */
  UI.exchange = function (host, ...fresh) {
    const turn = host.turn = (host.turn || 0) + 1;
    const put = () => { if (host.turn !== turn) return; host.replaceChildren(...fresh); UI.refit(host); };
    const drawn = UI.drawn(fresh);
    if (host.childElementCount) drawn.then(put); else put();
  };
  /* The last step of a screen's open(): it waits for its pictures, and the screen before it stays until they can be drawn (app.js). */
  UI.reveal = (root, most) => { root.drawn = UI.drawn([root], most); };

  const shiny = o => (o && o.shiny ? '-s' : '') + '.png';
  UI.body = (id, o) => UI.picture(id && 'pokemon/' + id + shiny(o), 'pic-body');
  /* The picture of a team member as it is: its look, shiny, female. */
  UI.looks = one => (window.OrreData && OrreData.look ? OrreData.look(one) : one.id + (one.shiny ? '-s' : ''));
  /* A team side by side, everybody on the same ground; o.flip: they look to the right, o.dark: only their outlines. A member with hp 0 is out. */
  UI.troop = (team, o = {}) => h('span.troop' + (o.flip ? '.flip' : '') + (o.dark ? '.dark' : '') + (team.length < 4 ? '.few' : ''), { style: { '--count': team.length } }, team.map(one => {
    const el = one.unknown ? h('span.pic.pic-body.unknown', h('b', { text: '?' })) : UI.body(UI.looks(one));
    if (one.hp !== undefined) { if (one.hp <= 0) el.classList.add('gone'); else el.appendChild(UI.hp(one.hp)); }
    return el;
  }));
  UI.stage = id => UI.picture(id && 'stages/' + String(id).padStart(2, '0') + '.jpg', 'pic-stage');
  const person = id => 'trainers/' + id.replace(':', '-');
  /* A trainer from head to foot, turned to the right; o.flip: to the left, o.dark: only the outline. */
  UI.trainer = function (id, o = {}) {
    const el = UI.picture(id && person(id) + '.png', 'pic-trainer');
    el.classList.toggle('flip', !!o.flip);
    el.classList.toggle('dark', !!o.dark);
    return el;
  };
  /* Only head and shoulders, cut out of the whole picture where there is no picture of its own. */
  UI.head = function (id) {
    const el = UI.picture(person(id) + '-h.png', 'pic-head');
    el.firstChild.addEventListener('error', () => { if (!el.classList.contains('cut')) { el.classList.add('cut'); el.set(person(id) + '.png'); } });
    return el;
  };
  UI.item = id => UI.picture(id && 'items/' + id + '.png', 'pic-item');

  UI.type = id => h('span.type', { style: { '--c': 'var(--t-' + id + ')' }, text: id });
  UI.types = list => h('span.types', (list || []).map(UI.type));

  UI.hp = function (part) {
    const el = h('span.hp', h('i'));
    el.set = value => { const v = clamp(value, 0, 1); el.style.setProperty('--part', v); el.dataset.state = v > 0.5 ? 'good' : v > 0.2 ? 'low' : 'bad'; };
    el.set(part);
    return el;
  };

  /* A Pokémon's face in the octagon frame. */
  UI.face = (id, o = {}) => h('span.face' + (o.gone ? '.gone' : '') + (id ? '' : '.empty') + (o.name ? '.named' : ''),
    h('span.octa', id && UI.picture('faces/' + id + shiny(o), 'pic-face'), o.item && UI.item(o.item)),
    o.hp !== undefined && UI.hp(o.hp), o.level && h('span.face-level', { text: 'Lv ' + o.level }), o.name && h('span.face-name', { text: o.name }));
})();
