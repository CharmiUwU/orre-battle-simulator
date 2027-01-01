/* The saved teams: the list of them, one team with its six places, and a team by chance.
 *
 *   UI.go('teams')                                    the Team Builder
 *   UI.go('teams', { choose: true, title, format, check })   the same list as a question → { team, index }, or nothing when it was left;
 *                                                     check(team) → what speaks against a team, or '': such a team cannot be chosen
 *   UI.go('team', { index })                          one saved team
 *   TeamStore.list() .get(i) .put(i, team) .add(team) .remove(i) .move(i, to)     what is saved (key "teams"); all of them give and take copies
 *   TeamStore.strip(team)                             six small faces in their frames
 */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);
  const MOST = 100, SIZE = 6;
  const FORMATS = [['singles', 'Single Battle', 'Singles'], ['doubles', 'Double Battle', 'Doubles']];      // the long and the short name
  const REGIONS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Paldea'];
  const formatName = (f, short) => (FORMATS.find(x => x[0] === f) || FORMATS[0])[short ? 2 : 1];

  const saved = () => { const all = Core.get('teams', []); return Array.isArray(all) ? all : []; };
  /* A saved team as every page relies on it: a file made by hand or by an older version may lack anything. A Pokémon the game does
   * not know is left out. The file itself changes only when this team is saved again. */
  const whole = team => {
    const t = Object(team), members = (Array.isArray(t.members) ? t.members : []).filter(m => m && OrreData.species(m.id)).slice(0, SIZE);
    return {
      name: String(t.name || 'Team'), format: FORMATS.some(f => f[0] === t.format) ? t.format : FORMATS[0][0],
      members: members.map(m => OrreTeams.fix(Object.assign({}, m, { level: +m.level || 50, moves: Array.isArray(m.moves) ? m.moves : [] }))),
    };
  };
  const TeamStore = {
    MOST,
    list: () => saved().map(whole),
    get: i => saved().slice(i, i + 1).map(whole)[0],
    put(i, team) { const all = saved(); all[i] = team; Core.put('teams', all); },
    add(team, at) { const all = saved(), i = at === undefined ? all.length : at; all.splice(i, 0, team); Core.put('teams', all); return i; },
    remove(i) { const all = saved(); all.splice(i, 1); Core.put('teams', all); },
    move(i, to) { const all = saved(); all.splice(to, 0, ...all.splice(i, 1)); Core.put('teams', all); },
    strip: team => h('span.teamstrip', Array.from({ length: SIZE }, (_, i) => { const m = team.members[i]; return Kit.face(m); })),
    /* a name nobody has yet: "Rain", "Rain 2", … */
    freeName(wish) { const names = new Set(TeamStore.list().map(t => t.name)); let name = wish; for (let n = 2; names.has(name); n++) name = wish.replace(/ \d+$/, '') + ' ' + n; return name; },
  };
  globalThis.TeamStore = TeamStore;

  const notes = team => OrreTeams.check(team, { format: team.format });
  const levels = team => { const all = [...new Set(team.members.map(m => m.level))]; return all.length === 1 ? 'Level ' + all[0] : all.length ? 'Level ' + Math.min(...all) + '–' + Math.max(...all) : ''; };
  const full = () => { UI.toast('There is room for ' + MOST + ' teams.', 'bad'); };

  // ---- the list ----

  UI.screen('teams', {
    title: 'TEAM BUILDER', tone: 'blue',
    open(root, args, screen) {
      const choosing = !!args.choose;
      let teams = [], moving = -1, checks = [];
      const objections = team => { const text = args.check ? args.check(team) : ''; return text ? [{ text }] : args.check ? [] : notes(team); };
      const found = i => checks[i] || (checks[i] = objections(teams[i]));
      const bodies = h('div.teamlist-bodies'), says = h('div.kit-says'), side = h('div.plate.teamlist-side', bodies, says);
      const list = Rows.create({
        name: 'longlist-teams', rows: 5, gap: 0.35,
        make: () => h('div.plate.teamrow', h('span.teamrow-number.num'), h('span.teamrow-words', h('b.cap'), h('span.small')), h('span.teamrow-faces'), h('span.teamrow-mark')),
        draw(cell, team, i) {
          const [number, words, faces, mark] = cell.children;
          number.textContent = String(i + 1).padStart(2, '0');
          words.children[0].replaceChildren(UI.fit(h('span', { text: team.name })));
          words.children[1].textContent = [formatName(team.format, true), levels(team)].filter(Boolean).join(' · ');
          faces.replaceChildren(Kit.atOnce(TeamStore.strip(team)));
          mark.replaceChildren(...(found(i).length ? [Kit.mark()] : []));
          cell.classList.toggle('moving', i === moving);
        },
        moved: showSide,
        chosen: (team, i) => { if (moving >= 0) { drop(); return; } if (choosing) { choose(i); return; } UI.go('team', { index: i }); },
      });
      const nothing = h('div.teamlist-none', h('div.cap', { text: 'No teams yet' }), h('p', { text: 'Make one yourself, roll a random one, or paste one as text.' }));
      const buttons = h('div.teamlist-new', { 'data-group': '' },
        UI.button({ text: 'New team', pad: 'y', click: create, say: 'Starts with an empty team.' }),
        UI.button({ text: 'Random team', pad: 'z', click: random, say: 'A random team that works well. You can change it afterwards.' }),
        UI.button({ text: 'From text', click: paste, say: 'Reads teams in the text format of Pokémon Showdown.' }));

      function choose(i) {
        const team = TeamStore.get(i), no = !team.members.length ? 'This team is still empty.' : args.check ? args.check(team) : '';
        if (no) UI.toast(no, 'bad'); else UI.back({ team, index: i });
      }
      function read(i) {
        teams = TeamStore.list();
        checks = [];
        list.set(teams, i === undefined ? list.at : i);
        UI.title(choosing ? args.title || 'CHOOSE YOUR TEAM' : 'TEAM BUILDER', teams.length ? `${teams.length} of ${MOST} teams` : '');
        nothing.hidden = !!teams.length;
        list.el.hidden = side.hidden = !teams.length;
        showSide();
        hints();
      }
      function hints() {
        UI.hints(moving >= 0 ? [['a', 'Put it here']] : teams.length ? [['a', choosing ? 'Take this team' : 'Open'], ['b', 'Back'], ['x', 'More']] : [['a', 'Choose'], ['b', 'Back']]);
      }
      function showSide() {
        const team = teams[list.at];
        if (!team) return;
        UI.exchange(bodies, ...Array.from({ length: SIZE }, (_, i) => { const m = team.members[i]; return h('div.teamlist-body', m ? [Kit.body(m), h('div', UI.fit(h('b', { text: Kit.memberName(m) })))] : null); }));
        const calm = team.members.length ? 'Ready for battle.' : 'Still empty.', [first] = found(list.at);
        Kit.tell(says, found(list.at), calm);
        /* narrow windows have no room for the plate at the side: there the foot band tells it */
        list.el.dataset.say = side.getClientRects().length ? '' : first ? first.text : calm;
        if (Nav.current === list.el) UI.say(list.el.dataset.say);
      }
      function create() {
        if (teams.length >= MOST) return full();
        UI.go('team', { index: TeamStore.add({ name: TeamStore.freeName('Team ' + (teams.length + 1)), format: args.format || 'singles', members: [] }), fresh: true });
        jumpTo = teams.length;
      }
      let jumpTo = -1;
      async function random() {
        if (teams.length >= MOST) return full();
        const team = await UI.go('randomteam', { format: args.format });
        if (team) read(TeamStore.add(team));
      }
      async function paste() {
        const got = await UI.go('showdown', { read: true });
        if (!got) return;
        let last = 0;
        for (const team of got) { if (TeamStore.list().length >= MOST) { full(); break; } last = TeamStore.add(Object.assign({}, team, { name: TeamStore.freeName(team.name || 'Team ' + (TeamStore.list().length + 1)) })); }
        read(last);
      }
      function drop() { moving = -1; Core.sound('ok'); list.redraw(); hints(); }

      async function more() {
        const i = list.at, team = teams[i];
        if (!team) return;
        const what = await UI.dialog({ title: team.name, items: [...(choosing ? [['open', 'Change it']] : []), ['rename', 'New name'], ['copy', 'Copy it'], ['move', 'Move it'], ['text', 'As text'], ['remove', 'Delete it']] });
        if (what === 'open') UI.go('team', { index: i });
        if (what === 'rename') { const name = await Keyboard.ask({ title: 'NAME OF THE TEAM', value: team.name, max: 16, kind: 'name' }); if (name) { team.name = name; TeamStore.put(i, team); read(i); } }
        if (what === 'copy') { if (teams.length >= MOST) return full(); TeamStore.add(Object.assign({}, team, { name: TeamStore.freeName(team.name) }), i + 1); read(i + 1); }
        if (what === 'move') { moving = i; Nav.focus(list.el, { quiet: true }); list.redraw(); hints(); }
        if (what === 'text') UI.go('showdown', { teams: [team] });
        if (what === 'remove' && await UI.ask(`Delete the team "${team.name}"?`, 'DELETE', 'KEEP IT')) { TeamStore.remove(i); read(Math.max(0, Math.min(i, teams.length - 2))); }
      }

      // while a team is on the move, up and down carry it along
      const walk = list.onNav;
      list.el.onNav = (name, info) => {
        if (moving < 0) return walk(name, info);
        const to = moving + ({ up: -1, down: 1 }[name] || 0);
        if (name === 'a' || name === 'b') { drop(); return true; }
        if (to !== moving && to >= 0 && to < teams.length) { TeamStore.move(moving, to); moving = to; Core.sound('move'); read(to); }
        return true;
      };

      root.append(h('div.teamlist', h('div.teamlist-main', buttons, list.el, nothing), side));
      list.el.dataset.first = '';
      screen.state = { read() { const to = jumpTo; jumpTo = -1; read(to < 0 ? undefined : to); if (to >= 0) Nav.focus(list.el, { quiet: true }); }, create, random, more };
      read(0);
      UI.reveal(root);
    },
    show(root, value) { if (value === undefined || value === true) UI.top.state.read(); },
    key(name) {
      const s = UI.top.state;
      if (name === 'x') { s.more(); return true; }
      if (name === 'y') { s.create(); return true; }
      if (name === 'z') { s.random(); return true; }
      return false;
    },
  });

  // ---- a team's places ----

  function tile(m, found) {
    if (!m) return [h('div.teamtile-empty', UI.icon('plus'), h('span.cap', { text: 'Add' }))];
    const s = Kit.species(m.id), item = m.item && OrreData.item(m.item);
    return [
      h('div.teamtile-head', h('span.teamtile-name', UI.fit(h('b.cap', { text: Kit.memberName(m) }))), found && found.length ? Kit.mark() : null, h('span.teamtile-level', { text: Kit.gender(m.gender) + ' ' + m.level })),
      h('div.teamtile-picture', Kit.body(m)), UI.types(s ? s.types : []),
      h('div.teamtile-item', item ? [UI.item(m.item), h('span', { text: item.name })] : h('span.dim', { text: 'No item' })),
      h('div.teamtile-moves', Array.from({ length: 4 }, (_, i) => { const mv = m.moves[i] && OrreData.move(m.moves[i]); return h('div.teamtile-move', { style: mv ? `--c:var(--t-${mv.type})` : '' }, UI.fit(h('b', { text: mv ? mv.name : '–' }))); })),
    ];
  }

  const typeKey = () => h('div.typetable-key.small', h('span.down', { text: 'weak' }), h('span.up', { text: 'safe' }), h('span', h('i.hit'), 'strong against'));
  function typeTable(team) {
    const members = team.members.filter(m => Kit.species(m.id)), table = OrrePick.defence(members, OrreData), can = OrrePick.offence(members, OrreData);
    return h('div.typetable', table.map((t, i) => h('div.typetable-cell' + (t.weak >= 3 && t.weak > t.safe ? '.weak' : ''), UI.type(t.type),
      h('span.down', { text: t.weak || '·' }), h('span.up', { text: t.safe || '·' }), h('span.hit' + (can[i].can ? '' : '.no')))));
  }

  UI.screen('team', {
    title: 'TEAM', tone: 'blue',
    open(root, args, screen) {
      const team = TeamStore.get(args.index);
      let found = [], held = -1;
      const save = () => { TeamStore.put(args.index, team); paint(); };
      const places = Array.from({ length: SIZE }, (_, i) => h('div.plate.teamtile', { tabindex: 0, onclick: () => press(i) }));
      const name = Kit.line('Name', rename, 'The name in the list of teams.'), level = Kit.line('Level', levelAll, 'One level for the whole team.');
      const format = Kit.line('Style', () => { team.format = team.format === 'doubles' ? 'singles' : 'doubles'; save(); }, 'What the team is made for. It can fight in both.');
      const table = h('div.teampage-table'), says = h('div.kit-says');

      function press(i) {
        if (held >= 0) { swap(i); return; }
        if (i < team.members.length) edit(i); else add();
      }
      const edit = i => UI.go('member', { team, slot: i, changed: save });
      async function add() {
        const id = await UI.go('picker', { kind: 'species' });
        if (!id) return;
        team.members.push(MemberTools.fresh(id, team));
        save();
        Nav.focus(places[team.members.length - 1], { quiet: true });
        edit(team.members.length - 1);
      }
      function swap(i) {
        const from = held, to = Math.min(i, team.members.length - 1);
        held = -1;
        if (from !== to) { const m = team.members[from]; team.members[from] = team.members[to]; team.members[to] = m; }
        save();
        Nav.focus(places[to], { quiet: true });
        hints();
      }
      async function rename() { const text = await Keyboard.ask({ title: 'NAME OF THE TEAM', value: team.name, max: 16, kind: 'name' }); if (text) { team.name = text; save(); } }
      async function levelAll() {
        const v = await UI.dialog({ title: 'LEVEL OF THE TEAM', items: [[50, 'Level 50'], [100, 'Level 100'], [5, 'Level 5'], [0, 'Other …']], first: 50 });
        const n = v === 0 ? +(await Keyboard.ask({ title: 'LEVEL', value: '', max: 3, kind: 'number' })) : v;
        if (!n) return;
        for (const m of team.members) m.level = Math.max(1, Math.min(100, n));
        save();
      }

      async function more() {
        const i = places.indexOf(Nav.current), m = team.members[i];
        const what = await UI.dialog({
          title: m ? Kit.memberName(m) : team.name,
          items: m ? [['swap', 'Move it'], ['twin', 'Copy it'], ['text', 'As text'], ['out', 'Take it out of the team'], ['check', 'Look at the whole team']]
            : [['check', 'Look at the whole team'], ['fill', team.members.length ? 'Fill the empty places' : 'Random team'], ['import', 'From text'], ['all', 'The team as text'], ['delete', 'Delete the team']],
        });
        if (what === 'check') Kit.sheet({ title: 'THE WHOLE TEAM', name: 'kit-sheet-check', hints: [['b', 'Back']], build(body) {
          body.append(h('div.kit-sheet-types', typeKey(), typeTable(team)), h('div', found.length ? Kit.notes(found) : h('p', { text: team.members.length ? 'Ready for battle.' : 'Begin with your favourite.' }),
            h('p.small', { text: 'The numbers: how many of your team are weak to a type, and how many are safe from it. The diamond: you have a move that is strong against it.' })));
        } });
        if (what === 'swap') { held = i; paint(); hints(); }
        if (what === 'twin') { if (team.members.length >= SIZE) UI.toast('The team is full.', 'bad'); else { team.members.splice(i + 1, 0, JSON.parse(JSON.stringify(m))); save(); } }
        if (what === 'text') UI.go('showdown', { teams: [{ name: '', format: team.format, members: [m] }] });
        if (what === 'out' && await UI.ask(`Take ${Kit.memberName(m)} out of the team?`, 'TAKE OUT', 'KEEP IT')) { team.members.splice(i, 1); save(); }
        if (what === 'fill') { fill(); }
        if (what === 'all') UI.go('showdown', { teams: [team] });
        if (what === 'import') { const got = await UI.go('showdown', { read: true }); if (got) { for (const t of got) for (const x of t.members) if (team.members.length < SIZE) team.members.push(x); save(); } }
        if (what === 'delete' && await UI.ask(`Delete the team "${team.name}"?`, 'DELETE', 'KEEP IT')) { TeamStore.remove(args.index); UI.back(true); }
      }
      function fill() {
        const more = OrreRandom.team({ format: team.format, size: SIZE, level: team.members.length ? team.members[0].level : 50, even: true, legends: true, mega: false, zmove: false, dynamax: true, seed: Battles.seed() });
        const have = new Set(team.members.map(m => Kit.species(m.id).num)), items = new Set(team.members.map(m => m.item));
        for (const m of more) if (team.members.length < SIZE && !have.has(Kit.species(m.id).num) && !items.has(m.item)) team.members.push(m);
        save();
      }

      function hints() { UI.hints(held >= 0 ? [['a', 'Put it here'], ['b', 'Stop']] : [['a', 'Open'], ['b', 'Back'], ['x', 'More'], ['y', 'Name']]); }
      function paint() {
        found = notes(team);
        places.forEach((p, i) => {
          const m = team.members[i], notes = found.filter(n => n.slot === i), now = JSON.stringify([m, notes.length]);
          if (p.dataset.shows !== now) UI.exchange(p, ...tile(m, notes));
          p.dataset.shows = now;
          p.classList.toggle('empty', i >= team.members.length);
          p.classList.toggle('held', i === held);
          p.dataset.say = i < team.members.length ? (found.find(n => n.slot === i) || { text: '' }).text : 'Choose a Pokémon for this place.';
        });
        UI.title(team.name, `Team ${args.index + 1}`);
        name.set(team.name);
        format.set(formatName(team.format));
        level.set(levels(team).replace('Level ', '') || '–');
        table.replaceChildren(typeKey(), typeTable(team));
        Kit.tell(says, found, team.members.length ? 'Ready for battle.' : 'Begin with your favourite.');
      }

      root.append(h('div.teampage', h('div.teampage-tiles', { 'data-group': '' }, places), h('div.plate.teampage-side', h('div.teampage-lines', { 'data-group': '' }, name, format, level), table, says)));
      places[0].dataset.first = '';
      screen.state = { more, rename, hints, paint, cancel: () => { if (held < 0) return false; held = -1; paint(); hints(); return true; } };
      paint();
      hints();
      UI.reveal(root);
      if (args.fresh) setTimeout(() => { if (UI.top === screen) add(); }, 0);
    },
    show() { const s = UI.top.state; if (s) { s.paint(); s.hints(); } },
    key(name) {
      const s = UI.top.state;
      if (name === 'x') { s.more(); return true; }
      if (name === 'y') { s.rename(); return true; }
      if (name === 'b') return s.cancel();
      return false;
    },
  });

  // ---- a team by chance ----

  UI.screen('randomteam', {
    title: 'RANDOM TEAM', tone: 'teal',
    open(root, args, screen) {
      const wish = Object.assign({ format: 'singles', level: '50', legends: true, special: 'all', gen: 0 }, Core.get('last', {}).randomTeam, args.format ? { format: args.format } : {});
      let members = [];
      const places = Array.from({ length: SIZE }, () => h('div.plate.teamtile'));
      const again = UI.button({ text: 'Roll again', icon: 'dice', say: 'Another six that fit these wishes.', click: roll }), keep = UI.button({ text: 'Keep this team', kind: 'main', say: 'It goes into your list of teams.', click: () => UI.back({ name: TeamStore.freeName('Random'), format: wish.format, members }) });
      const change = (key, value) => { wish[key] = value; Core.put('last', Object.assign(Core.get('last', {}), { randomTeam: wish })); roll(); };
      function roll() {
        const may = power => wish.special === 'all' || wish.special === power;
        members = OrreRandom.team({ format: wish.format, size: SIZE, level: parseInt(wish.level, 10), even: !wish.level.endsWith('-'), legends: wish.legends, gens: wish.gen ? [wish.gen] : undefined, mega: may('mega'), zmove: may('zmove'), dynamax: may('dynamax'), seed: Battles.seed() });
        places.forEach((p, i) => UI.exchange(p, ...tile(members[i])));
      }
      root.append(h('div.teampage', h('div.teampage-tiles', places), h('div.plate.teampage-side',
        h('div.teampage-wishes', { 'data-group': '' },
          Kit.cycle({ label: 'Style', items: FORMATS.map(f => f.slice(0, 2)), value: wish.format, change: v => change('format', v), say: 'What the team is made for.' }),
          Kit.cycle({ label: 'Level', items: [['50', '50', 'All six at level 50.'], ['100', '100', 'All six at level 100.'], ['50-', 'Up to 50', 'The stronger a Pokémon, the lower its level.'], ['100-', 'Up to 100', 'The stronger a Pokémon, the lower its level.']], value: wish.level, change: v => change('level', v) }),
          Kit.cycle({ label: 'From', items: [[0, 'Everywhere', 'Pokémon of all nine generations.'], ...REGIONS.map((name, i) => [i + 1, name, `Only Pokémon of generation ${i + 1}.`])], value: wish.gen, change: v => change('gen', v) }),
          Kit.cycle({ label: 'Special', items: [['all', 'Everything', 'With a Mega Stone, a Z-Crystal or somebody who may Gigantamax.'], ['mega', 'Mega', 'One of them may hold its Mega Stone.'], ['zmove', 'Z-Moves', 'One of them may hold a Z-Crystal.'], ['dynamax', 'Dynamax', 'Made for battles with Dynamax.'], ['none', 'None', 'No Mega Stone and no Z-Crystal.']], value: wish.special, change: v => change('special', v) }),
          Kit.cycle({ label: 'Legends', items: [[true, 'Allowed'], [false, 'No legends']], value: wish.legends, change: v => change('legends', v), say: 'Legendary and Mythical Pokémon.' })),
        h('div.teampage-buttons', { 'data-group': '' }, again, keep))));
      keep.dataset.first = '';
      screen.state = { roll };
      UI.hints([['a', 'Choose'], ['b', 'Back'], ['y', 'Roll again']]);
      roll();
      UI.reveal(root);
    },
    /* Left and right change a wish, so up and down lead through all of them, one column after the other. */
    key(name, info = {}) {
      if (name === 'y') { Core.sound('ok'); UI.top.state.roll(); return true; }
      if (name !== 'up' && name !== 'down') return false;
      const all = [...UI.top.root.querySelectorAll('.teampage-side .mf, .teampage-side .btn')].filter(el => el.getClientRects().length).map(el => ({ el, box: el.getBoundingClientRect() }));
      all.sort((a, b) => a.box.right <= b.box.left ? -1 : b.box.right <= a.box.left ? 1 : a.box.top - b.box.top);
      const at = all.findIndex(one => one.el === Nav.current), to = all[name === 'down' ? at + 1 : at - 1] || (!info.repeat && all[name === 'down' ? 0 : all.length - 1]);
      if (to) Nav.focus(to.el, { quick: info.repeat });
      return true;
    },
  });
})();
