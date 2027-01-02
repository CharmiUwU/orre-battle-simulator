/* Stages, trainers and songs: our own lists (own/venues.json, own/cast.json), as far as the running game has them. */
(function () {
  'use strict';
  const file = async name => { const answer = await fetch('../own/' + name); if (!answer.ok) throw new Error(name + ' is missing'); return answer.json(); };
  const byId = list => new Map(list.map(one => [one.id, one]));
  let stages = new Map(), trainers = new Map(), songs = new Map();

  /* A battle has room for ten letters. People the games know only by their trade get a name of their own here, always
   * the same one, and the trade as title. */
  const NAMES = {
    m: 'ALDO BRAM CORIN DAX EMIL FINN GARO HUGO IVAN JORN KANE LUKA MILO NOEL OTIS PIKE QUINN RENO SILAS TOBIN VITO WADE YORK ZANE'.split(' '),
    f: 'ANYA BREE CLEO DORA ELSA FAYE GINA HOLLY IRIS JADE KIRA LENA MIRA NOVA OLGA PIA RHEA SELMA TARA UMA VERA WILLA YVIE ZOE'.split(' '),
  };
  function short(name) {
    const text = name.normalize('NFD').replace(/[^A-Za-z0-9 .'-]/g, '').toUpperCase().trim(), words = text.split(' ');
    return (text.length > 10 && words.length > 1 ? words[0][0] + '. ' + words[words.length - 1] : text).slice(0, 10).trim();
  }
  function called(one, at) {
    const own = NAMES[one.sex];
    return Object.assign({}, one, one.class || !own ? { call: short(one.name), title: one.class || '' } : { call: own[at % own.length], title: one.name });
  }

  const World = {
    stages: [], groups: [], kinds: new Map(), times: new Map(), music: [], trainers: [], cast: [],
    stage: id => stages.get(+id),
    trainer: id => trainers.get(id),
    /* Who is seen on a side. Somebody who is not here (the other player of a room may have a pack that is not) is Michael or Wes, as in the battle. */
    stands: (id, side) => (!id || trainers.has(id) ? id : side ? 'hero:wes' : 'hero:michael'),
    song: id => songs.get(+id),
    short,

    async load(hello) {
      const [venues, cast] = await Promise.all([file('venues.json'), file('cast.json')]);
      World.stages = known(venues.stages, hello.arenas, arena => ({ group: 'more', kind: '', time: '', text: '', name: arena.name, place: arena.place, id: arena.id }));
      World.trainers = known(cast.trainers, hello.trainers, one => ({ class: '', group: one.group || 'more', name: one.name, id: one.id })).map(called);
      World.groups = venues.groups.concat({ id: 'more', name: 'More', text: '' }).filter(group => World.stages.some(stage => stage.group === group.id));
      World.cast = cast.groups.concat({ id: 'more', name: 'More', text: '' }).filter(group => World.trainers.some(one => one.group === group.id));
      World.kinds = byId(venues.kinds);
      World.times = byId(venues.times);
      World.music = venues.music;
      stages = byId(World.stages); trainers = byId(World.trainers); songs = byId(World.music);
    },
  };

  /* Our list without what the game does not have; what only the game knows comes last. */
  function known(ours, theirs, make) {
    if (!theirs || !theirs.length) return ours;
    const has = new Set(theirs.map(one => String(one.id))), listed = new Set(ours.map(one => String(one.id)));
    return ours.filter(one => has.has(String(one.id))).concat(theirs.filter(one => !listed.has(String(one.id))).map(make));
  }

  window.World = World;
})();
