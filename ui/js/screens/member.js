/* One Pokémon of a team: who it is, what it brings, how strong it is.
 *
 *   UI.go('member', { team, slot, changed })     changes team.members[slot] in place and calls changed() after every step
 *   MemberTools.fresh(id, team)                  a new member of this species with a set that makes sense
 *
 * Numbers are taken hold of with A: then left and right turn them, L and R go to the ends, up and down take the next one, A or B let go. So the
 * four directions otherwise always move between the fields. */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);
  const MOST_ONE = 252, MOST_ALL = 510, NAME = 10;
  const sum = list => list.reduce((a, b) => a + b, 0);
  const SPREADS = [
    { name: 'Fast and strong', evs: (a) => a ? [0, 252, 0, 0, 4, 252] : [0, 0, 4, 252, 0, 252] },
    { name: 'Strong and sturdy', evs: (a) => a ? [252, 252, 0, 0, 4, 0] : [252, 0, 4, 252, 0, 0] },
    { name: 'Wall against physical', evs: () => [252, 0, 252, 0, 4, 0] },
    { name: 'Wall against special', evs: () => [252, 0, 4, 0, 252, 0] },
    { name: 'Fast and sturdy', evs: () => [252, 0, 4, 0, 0, 252] },
    { name: 'Nothing', evs: () => [0, 0, 0, 0, 0, 0] },
  ];

  const MemberTools = {
    fresh(id, team) {
      const level = team.members.length ? team.members[team.members.length - 1].level : 50, taken = team.members.map(m => m.item);
      return OrreTeams.fix(OrreRandom.member(id, { format: team.format, level, items: taken, seed: Battles.seed() }));
    },
  };
  globalThis.MemberTools = MemberTools;

  // ---- a number that is taken hold of ----

  let holding = null;
  const release = () => { if (holding) holding.letGo(); };
  addEventListener('chosen', e => { if (holding && e.target !== holding) release(); }, true);
  /* o: { turn(way, fast), end(way), type(number) } */
  function turner(el, o) {
    let typed = '';
    el.takeHold = () => { release(); holding = el; typed = ''; el.classList.add('held'); UI.top.state.hints(true); };
    el.letGo = () => { holding = null; el.classList.remove('held'); UI.top.state.hints(false); };
    el.onNav = (name, info) => {
      if (name === 'text' && /\d/.test(info.text)) { typed = (typed + info.text).slice(-3); o.type(+typed, () => { typed = info.text; return +typed; }); return true; }
      if (holding !== el) { if (name !== 'a' || info.repeat) return false; Core.sound('ok'); el.takeHold(); return true; }
      typed = '';
      if (name === 'left' || name === 'right') { o.turn(name === 'left' ? -1 : 1, info.repeat); Core.sound('move'); }
      else if (name === 'l' || name === 'r') { o.end(name === 'l' ? -1 : 1); Core.sound('move'); }
      else if (name === 'up' || name === 'down') { const kind = el.dataset.turner; Nav.move(name, info.repeat); const to = Nav.current; if (to !== el) { if (to.takeHold && to.dataset.turner === kind) to.takeHold(); } }
      else if (name === 'a' || name === 'b' || name === 'erase') { Core.sound(name === 'a' ? 'ok' : 'back'); el.letGo(); }
      return true;
    };
    el.addEventListener('click', e => {
      const arrow = e.target.closest('.arrow');
      if (arrow) o.turn(arrow.dataset.side === 'left' ? -1 : 1);
      else if (holding !== el) el.takeHold();
    });
  }
  const arrow = side => h('i.arrow.' + side, { data: { side } });

  UI.screen('member', {
    title: ' ', tone: 'blue',
    open(root, args, screen) {
      const { team } = args;
      let slot = args.slot, m, s, found = [];
      const state = screen.state = {};
      const line = (label, name, click) => Kit.line(label, click, '', name);

      // ---- who it is ----
      const picture = h('div.memberpage-picture'), badges = h('div.memberpage-types');
      const who = line('Pokémon', '', async () => {
        const id = await UI.go('picker', { kind: 'species', value: m.id });
        if (!id || id === m.id) return;
        const next = MemberTools.fresh(id, { format: team.format, members: team.members.filter(x => x !== m) });
        next.level = m.level;
        team.members[slot] = next;
        changed();
      });
      const nick = line('Name', '', async () => { const text = await Keyboard.ask({ title: 'NAME', value: m.name || '', max: NAME, kind: 'name' }); if (text !== null) { m.name = text; changed(); } });
      const form = line('Form', '', async () => { const id = await Picker.form(m); if (id && id !== m.id) { takeForm(id); changed(); } });
      const level = line('Level', 'mf-turns'), sex = line('Gender', '', () => { const all = Kit.genders(s); m.gender = all[(all.indexOf(m.gender) + 1) % all.length]; changed(); });
      const shine = line('Shiny', '', () => { m.shiny = !m.shiny; changed(); });
      level.dataset.turner = 'level';
      turner(level, {
        turn: (way, fast) => setLevel(fast ? Math.floor(m.level / 5) * 5 + way * 5 : m.level + way),
        end: way => setLevel(way < 0 ? 1 : 100),
        type: (n, again) => setLevel(n > 100 ? again() : n),
      });
      function setLevel(n) { m.level = Math.max(1, Math.min(100, n)); changed(); }
      function takeForm(id) {                        // another form of the same species keeps what still fits
        const next = Kit.species(id), at = s.abilities.indexOf(m.ability), can = new Set(OrreData.learnset(id));
        m.id = id;
        if (!next.abilities.includes(m.ability)) m.ability = next.abilities[at] || next.abilities[0];
        m.moves = m.moves.map(x => (x && can.has(x) ? x : null));
      }

      // ---- what it brings ----
      const ability = line('Ability', '', async () => { const id = await Picker.ability(m); if (id) { m.ability = id; changed(); } });
      const item = line('Item', '', async () => { const id = await UI.go('picker', { kind: 'items', species: m.id, value: m.item || null }); if (id !== undefined) { m.item = id; changed(); } });
      const nature = line('Nature', '', async () => { const id = await Picker.nature(m); if (id) { m.nature = id; changed(); } });
      const moves = [0, 1, 2, 3].map(i => h('div.mf.mf-move', { tabindex: 0, onclick: async () => {
        const id = await UI.go('picker', { kind: 'moves', species: m.id, value: m.moves[i] || null, moves: [0, 1, 2, 3].map(k => m.moves[k] || null), slot: i });
        if (id === undefined) return;
        const other = m.moves.indexOf(id);
        while (m.moves.length < 4) m.moves.push(null);
        if (id && other >= 0 && other !== i) m.moves[other] = m.moves[i];      // it knows it already: the two change places
        m.moves[i] = id;
        changed();
      } }));
      const strip = h('div.memberpage-strip');       // what the chosen entry does; else warnings and what this one can become in battle

      // ---- how strong it is ----
      const left = h('span.num'), spread = h('button.kit-opt', { text: 'Spread …', onclick: spreads, 'data-say': 'Spreads all effort values in one step.' });
      const stats = Kit.STATS.map((name, i) => {
        const label = h('span.cap.mstat-name'), bar = h('span.mstat-bar', h('i.mstat-fill'), h('i.mstat-mark')), value = h('span.num.mstat-value');
        const ev = h('div.mstat-ev', { tabindex: 0, 'data-turner': 'ev', 'data-say': 'Effort values: up to 252 for one, 510 for all.' }, h('span.small', { text: 'EV' }), h('span.mstat-bars', h('i')), h('span.num')),
          iv = h('div.mstat-iv', { tabindex: 0, 'data-turner': 'iv', 'data-say': 'Individual values: 0 to 31.' }, h('span.small', { text: 'IV' }), arrow('left'), h('span.num'), arrow('right'));
        const setEv = n => { const room = MOST_ALL - sum(m.evs) + m.evs[i]; m.evs[i] = Math.max(0, Math.min(MOST_ONE, room, Math.round(n / 4) * 4)); changed(); };
        const setIv = n => { m.ivs[i] = Math.max(0, Math.min(31, n)); changed(); };
        turner(ev, { turn: (way, fast) => setEv(m.evs[i] + way * (fast ? 12 : 4)), end: way => setEv(way < 0 ? 0 : MOST_ONE), type: (n, again) => setEv(n > MOST_ONE ? again() : n) });
        turner(iv, { turn: way => setIv(m.ivs[i] + way), end: way => setIv(way < 0 ? 0 : 31), type: (n, again) => setIv(n > 31 ? again() : n) });
        const bars = ev.children[1], drag = e => { const r = bars.getBoundingClientRect(); setEv((e.clientX - r.left) / r.width * MOST_ONE); };
        bars.addEventListener('pointerdown', e => { bars.setPointerCapture(e.pointerId); drag(e); });
        bars.addEventListener('pointermove', e => { if (e.buttons & 1) drag(e); });
        return { row: h('div.mstat', h('div.mstat-top', label, bar, value), h('div.mstat-low', ev, iv)), label, bar, value, ev, iv };
      });
      async function spreads() {
        const all = SPREADS.map(x => [x.evs(s.stats[1] >= s.stats[3]), x.name]);
        const got = await UI.dialog({ title: 'SPREAD', items: all, says: all.map(([evs]) => evs.map((v, i) => (v ? v + ' ' + Kit.STATS[i] : '')).filter(Boolean).join(', ') || 'Begin again.') });
        if (got) { m.evs = got; changed(); }
      }

      // ---- drawing ----
      const put = (el, ...content) => el.set(...content);
      const squeezed = text => h('span.mf-line', UI.fit(h('b', { text })));
      function paint() {
        m = team.members[slot];
        s = Kit.species(m.id);
        found = OrreTeams.check(team, { format: team.format }).filter(n => n.slot === slot);
        const natureOf = OrreData.natures[m.nature] || {}, a = OrreData.ability(m.ability), it = m.item && OrreData.item(m.item);
        UI.title(Kit.memberName(m) || ' ', `${team.name} · ${slot + 1} of ${team.members.length}`);
        if (picture.dataset.shows !== OrreData.look(m)) UI.exchange(picture, h('span.small', { text: Kit.number(s) }), ...(m.shiny ? [UI.icon('star')] : []), Kit.body(m));
        picture.dataset.shows = OrreData.look(m);
        badges.replaceChildren(UI.types(s.types));
        put(who, squeezed(Kit.name(m.id)));
        put(nick, m.name ? squeezed(m.name) : h('span.dim', { text: 'none' }));
        const forms = Kit.forms(m.id);
        form.hidden = forms.length < 2;
        if (forms.length > 1) put(form, squeezed(Kit.form(m.id) || 'Normal'));
        put(level, arrow('left'), h('b.num', { text: m.level }), arrow('right'));
        put(sex, m.gender === 'N' ? h('span.dim', { text: 'none' }) : h('b', { text: m.gender === 'F' ? '\u2640 Female' : '\u2642 Male' }));
        put(shine, m.shiny ? h('b', { text: 'Yes' }) : h('span.dim', { text: 'no' }));
        put(ability, a ? squeezed(a.name) : h('span.dim', { text: 'none' }));
        put(item, ...(it ? [UI.item(m.item), squeezed(it.name)] : [h('span.dim', { text: 'none' })]));
        put(nature, h('b', { text: natureOf.name || m.nature }), natureOf.up ? h('span.mf-text', h('span.mstat-raised', { text: Kit.STATS[natureOf.up] + ' up' }), h('span.mstat-lowered', { text: Kit.STATS[natureOf.down] + ' down' })) : h('span.mf-text', { text: 'changes nothing' }));
        moves.forEach((el, i) => {
          const mv = m.moves[i] && OrreData.move(m.moves[i]);
          el.replaceChildren(...(mv ? [UI.type(mv.type), h('span.mf-value', h('b', { text: mv.name })), Kit.kind(mv.kind), h('span.num', { text: mv.power > 1 ? mv.power : '–' }), h('span.num.dim', { text: mv.accuracy || '–' })]
            : [h('span.mf-none'), h('span.mf-value', h('span.dim', { text: 'Choose a move' }))]));
          el.dataset.say = '';
          el.tells = mv && mv.text;
        });
        ability.dataset.say = item.dataset.say = '';
        ability.tells = a && a.text;
        item.gives = !!(Kit.battleForm(Object.assign({}, m, { moves: [] })) || Kit.zMove(m));
        item.tells = it && !item.gives && Kit.itemText(it);

        const numbers = OrreData.stats(m), bigger = Kit.battleForm(m), then = bigger ? OrreData.stats(Object.assign({}, m, { id: bigger })) : null;
        const most = 2.55 * m.level + 60;
        stats.forEach((q, i) => {
          q.label.textContent = Kit.STATS[i];
          q.label.className = 'cap mstat-name' + (natureOf.up === i ? ' mstat-raised' : natureOf.down === i ? ' mstat-lowered' : '');
          const part = Math.min(1, numbers[i] / (i ? most : most * 1.35));
          q.bar.firstChild.style.width = part * 100 + '%';
          q.bar.firstChild.style.background = Kit.tone(part);
          q.bar.lastChild.hidden = !then || then[i] === numbers[i];
          if (then) q.bar.lastChild.style.left = Math.min(1, then[i] / (i ? most : most * 1.35)) * 100 + '%';
          q.value.textContent = numbers[i];
          q.ev.children[1].firstChild.style.width = m.evs[i] / MOST_ONE * 100 + '%';
          q.ev.children[2].textContent = m.evs[i];
          q.iv.children[2].textContent = m.ivs[i];
        });
        const rest = MOST_ALL - sum(m.evs);
        left.textContent = rest > 3 ? rest + ' left' : rest < 0 ? -rest + ' too many' : 'All used';
        left.classList.toggle('over', rest < 0);

        for (const [field, el] of [['species', who], ['name', nick], ['form', form], ['level', level], ['gender', sex], ['ability', ability], ['nature', nature], ['item', item]]) mark(el, found.find(n => n.field === field));
        moves.forEach((el, i) => mark(el, found.find(n => n.field === 'moves' && (n.index === i || (n.index === null && !i)))));
        stats.forEach((q, i) => { for (const [field, el] of [['evs', q.ev], ['ivs', q.iv]]) mark(el, found.find(n => n.field === field && n.index === i)); });
        if (Nav.current && Nav.current.dataset.say !== undefined && root.contains(Nav.current)) UI.say(Nav.current.dataset.say);
        tell();
      }
      function tell() {
        const on = Nav.current || {}, notes = on.gives ? [] : found;
        UI.exchange(strip, ...(on.tells ? [h('p.memberpage-tell', { text: on.tells })] : [notes.length ? Kit.notes(notes.slice(0, 3)) : null, ...(notes.length < 2 ? hopes(Kit.battleForm(m)) : [])].filter(Boolean)));
      }
      root.addEventListener('chosen', tell);
      function mark(el, note) {
        const old = el.querySelector('.kit-mark');
        if (old) old.remove();
        if (note) { (el.querySelector('.mf-value') || el).append(Kit.mark()); el.dataset.say = note.text; }
      }
      /* what this one can become in battle */
      function hopes(bigger) {
        const lines = [];
        if (bigger) {
          const to = Kit.species(bigger);
          lines.push(h('div.hope', Kit.face({ id: bigger, shiny: m.shiny }), h('div', h('b', { text: 'Becomes ' + Kit.title(bigger) }), h('div.hope-more', UI.types(to.types), h('span', { text: (OrreData.ability(to.abilities[0]) || { name: '' }).name })))));
        }
        else {
          const z = Kit.zMove(m);
          if (z) lines.push(h('div.hope', UI.item(m.item), h('div', h('b.cap', { text: OrreData.item(m.item).zmove }), h('div.hope-more', h('span', { text: 'Z-Move, once a battle, with ' + z })))));
          else if (s.gmax) lines.push(h('div.hope', h('span.kit-tag.kit-tag-gmax', { text: 'G-Max' }), h('span', { text: 'Has a Gigantamax form.' })));
          else if (s.mega.length) lines.push(h('div.hope', h('span.kit-tag.kit-tag-mega', { text: Kit.species(s.mega[0].id).kind === 'primal' ? 'Primal' : 'Mega' }), h('span', { text: 'With ' + s.mega.map(x => (x.stone ? OrreData.item(x.stone).name : 'the move Dragon Ascent')).join(' or ') + '.' })));
        }
        return lines;
      }

      function changed() { paint(); args.changed(); }
      function hints(held) { UI.hints(held ? [['l', ''], ['r', 'Least, most'], ['a', 'Done']] : [['a', 'Change'], ['b', 'Back'], ['x', 'More'], ['y', 'Suggest'], ...(team.members.length > 1 ? [['l', ''], ['r', 'Next']] : [])]); }
      function suggest() {
        const next = MemberTools.fresh(m.id, { format: team.format, members: team.members.filter(x => x !== m) });
        team.members[slot] = Object.assign(next, { name: m.name, level: m.level, gender: m.gender || next.gender, shiny: m.shiny });
        changed();
        UI.toast('A new set for ' + Kit.name(m.id) + '.');
      }
      async function more() {
        const what = await UI.dialog({ title: Kit.memberName(m), items: [['suggest', 'Suggest a set'], ['text', 'As text'], ['import', 'From text'], ['evs', 'Spread the effort values'], ['ivs', 'All individual values 31'], ['out', 'Take it out of the team']] });
        if (what === 'suggest') suggest();
        if (what === 'text') UI.go('showdown', { teams: [{ name: '', format: team.format, members: [m] }] });
        if (what === 'import') { const got = await UI.go('showdown', { read: true, one: true }); if (got) { team.members[slot] = got[0].members[0]; changed(); } }
        if (what === 'evs') spreads();
        if (what === 'ivs') { m.ivs = [31, 31, 31, 31, 31, 31]; changed(); }
        if (what === 'out' && await UI.ask(`Take ${Kit.memberName(m)} out of the team?`, 'TAKE OUT', 'KEEP IT')) { team.members.splice(slot, 1); args.changed(); UI.back(); }
      }
      function next(way) { if (team.members.length < 2) return; slot = (slot + way + team.members.length) % team.members.length; Core.sound('move'); paint(); }

      root.append(h('div.memberpage',
        h('div.plate.memberpage-self', { 'data-group': '' }, picture, badges, h('div.memberpage-lines', who, nick, form, level, sex, shine)),
        h('div.plate.memberpage-set', { 'data-group': '' }, ability, item, nature, h('div.memberpage-moves', moves), strip),
        h('div.plate.memberpage-stats', { 'data-group': '' }, h('div.mstat-head', h('span.cap', { text: 'Effort' }), left, spread), stats.map(q => q.row))));
      moves[0].dataset.first = '';
      Object.assign(state, { hints, suggest, more, next, paint });
      paint();
      hints(false);
      UI.reveal(root);
    },
    show() { UI.top.state.paint(); },
    close() { holding = null; },
    key(name) {
      const x = UI.top.state;
      if (name === 'l' || name === 'r') { x.next(name === 'l' ? -1 : 1); return true; }
      if (name === 'x') { Core.sound('ok'); x.more(); return true; }
      if (name === 'y') { x.suggest(); return true; }
      return false;
    },
  });
})();
