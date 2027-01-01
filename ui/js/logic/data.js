/* The simulator's facts about Pokémon, moves, items and abilities, as the builder wrote them into data/*.json.
 *
 *   await OrreData.load('../data/')          in the page
 *   OrreData.use({ species, moves, … })      anywhere else, with the files' contents
 *
 * An entry is what the file says, and its id. Ids are names in lower case without spaces and signs: rotomwash, voltswitch, choicescarf. */
(function (root) {
  'use strict';

  // the files, and where they are as seen from the folder of the data
  const FILES = {
    species: 'species.json', moves: 'moves.json', items: 'items.json', abilities: 'abilities.json', learnsets: 'learnsets.json', sets: '../own/sets.json',
  };
  const TYPES = 'normal fire water electric grass ice fighting poison ground flying psychic bug rock ghost dragon dark steel fairy'.split(' ');

  // what an attack of a type does: twice to these, half to these, nothing to these
  const CHART = {
    normal: ['', 'rock steel', 'ghost'],
    fire: ['grass ice bug steel', 'fire water rock dragon', ''],
    water: ['fire ground rock', 'water grass dragon', ''],
    electric: ['water flying', 'electric grass dragon', 'ground'],
    grass: ['water ground rock', 'fire grass poison flying bug dragon steel', ''],
    ice: ['grass ground flying dragon', 'fire water ice steel', ''],
    fighting: ['normal ice rock dark steel', 'poison flying psychic bug fairy', 'ghost'],
    poison: ['grass fairy', 'poison ground rock ghost', 'steel'],
    ground: ['fire electric poison rock steel', 'grass bug', 'flying'],
    flying: ['grass fighting bug', 'electric rock steel', ''],
    psychic: ['fighting poison', 'psychic steel', 'dark'],
    bug: ['grass psychic dark', 'fire fighting poison flying ghost steel fairy', ''],
    rock: ['fire ice flying bug', 'fighting ground steel', ''],
    ghost: ['psychic ghost', 'dark', 'normal'],
    dragon: ['dragon', 'steel', 'fairy'],
    dark: ['psychic ghost', 'fighting dark fairy', ''],
    steel: ['ice rock fairy', 'fire water electric steel', ''],
    fairy: ['fighting dragon dark', 'fire poison steel', ''],
  };
  const factor = {};
  for (const type of TYPES) {
    factor[type] = Object.fromEntries(TYPES.map(other => [other, 1]));
    CHART[type].forEach((others, i) => { for (const other of others.split(' ')) if (other) factor[type][other] = [2, 0.5, 0][i]; });
  }

  // name, the stat it raises, the stat it lowers; 1 Attack, 2 Defense, 3 Sp. Atk, 4 Sp. Def, 5 Speed
  const NATURES = {};
  for (const [name, up, down] of [
    ['Hardy', 1, 1], ['Lonely', 1, 2], ['Adamant', 1, 3], ['Naughty', 1, 4], ['Brave', 1, 5],
    ['Bold', 2, 1], ['Docile', 2, 2], ['Impish', 2, 3], ['Lax', 2, 4], ['Relaxed', 2, 5],
    ['Modest', 3, 1], ['Mild', 3, 2], ['Bashful', 3, 3], ['Rash', 3, 4], ['Quiet', 3, 5],
    ['Calm', 4, 1], ['Gentle', 4, 2], ['Careful', 4, 3], ['Quirky', 4, 4], ['Sassy', 4, 5],
    ['Timid', 5, 1], ['Hasty', 5, 2], ['Jolly', 5, 3], ['Naive', 5, 4], ['Serious', 5, 5],
  ]) {
    NATURES[name.toLowerCase()] = up === down ? { id: name.toLowerCase(), name, up: 0, down: 0, plain: up } : { id: name.toLowerCase(), name, up, down };
  }

  const toId = text => (text === null || text === undefined ? '' : String(text)).replace(/♀/g, 'f').replace(/♂/g, 'm').normalize('NFD').toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  let books = { species: {}, moves: {}, items: {}, abilities: {}, learnsets: {}, sets: {}, natures: NATURES };
  const own = (book, id) => (id && Object.prototype.hasOwnProperty.call(book, id) ? book[id] : null);

  const api = {
    types: TYPES,
    natures: NATURES,
    toId,

    /* takes the contents of the files; a file that is left out stays as it was */
    use(files) {
      books = Object.assign({}, books);
      for (const name in FILES) if (files[name]) {
        books[name] = files[name];
        if (name !== 'learnsets' && name !== 'sets') for (const id in books[name]) books[name][id].id = id;
      }
      return api;
    },
    async load(base) {
      const names = Object.keys(FILES), files = await Promise.all(names.map(name => fetch(base + FILES[name]).then(answer => answer.json())));
      return api.use(Object.fromEntries(names.map((name, i) => [name, files[i]])));
    },

    species: id => own(books.species, id),
    move: id => own(books.moves, id),
    item: id => own(books.items, id),
    ability: id => own(books.abilities, id),
    nature: id => own(NATURES, id),
    /* the ids of all moves a Pokémon can have; a form that is only another look has those of its Pokémon */
    learnset(id) {
      const s = api.species(id);
      return own(books.learnsets, id) || (s && own(books.learnsets, s.holder)) || [];
    },

    /* the sets written for a Pokémon, for random teams (own/sets.json) */
    sets: id => own(books.sets, id) || [],

    /* kind: species, moves, items, abilities, natures → [[id, entry], …] and [id, …] */
    list: kind => Object.entries(books[kind] || {}),
    ids: kind => Object.keys(books[kind] || {}),

    /* how strongly an attack of this type hits a Pokémon with these types: 0, 0.25, 0.5, 1, 2 or 4 */
    effect: (type, types) => types.reduce((product, other) => product * (factor[type] && other in factor[type] ? factor[type][other] : 1), 1),

    /* the six stats of a member at its level: HP, Attack, Defense, Sp. Atk, Sp. Def, Speed */
    stats(member) {
      const s = api.species(member.id);
      if (!s) return [0, 0, 0, 0, 0, 0];
      const level = member.level || 50, evs = member.evs || [], ivs = member.ivs || [], nature = NATURES[member.nature] || NATURES.serious;
      return s.stats.map((base, i) => {
        const iv = ivs[i] === undefined ? 31 : ivs[i], raw = Math.floor((2 * base + iv + Math.floor((evs[i] || 0) / 4)) * level / 100);
        if (i === 0) return base === 1 ? 1 : raw + level + 10;
        const plain = raw + 5;
        return nature.up === i ? Math.floor(plain * 110 / 100) : nature.down === i ? Math.floor(plain * 90 / 100) : plain;
      });
    },

    /* the name of a member's pictures in pictures/pokemon and pictures/faces, without the folder and .png */
    look(member) {
      const s = api.species(member.id), female = s && s.female && member.gender === 'F';
      return member.id + (female ? (member.shiny ? '-fs' : '-f') : member.shiny ? '-s' : '');
    },
  };

  if (typeof module === 'object' && module.exports) module.exports = api; else root.OrreData = api;
})(typeof globalThis === 'object' ? globalThis : this);
