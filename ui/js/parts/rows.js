/* A list or grid that draws only the rows in view, for thousands of entries.
 *
 * It is ONE element with the focus and keeps a cursor of its own: up, down, left and right move the cursor, L and R jump to the next letter
 * (or whatever `mark` says), A chooses. At an edge the button is given back, so that the focus can leave the list; not while the button is
 * held, which would overshoot. The wheel, the bar at the side and the letters beside it work with the mouse.
 *
 *   const list = Rows.create({
 *     width: 9, rows: 4,         least width of a cell in rem (none: one column); so many rows fill the height exactly
 *     gap: 0.5,                  between the cells, in rem
 *     make: () => element,       an empty cell
 *     draw: (cell, item, index)  fills it; cells are used again
 *     mark: item => 'A',         what L and R jump by, shown beside the bar when there are few enough; without it they turn a page
 *     flag: mark => 'A',         the same in full, shown in the middle for a moment after a jump
 *     runs: () => true,          in a grid: left and right run on into the next row instead of giving the button back at its end
 *     tabs: true,                L and R belong to the tabs above the list
 *     moved: (item, index), chosen: (item, index), empty: 'Nothing found'
 *   });
 *   list.el, list.set(items, index), list.at, list.item, list.go(index), list.redraw(), list.onNav(name, info)
 */
(function (root) {
  'use strict';

  const FOLLOW = 24;        // how fast the picture follows the cursor: nine tenths of the way in a tenth of a second
  const SPARE = 2;          // rows drawn above and below the ones in view
  const FLAG = 650;         // how long the letter of a jump stays, in ms
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function box(name, parent) {
    const e = document.createElement('div');
    e.className = name;
    if (parent) parent.appendChild(e);
    return e;
  }

  function create(o) {
    const el = box('longlist' + (o.name ? ' ' + o.name : ''));
    el.tabIndex = 0;
    const view = box('longlist-view', el), body = box('longlist-body', view), none = box('longlist-none', view);
    const side = box('longlist-side', el), rail = box('longlist-rail', side), bar = box('longlist-bar', side), thumb = box('longlist-thumb', bar), flag = box('longlist-flag', el);
    none.textContent = o.empty || '';
    const cells = new Map(), spare = [];
    let items = [], at = 0, columns = 1, cellW = 0, cellH = 1, gap = 0, high = 0;
    let y = 0, goal = 0, frame = 0, before = 0, flagTimer = 0, marks = [], placed = false;

    const lines = () => Math.ceil(items.length / columns);
    const step = () => cellH + gap;
    const most = () => Math.max(0, lines() * step() - gap - high);

    function measure() {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), w = view.clientWidth;
      high = view.clientHeight;
      gap = Math.round((o.gap || 0) * rem);
      columns = o.width ? Math.max(1, Math.floor((w + gap) / (o.width * rem + gap))) : 1;
      cellW = Math.floor((w - gap * (columns - 1)) / columns);
      cellH = (high - gap * (o.rows - 1)) / o.rows;
      return w > 0 && high > 0;
    }

    function clear() {
      for (const c of cells.values()) c.remove();
      cells.clear();
    }

    function render() {
      const from = clamp((Math.floor(y / step()) - SPARE) * columns, 0, items.length);
      const to = clamp((Math.ceil((y + high) / step()) + SPARE) * columns, 0, items.length);
      for (const [i, c] of cells) if (i < from || i >= to) { cells.delete(i); c.remove(); spare.push(c); }
      for (let i = from; i < to; i++) {
        if (cells.has(i)) continue;
        const c = spare.pop() || o.make();
        c.classList.add('longlist-cell');
        c.classList.toggle('on', i === at);
        c.style.width = cellW + 'px';
        c.style.height = cellH + 'px';
        c.style.transform = `translate(${(i % columns) * (cellW + gap)}px,${Math.floor(i / columns) * step()}px)`;
        c.rowsIndex = i;
        o.draw(c, items[i], i);
        cells.set(i, c);
        body.appendChild(c);
      }
      body.style.transform = `translateY(${-Math.round(y)}px)`;
      const all = lines() * step() - gap;
      bar.classList.toggle('off', all <= high);
      if (all > high) {
        const h = Math.max(high * high / all, 24);
        thumb.style.height = h + 'px';
        thumb.style.transform = `translateY(${(high - h) * (most() ? y / most() : 0)}px)`;
      }
    }

    function tick(now) {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      y += (goal - y) * (1 - Math.exp(-FOLLOW * dt));
      if (Math.abs(goal - y) < 0.5) y = goal;
      render();
      frame = y === goal ? 0 : requestAnimationFrame(tick);
    }
    function scrollTo(v, atOnce) {            // (a page nobody sees gets no frames: at once there too)
      goal = clamp(v, 0, most());
      if (atOnce || document.hidden) { y = goal; if (frame) cancelAnimationFrame(frame); frame = 0; render(); }
      else {
        // of a long way only the last half page is shown: enough for the direction, and nothing is drawn in passing
        if (Math.abs(goal - y) > 2 * high) y = goal + (y < goal ? -high : high) / 2;
        if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); }
      }
    }
    /* the cursor's row in view, with its neighbour on either side; the list always stops at whole rows */
    function show(atOnce) {
      const row = Math.floor(at / columns), room = o.rows > 3 ? 1 : 0;
      let first = Math.round(goal / step());
      if (row - room < first) first = row - room;
      else if (row + room > first + o.rows - 1) first = row + room - o.rows + 1;
      scrollTo(first * step(), atOnce);
    }

    function point(i, atOnce) {
      const old = cells.get(at);
      at = items.length ? clamp(i, 0, items.length - 1) : 0;
      if (old) old.classList.remove('on');
      show(atOnce);
      const c = cells.get(at);
      if (c) c.classList.add('on');
      lightRail();
      if (o.moved) o.moved(items[at], at);
    }

    // ---- letters ----
    const markOf = i => o.mark && items[i] !== undefined ? o.mark(items[i]) : '';
    function readMarks() {
      marks = [];
      if (o.mark) for (let i = 0; i < items.length; i++) { const m = markOf(i); if (!marks.length || marks[marks.length - 1].text !== m) marks.push({ text: m, at: i }); }
      rail.textContent = '';
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const fits = marks.length > 1 && marks.length * 1.2 * rem <= high && marks.every(m => String(m.text).length < 4);
      el.classList.toggle('has-rail', fits);
      if (fits) for (const m of marks) { const l = box('longlist-mark', rail); l.textContent = m.text; m.el = l; l.onmousedown = e => { e.preventDefault(); el.focus(); point(m.at); }; }
      lightRail();
    }
    function mine() { let k = 0; while (k + 1 < marks.length && marks[k + 1].at <= at) k++; return k; }
    function lightRail() { const k = mine(); marks.forEach((m, i) => { if (m.el) m.el.classList.toggle('on', i === k); }); }
    function jump(way) {
      if (marks.length < 2) { const page = Math.max(1, o.rows - 1) * columns, to = clamp(at + way * page, 0, items.length - 1); if (to === at) return false; point(to); return true; }
      const k = mine(), to = way > 0 ? marks[k + 1] : at > marks[k].at ? marks[k] : marks[k - 1];
      if (!to) return false;
      point(to.at);
      flag.textContent = o.flag ? o.flag(to.text) : to.text;
      flag.classList.add('on');
      clearTimeout(flagTimer);
      flagTimer = setTimeout(() => flag.classList.remove('on'), FLAG);
      return true;
    }

    function onNav(name, info) {
      const held = !!(info && info.repeat), n = items.length;
      if (!n) return false;
      const to = { up: at - columns, down: at + columns, left: at - 1, right: at + 1 }[name], runs = columns > 1 && !!o.runs && o.runs();
      switch (name) {
        case 'up': if (to < 0) return held; break;
        case 'down':
          if (to >= n) { if (Math.floor(at / columns) >= lines() - 1) return held; point(n - 1); Core.sound('move'); return true; }
          break;
        case 'left': if (to < 0 || (at % columns === 0 && !runs)) return held; break;
        case 'right': if (to >= n || (to % columns === 0 && !runs)) return held; break;
        case 'l': case 'r': if (o.tabs) return false; if (!jump(name === 'l' ? -1 : 1)) return held; Core.sound('move'); return true;
        case 'a': case 'start': if (held || !o.chosen) return true; Core.sound('ok'); o.chosen(items[at], at); return true;
        default: return false;
      }
      point(to);
      Core.sound('move');
      return true;
    }

    // ---- mouse ----
    const under = e => { const c = e.target.closest('.longlist-cell'); return c && view.contains(c) ? c.rowsIndex : -1; };
    view.addEventListener('wheel', e => { e.preventDefault(); scrollTo(goal + e.deltaY * (e.deltaMode === 1 ? step() / 2 : 1), Math.abs(e.deltaY) < 60 && !e.deltaMode); }, { passive: false });
    view.addEventListener('mousemove', e => {        // a list that moves under a resting pointer keeps its cursor
      if (!e.movementX && !e.movementY) return;
      const i = under(e);
      if (i < 0 || i === at) return;
      const stay = goal;
      point(i);
      scrollTo(stay);
    });
    view.addEventListener('click', e => { const i = under(e); if (i < 0) return; el.focus(); if (i !== at) point(i); if (o.chosen) o.chosen(items[i], i); });
    bar.addEventListener('pointerdown', e => {
      bar.setPointerCapture(e.pointerId);
      const move = m => { const r = bar.getBoundingClientRect(), h = thumb.offsetHeight; scrollTo((m.clientY - r.top - h / 2) / Math.max(1, r.height - h) * most(), true); };
      move(e);
      bar.onpointermove = move;
      bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; };
    });

    function fit() {
      if (!measure()) return;
      readMarks();
      measure();               // the letters at the side take some of the width
      clear();
      spare.length = 0;
      none.classList.toggle('on', !items.length);
      if (!placed) { goal = y = 0; placed = true; }
      goal = y = clamp(goal, 0, most());
      point(at, true);
    }
    new ResizeObserver(fit).observe(view);

    const api = {
      el, onNav,
      get at() { return at; },
      get item() { return items[at]; },
      get items() { return items; },
      get columns() { return columns; },
      set(list, index) { items = list; at = clamp(index || 0, 0, Math.max(0, list.length - 1)); if (!index) goal = y = 0; fit(); },
      go: (i, atOnce) => point(i, atOnce),
      jump,
      redraw() { for (const [i, c] of cells) o.draw(c, items[i], i); },
      cell: i => cells.get(i)
    };
    el.onNav = onNav;
    return api;
  }

  root.Rows = { create };
})(globalThis);
