/* Teams as text, in the format of Pokémon Showdown: out to the clipboard, and in from it.
 *
 *   UI.go('showdown', { teams: [team, …] })          shows and copies the text
 *   UI.go('showdown', { read: true, one: false })    reads text → [team, …], or nothing when it was left; one: the first Pokémon is enough
 *
 * A pad button gives a page no right to the clipboard, so the game does it: the commands `copy` and `paste`, the event `paste`. */
(function () {
  'use strict';
  const h = (...a) => UI.h(...a);

  /* one text may hold several teams, each below a line "=== [format] Name ===" */
  function read(text) {
    const parts = text.split(/^(?====.*===\s*$)/m).filter(p => p.trim());
    return parts.map(part => OrreTeams.read(part)).filter(team => team && team.members && team.members.length);
  }

  const EXAMPLE = ['Paste the text of one or more teams here. It looks like this:', '', 'Garchomp @ Yache Berry', 'Ability: Rough Skin', 'Level: 50', 'Jolly Nature', '- Dragon Claw', '- Earthquake', '- Rock Slide', '- Swords Dance'].join('\n');

  let deaf = null;                      // ends listening for what the game reads from the clipboard

  UI.screen('showdown', {
    title: 'TEAM AS TEXT', tone: 'blue',
    open(root, args, screen) {
      const side = h('div.plate.teamtext-side', { 'data-group': '' }), state = screen.state = {};
      if (args.teams) out(); else into();
      UI.reveal(root);

      function out() {
        const text = args.teams.map(team => OrreTeams.write(team)).join('\n\n');
        const copy = () => { Core.send({ cmd: 'copy', text }); UI.toast('Copied.'); };
        const button = UI.button({ text: 'Copy', pad: 'y', kind: 'main', click: copy });
        root.append(h('div.teamtext', h('div.plate.teamtext-well', h('pre.scroll.teamtext-lines', { text, tabindex: 0, onNav: scroller })), side));
        side.append(h('p', { text: 'Paste it into Pokémon Showdown, a message or a note. The Team Builder reads it back.' }), h('div.teamtext-teams', args.teams.map(sample)), h('div.teamtext-buttons', button));
        button.dataset.first = '';
        state.y = copy;
      }

      function into() {
        const field = h('textarea.scroll.teamtext-lines', { tabindex: 0, spellcheck: 'false', placeholder: EXAMPLE, oninput: look, onNav: scroller });
        const found = h('div.teamtext-teams'), take = UI.button({ text: args.one ? 'Take it' : 'Take them', kind: 'main', click: done });
        const paste = () => Core.send({ cmd: 'paste' });
        const button = UI.button({ text: 'Paste', pad: 'y', click: paste });
        let teams = [];
        function put(text) { if (!text) { UI.toast('The clipboard holds no text.', 'bad'); return; } field.value = text; look(); }
        function look() {
          const text = field.value;
          teams = text.trim() ? read(text) : [];
          take.disabled = !teams.length;
          UI.exchange(found, ...(teams.length ? teams.map(sample) : [h('p.dim', { text: text.trim() ? 'No Pokémon found in this text.' : 'Copy a team in Pokémon Showdown (Import/Export), then choose Paste.' })]));
        }
        function done() { if (teams.length) UI.back(teams.map(({ name, format, members }) => ({ name, format, members }))); }
        root.append(h('div.teamtext', h('div.plate.teamtext-well', field), side));
        side.append(found, h('div.teamtext-buttons', button, take));
        button.dataset.first = '';
        deaf = Core.on('paste', e => { put(e.text); if (teams.length) Nav.focus(take, { quiet: true }); });
        state.y = paste;
        UI.title('TEAM FROM TEXT');
        look();
      }
    },
    close() { if (deaf) deaf(); deaf = null; },
    key(name) { if (name !== 'y') return false; Core.sound('ok'); UI.top.state.y(); return true; },
  });

  /* what a text holds: the six, and what could not be taken over */
  const sample = team => h('div.teamtext-team', team.name ? h('div.cap', { text: team.name }) : null, h('div.teamtext-faces', team.members.map(m => Kit.face(m, { name: Kit.memberName(m) }))),
    team.notes && team.notes.length ? Kit.notes(team.notes.slice(0, 4).map(text => ({ text }))) : null);

  /* up and down move a long text until its end, then on to the next place */
  function scroller(name) {
    const way = { up: -1, down: 1 }[name];
    if (!way) return false;
    const before = this.scrollTop;
    this.scrollTop += way * this.clientHeight * 0.4;
    return this.scrollTop !== before;
  }
})();
