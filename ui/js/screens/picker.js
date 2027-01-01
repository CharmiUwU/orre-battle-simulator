/* The picker: one screen for choosing a species, a move or an item, and the small overlays for ability, nature and form.
 *
 *   UI.go('picker', { kind: 'species', value: id })                             → id
 *   UI.go('picker', { kind: 'moves', species: id, value: id, moves: [four], slot: 0 })   → id, or null for an empty place (no species: every move)
 *   UI.go('picker', { kind: 'items', species: id, value: id })                 → id, or null for no item
 *   Picker.ability(member), Picker.nature(member), Picker.form(member)         → id
 *
 * Typing searches at once. With a pad: X filters, Y order, Z the keyboard on the screen, L and R jump to the next letter. */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);
  const P = OrrePick;
  const GROUPS = [['held', 'Battle items'], ['berry', 'Berries'], ['stone', 'Mega Stones'], ['crystal', 'Z-Crystals'], ['orb', 'Orbs'], ['plate', 'Plates'], ['memory', 'Memories'], ['drive', 'Drives'], ['incense', 'Incenses'], ['gem', 'Gems']];
  const remembered = {};          // kind → the order and filters of the last time
  const made = new Map();         // rows are made once for each kind and species

  function rowsOf(kind, args) {
    const key = kind + ':' + (kind === 'species' ? '' : args.species || '');
    if (made.has(key)) return made.get(key);
    const entries = kind === 'moves' && args.species ? OrreData.learnset(args.species).map(id => [id, OrreData.move(id)]).filter(([, m]) => m)
      : OrreData.list(kind);
    const rows = kind === 'species' ? P.speciesRows(entries, { ability: id => (OrreData.ability(id) || { name: '' }).name, learns: id => OrreData.learnset(id) })
      : kind === 'moves' ? P.moveRows(entries, OrreData.species(args.species)) : P.itemRows(entries, args.species);
    if (made.size > 12) made.clear();
    made.set(key, rows);
    return rows;
  }

  // ---- what each kind looks like ----

  const badge = (text, name) => h('span.kit-tag' + (name ? '.kit-tag-' + name : ''), { text });

  const LOOK = {
    species: {
      title: 'CHOOSE A POKÉMON', word: 'Pokémon', none: 'No Pokémon like that.',
      list: { name: 'longlist-mons', width: 6.6, rows: 4, gap: 0.35 },
      make: () => h('div.plate.montile', h('div.montile-picture'), h('div.montile-name'), h('div.montile-form'), h('div.montile-value')),
      draw(cell, r, order) {
        const [picture, name, form, value] = cell.children;
        picture.replaceChildren(Kit.atOnce(UI.body(r.id)));
        name.textContent = r.short;
        form.textContent = r.form;
        value.textContent = order.value ? order.value(r) : '';
        value.classList.toggle('low', r.form.length > 8);         // beside a long name there is no room
      },
      side(r) {
        const s = r.entry;
        return h('div.pick-info-species', {},
          h('div.pick-info-line', {}, h('span.small', { text: Kit.number(s) }), h('span.small', { text: 'Generation ' + s.gen })),
          h('div.pick-info-name.cap', h('span', { text: r.short }), r.form ? h('span.pick-info-form', { text: r.form }) : null),
          h('div.pick-info-picture', UI.body(r.id), h('div.pick-info-tags', r.legend ? badge('Legend', 'legend') : null, r.mega ? badge('Mega', 'mega') : null, r.gmax ? badge('G-Max', 'gmax') : null)),
          h('div.pick-info-types', UI.types(s.types)),
          Kit.baseStats(s.stats),
          h('div.pick-info-abilities', {}, s.abilities.map((a, i) => a ? h('div', {}, h('span', { text: OrreData.ability(a).name }), i === 2 ? h('span.small', { text: 'hidden' }) : null) : null)));
      },
    },
    moves: {
      title: 'CHOOSE A MOVE', word: 'moves', none: 'No move like that.',
      list: { name: 'longlist-moves', rows: 9, gap: 0.2 },
      heads: [['type', 'Type'], ['name', 'Move'], ['', ''], ['power', 'Power'], ['accuracy', 'Acc.'], ['pp', 'PP']],
      make: () => h('div.moverow', {}, h('span'), h('span.moverow-name'), h('span'), h('span.num'), h('span.num'), h('span.num')),
      draw(cell, r) {
        const [type, name, kind, power, accuracy, pp] = cell.children;
        cell.classList.toggle('none', !r.id);
        name.textContent = r.name;
        name.classList.remove('own');
        if (!r.id) { type.textContent = kind.textContent = power.textContent = accuracy.textContent = pp.textContent = ''; return; }
        type.replaceChildren(UI.type(r.type));
        kind.replaceChildren(Kit.kind(r.kind));
        power.textContent = r.power || '–';
        accuracy.textContent = r.accuracy || '–';
        pp.textContent = r.pp;
        name.classList.toggle('own', r.own);
      },
      side(r, args) {
        const now = (args.moves || []).map((id, i) => {
          const m = id && OrreData.move(id);
          return h('div.pick-info-move' + (i === args.slot ? '.now' : ''), { style: m ? { '--c': `var(--t-${m.type})` } : {} }, UI.fit(h('b', { text: m ? m.name : '–' })));
        });
        const mine = args.moves ? h('div.pick-info-now', {}, h('div.pick-info-title.cap', { text: 'Moves now' }), h('div.pick-info-moves', {}, now)) : null;
        if (!r.id) return h('div.pick-info-text', {}, h('div.pick-info-name.cap', { text: r.name }), h('p', { text: 'Leaves this place empty.' }), mine);
        const m = r.entry, strong = m.kind === 'status' ? [] : P.TYPES.filter(t => OrreData.effect(m.type, [t]) > 1);
        return h('div.pick-info-text', {},
          h('div.pick-info-name.cap', { text: m.name }),
          h('div.pick-info-types', {}, UI.type(m.type), Kit.kind(m.kind), h('span', { text: Kit.KINDS[m.kind].name })),
          h('div.pick-info-numbers', {}, [['Power', r.power || '–'], ['Acc.', m.accuracy || '–'], ['PP', m.pp], ['Priority', m.priority > 0 ? '+' + m.priority : m.priority || 0]]
            .map(([name, v]) => h('div', {}, h('span.num', { text: v }), h('span.small', { text: name })))),
          h('p', { text: m.text || '' }),
          strong.length ? h('div.pick-info-strong', {}, h('span.small', { text: 'Strong against' }), h('div', {}, strong.map(t => UI.type(t)))) : null,
          mine);
      },
    },
    items: {
      title: 'CHOOSE AN ITEM', word: 'items', none: 'No item like that.',
      list: { name: 'longlist-items', width: 15, rows: 9, gap: 0.25 },
      make: () => h('div.itemrow', {}, h('span.itemrow-icon'), h('span.itemrow-name')),
      draw(cell, r) {
        const [icon, name] = cell.children;
        cell.classList.toggle('none', !r.id);
        icon.replaceChildren(...(r.id ? [Kit.atOnce(UI.item(r.id))] : []));
        name.textContent = r.name;
      },
      side(r) {
        if (!r.id) return h('div.pick-info-text', {}, h('div.pick-info-name.cap', { text: r.name }), h('p', { text: 'Holds nothing.' }));
        const users = (r.entry.for || []).filter(id => Kit.species(id)).slice(0, 4);
        return h('div.pick-info-text', {},
          h('div.pick-info-item', UI.item(r.id), h('div', h('div.pick-info-name.cap', UI.fit(h('b', { text: r.name }))), h('div.small', { text: (GROUPS.find(g => g[0] === r.group) || GROUPS[0])[1] }))),
          h('p', { text: Kit.itemText(r.entry) }),
          users.length ? h('div.pick-info-users', {}, users.map(id => h('div', {}, UI.face(id), h('span', { text: Kit.title(id) })))) : null);
      },
    },
  };

  // ---- the screen ----

  UI.screen('picker', {
    title: 'TEAM BUILDER', tone: 'blue', typing: true,
    open(root, args, screen) {
      const kind = args.kind, look = LOOK[kind], all = rowsOf(kind, args), before = remembered[kind] || (remembered[kind] = { order: P.ORDERS[kind][0].id, filter: {}, back: false });
      const ask = { text: '', order: before.order, back: before.back, filter: kind === 'species' ? before.filter : {} };
      const none = kind === 'species' ? null : { id: null, name: kind === 'moves' ? 'No move' : 'No item' };
      const state = screen.state = { kind, look, args, ask, before, board: null };

      const hint = [h('span.search-hint.for-keys', { text: 'Type to search' }), h('span.search-hint.for-pads', UI.pad('z'), 'Search')];
      const words = h('span.pick-search-text'), count = h('span.pick-search-count.num'), box = h('div.well.pick-search', { tabindex: 0, 'data-say': 'Type to search, or press A for the keyboard on the screen.', onclick: () => keyboard() },
        UI.icon('search'), words, count);
      const filterChip = h('button.pick-chip', { onclick: () => filters(), 'data-say': 'Shows only what fits.' }), orderChip = h('button.pick-chip', { onclick: () => order(), 'data-say': 'Sorts the list.' });
      const heads = look.heads ? h('div.pick-moveheads', {}, look.heads.map(([id, text]) => h('span', { 'data-order': id, onclick: () => { if (id) sortBy(id); } }, text, id === 'name' && args.species ? h('span.pick-own', { text: 'own type' }) : null))) : null;
      const side = h('div.plate.picker-side');

      let shown = 0;
      const list = state.list = Rows.create(Object.assign({}, look.list, {
        make: look.make,
        draw: (cell, r) => look.draw(cell, r, P.orderOf(kind, ask.order)),
        mark: r => r.id === null ? '' : (P.orderOf(kind, ask.order).mark || (() => ''))(r),
        flag: m => (P.orderOf(kind, ask.order).flag || (x => x))(m),
        empty: look.none,
        moved: () => { if (document.hidden) preview(); else if (!shown) shown = requestAnimationFrame(preview); },
        chosen: r => UI.back(r.id),
        runs: () => !state.board,
      }));
      function preview() {
        shown = 0;
        if (state.board) return;
        UI.exchange(side, ...(list.item ? [look.side(list.item, args)] : []));
      }

      function refresh(id) {
        const rows = P.view(kind, all, ask), o = P.orderOf(kind, ask.order), n = P.filterCount(ask.filter);
        if (none && !ask.text && !n) rows.unshift(none);
        list.set(rows, id === undefined ? 0 : Math.max(0, rows.findIndex(r => r.id === id)));
        preview();
        words.replaceChildren(...(ask.text ? [ask.text] : hint));
        box.classList.toggle('filled', !!ask.text);
        filterChip.replaceChildren(UI.pad('x'), h('span', { text: 'Filter' }), n ? h('b', { text: n }) : '');
        filterChip.classList.toggle('set', !!n);
        orderChip.replaceChildren(UI.pad('y'), h('span', { text: o.name }), h('i.turn' + (ask.back ? '.up' : '')));
        count.textContent = (rows.length - (rows[0] === none ? 1 : 0)).toLocaleString('en');
        if (heads) for (const c of heads.children) c.classList.toggle('set', c.dataset.order === o.id);
      }
      function search(text) { ask.text = text; if (state.board && state.board.value !== text) state.board.set(text); refresh(); }
      function sortBy(id) {
        const same = ask.order === id, at = list.item && list.item.id;
        ask.back = same ? !ask.back : false;
        ask.order = id;
        before.order = ask.order; before.back = ask.back;
        refresh(at);
        list.go(0, true);
      }

      function keyboard() {
        if (state.board) return;
        state.board = Keyboard.create({ kind: 'search', columns: 7, max: 20, value: ask.text, open: true, change: search, done: close, leave: close, hints: UI.hints });
        side.replaceChildren();      // an empty plate is filled at once: the cursor can only go to letters that are there
        UI.exchange(side, h('div.pick-info-board', {}, h('div.pick-info-title.cap', { text: 'Search' }), state.board.el));
        Nav.focus(state.board.el);
        function close() { state.board = null; hints(); preview(); Nav.focus(list.el, { quiet: true }); }
      }
      function hints() { UI.hints([['a', 'Choose'], ['b', 'Back'], ['l', ''], ['r', 'Jump']]); }

      async function order() {
        const picked = await Kit.sheet({ title: 'ORDER', name: 'kit-sheet-order', build(body, close) {
          for (const o of P.ORDERS[kind]) body.append(h('button.kit-opt' + (o.id === ask.order ? '.set' : ''), { text: o.name, onclick: () => close(o.id), ...(o.id === ask.order ? { 'data-first': '' } : {}) }));
        } });
        if (picked) { sortBy(picked); Nav.focus(list.el, { quiet: true }); }
      }

      async function filters() {
        const left = await filterSheet(kind, ask, () => P.view(kind, all, ask).length.toLocaleString('en') + ' ' + look.word);
        if (left === 'move') {
          const id = await UI.go('picker', { kind: 'moves', value: ask.filter.move, title: 'WHO KNOWS THIS MOVE?' });
          if (id !== undefined) ask.filter.move = id;
          refresh();
          filters();
          return;
        }
        refresh();
        Nav.focus(list.el, { quiet: true });
      }

      screen.head.append(h('div.pick-tools', { 'data-group': '' }, box, filterChip, orderChip));
      root.append(h('div.picker.picker-' + kind, h('div.picker-list', heads, list.el), side));
      root.addEventListener('chosen', () => { if (state.board) (Nav.current === state.board.el ? state.board.signs : hints)(); });
      list.el.dataset.first = '';
      Object.assign(state, { search, keyboard, filters, order, hints });
      UI.title(args.title || look.title);
      refresh(args.value);
      hints();
      UI.reveal(root);
    },
    key(name, info) {
      const s = UI.top.state;
      switch (name) {
        case 'x': s.filters(); return true;
        case 'y': s.order(); return true;
        case 'z': s.keyboard(); return true;
        case 'l': case 'r': return s.list.onNav(name, info);
        case 'text': s.search((s.ask.text + info.text).replace(/^\s+|\s{2,}/g, '')); return true;
        case 'erase': if (!s.ask.text) return false; s.search(s.ask.text.slice(0, -1)); return true;
        case 'b': if (!s.ask.text) return false; Core.sound('back'); s.search(''); return true;
        default: return false;
      }
    },
  });

  // ---- filters ----

  function filterSheet(kind, ask, found) {
    const f = ask.filter;
    return Kit.sheet({
      title: 'FILTER', name: 'kit-sheet-filter', hints: [['a', 'Choose'], ['b', 'Done']],
      key(name, info, close) { if (name === 'x') { for (const k of Object.keys(f)) delete f[k]; Core.sound('ok'); redraw(); return true; } if (name === 'start') { close(); return true; } return false; },
      build(body, close) {
        const count = h('div.kit-sheet-count.cap'), options = [];
        const option = (content, is, flip, more) => {
          const b = h('button.kit-opt' + (more || ''), { onclick: () => { flip(); redraw(); } }, content);
          options.push([b, is]);
          return b;
        };
        const line = (name, more, ...of) => h('div.pick-filter-line' + (more || ''), {}, h('div.pick-filter-name.cap', { text: name }), h('div.pick-filter-options', {}, of));
        const one = (field, value) => [() => f[field] === value, () => { if (f[field] === value) delete f[field]; else f[field] = value; }];
        const several = (field, value, most) => [() => (f[field] || []).includes(value), () => {
          const now = f[field] || [];
          f[field] = now.includes(value) ? now.filter(v => v !== value) : [...now, value].slice(-most);
          if (!f[field].length) delete f[field];
        }];

        body.append(count);
        if (kind !== 'items') body.append(line('Type', '.pick-filter-types', P.TYPES.map(t => option(UI.type(t), ...several('types', t, kind === 'species' ? 2 : 4), '.kit-opt-type'))));
        if (kind === 'species') {
          body.append(
            line('Generation', '.pick-filter-gens', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(g => option(String(g), ...several('gens', g, 9)))),
            line('Role', '.pick-filter-roles', P.ROLES.map(r => option(r.name, ...one('role', r.id)))),
            line('Only', '.pick-filter-more', option('Fully evolved', () => !!f.final, () => { if (f.final) delete f.final; else f.final = true; }),
              option('Mega', ...one('special', 'mega')), option('Gigantamax', ...one('special', 'gmax')), option('Legendary', ...one('special', 'legend')), option('Not legendary', ...one('special', 'ordinary')),
              h('button.kit-opt' + (f.move ? '.set' : ''), { text: f.move ? 'Knows ' + OrreData.move(f.move).name : 'Knows a move …', onclick: () => close('move') })));
        }
        if (kind === 'moves') body.append(line('Kind', '.pick-filter-kinds', Object.entries(Kit.KINDS).map(([id, k]) => option([Kit.kind(id), k.name], ...one('kind', id)))));
        if (kind === 'items') {
          const there = new Set(OrreData.list('items').map(([, it]) => it.group));
          body.append(line('Group', '.pick-filter-groups', [['mine', 'For this Pokémon'], ...GROUPS.filter(g => there.has(g[0]))].map(([id, name]) => option(name, ...one('group', id)))));
        }
        body.append(h('div.kit-sheet-foot', {}, UI.button({ text: 'Clear all', pad: 'x', click: () => { for (const k of Object.keys(f)) delete f[k]; redraw(); } }), UI.button({ text: 'Show them', kind: 'main', click: () => close() })));
        redraw = () => { for (const [b, is] of options) b.classList.toggle('set', is()); count.textContent = found(); };
        redraw();
      },
    });
  }
  let redraw = () => {};

  // ---- the small ones ----

  function ability(member) {
    const s = OrreData.species(member.id);
    return Kit.sheet({ title: 'ABILITY', name: 'kit-sheet-abilities', build(body, close) {
      s.abilities.forEach((id, i) => {
        if (!id || s.abilities.indexOf(id) !== i) return;
        const a = OrreData.ability(id);
        body.append(h('button.kit-bigopt' + (id === member.ability ? '.set' : ''), { onclick: () => close(id), ...(id === member.ability ? { 'data-first': '' } : {}) },
          h('div.kit-bigopt-name', {}, h('span', { text: a.name }), i === 2 ? badge('Hidden') : null), h('div.kit-bigopt-text', { text: a.text })));
      });
    } });
  }

  /* natures as a table: the row raises, the column lowers */
  const NATURE_STATS = [1, 2, 3, 4, 5];
  function nature(member) {
    const all = OrreData.list('natures'), at = (up, low) => all.find(([, n]) => (up === low ? !n.up && n.plain === up : n.up === up && n.down === low));
    return Kit.sheet({ title: 'NATURE', name: 'kit-sheet-natures', build(body, close) {
      const table = h('div.natures', {}, h('span'), h('span.natures-low', { text: 'lowers' }));
      table.append(h('span'), ...NATURE_STATS.map(i => h('span.natures-head', { text: Kit.STATS[i] })));
      for (const up of NATURE_STATS) {
        table.append(h('span.natures-side', { text: Kit.STATS[up] }));
        for (const low of NATURE_STATS) {
          const n = at(up, low);
          if (!n) { table.append(h('span')); continue; }
          table.append(h('button.kit-opt' + (n[0] === member.nature ? '.set' : '') + (up === low ? '.even' : ''), { text: n[1].name, onclick: () => close(n[0]), ...(n[0] === member.nature ? { 'data-first': '' } : {}),
            'data-say': up === low ? 'Changes nothing.' : `${Kit.STATS[up]} up, ${Kit.STATS[low]} down.` }));
        }
      }
      body.append(h('span.natures-up', { text: 'raises' }), table);
    } });
  }

  function form(member) {
    const ids = Kit.forms(member.id), many = ids.length > 10;
    return Kit.sheet({ title: 'FORM', sub: Kit.name(member.id), name: 'kit-sheet-forms' + (many ? '.many' : ''), build(body, close) {
      body.append(h('div.scroll.kit-forms', ids.map(id => h('button.kit-formopt' + (id === member.id ? '.set' : ''), { onclick: () => close(id), ...(id === member.id ? { 'data-first': '' } : {}) },
        UI.body(id, { shiny: member.shiny }), h('span', { text: Kit.form(id) || 'Normal' }), many ? null : UI.types(Kit.species(id).types)))));
    } });
  }

  globalThis.Picker = { ability, nature, form };
})();
