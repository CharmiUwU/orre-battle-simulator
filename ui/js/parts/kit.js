/* Pieces the Team Builder and Battle 100 share: overlays with a choice, the signs of the three kinds of moves, stat bars, warnings, short names. */
(function (root) {
  'use strict';
  const h = (...a) => UI.h(...a);

  const STATS = ['HP', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'];
  const KINDS = {
    physical: { name: 'Physical', draw: '<path d="M22 3l3.2 6.6 6.6-3-3 6.6L35 16l-6.2 2.8 3 6.6-6.6-3L22 29l-3.2-6.6-6.6 3 3-6.6L9 16l6.2-2.8-3-6.6 6.6 3z"/>' },
    special: { name: 'Special', draw: '<path fill-rule="evenodd" d="M22 4a12 12 0 1 0 0 24a12 12 0 1 0 0-24zm0 3.4a8.6 8.6 0 1 1 0 17.2a8.6 8.6 0 1 1 0-17.2zm0 3.2a5.4 5.4 0 1 0 0 10.8a5.4 5.4 0 1 0 0-10.8zm0 3a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8z"/>' },
    status: { name: 'Status', draw: '<path fill-rule="evenodd" d="M22 4a12 12 0 1 0 0 24a12 12 0 1 0 0-24zm0 3a9 9 0 0 1 0 18a4.5 4.5 0 0 1 0-9a4.5 4.5 0 0 0 0-9z"/>' },
  };
  const number = n => String(n).padStart(4, '0');

  const Kit = {
    STATS, KINDS,

    /* the sign of a move's kind on its small plate */
    kind(kind, size) {
      const k = KINDS[kind] || KINDS.status;
      return h('span.kit-kind.kit-kind-' + kind + (size ? '.' + size : ''), { html: `<svg viewBox="0 0 44 32" aria-hidden="true">${k.draw}</svg>` });
    },

    species: id => (id && OrreData.species(id)) || null,
    base: s => Kit.species(s && s.base) || s,
    /* how a species is called: name "Rotom", form "Wash", title "Rotom Wash" */
    name(id) { const s = Kit.species(id); return s ? OrrePick.nameOf(s, Kit.base(s)) : ''; },
    form(id) { const s = Kit.species(id); return s ? OrrePick.formOf(s) : ''; },
    title(id) { const s = Kit.species(id); return s ? OrrePick.titleOf(s, Kit.base(s)) : ''; },
    /* the name a member goes by */
    memberName: m => (m && (m.name || Kit.name(m.id))) || '',
    number: s => 'No. ' + number(s.num),
    /* pictures of a member as it looks: shiny, and female where that shows */
    body: m => UI.body(OrreData.look(m)),
    face: (m, o) => UI.face(m && OrreData.look(m), o),

    /* what can be chosen for a team instead of this one without another number: its forms and its looks */
    forms(id) {
      const s = Kit.species(id), base = s && s.base;
      return s ? [base, ...(Kit.species(base).forms || [])].filter(x => ['', 'look'].includes((Kit.species(x) || {}).kind)) : [];
    },
    /* what a member turns into in battle by its item, or by its move: the id of that form */
    battleForm(m) {
      const s = Kit.species(m.id), mega = s && (s.mega || []).find(x => (x.stone ? x.stone === m.item : (m.moves || []).includes('dragonascent')));
      return mega ? mega.id : (s && Kit.uses(m) && (Kit.base(s).forms || []).find(x => x !== m.id && (Kit.species(x) || {}).needs === m.item)) || '';
    },
    /* whether the item does something special for its holder: some work for a few Pokémon only */
    uses(m) {
      const it = m.item && OrreData.item(m.item);
      return !!it && (!it.for || it.for.includes(m.id));
    },
    /* the move a member turns into a Z-Move, by name; the crystal says which */
    zMove(m) {
      const it = Kit.uses(m) && OrreData.item(m.item);
      if (!it || !it.zmove) return '';
      const fit = (m.moves || []).find(id => { const mv = id && OrreData.move(id); return mv && (it.move ? id === it.move : mv.type === it.type); });
      return fit ? OrreData.move(fit).name : '';
    },
    gender: g => (g === 'M' ? '\u2642' : g === 'F' ? '\u2640' : ''),
    genders(s) { return s.gender === 'M' || s.gender === 'F' || s.gender === 'N' ? [s.gender] : ['M', 'F']; },

    /* pictures in a list that scrolls: painted together with their row, never a moment later */
    atOnce(el) { el.querySelectorAll('img').forEach(img => { img.decoding = 'sync'; }); return el; },

    /* what an item does, without the sentence they all begin with; Z-Move and Z-Power are not torn apart at the end of a line */
    itemText: it => ((it && it.text) || '').replace(/^An item to be held by a Pok[eé]mon\.\s*/, '').replace(/\bZ-(?=[A-Z])/g, 'Z-\u2060'),

    /* a bar with its number: part 0 to 1 of the full length */
    bar(value, most, tone) {
      const part = Math.max(0, Math.min(1, value / most));
      return h('span.kit-bar', {}, h('i.kit-bar-fill', { style: `width:${(part * 100).toFixed(2)}%;background:${tone || Kit.tone(part)}` }));
    },
    tone(part) { return part < 0.24 ? 'var(--stat-1)' : part < 0.36 ? 'var(--stat-2)' : part < 0.48 ? 'var(--stat-3)' : part < 0.62 ? 'var(--stat-4)' : 'var(--stat-5)'; },
    baseStats(stats) {
      return h('div.basestats', {}, stats.map((v, i) => h('div.basestat', {}, h('span.cap', { text: STATS[i] }), h('span.num', { text: v }), Kit.bar(v, 200))),
        h('div.basestat.basestat-total', {}, h('span.cap', { text: 'Total' }), h('span.num', { text: stats.reduce((a, b) => a + b, 0) }), h('span')));
    },

    /* a line with a label and a value that is changed by A: .set(text) or .set(element, …) */
    line(label, click, say, name) {
      const value = h('span.mf-value'), el = h('div.mf' + (name ? '.' + name : ''), { tabindex: 0, onclick: click, data: say ? { say } : {} }, h('span.mf-label', { text: label }), value);
      el.set = (...content) => value.replaceChildren(...content.filter(c => c !== null && c !== undefined).map(c => (typeof c === 'string' ? h('b', { text: c }) : c)));
      return el;
    },

    /* the same line for a few values that left and right turn through: items [[value, text, say]] */
    cycle(o) {
      const at = () => Math.max(0, o.items.findIndex(x => x[0] === el.value));
      const turn = step => { el.value = o.items[(at() + step + o.items.length) % o.items.length][0]; show(); Core.sound('move'); o.change(el.value); };
      const el = Kit.line(o.label, e => { const arrow = e.target.closest('.arrow'); turn(arrow && arrow.dataset.side === 'left' ? -1 : 1); }, '', 'mf-cycle');
      function show() {
        const [, text, say] = o.items[at()];
        el.dataset.say = say || o.say || '';
        if (Nav.current === el) UI.say(el.dataset.say);
        el.set(h('i.arrow.left', { data: { side: 'left' } }), text, h('i.arrow.right', { data: { side: 'right' } }));
      }
      el.value = o.value;
      el.onNav = name => { if (name !== 'left' && name !== 'right') return false; turn(name === 'left' ? -1 : 1); return true; };
      show();
      return el;
    },

    /* a small warning sign; the sentence stands in `say` of the field or beside it */
    mark: () => h('span.kit-mark', { text: '!' }),
    notes: list => list.length ? h('div.kit-notes', {}, list.map(n => h('div.kit-note', {}, Kit.mark(), h('span', { text: n.text })))) : null,
    /* in a box that stands in the page: as many of them as have room and how many more there are, or the calm words if there are none */
    tell(box, list, calm) {
      box.replaceChildren(list.length ? '' : h('p.small', { text: calm }));
      for (let n = Math.min(3, list.length); n > 0; n--) {
        box.replaceChildren(Kit.notes(list.slice(0, n)), n < list.length ? h('p.small', { text: `and ${list.length - n} more` }) : '');
        if (box.scrollHeight <= box.clientHeight + 1) break;
      }
    },

    /* An overlay with a heading and any content. `build(body, close)`; a button that nobody in it takes closes it with B.
     * Promise of the value given to close(value). */
    sheet({ title, sub, name, hints, build, key }) {
      return new Promise(done => {
        const body = h('div.kit-sheet-body'), plate = h('div.plate.kit-sheet' + (name ? '.' + name : ''),
          h('div.well', h('div.kit-sheet-head', h('span.cap', { text: title }), sub ? h('span.kit-sheet-sub', { text: sub }) : null), body));
        const layer = h('div.kit-sheet-layer', { onmousedown: e => { if (e.target === layer) close(); } }, plate);
        const foot = UI.top.hints, before = [...foot.childNodes], say = UI.top.say.textContent;
        UI.hints(hints || [['a', 'Choose'], ['b', 'Back']]);
        let open = true;
        function close(value) {
          if (!open) return;
          open = false;
          Nav.free(layer);
          layer.remove();
          foot.replaceChildren(...before);
          UI.say(say);
          done(value);
        }
        build(body, close);
        document.getElementById('over').appendChild(layer);
        Nav.trap(layer, (button, info) => {
          if (key && key(button, info, close)) return true;
          if (button === 'b' || button === 'erase') { Core.sound('back'); close(); return true; }
          return button === 'l' || button === 'r' || button === 'start';
        }, close);
      });
    },
  };

  root.Kit = Kit;
})(globalThis);
