/* Makes the battle object of the contract from what a menu knows, and keeps the record of wins. A side is
 * { who: 'human|cpu', name, title, trainer, team: [members] }; name is what the game writes, at most ten letters. */
(function () {
  'use strict';
  const POWERS = ['mega', 'zmove', 'dynamax'];
  const any = list => list[Math.floor(Math.random() * list.length)];
  const seed = () => 1 + Math.floor(Math.random() * 2147483646);

  const Battles = {
    seed, any,

    /* The player as the settings have him. */
    me() {
      const settings = Core.get('settings', {}), trainer = settings.trainer || 'hero:michael';
      return { who: 'human', trainer, name: World.short(settings.name || '') || (World.trainer(trainer) || { call: 'MICHAEL' }).call };
    },
    /* The player's own team: the one chosen last for a free battle, or else the first one that is saved. */
    own() {
      const teams = Core.get('teams', []), at = ((Core.get('last', {}).free || {}).teams || [])[0];
      const team = [teams[at], ...teams].find(one => one && one.members && one.members.some(Boolean));
      return team ? Object.assign({}, team, { members: team.members.filter(Boolean) }) : null;
    },
    /* A trainer by id, or anybody but `not`. */
    rival(id, not) {
      const one = World.trainer(id) || any(World.trainers.filter(t => t.id !== not && t.id !== 'xd:robo-groudon')) || { id: 'hero:wes', call: 'WES' };
      return { who: 'cpu', trainer: one.id, name: one.call, title: one.title };
    },
    /* power: 'all', 'none' or one of mega, zmove, dynamax */
    rules: power => Object.assign({ turnSeconds: 0 }, ...POWERS.map(one => ({ [one]: power === 'all' || power === one }))),
    stage: wish => (wish === 'random' || !World.stage(wish) ? any(World.stages) || { id: 36 } : World.stage(wish)).id,

    team(o) {
      const rules = Battles.rules(o.power);
      return OrreRandom.team({ format: o.format, size: o.size, level: o.level, legends: o.legends !== false, mega: rules.mega, zmove: rules.zmove, dynamax: rules.dynamax, seed: o.seed || seed() });
    },
    /* → { battle, sides }: what the game starts and what the versus screen shows */
    make({ tag, format, stage, power, strength, sides }) {
      const arena = Battles.stage(stage);
      return {
        sides,
        battle: {
          tag, format, seed: seed(), arena, bgm: (World.stage(arena) || {}).bgm || 0,
          names: sides.map(side => side.name), trainers: sides.map(side => side.trainer), sides: sides.map(side => side.who), level: [strength, strength],
          rules: Battles.rules(power), teams: sides.map(side => side.team.map(OrreTeams.toBattle)),
        },
      };
    },

    /* A battle between computer players for the background of the menu. */
    demo() {
      const format = any(['singles', 'doubles']), one = { format, size: 4, level: 50, power: 'all' };
      const first = Battles.rival();
      const sides = [first, Battles.rival('', first.trainer)].map(side => Object.assign(side, { team: Battles.team(one) }));
      return Battles.make({ tag: 'demo', format, stage: 'random', power: 'all', strength: 1, sides }).battle;
    },

    /* The record of one kind of battle: { battles, wins, losses, streak, best } */
    note(kind, winner) {
      const all = Core.get('records', {}), r = Object.assign({ battles: 0, wins: 0, losses: 0, streak: 0, best: 0 }, all[kind]);
      r.battles++;
      if (winner === 0) { r.wins++; r.streak++; r.best = Math.max(r.best, r.streak); }
      if (winner === 1) { r.losses++; r.streak = 0; }
      all[kind] = r;
      Core.put('records', all);
      return r;
    },
  };
  window.Battles = Battles;
})();
