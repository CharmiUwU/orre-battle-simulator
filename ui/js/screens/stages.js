/* The choice of a stage and the choice of a trainer: groups as tabs, small pictures at the left, the chosen one large
 * at the right. Letters search in all groups. Both are one component with two sets of data.
 *   await UI.go('stages', { value: 36, random: true })          → an arena's id, 'random', or nothing when it was left
 *   await UI.go('cast', { value: 'hero:wes', random: true })    → a trainer's id, 'random', or nothing */
(function () {
  'use strict';
  const h = UI.h;
  const RANDOM = 'random';
  const GROUND = { stadium: 'Stadium', cave: 'Cave' };
  const plain = text => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  const mark = (icon, text) => text && h('span.mark', UI.icon(icon), h('b', { text }));

  /* Place, ground and time of a stage as three signs with a word each. */
  UI.marks = function (stage) {
    const kind = World.kinds.get(stage.kind) || {}, time = World.times.get(stage.time) || {};
    return h('span.marks', mark('place', stage.place), mark(stage.kind, GROUND[stage.kind] || kind.name), stage.time !== 'inside' && mark(stage.time, time.name));
  };

  const STAGES = {
    title: 'STAGE SELECT', keep: 'stages', one: 'stage', look: 'selector-stages',
    items: () => World.stages, groups: () => World.groups,
    words: s => [s.name, s.place, s.region, s.game, (World.kinds.get(s.kind) || {}).name],
    small: s => UI.stage(s.id), picture: s => UI.stage(s.id), marks: UI.marks, text: s => s.text, any: () => [UI.slices(World.stages), UI.icon('dice')],
    chance: 'Another stage for every battle.',
  };
  const CAST = {
    title: 'TRAINER SELECT', keep: 'trainers', one: 'trainer', look: 'selector-cast',
    items: () => World.trainers, groups: () => World.cast,
    words: t => [t.name, t.class, t.game],
    small: t => UI.head(t.id), picture: t => UI.trainer(t.id), marks: t => h('span.marks', mark('star', t.class), mark('stadium', t.game && 'Pokémon ' + t.game)),
    text: t => (t.class ? '' : 'Is called ' + t.call + ' in battle.'), any: () => [UI.icon('dice')],
    chance: 'Somebody else for every battle.',
  };

  function selector(kind) {
    let args, tabs, grid, preview, about, found, words, shown, group, tiles;
    const liked = () => Core.get('settings', {})[kind.keep] || [];
    const item = id => kind.items().find(one => String(one.id) === String(id));
    const title = () => (kind.groups().find(one => one.id === group) || {});

    function members() {
      if (words) {
        const parts = words.split(' ').map(plain).filter(Boolean);
        return kind.items().filter(one => { const text = kind.words(one).filter(Boolean).map(plain).join(' '); return parts.every(part => text.includes(part)); });
      }
      if (group === 'all') return kind.items();
      if (group === 'liked') return liked().map(item).filter(Boolean);
      return kind.items().filter(one => one.group === group);
    }
    /* A small picture is made once and stays, so that nothing flickers while somebody types. */
    function tile(one) {
      if (!tiles.has(one.id)) tiles.set(one.id, h('div.venue', { tabindex: 0, data: { id: one.id }, onclick: () => UI.back(one.id), onchosen: () => show(one) },
        kind.small(one), h('span.venue-star', UI.icon('star')), h('span.venue-name', UI.fit(h('span', { text: one.name })))));
      const el = tiles.get(one.id);
      el.classList.toggle('liked', liked().map(String).includes(String(one.id)));
      return el;
    }
    const chance = () => h('div.venue.venue-random', { tabindex: 0, data: { id: RANDOM }, onclick: () => UI.back(RANDOM), onchosen: () => show(null) },
      UI.icon('dice'), h('span.venue-name', h('span', { text: 'Random' })));

    function fill(to) {
      const list = members(), random = args.random && !words;
      grid.replaceChildren(...(random ? [chance()] : []), ...list.map(tile));
      grid.scrollTop = 0;
      found.textContent = words.toUpperCase();
      found.parentElement.classList.toggle('is', !!words);
      tabs.classList.toggle('rest', !!words);
      const target = [...grid.children].find(el => el.dataset.id === String(to)) || grid.children[random && grid.children.length > 1 ? 1 : 0];
      Nav.blur();
      if (target) Nav.focus(target, { quiet: true, quick: true });
      else show(undefined);
      UI.say(words ? (list.length === 1 ? '1 ' + kind.one : list.length + ' ' + kind.one + 's') + ' found.' : group === 'liked' ? (list.length ? 'What you like best.' : 'Press Y on a ' + kind.one + ' to keep it here.') : group === 'all' ? 'Every ' + kind.one + ' there is.' : title().text);
    }
    function show(one) {
      shown = one;
      UI.exchange(preview, ...(one ? [kind.picture(one)] : one === null ? kind.any() : []));
      const lines = one ? [h('span.preview-line', UI.fit(h('b.preview-name', { text: one.name }))), kind.marks(one), h('p', { text: kind.text(one) || '' })]
        : [h('b.preview-name', { text: one === null ? 'Random' : 'Nothing here' }), h('p', { text: one === null ? kind.chance : words ? 'Nothing by that name.' : 'No favourites yet.' })];
      about.replaceChildren(...lines);
    }
    function search(text) { words = text; fill(shown && shown.id); }
    function like(one) {
      const all = Core.get('settings', {}), before = all[kind.keep] || [], list = before.filter(id => String(id) !== String(one.id));
      const added = list.length === before.length;
      if (added) list.push(one.id);
      all[kind.keep] = list;
      Core.put('settings', all);
      Core.sound('ok');
      if (group === 'liked' && !words) fill(one.id);
      else tile(one);
      UI.toast(added ? one.name + ' is a favourite now.' : one.name + ' is no favourite any more.');
    }

    return {
      title: kind.title, tone: 'blue', typing: true, hints: [['a', 'Choose'], ['b', 'Back'], ['x', 'Random'], ['y', 'Favourite']],
      open(root, given) {
        args = given; words = ''; shown = null; tiles = new Map();
        const now = item(args.value);
        group = now ? now.group : kind.groups()[0].id;
        found = h('b');
        const count = id => kind.items().filter(one => one.group === id).length;
        tabs = UI.tabs({ items: [['all', 'All', kind.items().length], ...kind.groups().map(one => [one.id, one.name.length > 20 ? 'Far Regions' : one.name, count(one.id)]), ['liked', 'Favourites']], value: group, change: id => { group = id; words = ''; fill(shown && shown.id); } });
        grid = h('div.venues.scroll', { data: { group: 'venues' } });
        preview = h('div.preview-picture'); about = h('div.preview-words');
        root.classList.add('selector', kind.look);
        root.append(tabs, grid, h('div.preview.plate', preview, about));
        root.parentElement.querySelector('.head').append(h('span.search', { onclick: () => Nav.press('z', { from: 'mouse' }) }, UI.icon('search'), found, h('span.search-hint.for-keys', { text: 'Type to search' }), h('span.search-hint.for-pads', UI.pad('z'), 'Search')));
        fill(args.value);
        UI.reveal(root);
      },
      key(name, info) {
        if (name === 'text') { search((words + info.text).slice(0, 18).trimStart()); return true; }
        if (name === 'erase' && words) { search(words.slice(0, -1)); return true; }
        if (name === 'b' && words) { Core.sound('back'); search(''); return true; }
        if (name === 'x') {
          const others = [...grid.children].filter(el => el !== Nav.current && el.dataset.id !== RANDOM);
          if (others.length) Nav.focus(others[Math.floor(Math.random() * others.length)]);
          return true;
        }
        if (name === 'y') { if (shown) like(shown); return true; }
        if (name === 'z') {
          if (window.Keyboard) Keyboard.ask({ title: 'Search', value: words, max: 18, kind: 'search' }).then(text => { if (text !== null) search(text); });
          return true;
        }
        return false;
      },
    };
  }

  /* Slanted strips of a few stages, drifting by: "any of these". The row stands there twice, so it has no end. They are
   * the same ones everywhere, so that they are there at once. */
  let picks = null;
  UI.slices = function (stages, count = 7) {
    if (!picks) {
      const pool = stages.slice();
      picks = [];
      while (picks.length < count && pool.length) picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    return h('span.slices', h('span.slices-row', { style: { '--n': picks.length } }, picks.concat(picks).map(one => UI.stage(one.id))));
  };

  UI.screen('stages', selector(STAGES));
  UI.screen('cast', selector(CAST));
})();
