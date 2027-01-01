/* The frame: screens and their stack, head and foot band, the backdrop, and the way from the menu into a battle and back. */
(function () {
  'use strict';
  const UI = window.UI, h = UI.h;
  const makers = new Map();
  const stack = [];
  const page = document.documentElement;
  const $ = id => document.getElementById(id);
  const top = () => stack[stack.length - 1];

  UI.screen = (name, def) => makers.set(name, def);
  Object.defineProperty(UI, 'top', { get: top });

  /* ---- one screen ---- */

  function build(name, args) {
    const def = makers.get(name);
    const screen = { name, def, args: args || {}, focus: null, typing: !!def.typing };
    screen.title = h('h1.title.cap');
    screen.sub = h('p.sub');
    screen.head = h('header.head', UI.emblem(), screen.title, screen.sub);
    screen.root = h('main.body');
    screen.say = h('p.say');
    screen.hints = h('div.hints');
    screen.el = h('section.screen' + (def.bare ? '.bare' : ''), { data: { name, tone: def.tone || 'blue' } }, screen.head, screen.root, h('footer.foot', screen.say, screen.hints));
    stack.push(screen);
    title(screen, def.title, def.sub);
    hints(screen, def.hints || [['a', 'Choose'], ['b', 'Back']]);
    return screen;
  }
  function title(screen, text, sub) {
    screen.el.classList.toggle('no-head', !text);
    screen.title.textContent = text || '';
    screen.sub.replaceChildren(UI.fit(h('span', { text: sub || '' })));
  }
  function hints(screen, list) {
    screen.hints.replaceChildren(...list.map(([button, text]) =>
      h('span.hint', { onclick: () => Nav.press(button, { from: 'mouse' }) }, UI.pad(button), h('span', { text }))));
  }

  function appear(screen, way) {
    const { el, def } = screen;
    el.hidden = el.inert = false;
    UI.refit(el);                         // the window may have another size since it was shown last
    page.dataset.tone = def.tone || 'blue';
    page.dataset.typing = screen.typing ? 'yes' : 'no';
    Nav.typing = screen.typing;
    if (living && demo === 'none') UI.living(true);
    el.classList.remove('comes', 'returns', 'late');
    void el.offsetWidth;
    el.classList.add(way);
  }
  /* The cursor leaves a screen, but what it stood on keeps its look as long as it is in sight. An open question goes with its screen. */
  function rest(screen) {
    Nav.clear();
    screen.focus = Nav.current && screen.el.contains(Nav.current) ? Nav.current : null;
    Nav.blur();
    if (screen.focus) screen.focus.classList.add('on');
    screen.el.inert = true;
  }
  function close(screen) {
    rest(screen);
    if (screen.def.close) screen.def.close(screen.root);
  }

  /* ---- from one screen to the next ---- */

  /* What the player sees stays until the next screen can be drawn; `old` are the screens that wait for that. */
  let old = [];
  function come(screen) {
    if (top() !== screen) return;
    screen.el.classList.remove('late');
    for (const one of old) if (!stack.includes(one)) one.el.remove(); else if (one !== screen) one.el.hidden = true;
    old = [];
  }
  function open(name, args, done) {
    if (!makers.has(name)) { console.error('no screen ' + name); UI.toast('This part is not here yet.', 'bad'); if (done) done(); return; }
    const before = top();
    if (before) {
      before.places = [...before.el.querySelectorAll('.scroll')].map(box => [box, box.scrollTop, box.scrollLeft]);
      rest(before);
      if (before.def.hide) before.def.hide(before.root);
      if (before.passing) before.el.hidden = true; else old.push(before);
    }
    const screen = build(name, args);
    screen.done = done;
    $('stage').appendChild(screen.el);
    appear(screen, 'comes');
    try {
      screen.def.open.call(screen.def, screen.root, screen.args, screen);
      if (screen.def.show) screen.def.show(screen.root);
      if (top() === screen && !Nav.current) Nav.first();
    } finally {
      screen.el.classList.toggle('late', !!screen.root.drawn);
      if (screen.root.drawn) screen.root.drawn.then(() => come(screen)); else come(screen);
    }
  }
  /* The screen below is there again. Often the next one opens in the same moment: then nobody gets to see it. */
  async function resume(value) {
    const screen = top();
    if (!screen) return;
    screen.passing = true;
    appear(screen, 'returns');
    for (const [box, y, x] of screen.places || []) { box.scrollTop = y; box.scrollLeft = x; }
    if (screen.focus && screen.focus.isConnected) Nav.focus(screen.focus, { quiet: true, still: true });
    try {
      if (screen.def.show) screen.def.show(screen.root, value);
      if (top() === screen && !Nav.current) Nav.first();
    } finally {
      for (let i = 0; i < 12; i++) await null;      // all that follows from the answer, and still before the next picture
      screen.passing = false;
      come(screen);
    }
  }

  UI.go = (name, args) => new Promise(done => open(name, args, done));
  UI.back = function (value) {
    if (stack.length < 2) return;
    const screen = stack.pop();
    close(screen);
    old.push(screen);
    resume(value);
    if (screen.done) screen.done(value);
  };
  UI.home = function (name, args) {
    for (; stack.length; old.push(stack.pop())) close(top());
    open(name, args);
  };
  UI.title = (text, sub) => title(top(), text, sub);
  UI.hints = list => hints(top(), list);
  UI.typing = on => { top().typing = Nav.typing = !!on; page.dataset.typing = on ? 'yes' : 'no'; };
  UI.say = text => { if (top()) top().say.replaceChildren(UI.fit(h('span', { text: text || '' }))); };

  Nav.root = () => (top() ? top().el : document.body);
  Nav.said = text => UI.say(text);
  Nav.key = function (name, info) {
    const screen = top();
    if (!screen || away) return true;
    if (screen.def.key && screen.def.key.call(screen.def, name, info)) return true;
    if (name === 'l' || name === 'r') {
      const tabs = screen.root.querySelector('.tabs');
      if (tabs) { tabs.step(name === 'l' ? -1 : 1); return true; }
    }
    if (name === 'b' && stack.length > 1) { Core.sound('back'); UI.back(); return true; }
    return false;
  };

  /* Choosing something sounds the same everywhere; data-sound="start" or "none" says otherwise. */
  addEventListener('click', event => {
    const el = event.target.closest && event.target.closest('[tabindex="0"],button');
    if (!el || el.disabled || event.target.closest('.arrow')) return;
    const sound = el.dataset.sound || 'ok';
    if (sound !== 'none') Core.sound(sound);
  }, true);

  /* ---- the backdrop: a battle between computer players, or a still picture of a stage ---- */

  UI.still = id => $('still').style.setProperty('background-image', id ? 'url("../pictures/stages/' + String(id).padStart(2, '0') + '.jpg")' : 'none');
  const live = on => { page.dataset.live = on ? 'yes' : 'no'; };

  /* The battle behind the menu starts on the title or main menu, goes on behind everything else, and is followed by
   * the next one. The game ends it by itself when a real battle starts. */
  let living = false, demo = 'none', soon = 0;
  UI.living = function (on) {
    living = !!on;
    clearTimeout(soon);
    if (living) soon = setTimeout(perform, 400);
    else if (demo !== 'none') { demo = 'none'; Core.send({ cmd: 'demo', battle: null }); }
  };
  function perform() {
    if (!living || running || demo !== 'none' || !top() || top().def.tone !== 'clear' || !window.OrreRandom || !window.OrreTeams) return;
    try { Core.send({ cmd: 'demo', battle: Battles.demo() }); demo = 'asked'; } catch (error) { console.error('demo: ' + (error && error.message || error)); }
  }

  /* ---- into a battle and back ---- */

  let away = false, running = null;
  function leave(on) { away = on; page.classList.toggle('away', on); }

  /* Shows the versus screen, starts the battle and gives back what battle_over says; null if it could not start.
   * The game has no time for pictures while it loads a battle, so they come first. */
  UI.fight = (battle, how = {}) => new Promise(done => {
    const mine = running = { battle, how, depth: stack.length, done };
    UI.go('versus', { battle, how });
    top().root.drawn.then(() => { if (running === mine) Core.send({ cmd: how.cmd || 'start', battle }); });
  });
  function finish(result) {
    const { depth, done } = running;
    running = null;
    leave(false);
    live(false);
    for (; stack.length > depth; stack.pop()) { close(top()); top().el.remove(); }
    resume();
    done(result);
  }
  Core.on('battle_start', event => {
    if (event.tag === 'demo') { demo = 'runs'; live(true); }
    else if (running) { demo = 'none'; live(true); leave(true); }
  });
  Core.on('battle_over', event => {
    if (event.tag === 'demo') { demo = 'none'; live(false); UI.living(living); }
    else if (running) finish(event);
  });
  Core.on('pause', () => { if (running && away) { leave(false); UI.go('pause', running); } });
  UI.unpause = function (how) {
    UI.back();
    leave(how === 'resume');
    Core.send({ cmd: how });
  };
  /* What the player did not ask for himself fails in silence. */
  const QUIET = ['demo', 'sound', 'music', 'setting'];
  Core.on('error', event => {
    if (event.cmd === 'demo') demo = 'refused';
    if (QUIET.includes(event.cmd)) return console.warn(event.cmd + ': ' + event.text);
    if (running && (event.cmd === 'start' || event.cmd === 'go')) finish(null);
    UI.toast(event.text || 'That did not work.', 'bad');
  });

  /* ---- start ---- */

  /* Lines of one pixel stay sharp only if they fall on whole pixels of the screen. */
  function measure() {
    const rem = parseFloat(getComputedStyle(page).fontSize), dots = window.devicePixelRatio || 1;
    page.style.setProperty('--dot', Math.max(1, Math.round(rem / 18 * dots)) / dots + 'px');
  }
  addEventListener('resize', measure);

  /* A page nobody can see (window covered or off screen) gets no animation frames: it goes to the final states at once. */
  const seen = () => page.classList.toggle('unseen', document.hidden);
  document.addEventListener('visibilitychange', seen);

  /* The title stands there at once; the game needs a while until it says hello. */
  const SCENES = [36, 37, 38, 88, 98, 106];
  let met = false;
  Core.on('hello', async hello => {
    if (met) return;
    met = true;
    page.dataset.device = hello.pads === 0 ? 'key' : 'pad';
    for (const load of [() => World.load(hello), () => window.OrreData && OrreData.load && OrreData.load('../data/'), () => window.OrreHundred && OrreHundred.load && OrreHundred.load('..')])
      try { await load(); } catch (error) { console.error('data: ' + (error && error.message || error)); }
    const settings = Core.get('settings', {});
    for (const key of ['musicVolume', 'soundVolume', 'battleSpeed', 'fullscreen']) if (settings[key] !== undefined) Core.send({ cmd: 'setting', key, value: settings[key] });
    UI.ready = true;
    const asked = !Core.real && location.hash.slice(1);
    if (asked && makers.has(asked)) UI.home(asked);
    else if (hello.online && makers.has('lobby')) { UI.home('menu'); UI.go('lobby'); }
    else Core.receive({ ev: 'page_ready' });
    UI.living(settings.behind !== false);
  });
  Core.on('pads', event => {
    Core.hello.pads = event.pads;
    if (!event.pads) page.dataset.device = 'key';
  });
  addEventListener('DOMContentLoaded', async () => {
    seen(); measure();
    UI.still(SCENES[Math.floor(Math.random() * SCENES.length)]);
    await Promise.all(['700 1rem "Orre Head"', '800 1rem "Orre Head"', '1rem "Orre Text"'].map(font => document.fonts.load(font))).catch(() => {});
    UI.home('title');
    Core.start();
  });
})();
