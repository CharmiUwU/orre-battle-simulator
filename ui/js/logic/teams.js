/* Teams: completes a member, says what is wrong with a team, makes the game's member of it, reads and writes the text form of Pokémon Showdown.
 *
 *   fix(member)            a complete copy: level 50, IVs 31, EVs 0, nature Serious and the first ability where nothing is said
 *   check(team, rules)     what a player has to change: [{ slot, field, index, text }], empty if all is well. field: species, form, level, gender, ability,
 *                          nature, item, moves, evs, ivs, name or team; index: which move, EV or IV; slot and index are null for the whole team or field.
 *                          rules: 'singles', 'doubles' or { format, speciesClause: true, itemClause, legends, restricted, little, maxLevel, mega, zmove, size }
 *   toBattle(member)       the member as the game takes it
 *   read(text)             one team as Showdown writes it → { name, format, members, notes: [what could not be taken over] }
 *   write(team)            the same text, for Showdown and for read
 *   sum(object)            a short sum of any object without functions, the same on every machine */
(function (root) {
  'use strict';
  const Data = typeof module === 'object' && module.exports ? require('./data.js') : root.OrreData;

  const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'], STAT_NAMES = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'];
  const MOST_MEMBERS = 6, MOST_MOVES = 4, MOST_EV = 252, MOST_EVS = 510, NAME = 10;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, Math.round(value)));
  const sixOf = (list, other, high) => STATS.map((_, i) => (list && Number.isFinite(list[i]) ? clamp(list[i], 0, high) : other));
  const nameOf = id => (Data.species(id) || { name: id }).name;

  // ---- a complete member ----

  /* the Pokémon a form of a battle belongs to, and the stone that brings that form */
  function atRest(id) {
    const s = Data.species(id), holder = s && s.battleOnly ? s.holder || s.base : id;
    const way = s && s.battleOnly ? (Data.species(holder).mega || []).find(m => m.id === id) : null;
    return { id: holder, stone: way ? way.stone : null };
  }
  const genderOf = s => (typeof s.gender === 'string' ? s.gender : s.gender >= 0.5 ? 'M' : 'F');
  const abilitiesOf = s => s.abilities.filter((id, i, all) => id && all.indexOf(id) === i);

  function fix(member) {
    const rest = atRest(member.id), s = Data.species(rest.id);
    if (!s) return Object.assign({}, member);
    const gender = typeof s.gender !== 'string' && (member.gender === 'M' || member.gender === 'F') ? member.gender : genderOf(s);
    return {
      id: rest.id, name: member.name ? String(member.name).slice(0, NAME) : '', level: clamp(member.level || 50, 1, 100),
      item: member.item && Data.item(member.item) ? member.item : rest.stone, ability: s.abilities.includes(member.ability) ? member.ability : s.abilities[0],
      nature: Data.nature(member.nature) ? member.nature : 'serious', gender, shiny: !!member.shiny,
      moves: (member.moves || []).filter((id, i, all) => Data.move(id) && all.indexOf(id) === i).slice(0, MOST_MOVES),
      evs: sixOf(member.evs, 0, MOST_EV), ivs: sixOf(member.ivs, 31, 31),
    };
  }

  // ---- what is wrong ----

  const learns = (id, move) => Data.learnset(id).includes(move);
  const letters = text => /^[\x20-\x7eé♀♂]*$/.test(text), upper = text => text[0].toUpperCase() + text.slice(1);

  function check(team, rules) {
    const r = Object.assign({ speciesClause: true }, typeof rules === 'string' ? { format: rules } : rules), members = team.members || [], found = [];
    const say = (slot, field, text, index = null) => found.push({ slot, field, index, text });
    if (!members.length) say(null, 'team', 'This team has no Pokémon yet.');
    else if (members.length > MOST_MEMBERS) say(null, 'team', 'A team has at most six Pokémon.');
    else if (r.size && members.length < r.size) say(null, 'team', `This battle needs ${r.size} Pokémon.`);
    else if (r.format === 'doubles' && members.length < 2) say(null, 'team', 'A double battle needs at least two Pokémon.');

    const seen = new Map(), held = new Map();
    let restricted = 0;
    members.forEach((m, slot) => {
      const s = Data.species(m.id);
      if (!s) return say(slot, 'species', 'This Pokémon is not in the game.');
      if (s.battleOnly) return say(slot, 'form', `${s.name} exists only during a battle. Choose ${nameOf(atRest(m.id).id)}.`);

      if (r.speciesClause && seen.has(s.num)) say(slot, 'species', `${nameOf(s.base)} is in this team already.`);
      seen.set(s.num, slot);
      if (r.legends === false && s.legend) say(slot, 'species', `${s.name} is a legend, and these are not allowed here.`);
      if (s.class === 'restricted' && r.restricted !== undefined && ++restricted > r.restricted) {
        say(slot, 'species', r.restricted ? `At most ${r.restricted} of the strongest legends may take part.` : `${s.name} is too strong for this battle.`);
      }
      if (r.little && (s.from || !s.evolves)) say(slot, 'species', `${s.name} is not a first stage that can still evolve.`);
      checkMember(m, s, r, (field, text, index) => say(slot, field, text, index));

      if (r.itemClause && m.item && held.has(m.item)) say(slot, 'item', `${(Data.item(m.item) || { name: m.item }).name} is held by another Pokémon already.`);
      if (m.item) held.set(m.item, slot);
    });
    return found;
  }

  function checkMember(m, s, r, say) {
    if (m.name && String(m.name).length > NAME) say('name', `A name has at most ${NAME} letters.`);
    else if (m.name && !letters(m.name)) say('name', 'The game has no letters for this name.');

    const level = m.level === undefined ? 50 : m.level, most = r.little ? 5 : r.maxLevel || 100;
    if (!(level >= 1 && level <= 100 && Number.isInteger(level))) say('level', 'The level goes from 1 to 100.');
    else if (level > most) say('level', `The highest level allowed here is ${most}.`);

    if (m.gender && typeof s.gender === 'string' && m.gender !== s.gender) {
      say('gender', s.gender === 'N' ? `${s.name} has no gender.` : `${s.name} is always ${s.gender === 'F' ? 'female' : 'male'}.`);
    }
    else if (m.gender === 'N' && s.gender !== 'N') say('gender', `${s.name} is male or female.`);

    if (m.ability && !s.abilities.includes(m.ability)) say('ability', `${s.name} cannot have ${(Data.ability(m.ability) || { name: 'this ability' }).name}.`);
    if (m.nature && !Data.nature(m.nature)) say('nature', 'This nature does not exist.');
    if (s.needs && m.item !== s.needs) say('form', `${s.name} has to hold ${Data.item(s.needs).name}.`);
    if (m.item) checkItem(m, s, r, say);
    checkMoves(m, s, say);

    const evs = m.evs || [], ivs = m.ivs || [], all = evs.reduce((a, b) => a + b, 0);
    evs.forEach((v, i) => { if (!(v >= 0 && v <= MOST_EV)) say('evs', `One stat takes at most ${MOST_EV} effort values.`, i); });
    if (all > MOST_EVS) say('evs', `${all - MOST_EVS} effort values too many: ${MOST_EVS} is the most.`);
    ivs.forEach((v, i) => { if (!(v >= 0 && v <= 31)) say('ivs', 'Individual values go from 0 to 31.', i); });
  }

  function checkItem(m, s, r, say) {
    const it = Data.item(m.item);
    if (!it) return say('item', 'This item is not in the game.');
    const crystal = it.group === 'crystal', bound = it.group === 'stone' || it.group === 'orb' || crystal;
    if (it.for && bound && !it.for.includes(m.id) && !it.for.includes(s.holder)) return say('item', `${it.name} does nothing for ${s.name}.`);
    if (it.group === 'stone' && r.mega === false) return say('item', `Mega Evolution is off here: ${it.name} does nothing.`);
    if (!crystal || !(it.type || it.move)) return undefined;
    if (r.zmove === false) return say('item', `Z-Moves are off here: ${it.name} does nothing.`);
    const fits = (m.moves || []).some(id => (it.move ? id === it.move : (Data.move(id) || {}).type === it.type));
    if (fits) return undefined;
    return say('item', it.move ? `${it.name} needs the move ${Data.move(it.move).name}.` : `${it.name} needs a move of the type ${upper(it.type)}.`);
  }

  function checkMoves(m, s, say) {
    const moves = m.moves || [];
    if (!moves.some(Boolean)) return say('moves', `${s.name} has no moves yet.`);
    if (moves.length > MOST_MOVES) say('moves', 'A Pokémon knows at most four moves.');
    moves.forEach((id, i) => {
      if (!id) return;
      const move = Data.move(id);
      if (!move) say('moves', 'This move is not in the game.', i);
      else if (moves.indexOf(id) !== i) say('moves', `${move.name} is there twice.`, i);
      else if (!learns(m.id, id)) say('moves', `${s.name} cannot learn ${move.name}.`, i);
    });
  }

  // ---- for the game ----

  const named = values => Object.fromEntries(STATS.map((name, i) => [name, values[i]]));

  function toBattle(member) {
    const m = fix(member), s = Data.species(m.id);
    if (!m.moves.length) m.moves = Data.learnset(m.id).slice(-MOST_MOVES);
    const angry = m.moves.includes('frustration') && !m.moves.includes('return');
    return {
      species: s.engine.row, form: s.engine.form, name: m.name, level: m.level, item: m.item ? Data.item(m.item).engine : null,
      ability: Math.max(0, s.abilities.indexOf(m.ability)), nature: Data.nature(m.nature).name, gender: m.gender, shiny: m.shiny, friendship: angry ? 0 : 255,
      moves: m.moves.map(id => Data.move(id).engine), ivs: named(m.ivs), evs: named(m.evs),
    };
  }

  // ---- text ----

  // what other games and older texts call things
  const OTHER_MOVES = {
    vicegrip: 'visegrip', faintattack: 'feintattack', hijumpkick: 'highjumpkick', smellingsalt: 'smellingsalts', behemothblade: 'ironhead', behemothbash: 'ironhead',
  };
  const OTHER_ITEMS = { leek: 'stick', griseouscore: 'griseousorb', adamantcrystal: 'adamantorb', lustrousglobe: 'lustrousorb' };
  const HIDDEN = 'fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark'.split(' ');

  /* the type of Hidden Power: the last bits of the IVs, Speed before Sp. Atk */
  const hiddenType = ivs => HIDDEN[Math.floor([0, 1, 2, 5, 3, 4].reduce((n, stat, bit) => n + ((ivs[stat] & 1) << bit), 0) * 15 / 63)];
  /* the highest IVs that give this type; Speed stays as it is if it can */
  function hiddenIvs(type) {
    let best = null, least = Infinity;
    for (let bits = 0; bits < 64; bits++) {
      const ivs = STATS.map((_, i) => 31 - (bits >> i & 1)), cost = STATS.reduce((n, _, i) => n + (bits >> i & 1) * (i === 5 ? 2.5 : 1), 0);
      if (cost < least && hiddenType(ivs) === type) { best = ivs; least = cost; }
    }
    return best;
  }

  /* the species a name means; the end of a name that says nothing here (-Tera, -Antique, a flavour of cream) is left out */
  function speciesOf(name) {
    const words = name.trim().split('-');
    for (let n = words.length; n > 0; n--) {
      const id = Data.toId(words.slice(0, n).join('-'));
      if (Data.species(id)) return id;
    }
    return null;
  }

  function values(text, other) {
    const out = STATS.map(() => other);
    for (const part of text.split('/')) {
      const [, value, stat] = part.match(/^\s*(\d+)\s*([A-Za-z. ]+?)\s*$/) || [], i = STATS.indexOf(Data.toId(stat));
      if (i >= 0) out[i] = Number(value);
    }
    return out;
  }

  /* "Washer (Rotom-Wash) (M) @ Leftovers" */
  function firstLine(line, notes) {
    const [, who, item] = line.match(/^(.*?)(?:\s+@\s+(.*))?$/);
    const m = { level: 100, moves: [] };
    let rest = who.trim();
    const sex = rest.match(/\s*\(([MFN])\)$/);
    if (sex) { rest = rest.slice(0, sex.index); m.gender = sex[1]; }
    const inner = rest.match(/^(.*?)\s*\(([^()]+)\)$/);
    let id = inner && speciesOf(inner[2]);
    if (id) m.name = inner[1].trim(); else id = speciesOf(rest);
    if (!id) return null;
    const at = atRest(id);
    m.id = at.id;
    if (at.stone) m.item = at.stone;
    if (item) {
      const key = Data.toId(item), known = OTHER_ITEMS[key] || key;
      if (Data.item(known)) m.item = known; else if (key) notes.push(`${nameOf(m.id)} comes without its item: ${item.trim()} is not in this game.`);
    }
    return m;
  }

  function moveLine(m, text, notes) {
    const name = text.replace(/\s*[[(]([A-Za-z]+)[\])]\s*$/, ' $1').trim(), key = Data.toId(name), hidden = key.match(/^hiddenpower(.+)$/);
    const id = hidden ? 'hiddenpower' : OTHER_MOVES[key] || key;
    if (hidden) m.hidden = hidden[1];
    if (Data.move(id)) { if (!m.moves.includes(id)) m.moves.push(id); }
    else if (key) notes.push(`${nameOf(m.id)} does not know ${name}: this move is not in the game.`);
  }

  function read(text) {
    const team = { name: '', format: 'singles', members: [] }, notes = [];
    let m, usual = 100;       // m: null below a Pokémon the game does not have, undefined between two
    for (const line of String(text).split(/\r?\n/).map(part => part.trim())) {
      const head = line.match(/^===\s*(?:\[([^\]]*)\])?\s*(.*?)\s*===$/);
      if (head) {
        team.name = head[2].split('/').pop();
        if (/doubles|vgc|2v2/i.test(head[1] || '')) team.format = 'doubles';
        if (/vgc|battlestadium|bss|champions/i.test(head[1] || '')) usual = 50;
        continue;
      }
      if (!line) { m = undefined; continue; }
      if (m === null) continue;
      if (!m) {
        m = firstLine(line, notes);
        if (m) { m.level = usual; team.members.push(m); } else notes.push(`Not in this game: ${line.split('@')[0].trim()}.`);
        continue;
      }
      const field = line.match(/^([A-Za-z ]+):\s*(.*)$/), nature = line.match(/^([A-Za-z]+)\s+Nature\b/i);
      if (/^[-–•~]/.test(line)) moveLine(m, line.slice(1).trim(), notes);
      else if (nature) m.nature = Data.toId(nature[1]);
      else if (field) {
        const value = field[2].trim();
        switch (Data.toId(field[1])) {
          case 'ability': case 'trait': m.ability = Data.toId(value); break;
          case 'level': m.level = Number(value) || usual; break;
          case 'shiny': m.shiny = /^y/i.test(value); break;
          case 'nature': m.nature = Data.toId(value); break;
          case 'evs': m.evs = values(value, 0); break;
          case 'ivs': m.ivs = values(value, 31); break;
          default:      // happiness, Tera Type, Dynamax Level, Gigantamax: nothing this game asks for
        }
      }
    }
    team.members = team.members.slice(0, MOST_MEMBERS).map(one => {
      if (one.hidden && !one.ivs && HIDDEN.includes(one.hidden)) one.ivs = hiddenIvs(one.hidden);
      if (one.ability && !Data.species(one.id).abilities.includes(one.ability)) {
        notes.push(`${nameOf(one.id)} cannot have the ability ${(Data.ability(one.ability) || { name: one.ability }).name} here.`);
      }
      return fix(one);
    });
    return Object.assign(team, { notes });
  }

  const spread = (list, plain) => list.map((v, i) => (v === plain ? '' : `${v} ${STAT_NAMES[i]}`)).filter(Boolean).join(' / ');

  function writeMember(member) {
    const m = fix(member), s = Data.species(m.id), name = s.name.replace('♀', '-F').replace('♂', '-M'), lines = [];
    const called = m.name && m.name !== s.name ? `${m.name} (${name})` : name, gender = typeof s.gender === 'string' ? '' : ` (${m.gender})`;
    lines.push(called + gender + (m.item ? ` @ ${Data.item(m.item).name}` : ''));
    lines.push(`Ability: ${Data.ability(m.ability).name}`);
    if (m.level !== 100) lines.push(`Level: ${m.level}`);
    if (m.shiny) lines.push('Shiny: Yes');
    if (m.evs.some(Boolean)) lines.push(`EVs: ${spread(m.evs, 0)}`);
    lines.push(`${Data.nature(m.nature).name} Nature`);
    if (m.ivs.some(v => v !== 31)) lines.push(`IVs: ${spread(m.ivs, 31)}`);
    for (const id of m.moves) {
      const type = id === 'hiddenpower' ? hiddenType(m.ivs) : '';
      lines.push(`- ${Data.move(id).name}${type ? ` [${upper(type)}]` : ''}`);
    }
    return lines.join('\n');
  }
  function write(team) {
    const head = team.name ? `=== [gen9nationaldex${team.format === 'doubles' ? 'doubles' : ''}] ${team.name.replace(/[[\]=]/g, '')} ===\n\n` : '';
    return head + team.members.filter(m => Data.species(m.id)).map(writeMember).join('\n\n') + '\n';
  }

  // ---- sums ----

  const plain = value => (Array.isArray(value) ? value.map(plain) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).filter(key => value[key] !== undefined).sort().map(key => [key, plain(value[key])])) : value);

  function sum(object) {
    const text = JSON.stringify(plain(object)) || '';
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      a = Math.imul(a ^ code, 2654435761);
      b = Math.imul(b ^ code, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
  }

  const api = { fix, check, toBattle, read, write, sum };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OrreTeams = api;
})(typeof globalThis === 'object' ? globalThis : this);
