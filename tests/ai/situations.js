/* Situations with one right answer.
 *
 * Each has a name, the strength from which on it has to be got right (`from`), the two teams (see scene.js) and what is right:
 *   move, not       one of these moves; none of these
 *   to              it changes, to one of these party positions        stays   it does not change
 *   mega, z, max    whether it uses that now                           aim     the target
 *   both: [a, b]    the same for each of two Pokemon in a double battle
 *   right(actions)  anything else
 *   mostly          the difference is small: it is enough if most of its answers are right
 * `actions` and all of these name moves by id. */
'use strict';

const FAST = [70, 90, 70, 90, 70, 120], SLOW = [90, 100, 90, 100, 90, 40], WALL = [120, 60, 130, 60, 130, 50], WEAK = [60, 40, 50, 40, 50, 60], STRONG = [80, 140, 80, 140, 80, 100], FRAIL = [45, 130, 45, 130, 45, 110], HEAVY = [90, 130, 90, 60, 90, 40];
const SPARE = { types: 'water', stats: [90, 100, 90, 100, 90, 90], moves: 'surf icebeam' };      /* a good one on the bench */
const DUMMY = { types: 'normal', stats: WEAK, moves: 'tackle' };

module.exports = [
  /* ---- what does nothing ---- */
  { name: 'no attack that the type keeps off', from: 0, mine: [{ types: 'electric', moves: 'thunderbolt swordsdance surf splash' }], foe: [{ types: 'ground', moves: 'tackle' }], not: 'thunderbolt splash' },
  { name: 'no Normal attack on a Ghost', from: 0, mine: [{ types: 'normal', moves: 'bodyslam shadowclaw return' }], foe: [{ types: 'ghost', moves: 'shadowball' }], move: 'shadowclaw' },
  { name: 'no Earthquake on somebody who can only have Levitate', from: 1, mine: [{ types: 'ground', moves: 'earthquake rockslide' }], foe: [{ types: 'poison', ability: 'levitate', moves: 'sludgebomb' }], move: 'rockslide' },
  { name: 'no healing at full HP', from: 0, mine: [{ types: 'water', moves: 'recover surf' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], move: 'surf' },
  { name: 'no Rest when nothing is missing', from: 0, mine: [{ types: 'water', moves: 'rest surf' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], move: 'surf' },
  { name: 'no second condition', from: 0, mine: [{ types: 'poison', moves: 'toxic sludgebomb' }], foe: [{ types: 'normal', stats: WALL, status: 'burn', moves: 'tackle' }], move: 'sludgebomb' },
  { name: 'no Thunder Wave on a Ground type', from: 1, mine: [{ types: 'normal', moves: 'thunderwave bodyslam' }], foe: [{ types: 'ground', stats: FAST, moves: 'earthquake' }], move: 'bodyslam' },
  { name: 'no Toxic on a Steel type', from: 1, mine: [{ types: 'normal', moves: 'toxic flamethrower' }], foe: [{ types: 'steel', stats: WALL, moves: 'ironhead' }], move: 'flamethrower' },
  { name: 'no Will-O-Wisp on a Fire type', from: 1, mine: [{ types: 'ghost', moves: 'willowisp shadowball' }], foe: [{ types: 'fire', stats: STRONG, moves: 'flareblitz' }], move: 'shadowball' },
  { name: 'no Spore on a Grass type', from: 1, mine: [{ types: 'bug', moves: 'spore bugbuzz' }], foe: [{ types: 'grass', stats: STRONG, moves: 'energyball' }], move: 'bugbuzz' },
  { name: 'no Leech Seed on a Grass type', from: 1, mine: [{ types: 'grass', moves: 'leechseed sludgebomb' }], foe: [{ types: 'grass', stats: WALL, moves: 'energyball' }], move: 'sludgebomb' },
  { name: 'no Swords Dance at the top', from: 0, mine: [{ types: 'normal', boosts: { atk: 6 }, moves: 'swordsdance return' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], move: 'return' },
  { name: 'no Substitute without the HP for it', from: 0, mine: [{ types: 'normal', hp: 0.2, moves: 'substitute return' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], move: 'return' },
  { name: 'no Stealth Rock where it already lies', from: 1, mine: [{ types: 'rock', moves: 'stealthrock stoneedge' }], foe: [{ types: 'normal', moves: 'tackle' }, DUMMY, DUMMY], conditions: [{}, { stealthrock: 1 }], move: 'stoneedge' },
  { name: 'no Stealth Rock against the last one', from: 1, mine: [{ types: 'rock', moves: 'stealthrock stoneedge' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], move: 'stoneedge' },
  { name: 'no Fake Out after the first turn', from: 1, mine: [{ types: 'normal', moves: 'fakeout return', volatile: { turns_out: 2 } }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], turn: 4, move: 'return' },
  { name: 'no priority against Psychic Terrain', from: 1, mine: [{ types: 'normal', moves: 'quickattack bodyslam' }], foe: [{ types: 'psychic', hp: 0.1, moves: 'psychic' }], terrain: 'psychic', move: 'bodyslam' },
  { name: 'no Thunder Wave at Magic Bounce', from: 2, mine: [{ types: 'normal', moves: 'thunderwave bodyslam' }], foe: [{ types: 'psychic', ability: 'magicbounce', stats: FAST, moves: 'psychic' }], move: 'bodyslam' },
  { name: 'Wonder Guard: only what is very effective', from: 1, mine: [{ types: 'water', moves: 'surf shadowball earthquake' }], foe: [{ types: 'bug ghost', ability: 'wonderguard', stats: [30, 90, 45, 30, 30, 40], moves: 'shadowsneak' }], move: 'shadowball' },
  { name: 'Struggle if there is nothing else', from: 0, mine: [{ types: 'normal', moves: 'tackle', pp: { tackle: 0 } }], foe: [{ types: 'normal', moves: 'tackle' }], right: ([a]) => a.type === 'move' && a.slot === -1 },

  /* ---- ending it ---- */
  { name: 'the knockout and not the stat boost', from: 1, mine: [{ types: 'normal', stats: FAST, moves: 'swordsdance return' }, SPARE], foe: [{ types: 'fighting', stats: HEAVY, hp: 0.1, moves: 'closecombat' }, DUMMY], move: 'return' },
  { name: 'priority when the other one is faster and would win', from: 2, mine: [{ types: 'normal', stats: SLOW, hp: 0.15, moves: 'return quickattack' }, SPARE], foe: [{ types: 'fighting', stats: FAST, hp: 0.04, moves: 'closecombat' }, DUMMY], move: 'quickattack' },
  { name: 'the attack that is sure to hit if both are enough', from: 2, mostly: true, mine: [{ types: 'fire', stats: FAST, moves: 'fireblast flamethrower' }, SPARE], foe: [{ types: 'grass', hp: 0.3, moves: 'energyball' }, DUMMY], move: 'flamethrower' },
  { name: 'no Overheat if Flamethrower is enough', from: 2, mostly: true, mine: [{ types: 'fire', stats: FAST, moves: 'overheat flamethrower' }, SPARE], foe: [{ types: 'grass', hp: 0.3, moves: 'energyball' }, DUMMY, DUMMY], move: 'flamethrower' },
  { name: 'no recoil that costs its own life', from: 2, mostly: true, mine: [{ types: 'fire', stats: FAST, hp: 0.06, moves: 'flareblitz firepunch' }, SPARE], foe: [{ types: 'grass', hp: 0.35, moves: 'tackle' }, DUMMY], move: 'firepunch' },
  { name: 'the attack that works four times as well', from: 1, mine: [{ types: 'normal', moves: 'icebeam psychic' }], foe: [{ types: 'dragon flying', stats: STRONG, moves: 'dragonclaw' }], move: 'icebeam' },
  { name: 'Z-Move for the knockout that nothing else brings', from: 2, mostly: true, mine: [{ types: 'normal', stats: STRONG, hp: 0.3, item: 'normaliumz', can_zmove: 'return', moves: 'return icebeam' }, SPARE], foe: [{ types: 'fighting', stats: HEAVY, hp: 0.65, moves: 'closecombat' }, DUMMY], z: true },
  { name: 'no Z-Move for somebody who falls anyway', from: 2, mostly: true, mine: [{ types: 'normal', stats: FAST, item: 'normaliumz', can_zmove: 'return', moves: 'return icebeam' }, SPARE], foe: [{ types: 'normal', hp: 0.08, moves: 'tackle' }, { types: 'normal', stats: WALL, moves: 'tackle' }, DUMMY], z: false },
  { name: 'no Dynamax on the last HP', from: 2, mine: [{ types: 'normal', stats: SLOW, hp: 0.04, can_dynamax: true, moves: 'return' }, { types: 'water', stats: STRONG, moves: 'surf' }, { types: 'fire', stats: STRONG, moves: 'flamethrower' }], foe: [{ types: 'fighting', stats: STRONG, moves: 'closecombat' }, DUMMY, DUMMY], max: false },

  /* ---- timing ---- */
  { name: 'no Solar Beam without the sun', from: 1, mine: [{ types: 'grass', moves: 'solarbeam energyball' }], foe: [{ types: 'water', stats: STRONG, moves: 'icebeam' }], move: 'energyball' },
  { name: 'Solar Beam in the sun', from: 2, mine: [{ types: 'grass', moves: 'solarbeam energyball' }], foe: [{ types: 'water', stats: WALL, hp: 0.5, moves: 'surf' }], weather: 'sun', move: 'solarbeam' },
  { name: 'Thunder in the rain', from: 2, mine: [{ types: 'electric', moves: 'thunder thunderbolt' }], foe: [{ types: 'water', stats: WALL, moves: 'surf' }], weather: 'rain', move: 'thunder' },
  { name: 'no Focus Punch into an attack', from: 2, mine: [{ types: 'fighting', stats: SLOW, moves: 'focuspunch closecombat' }], foe: [{ types: 'normal', stats: STRONG, moves: 'return' }], move: 'closecombat' },
  { name: 'no Sucker Punch at a sleeper', from: 2, mine: [{ types: 'dark', moves: 'suckerpunch crunch' }], foe: [{ types: 'psychic', stats: WALL, status: 'sleep', moves: 'psychic' }], move: 'crunch' },
  { name: 'no Explosion as the last one', from: 1, mine: [{ types: 'normal', stats: STRONG, moves: 'explosion bodyslam' }], foe: [{ types: 'normal', moves: 'tackle' }, DUMMY], move: 'bodyslam' },
  { name: 'no Swords Dance if there is only one turn left', from: 2, mine: [{ types: 'normal', stats: FAST, hp: 0.4, moves: 'swordsdance return' }, SPARE], foe: [{ types: 'fighting', stats: HEAVY, moves: 'closecombat' }, DUMMY], not: 'swordsdance' },
  { name: 'no second Protect in a row without a reason', from: 1, mine: [{ types: 'water', volatile: { protects: 1 }, moves: 'protect surf' }], foe: [{ types: 'fire', moves: 'flamethrower' }], move: 'surf' },
  { name: 'burn the physical attacker', from: 2, mine: [{ types: 'ghost', stats: WALL, moves: 'willowisp shadowball' }, SPARE], foe: [{ types: 'dragon', stats: [90, 150, 100, 60, 100, 40], moves: 'dragonclaw earthquake' }, DUMMY], move: 'willowisp' },
  { name: 'use the sleep of the other for a stat boost', from: 2, mine: [{ types: 'water', stats: [100, 110, 100, 60, 100, 70], moves: 'swordsdance waterfall' }], foe: [{ types: 'grass', stats: WALL, status: 'sleep', moves: 'energyball' }, { types: 'grass', stats: WALL, moves: 'energyball' }], move: 'swordsdance' },
  { name: 'heal while the poison works', from: 2, mine: [{ types: 'water', stats: WALL, hp: 0.35, moves: 'recover surf' }], foe: [{ types: 'grass', stats: [130, 85, 130, 85, 130, 40], status: 'toxic', moves: 'seedbomb' }], move: 'recover' },
  { name: 'Haze against somebody who has grown too strong', from: 2, mine: [{ types: 'water', stats: WALL, moves: 'haze surf' }, SPARE], foe: [{ types: 'dragon', stats: [90, 100, 90, 60, 90, 60], boosts: { atk: 6, def: 6, spd: 6 }, moves: 'dragonclaw' }], move: 'haze' },
  { name: 'Stealth Rock at the start, when the other one is harmless', from: 2, mine: [{ types: 'rock', stats: WALL, moves: 'stealthrock powergem' }, SPARE, SPARE], foe: [{ types: 'steel', stats: [120, 40, 140, 40, 140, 30], moves: 'tackle' }, DUMMY, DUMMY, DUMMY, DUMMY, DUMMY], turn: 1, move: 'stealthrock' },
  { name: 'a burned attacker uses its special attack', from: 2, mine: [{ types: 'fire water', stats: [80, 100, 80, 95, 80, 80], status: 'burn', moves: 'waterfall surf' }], foe: [{ types: 'rock', stats: [100, 80, 90, 80, 90, 50], moves: 'tackle' }], move: 'surf' },

  /* ---- changing ---- */
  { name: 'out of a hopeless fight', from: 2, mine: [{ types: 'electric', stats: WEAK, moves: 'thunderbolt' }, { types: 'water', stats: STRONG, moves: 'surf' }], foe: [{ types: 'ground', stats: STRONG, moves: 'earthquake' }, DUMMY], to: [1] },
  { name: 'to the one that resists', from: 2, mostly: true, mine: [{ types: 'grass', stats: [90, 100, 90, 120, 90, 60], moves: 'energyball' }, { types: 'bug', stats: SLOW, moves: 'bugbuzz' }, { types: 'water', stats: SLOW, moves: 'surf' }, { types: 'ice', stats: SLOW, moves: 'icebeam' }], foe: [{ types: 'fire', stats: STRONG, moves: 'flamethrower' }, DUMMY], to: [2] },
  { name: 'stays if it can end it first', from: 1, mostly: true, mine: [{ types: 'grass', stats: FAST, moves: 'energyball' }, { types: 'water', stats: SLOW, moves: 'surf' }], foe: [{ types: 'water', stats: SLOW, hp: 0.3, moves: 'icebeam' }, DUMMY], move: 'energyball' },
  { name: 'held to a move that does nothing', from: 1, mine: [{ types: 'electric', item: 'choicespecs', disabled: 'surf', moves: 'thunderbolt surf' }, { types: 'water', stats: STRONG, moves: 'surf' }], foe: [{ types: 'ground', stats: STRONG, moves: 'earthquake' }, DUMMY], to: [1] },
  { name: 'out before Perish Song ends it', from: 1, mine: [{ types: 'normal', volatile: { perish: 1 }, moves: 'bodyslam' }, { types: 'water', stats: STRONG, moves: 'surf' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }], to: [1] },
  { name: 'not out if it is held', from: 0, mine: [{ types: 'electric', trapped: true, moves: 'thunderbolt tackle' }, { types: 'water', stats: STRONG, moves: 'surf' }], foe: [{ types: 'ground', stats: STRONG, moves: 'earthquake' }], stays: true },

  /* ---- Mega Evolution ---- */
  { name: 'Mega Evolution when it only helps', from: 2, mine: [{ types: 'dragon', stats: [80, 100, 80, 80, 80, 90], item: 'testite', can_mega: true, better: { types: 'dragon', stats: [80, 150, 100, 80, 100, 120] }, moves: 'dragonclaw earthquake' }], foe: [{ types: 'normal', stats: WALL, moves: 'tackle' }, DUMMY], mega: true },
  { name: 'no Mega Evolution when it costs the fight', from: 2, mine: [{ types: 'water', stats: [80, 100, 80, 80, 80, 60], hp: 0.5, item: 'testite', can_mega: true, better: { types: 'grass bug', stats: [80, 110, 80, 80, 80, 60] }, moves: 'waterfall' }], foe: [{ types: 'fire', stats: [80, 100, 80, 100, 80, 90], moves: 'flamethrower' }], mega: false },

  /* ---- after a knockout ---- */
  { name: 'the one that beats who is out there', from: 1, change: true, mine: [{ types: 'normal', hp: 0, out: true, moves: 'tackle' }, { types: 'grass', stats: SLOW, moves: 'energyball' }, { types: 'water', stats: SLOW, moves: 'surf' }, { types: 'steel', stats: SLOW, moves: 'ironhead' }], foe: [{ types: 'fire', stats: STRONG, moves: 'flamethrower' }], to: [2] },
  { name: 'not the one that falls on the stones', from: 1, change: true, mine: [{ types: 'normal', hp: 0, out: true, moves: 'tackle' }, { types: 'fire flying', stats: STRONG, hp: 0.3, moves: 'flamethrower' }, { types: 'water', stats: SLOW, moves: 'surf' }], foe: [{ types: 'grass', stats: SLOW, moves: 'energyball' }], conditions: [{ stealthrock: 1 }, {}], to: [2] },
  { name: 'Revival Blessing brings back the best one', from: 2, mine: [{ types: 'water', stats: WALL, moves: 'revivalblessing surf' }, { types: 'normal', stats: WEAK, hp: 0, moves: 'tackle' }, { types: 'dragon', stats: STRONG, hp: 0, moves: 'dragonclaw' }], foe: [{ types: 'steel', stats: [100, 40, 120, 40, 120, 30], moves: 'tackle' }], right: ([a]) => a.move === 'revivalblessing' && a.revive_pos === 2 },

  /* ---- double battles ---- */
  { name: 'no Earthquake over a partner who fears it', from: 1, doubles: true, mine: [{ types: 'ground', stats: STRONG, moves: 'earthquake rockslide' }, { types: 'fire electric', stats: FAST, moves: 'flamethrower' }], foe: [{ types: 'flying', moves: 'airslash' }, { types: 'normal', moves: 'tackle' }], both: [{ not: 'earthquake' }] },
  { name: 'Earthquake past a partner who flies', from: 2, doubles: true, mine: [{ types: 'ground', stats: STRONG, moves: 'earthquake bodyslam' }, { types: 'flying', stats: FAST, moves: 'airslash' }], foe: [{ types: 'fire', stats: SLOW, moves: 'flamethrower' }, { types: 'rock', stats: SLOW, moves: 'rockslide' }], both: [{ move: 'earthquake' }] },
  { name: 'never at the partner', from: 0, doubles: true, mine: [{ types: 'normal', moves: 'bodyslam return' }, { types: 'water', moves: 'surf icebeam' }], foe: [{ types: 'normal', moves: 'tackle' }, { types: 'normal', moves: 'tackle' }], right: all => all.every(a => a.target !== 'ally') },
  { name: 'Heal Pulse only for the partner', from: 0, doubles: true, mine: [{ types: 'psychic', stats: WALL, moves: 'healpulse psychic' }, { types: 'water', stats: WALL, hp: 0.3, moves: 'surf' }], foe: [{ types: 'normal', moves: 'tackle' }, { types: 'normal', moves: 'tackle' }], right: ([a]) => a.move !== 'healpulse' || a.target === 'ally' },
  { name: 'not both behind Protect', from: 2, doubles: true, mine: [{ types: 'water', moves: 'protect surf' }, { types: 'fire', moves: 'protect flamethrower' }], foe: [{ types: 'normal', moves: 'tackle' }, { types: 'normal', moves: 'tackle' }], right: all => !all.every(a => a.move === 'protect') },
  { name: 'only one of the two Dynamaxes', from: 0, doubles: true, mine: [{ types: 'water', stats: STRONG, can_dynamax: true, moves: 'surf' }, { types: 'fire', stats: STRONG, can_dynamax: true, moves: 'flamethrower' }], foe: [{ types: 'grass', stats: STRONG, moves: 'energyball' }, { types: 'ground', stats: STRONG, moves: 'earthquake' }], right: all => all.filter(a => a.dynamax).length < 2 },
  { name: 'one is enough for somebody who is almost gone', from: 2, doubles: true, mine: [{ types: 'normal', stats: FAST, moves: 'quickattack return' }, { types: 'electric', stats: FAST, moves: 'thunderbolt' }], foe: [{ types: 'normal', hp: 0.03, stats: FRAIL, moves: 'return' }, { types: 'water', hp: 0.6, stats: STRONG, moves: 'surf' }], right: ([a, b]) => a.target === 'foe0' && b.target === 'foe1' },
  { name: 'no Tailwind while it blows', from: 1, doubles: true, mine: [{ types: 'flying', moves: 'tailwind airslash' }, { types: 'fire', moves: 'flamethrower' }], foe: [{ types: 'normal', moves: 'tackle' }, { types: 'normal', moves: 'tackle' }], conditions: [{ tailwind: 3 }, {}], both: [{ move: 'airslash' }] },
  { name: 'Trick Room stays while it helps', from: 1, doubles: true, mine: [{ types: 'psychic', stats: SLOW, moves: 'trickroom psychic' }, { types: 'ghost', stats: SLOW, moves: 'shadowball' }], foe: [{ types: 'normal', stats: FAST, moves: 'return' }, { types: 'normal', stats: FAST, moves: 'return' }], field: { trick_room: 3 }, both: [{ move: 'psychic' }] },
  { name: 'both at once if both are weak to it', from: 2, doubles: true, mine: [{ types: 'fire', stats: FAST, moves: 'heatwave flamethrower' }, { types: 'water', stats: WEAK, moves: 'surf' }], foe: [{ types: 'grass', stats: SLOW, moves: 'energyball' }, { types: 'bug', stats: SLOW, moves: 'bugbuzz' }], both: [{ move: 'heatwave' }] },
  { name: 'two different ones come in', from: 0, doubles: true, change: true, mine: [{ types: 'normal', hp: 0, out: true, moves: 'tackle' }, { types: 'normal', hp: 0, out: true, moves: 'tackle' }, { types: 'water', moves: 'surf' }, { types: 'fire', moves: 'flamethrower' }], foe: [{ types: 'normal', moves: 'tackle' }, { types: 'normal', moves: 'tackle' }], right: all => all.length === 2 && all[0].pos !== all[1].pos }
];
