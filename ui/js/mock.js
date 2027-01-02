/* Plays the game's part in a plain browser and in pictures of the page (?mock in the address): says hello with all
 * stages and trainers, keeps saves in memory, pretends battles that end after two seconds and a second player for the
 * lobby. The game never loads this file. */
(function () {
  'use strict';
  const wait = (ms, fn) => setTimeout(fn, ms);
  const tell = (ev, fields) => Core.receive(Object.assign({ ev }, fields));
  const file = async path => { try { const answer = await fetch(path); return answer.ok ? await answer.json() : null; } catch (error) { return null; } };
  const asked = new URLSearchParams(location.search);
  const saves = {};
  let fight = 0, demo = 0;

  async function hello() {
    const venues = await file('../own/venues.json'), cast = await file('../own/cast.json');
    tell('hello', {
      version: '1.0.1', online: asked.get('mock') === 'online', pads: 1, save: saves,
      settings: { musicVolume: 80, soundVolume: 90, battleSpeed: 1, fullscreen: false },
      arenas: (venues ? venues.stages : []).map(s => ({ id: s.id, name: s.name, place: s.place, added: s.id > 63 })),
      trainers: (cast ? cast.trainers : []).map(t => ({ id: t.id, name: t.name, group: t.group })),
    });
    tell('idle');
    if (asked.get('mock') === 'online') wait(300, lobby);
  }

  function battle(message) {
    clearTimeout(fight);
    const { battle } = message, sizes = (battle.teams || [[], []]).map(team => team.length);
    if (sizes.some(size => !size)) return tell('error', { cmd: message.cmd, text: 'A team is empty.' });
    tell('battle_loading', { tag: battle.tag });
    fight = wait(1800, () => {
      tell('battle_start', { tag: battle.tag });
      fight = wait(2000, () => {
        const winner = battle.seed % 3 ? 0 : 1, left = [0, 0];
        left[winner] = Math.max(1, sizes[winner] - 1);
        const party = battle.teams.map((team, side) => team.map((one, i) => ({ species: one.species, form: one.form, hp: i < left[side] ? 60 + i * 20 : 0, max: 140 })));
        tell('battle_over', { tag: battle.tag, winner, reason: 'won', turns: 17, left, party });
      });
    });
  }

  function lobby() {
    const names = ['ASH', 'MISTY'], rules = { format: 'singles', level: 50 };
    tell('net_state', { state: 'waiting', side: 0, code: 'K7QF2', names: ['ASH', ''], rules, members: [[], []], seed: 4711 });
    wait(1200, () => tell('net_state', { state: 'lobby', side: 0, code: 'K7QF2', names, rules, members: [[], []], seed: 4711 }));
  }

  const answers = {
    ready: hello,
    save: ({ key, value }) => { saves[key] = value; },
    start: battle,
    go: battle,
    demo: ({ battle }) => {
      clearTimeout(demo);
      if (battle) demo = wait(700, () => tell('battle_start', { tag: 'demo' }));
      else tell('battle_over', { tag: 'demo', winner: null, reason: 'left' });
    },
    forfeit: () => { clearTimeout(fight); wait(300, () => tell('battle_over', { tag: 'free', winner: 1, reason: 'forfeit', turns: 4, left: [2, 3], party: [[], []] })); },
    net: ({ data }) => { if (Core.game.peer) Core.game.peer(data, answer => tell('net', { from: 1, data: answer })); },
    copy: ({ text }) => { saves.clipboard = text; },
    paste: () => tell('paste', { text: saves.clipboard || '' }),
    quit: () => document.body.replaceChildren(),
  };
  /* Teams for a page without the data files. */
  if (!window.OrreRandom) {
    const names = 'charizard blastoise venusaur pikachu gengar dragonite tyranitar umbreon espeon metagross salamence lucario garchomp rotomwash greninja sylveon mimikyu dragapult corviknight kingambit'.split(' ');
    window.OrreRandom = { team: o => names.slice().sort(() => Math.random() - 0.5).slice(0, o.size).map(id => ({ id, level: o.level || 50, moves: [] })) };
  }
  if (!window.OrreTeams) window.OrreTeams = { toBattle: one => ({ species: one.id, level: one.level }), check: () => [] };

  Core.game = message => { if (answers[message.cmd]) answers[message.cmd](message); };
  if (!window.webkit || !window.webkit.messageHandlers) document.documentElement.style.background = '#26304f';
})();
