/* The two sides before a battle, over the picture of its stage; stands until the game has loaded. */
(function () {
  'use strict';
  const h = UI.h;
  const PILL = [{ human: 'P1', cpu: 'COM', remote: 'P1' }, { human: 'P2', cpu: 'COM', remote: 'P2' }];

  /* One side: a slanted band with the trainer, cut off at its lower edge, the name in front of him and the team beside him. results.js uses it too.
   * o: { name, title, who, trainer, team, hidden, party, out }; party: the state of the team, out: nobody is left. */
  UI.band = function (n, o, ...extra) {
    const team = (o.team || []).map((one, i) => {
      const state = o.party && o.party[i];
      return o.hidden && !state ? { unknown: true } : Object.assign({}, one, { hp: state ? state.hp / (state.max || 1) : o.out ? 0 : undefined });
    });
    return h('div.band.band-' + (n ? 'two' : 'one'), h('i.band-stripes'), h('i.band-face'), o.trainer && UI.trainer(World.stands(o.trainer, n), { flip: !!n }), UI.troop(team, { flip: !n }),
      h('div.band-words', h('span.pill.' + (o.who || 'human'), { text: PILL[n][o.who] || PILL[n].human }), h('span.band-name', UI.fit(h('b', { text: o.name }))), h('span.band-title', { text: o.title || '' }), extra));
  };

  UI.screen('versus', {
    tone: 'teal', bare: true, hints: [],
    open(root, { battle, how }) {
      const stage = World.stage(battle.arena) || { name: '', place: '' };
      const sides = (how && how.sides) || battle.names.map((name, n) => ({ name, who: battle.sides[n], trainer: battle.trainers[n], team: [] }));
      root.classList.add('versus');
      root.append(UI.stage(battle.arena),
        h('div.versus-top', h('b.cap', { text: (how && how.title) || stage.name }), how && how.note ? h('span', { text: how.note }) : stage.id !== undefined && UI.marks(stage)),
        UI.band(0, sides[0]), UI.band(1, sides[1]), h('span.versus-sign', { text: 'VS' }),
        h('div.versus-foot', UI.loading(), h('b.cap', { text: battle.format === 'doubles' ? 'Double Battle' : 'Single Battle' }), Controls.line(battle)));
      UI.reveal(root, 1500);
    },
    key: () => true,
  });
})();
