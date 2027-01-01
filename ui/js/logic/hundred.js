/* Battle 100: a hundred trainers on Mt. Battle, ten zones of ten. Who they are, what they say and what they bring is own/hundred.json; the rules are here.
 *
 * A climb: six Pokemon, a battle against each trainer in turn, everybody healed after each one. The tenth trainer of a zone is its master. The team can be
 * changed at the start of a zone, its order before every battle: the first 3, 4 or 6 of it fight, as many as the zone says. A loss leads back to the start of
 * the zone, or ends the climb, as chosen at the start. A draw, or a battle that was cut short, is fought again.
 *
 * What is kept is one plain object (the save "hundred"). The functions that change it return a new one and never touch the one they were given. */
(function (root) {
    'use strict';

    const OWN_LEVEL = 50;            /* the player's level while the trainers' rises with the mountain */
    const SUMMIT = 100;
    const TEAM_RULES = { itemClause: true };    /* for OrreTeams.check: the trainers up there hold every item only once as well */
    const HALL = 50;                 /* so many climbs stay in the hall of fame */

    const OPTIONS = [
        { key: 'format', name: 'Battle style', choices: [
            { id: 'doubles', name: 'Double Battle', text: 'Two against two, the way of Mt. Battle.' },
            { id: 'singles', name: 'Single Battle', text: 'One against one.' }] },
        { key: 'level', name: 'Level', choices: [
            { id: '50', name: 'Level 50', text: 'Everybody battles at level 50.' },
            { id: '100', name: 'Level 100', text: 'Everybody battles at level 100.' },
            { id: 'climb', name: 'Climbing', text: 'You stay at level 50. The trainers begin below you and end above you.' }] },
        { key: 'loss', name: 'After a loss', choices: [
            { id: 'zone', name: 'Back to camp', text: 'You go back to the first trainer of the zone.' },
            { id: 'end', name: 'One try', text: 'The first loss ends the climb.' }] },
        { key: 'size', name: 'Team size', choices: [
            { id: 'zone', name: 'As the zone says', text: 'Three Pokémon at the foot, four on the way, six near the top.' },
            { id: 'full', name: 'Always six', text: 'Six against six from the first battle on.' }] },
    ];

    let mountain = null, trainers = [];

    /* ---- the mountain ---- */

    function use(data) {
        mountain = data;
        trainers = [];
        data.zones.forEach((zone, z) => zone.trainers.forEach((one, k) => trainers.push({ one, zone, z, k })));
        return api;
    }

    async function load(base) {
        const answer = await fetch((base || '..') + '/own/hundred.json');
        if (!answer.ok) throw new Error('The trainers of Mt. Battle could not be read.');
        return use(await answer.json());
    }

    function at(n) {
        if (!mountain) throw new Error('OrreHundred has no data yet');
        const t = trainers[n - 1];
        if (!t) throw new RangeError('no trainer ' + n + ' on Mt. Battle');
        return t;
    }

    /* a value of the zone for one of its trainers: the master's own where there is one */
    const of = (zone, k, key) => (k === 9 && zone.master[key] !== undefined ? zone.master[key] : zone[key]);

    /* who stands at place n. hero: the player's own trainer, so that nobody meets himself up there */
    function trainer(n, hero) {
        const { one, zone, z, k } = at(n), who = one.twin && one.trainer === hero ? Object.assign({}, one, one.twin) : one;
        return {
            n, zone: z + 1, place: k + 1, name: who.name, class: who.class, trainer: who.trainer, theme: who.theme,
            master: k === 9, champion: n === SUMMIT, guest: !!who.guest,
            size: of(zone, k, 'size'), strength: of(zone, k, 'strength'), climb: of(zone, k, 'climb'),
            lines: { before: who.before, win: who.win, lose: who.lose },
        };
    }

    function zones(hero) {
        return mountain.zones.map((zone, z) => ({
            n: z + 1, name: zone.name, text: zone.text, look: zone.look, arena: zone.arena, first: z * 10 + 1, last: z * 10 + 10,
            size: zone.size, masterSize: of(zone, 9, 'size'), climb: zone.climb,
            trainers: zone.trainers.map((_, k) => trainer(z * 10 + k + 1, hero)),
        }));
    }

    /* a number from a few others, the same on every machine */
    function mix(...parts) {
        let h = 0x811c9dc5;
        for (const part of parts) for (let v = Number(part) >>> 0, i = 0; i < 4; i++, v >>>= 8) h = Math.imul(h ^ (v & 255), 0x01000193);
        h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
        return ((h ^ (h >>> 13)) & 0x7fffffff) || 1;
    }

    const FORMATS = ['doubles', 'singles'];

    /* a Pokemon of a trainer as a member of a team. Its efforts grow with the mountain; what it does in one style only stands in its field of that name */
    function member(raw, format, level, iv, effort) {
        const own = Object.assign({}, raw, raw[format]);
        for (const other of FORMATS) delete own[other];
        own.level = level;
        own.nature = own.nature || 'serious';
        own.evs = (own.evs || [0, 0, 0, 0, 0, 0]).map(v => Math.floor(v * effort / 400) * 4);
        const lows = own.low || [];
        own.ivs = [0, 1, 2, 3, 4, 5].map(i => (lows.includes(i) ? 0 : iv));
        delete own.low;
        return own;
    }

    /* everything about battle n: { format: 'doubles'|'singles', level: '50'|'100'|'climb', size: 'zone'|'full', hero: the player's own trainer } */
    function battle(n, how) {
        const { one, zone, k } = at(n), o = Object.assign({ format: 'doubles', level: '50', size: 'zone' }, how);
        const about = trainer(n, o.hero);
        const level = o.level === 'climb' ? of(zone, k, 'climb') : Number(o.level);
        const size = o.size === 'full' ? 6 : about.size;
        const order = o.format === 'singles' && one.singles ? one.singles : [0, 1, 2, 3, 4, 5];
        const chosen = order.slice(0, size);
        const team = chosen.map(i => member(one.team[i], o.format, level, of(zone, k, 'iv'), of(zone, k, 'effort')));
        const special = { mega: [], zmove: [], dynamax: [] };
        for (const what in one.special) chosen.forEach((i, slot) => { if (one.special[what].includes(i)) special[what].push(slot); });
        return Object.assign(about, {
            size, team, special, level, ownLevel: o.level === '100' ? 100 : OWN_LEVEL,
            arena: one.arena || of(zone, k, 'arena'), music: one.music || of(zone, k, 'music'),
        });
    }

    /* ---- the climb ---- */

    const copy = value => JSON.parse(JSON.stringify(value));

    const empty = () => ({ version: 1, run: null, met: '0'.repeat(SUMMIT), records: {}, hall: [], total: { battles: 0, wins: 0, losses: 0 } });

    /* what was saved, or an empty mountain where that cannot be read */
    function fix(save) {
        const fresh = empty();
        if (!save || typeof save !== 'object' || save.version !== 1) return fresh;
        const s = Object.assign(fresh, copy(save));
        if (typeof s.met !== 'string' || !/^[012]{100}$/.test(s.met)) s.met = empty().met;
        if (!s.records || typeof s.records !== 'object') s.records = {};
        if (!Array.isArray(s.hall)) s.hall = [];
        if (s.run && !(Array.isArray(s.run.team) && s.run.team.length === 6 && s.run.n >= 1 && s.run.n <= SUMMIT)) s.run = null;
        return s;
    }

    const choice = (key, id) => {
        const option = OPTIONS.find(o => o.key === key);
        return (option.choices.find(c => c.id === String(id)) || option.choices[0]).id;
    };

    /* climbs are compared with those of the same kind only */
    const kind = run => [run.format, run.level, run.loss, run.size].join('-');

    function record(save, run) {
        return save.records[kind(run)] || (save.records[kind(run)] = { climbs: 0, summits: 0, best: 0, streak: 0, seconds: 0, turns: 0, losses: 0 });
    }

    function sixOf(team) {
        if (!Array.isArray(team) || team.length !== 6) throw new Error('A climb needs six Pokémon.');
        return copy(team);
    }

    /* a new climb: { format, level, loss, size, team: six members, seed, now } */
    function start(save, how) {
        const s = fix(save);
        const run = { n: 1, team: sixOf(how.team), order: [0, 1, 2, 3, 4, 5], wins: 0, losses: 0, tries: 0, streak: 0, turns: 0, seconds: 0,
            seed: (how.seed >>> 0) || 1, began: how.now || 0, change: true, fighting: false };
        for (const { key } of OPTIONS) run[key] = choice(key, how[key]);
        s.run = run;
        record(s, run).climbs++;
        return s;
    }

    /* where the climb stands: null, or what the screen needs. `change`: another team may be taken; `again`: the last battle did not come to its end */
    function status(save, hero) {
        const run = save && save.run;
        if (!run) return null;
        const next = battle(run.n, Object.assign({}, run, { hero }));
        return {
            n: run.n, zone: next.zone, place: next.place, next, change: run.change, again: run.fighting, size: next.size, level: next.ownLevel,
            format: run.format, levels: run.level, loss: run.loss, sizes: run.size, wins: run.wins, losses: run.losses, streak: run.streak, tries: run.tries,
            turns: run.turns, seconds: run.seconds, team: run.order.map(i => run.team[i]), order: run.order.slice(), best: record(copy(save), run).best,
        };
    }

    function changed(save, change) {
        const s = fix(save);
        if (!s.run) throw new Error('No climb is going on.');
        change(s.run, s);
        return s;
    }

    function setTeam(save, team) {
        return changed(save, run => {
            if (!run.change) throw new Error('The team can be changed at the start of a zone.');
            run.team = sixOf(team);
            run.order = [0, 1, 2, 3, 4, 5];
        });
    }

    function setOrder(save, order) {
        return changed(save, run => {
            if (order.slice().sort().join() !== '0,1,2,3,4,5') throw new Error('The order must name each of the six once.');
            run.order = order.slice();
        });
    }

    const mark = (met, n, value) => (Number(met[n - 1]) >= value ? met : met.slice(0, n - 1) + value + met.slice(n));

    /* the battle begins: keep this at once, so that a climb goes on after a power cut */
    function begin(save) {
        return changed(save, (run, s) => {
            run.fighting = true;
            s.met = mark(s.met, run.n, 1);
        });
    }

    /* The battle is over: { winner: 0 the player | 1 | null, reason, turns, seconds, now }. Gives { save, event, n, zone, record }; event is
     *   next    won: the next trainer waits        zone    won against the zone's master: rest, and a new team if wanted
     *   summit  won against the champion           back    lost: at the start of the zone again
     *   over    lost: the climb has ended          again   nobody won: the same battle once more
     * record: this climb went further than any of its kind before it */
    function result(save, end) {
        let event = 'again', n = 0, better = false;
        const s = changed(save, (run, all) => {
            const best = record(all, run), won = end.winner === 0;
            n = run.n;
            run.fighting = false;
            run.tries++;
            run.turns += Math.max(0, Math.round(end.turns || 0));
            run.seconds += Math.max(0, Math.round(end.seconds || 0));
            if (end.winner !== 0 && end.winner !== 1) return;
            all.total.battles++;
            all.total[won ? 'wins' : 'losses']++;
            run.change = false;
            if (won) {
                run.wins++; run.streak++; run.tries = 0;
                all.met = mark(all.met, n, 2);
                better = n > best.best;
                best.best = Math.max(best.best, n);
                best.streak = Math.max(best.streak, run.streak);
                event = n === SUMMIT ? 'summit' : n % 10 === 0 ? 'zone' : 'next';
                if (event === 'summit') { reach(all, run, best, end.now || 0); return; }
                run.n++;
                run.change = event === 'zone';
            } else if (run.loss === 'end') {
                event = 'over';
                all.run = null;
            } else {
                event = 'back';
                run.losses++; run.streak = 0; run.tries = 0;
                run.n = Math.floor((n - 1) / 10) * 10 + 1;
                run.change = true;
            }
        });
        return { save: s, event, n, zone: Math.ceil(n / 10), record: better };
    }

    /* the summit: into the hall of fame, and the best numbers of climbs of this kind */
    function reach(all, run, best, now) {
        const quicker = !best.summits || run.seconds < best.seconds;
        best.losses = best.summits ? Math.min(best.losses, run.losses) : run.losses;
        best.turns = best.summits ? Math.min(best.turns, run.turns) : run.turns;
        if (quicker) best.seconds = run.seconds;
        best.summits++;
        all.hall.unshift({ when: now, format: run.format, level: run.level, loss: run.loss, size: run.size, losses: run.losses, turns: run.turns, seconds: run.seconds,
            team: run.order.map(i => { const { id, name, shiny, gender } = run.team[i]; return { id, name, shiny: !!shiny, gender }; }) });
        all.hall.length = Math.min(all.hall.length, HALL);
        all.run = null;
    }

    function giveUp(save) { return changed(save, (run, all) => { all.run = null; }); }

    function records(save) {
        const s = fix(save);
        return { met: s.met, beaten: s.met.split('2').length - 1, total: s.total, hall: s.hall,
            kinds: Object.keys(s.records).map(key => {
                const [format, level, loss, size] = key.split('-');
                return Object.assign({ format, level, loss, size }, s.records[key]);
            }) };
    }

    /* The next battle as the game takes it. who: { name, trainer } of the player; teams: OrreTeams, where the page has it not as a global */
    function toBattle(save, who, teams) {
        const run = save.run, b = battle(run.n, Object.assign({}, run, { hero: who.trainer })), form = (teams || root.OrreTeams).toBattle;
        const own = run.order.slice(0, b.size).map(i => Object.assign({}, run.team[i], { level: b.ownLevel }));
        return {
            tag: 'hundred', format: run.format, seed: mix(run.seed, run.n, run.losses, run.tries), arena: b.arena, bgm: b.music,
            names: [who.name, b.name.toUpperCase()].map(name => String(name || 'PLAYER').slice(0, 10)), trainers: [who.trainer, b.trainer], sides: ['human', 'cpu'],
            level: [0, b.strength], rules: { mega: true, zmove: true, dynamax: true, turnSeconds: 0 }, special: [null, b.special],
            teams: [own.map(form), b.team.map(form)],
        };
    }

    const api = { use, load, options: OPTIONS, teamRules: format => Object.assign({ format }, TEAM_RULES), zones, trainer, battle, empty, fix, start, status, setTeam, setOrder, begin, result, giveUp, records, toBattle };

    if (typeof module === 'object' && module.exports) module.exports = api; else root.OrreHundred = api;
})(typeof globalThis === 'object' ? globalThis : this);
