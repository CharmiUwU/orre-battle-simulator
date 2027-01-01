/* One sensible Pokémon for a battle: a written set of own/sets.json, or one made from its stats, its ability and the moves it can have.
 *
 *   OrreSets.make(id, { format, items, random, as, crystal, weather, fresh }) → a member, without a level
 *     items: ids that are taken · random: gives numbers from 0 to 1 · as: the Mega form it will take · crystal: it is to hold a Z-Crystal · weather: what the
 *     team brings (rain, sun, sand, snow, electric, grassy, psychic, misty, trickroom) · room: false when nobody is to bring Trick Room ·
 *     done: moves that somebody else of the team has and that are not needed twice · fresh: never a written set
 *   OrreSets.attacks(id, ability) → [{ id, type, kind, worth, value }] its attacks, the best first
 *
 * All judgements about moves, abilities and items here are our own. */
(function (root) {
  'use strict';
  const Data = typeof module === 'object' && module.exports ? require('./data.js') : root.OrreData;

  const words = text => text.trim().split(/\s+/);
  /* { 9: 'a b', 5: 'c' } → { a: 9, b: 9, c: 5 } */
  const rated = table => Object.fromEntries(Object.entries(table).flatMap(([mark, ids]) => words(ids).map(id => [id, Number(mark)])));
  const among = ids => { const all = new Set(words(ids)); return id => all.has(id); };

  // ---- attacks ----

  // what an attack is worth where power and accuracy tell too much or too little; 0: only for a set that is made around it
  const WORTH = rated({
    0: `hyperbeam gigaimpact blastburn hydrocannon frenzyplant rockwrecker roaroftime prismaticlaser meteorassault eternabeam solarbeam solarblade skyattack
      razorwind skullbash fly dig dive bounce freezeshock iceburn electroshot meteorbeam focuspunch shelltrap dreameater lastresort synchronoise snore
      falseswipe holdback selfdestruct explosion mistyexplosion finalgambit steelroller belch spitup fling naturalgift present trumpcard endeavor counter
      mirrorcoat metalburst comeuppance bide superfang naturesmadness ruination guillotine horndrill fissure sheercold zapcannon inferno dynamicpunch magnitude
      hiddenpower terablast secretpower rage struggle sonicboom dragonrage psywave smellingsalts wakeupslap payday beatup skydrop rollout iceball fakeout
      upperhand doomdesire burnup phantomforce shadowforce nuzzle rapidspin mortalspin seismictoss nightshade dragontail circlethrow clearsmog trick infestation
      whirlpool firespin sandtomb wrap bind clamp magmastorm snaptrap vitalthrow revenge payback pursuit assurance covet thief pluck bugbite incinerate round
      echoedvoice grasspledge firepledge waterpledge zippyzap`,
    30: 'storedpower powertrip',
    45: 'watershuriken flail reversal acrobatics uproar',
    60: 'futuresight electroball blizzard',
    65: 'superfang hardpress crushgrip wringout lowkick grassknot',
    75: 'suckerpunch',
    85: 'outrage petaldance thrash ragingfury firstimpression beakblast highjumpkick',
    90: 'freezedry',
    95: 'steelbeam chloroblast mindblown superpower',
    98: 'knockoff',
    99: 'frustration',
    100: 'dragondarts tachyoncutter return ragefist thousandarrows',
    105: 'overheat leafstorm dracometeor psychoboost fleurcannon lastrespects',
    112: 'closecombat headsmash tripleaxel surgingstrikes',
    130: 'populationbomb',
  });
  const OWN_PRICE = among(`overheat leafstorm dracometeor psychoboost fleurcannon superpower closecombat vcreate hammerarm armorcannon makeitrain headlongrush spinout
    dragonascent hyperspacefury`);
  const PIVOT = among('uturn voltswitch flipturn'), PULSE = among('aurasphere darkpulse dragonpulse originpulse terrainpulse waterpulse');
  const SLOWS = among('icywind electroweb'), WEAKENS = among('snarl breakingswipe strugglebug spiritbreak lunge skittersmack mysticalfire chillingwater');
  const LIKE_FORM = among('judgment multiattack revelationdance'), LIKE_MASK = among('ivycudgel ragingbull');
  const NORMAL_BECOMES = { aerilate: 'flying', pixilate: 'fairy', refrigerate: 'ice', galvanize: 'electric' };
  const STRONGER = {      // ability → [which attacks, how much]
    technician: [m => m.power <= 60 && m.power > 1, 1.5], sheerforce: [m => m.side > 0, 1.3], ironfist: [m => m.flags.includes('punch'), 1.2],
    strongjaw: [m => m.flags.includes('bite'), 1.5], sharpness: [m => m.flags.includes('slicing'), 1.5], toughclaws: [m => m.flags.includes('contact'), 1.3],
    megalauncher: [m => PULSE(m.id), 1.5], punkrock: [m => m.flags.includes('sound'), 1.3], reckless: [m => m.drain < 0, 1.2],
    steelworker: [m => m.type === 'steel', 1.5], waterbubble: [m => m.type === 'water', 2], transistor: [m => m.type === 'electric', 1.3],
    dragonsmaw: [m => m.type === 'dragon', 1.5], fairyaura: [m => m.type === 'fairy', 1.33], darkaura: [m => m.type === 'dark', 1.33],
    hugepower: [m => m.kind === 'physical', 2], purepower: [m => m.kind === 'physical', 2], gorillatactics: [m => m.kind === 'physical', 1.5],
    hustle: [m => m.kind === 'physical', 1.2], guts: [m => m.kind === 'physical', 1.4], toxicboost: [m => m.kind === 'physical', 1.4],
    contrary: [m => OWN_PRICE(m.id), 1.4], orichalcumpulse: [m => m.kind === 'physical', 1.3], hadronengine: [m => m.kind === 'special', 1.3],
  };
  const WEATHER_OF = {
    drizzle: 'rain', primordialsea: 'rain', drought: 'sun', desolateland: 'sun', orichalcumpulse: 'sun', sandstream: 'sand', sandspit: 'sand', snowwarning: 'snow',
    electricsurge: 'electric', hadronengine: 'electric', grassysurge: 'grassy', psychicsurge: 'psychic', mistysurge: 'misty',
  };
  const AIR = {           // weather or terrain → type or attack → how much
    rain: { water: 1.5, fire: 0.5, thunder: 1.43, hurricane: 1.43, electroshot: 'full', weatherball: 2 },
    sun: { fire: 1.5, water: 0.5, solarbeam: 'full', solarblade: 'full', weatherball: 2 }, sand: { weatherball: 2 }, snow: { blizzard: 1.83, weatherball: 2 },
    electric: { electric: 1.3, risingvoltage: 2 }, grassy: { grass: 1.3, grassyglide: 1.4, earthquake: 0.5 }, psychic: { psychic: 1.3, expandingforce: 1.5 },
    misty: { dragon: 0.5 },
  };
  const BALL_TYPE = { rain: 'water', sun: 'fire', sand: 'rock', snow: 'ice' };

  function typeOf(m, s, ability, weather) {
    if (LIKE_FORM(m.id)) return s.types[0];
    if (LIKE_MASK(m.id)) return s.types[s.types.length - 1];
    if (m.id === 'weatherball' && BALL_TYPE[weather]) return BALL_TYPE[weather];
    if (ability === 'liquidvoice' && m.flags.includes('sound')) return 'water';
    return m.type === 'normal' && NORMAL_BECOMES[ability] ? NORMAL_BECOMES[ability] : m.type;
  }

  function worthOf(m, s, ability, weather, format) {
    let worth = m.id in WORTH ? WORTH[m.id] : null;
    const air = AIR[weather] && AIR[weather][m.id];
    if (air === 'full') worth = m.power;
    else if (m.id === 'heavyslam' || m.id === 'heatcrash') worth = s.weight >= 200 ? 100 : s.weight >= 120 ? 75 : 0;
    else if (m.id === 'gyroball') worth = s.stats[5] <= 40 ? 105 : 0;
    else if (worth === null) {
      const many = m.hits ? (m.hits[0] === m.hits[1] ? m.hits[0] : ability === 'skilllink' ? 5 : 3.1) : 1;
      const aim = ability === 'noguard' || !m.accuracy ? 1 : Math.min(1, m.accuracy / 100 * (ability === 'compoundeyes' ? 1.3 : 1));
      worth = m.power * many * aim;
    }
    if (m.id === 'facade' && (ability === 'guts' || ability === 'toxicboost')) worth = 130;
    if (!worth) return 0;
    if (typeof air === 'number') worth *= air;
    if (AIR[weather] && AIR[weather][m.type]) worth *= AIR[weather][m.type];
    if (STRONGER[ability] && STRONGER[ability][0](m)) worth *= STRONGER[ability][1];
    else if (m.side >= 20) worth += Math.min(m.side, 50) * (ability === 'serenegrace' ? 0.4 : 0.15);
    if (NORMAL_BECOMES[ability] && m.type === 'normal') worth *= 1.2;
    if (m.drain) worth += m.drain > 0 ? m.drain * 0.2 : ability === 'rockhead' || ability === 'magicguard' ? 0 : m.drain * 0.25;
    if (format === 'doubles') {
      if (m.target === 'foes') worth *= 1.35;
      if (m.target === 'others') worth *= 0.95;
      if (SLOWS(m.id)) worth += 25;
      if (WEAKENS(m.id)) worth += 10;
    } else if (PIVOT(m.id)) worth += 18;
    return worth;
  }

  // results that are asked for again and again; they go when other data come
  let memory = new Map(), memoryOf = null;
  function remembered(key, make) {
    if (memoryOf !== Data.species('pikachu')) { memory = new Map(); memoryOf = Data.species('pikachu'); }
    if (!memory.has(key)) memory.set(key, make());
    return memory.get(key);
  }

  /* the attacks a Pokémon can have, the best first: worth is that of the attack, value also counts its type and the stats of the user */
  const attacks = (id, ability, o = {}) => remembered([id, ability, o.as, o.weather, o.format].join(' '), () => {
    const s = Data.species(o.as || id), st = s.stats, best = Math.max(st[1], st[3]), all = [];
    for (const known of Data.learnset(id)) {
      const m = Data.move(known);
      if (!m || m.kind === 'status') continue;
      const worth = worthOf(m, s, ability, o.weather, o.format);
      if (!worth) continue;
      const type = typeOf(m, s, ability, o.weather), own = s.types.includes(type) || ability === 'protean' || ability === 'libero';
      const stat = m.id === 'foulplay' ? 0.9 * Math.max(95, best * 0.75) : m.id === 'bodypress' ? st[2] : m.kind === 'physical' ? st[1] : st[3];
      const value = worth * stat / 100 * (own ? (ability === 'adaptability' ? 2 : 1.5) : 1);
      all.push({ id: known, type, kind: m.kind, worth, value, own, priority: m.priority, target: m.target });
    }
    return all.sort((a, b) => b.value - a.value || (a.id < b.id ? -1 : 1));
  });

  // what the attacks have to hit: the types of all Pokémon that do not evolve, with how many have them, and what each attacking type does to them
  const opponents = () => remembered('opponents', () => {
    const count = new Map();
    for (const [, s] of Data.list('species')) {
      const types = s.types.join(' ');
      if (!s.kind && !s.evolves) count.set(types, (count.get(types) || 0) + 1);
    }
    const all = [...count].sort((a, b) => (a[0] < b[0] ? -1 : 1)), types = all.map(([text]) => text.split(' ')), hits = { many: all.map(x => x[1]) };
    for (const type of Data.types) hits[type] = types.map(other => Data.effect(type, other));
    hits.freezedry = types.map(other => (other.includes('water') ? 4 : 1) * Data.effect('ice', other));
    return hits;
  });

  /* chooses attacks one after the other: each time the one that adds most against all types */
  function cover(from, many, random, already = []) {
    const foes = opponents(), best = foes.many.map(() => 0), taken = already.slice();
    const pool = from.map(a => Object.assign({}, a, { shaken: a.value * (0.85 + random() * 0.3), hits: foes[a.id] || foes[a.type] }));
    const use = a => { for (let i = 0; i < best.length; i++) best[i] = Math.max(best[i], a.shaken * a.hits[i]); };
    for (const a of pool) if (already.some(b => b.id === a.id)) use(a);
    while (taken.length < many + already.length) {
      let top = null, most = 0;
      for (const a of pool) {
        if (taken.some(b => b.id === a.id || (b.type === a.type && (b.kind === a.kind || !a.own) && a.priority <= 0))) continue;
        let gain = 0;
        for (let i = 0; i < best.length; i++) { const more = a.shaken * a.hits[i] - best[i]; if (more > 0) gain += more * foes.many[i]; }
        if (!taken.length && !a.own) gain *= 0.7;
        if (gain > most) { top = a; most = gain; }
      }
      if (!top) break;
      taken.push(top);
      use(top);
    }
    return taken.slice(already.length);
  }

  // ---- everything else a Pokémon can do ----

  const RECOVER = rated({
    10: 'recover roost softboiled milkdrink slackoff shoreup healorder strengthsap', 8: 'synthesis moonlight morningsun lunarblessing junglehealing', 3: 'painsplit',
  });
  const SETUP = {
    physical: rated({
      10: 'dragondance shiftgear victorydance shellsmash', 9: 'swordsdance noretreat clangoroussoul tidyup', 7: 'coil filletaway bulkup', 4: 'curse',
      2: 'honeclaws growth',
    }),
    special: rated({ 10: 'quiverdance tailglow shellsmash', 9: 'nastyplot clangoroussoul takeheart', 8: 'calmmind', 3: 'growth' }),
  };
  const FASTER = among('dragondance shiftgear victorydance shellsmash quiverdance clangoroussoul noretreat tidyup filletaway');
  const HELP = {
    singles: rated({
      10: 'stealthrock spore', 9: 'stickyweb partingshot', 8: 'spikes willowisp leechseed revivalblessing',
      7: 'thunderwave toxic glare rapidspin mortalspin encore nuzzle', 6: 'defog taunt yawn',
      5: 'toxicspikes sleeppowder lovelykiss haze healbell roar whirlwind', 4: 'aromatherapy memento destinybond trick',
    }),
    doubles: rated({
      10: 'fakeout spore followme ragepowder', 9: 'tailwind partingshot', 8: 'willowisp trickroom sleeppowder decorate revivalblessing',
      7: 'encore taunt thunderwave', 6: 'helpinghand yawn lunarblessing junglehealing icywind electroweb snarl',
      5: 'wideguard healpulse reflect lightscreen nuzzle glare', 4: 'coaching lifedew leechseed',
    }),
  };
  // only one move of each of these lines
  const ONE_OF = ['spore sleeppowder lovelykiss yawn willowisp thunderwave toxic glare nuzzle', 'stealthrock stickyweb toxicspikes', 'rapidspin defog mortalspin',
    'uturn voltswitch flipturn partingshot', 'healbell aromatherapy', 'roar whirlwind haze', 'tailwind trickroom icywind electroweb', 'followme ragepowder',
    'encore taunt', 'memento destinybond', 'fakeout firstimpression'].map(among);
  const clash = (a, b) => ONE_OF.some(line => line(a) && line(b));
  const NOT_IN_DOUBLES = among(`stealthrock spikes toxicspikes stickyweb roar whirlwind dragontail circlethrow teleport rapidspin defog mortalspin healbell aromatherapy
    wish futuresight batonpass sleeptalk rest courtchange memento toxic`);
  const SHIELDS = words('burningbulwark spikyshield banefulbunker kingsshield silktrap obstruct protect');
  const SHIELD = among('protect detect spikyshield kingsshield banefulbunker silktrap burningbulwark obstruct endure');

  // ---- abilities ----

  const ABILITY = rated({
    10: `hugepower purepower intimidate drought drizzle sandstream snowwarning levitate magicbounce speedboost multiscale shadowshield regenerator protean libero
      adaptability magicguard prankster beastboost electricsurge grassysurge psychicsurge mistysurge poisonheal shadowtag arenatrap contrary aerilate pixilate
      refrigerate galvanize furcoat icescales imposter gorillatactics goodasgold purifyingsalt`,
    8: `technician sheerforce moldbreaker toughclaws strongjaw sharpness megalauncher ironfist guts unaware thickfat waterabsorb voltabsorb stormdrain lightningrod
      flashfire sapsipper moxie sturdy noguard serenegrace magnetpull tintedlens skilllink solidrock filter naturalcure clearbody unburden simple trace competitive
      defiant infiltrator reckless rockhead waterbubble fluffy roughskin ironbarbs triage dancer punkrock mirrorarmor stamina steelworker toxicdebris supremeoverlord
      armortail queenlymajesty dazzling download analytic compoundeyes quickfeet toxicboost flareboost merciless stakeout innerfocus scrappy motordrive dryskin
      bulletproof overcoat soundproof wonderguard corrosion galewings eartheater windrider wellbakedbody opportunist berserk justified protosynthesis quarkdrive`,
    5: `flamebody static poisonpoint effectspore poisontouch cursedbody pressure hydration shedskin marvelscale battlearmor shellarmor hustle weakarmor overgrow blaze
      torrent swarm cutecharm rattled synchronize harvest gluttony cheekpouch sniper superluck telepathy friendguard`,
    1: 'swiftswim chlorophyll sandrush slushrush surgesurfer sandforce solarpower flowergift sandveil snowcloak icebody raindish leafguard grasspelt',
    0: `truant slowstart defeatist stall klutz normalize runaway honeygather illuminate forecast heavymetal lightmetal healer anticipation forewarn frisk keeneye plus
      minus symbiosis receiver powerofalchemy tangledfeet bigpecks rivalry damp limber oblivious owntempo insomnia vitalspirit magmaarmor waterveil immunity
      stickyhold suctioncups hypercutter whitesmoke earlybird aftermath innardsout pickup stench unnerve gooey tanglinghair angerpoint steadfast telepathy aromaveil
      sweetveil flowerveil colorchange moody`,
  });
  const FITS_WEATHER = {
    swiftswim: 'rain', raindish: 'rain', hydration: 'rain', chlorophyll: 'sun', solarpower: 'sun', flowergift: 'sun', leafguard: 'sun', harvest: 'sun',
    protosynthesis: 'sun', sandrush: 'sand', sandforce: 'sand', sandveil: 'sand', slushrush: 'snow', snowcloak: 'snow', icebody: 'snow', surgesurfer: 'electric',
    quarkdrive: 'electric', grasspelt: 'grassy',
  };

  function abilityFor(s, o) {
    const fits = id => o.weather && (FITS_WEATHER[id] === o.weather || WEATHER_OF[id] === o.weather);
    const rate = id => (fits(id) ? 12 : id in ABILITY ? ABILITY[id] : 3) + (o.format === 'doubles' && id === 'intimidate' ? 1 : 0);
    return s.abilities.filter(Boolean).map(id => [id, rate(id) + o.random() * 2.5]).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  }

  // ---- what it holds ----

  const OWN_ITEM = {
    pikachu: 'lightball', marowak: 'thickclub', marowakalola: 'thickclub', farfetchd: 'stick', farfetchdgalar: 'stick', sirfetchd: 'stick', ditto: 'choicescarf',
    latias: 'souldew', latios: 'souldew',
  };
  const TYPE_ITEM = {
    normal: 'silkscarf', fire: 'charcoal', water: 'mysticwater', electric: 'magnet', grass: 'miracleseed', ice: 'nevermeltice', fighting: 'blackbelt',
    poison: 'poisonbarb', ground: 'softsand', flying: 'sharpbeak', psychic: 'twistedspoon', bug: 'silverpowder', rock: 'hardstone', ghost: 'spelltag',
    dragon: 'dragonfang', dark: 'blackglasses', steel: 'metalcoat',
  };
  const SHIELD_BERRY = {
    fire: 'occaberry', water: 'passhoberry', electric: 'wacanberry', grass: 'rindoberry', ice: 'yacheberry', fighting: 'chopleberry', poison: 'kebiaberry',
    ground: 'shucaberry', flying: 'cobaberry', psychic: 'payapaberry', bug: 'tangaberry', rock: 'chartiberry', ghost: 'kasibberry', dragon: 'habanberry',
    dark: 'colburberry', steel: 'babiriberry', fairy: 'roseliberry',
  };
  const TYPE_OF = Object.fromEntries(Object.entries(TYPE_ITEM).map(([type, item]) => [item, type]));
  // moves that are no loss with an item that allows only one, and what some items wait for
  const LEAVES = among('trick switcheroo partingshot memento healingwish transform');
  const WAITS_FOR = {
    throatspray: move => move.flags.includes('sound'), loadeddice: move => (move.hits || [0, 0])[1] > 4,
    powerherb: move => among('meteorbeam electroshot geomancy solarbeam solarblade')(move.id),
    whiteherb: move => among('shellsmash closecombat superpower leafstorm overheat dracometeor makeitrain armorcannon headlongrush')(move.id),
  };
  // attacks that are only good in one weather or terrain
  const WAITS_IN = {
    blizzard: 'snow', thunder: 'rain', solarbeam: 'sun', solarblade: 'sun', expandingforce: 'psychic', grassyglide: 'grassy', risingvoltage: 'electric',
  };
  const ORBS = ['flameorb', 'toxicorb'];
  // what lets a weather or a terrain last longer, and the moves that bring one
  const LONGER = {
    rain: 'damprock', sun: 'heatrock', sand: 'smoothrock', snow: 'icyrock', electric: 'terrainextender', grassy: 'terrainextender', psychic: 'terrainextender',
    misty: 'terrainextender',
  };
  const BRINGS = {
    raindance: 'rain', sunnyday: 'sun', sandstorm: 'sand', snowscape: 'snow', chillyreception: 'snow', electricterrain: 'electric', grassyterrain: 'grassy',
    psychicterrain: 'psychic', mistyterrain: 'misty',
  };
  const ROCKS = new Set(Object.values(LONGER));
  /* does the item do something for these moves, and do all of them work with it? */
  function suits(item, moves, ability) {
    const all = moves.map(id => Data.move(id)), hits = all.filter(move => move.kind !== 'status');
    if (ROCKS.has(item)) return LONGER[WEATHER_OF[ability]] === item || moves.some(id => LONGER[BRINGS[id]] === item);
    if (item === 'loadeddice' && ability === 'skilllink') return false;
    if (item === 'lightclay') return moves.includes('auroraveil') || (moves.includes('reflect') && moves.includes('lightscreen'));
    if (item === 'assaultvest') return hits.length === all.length;
    if (moves.includes('facade') && !ORBS.includes(item)) return false;
    if (/^choice/.test(item)) return !moves.includes('fakeout') && all.every(move => move.kind !== 'status' || LEAVES(move.id));
    if (TYPE_OF[item]) return hits.some(move => move.type === TYPE_OF[item]);
    return !WAITS_FOR[item] || all.some(WAITS_FOR[item]);
  }

  const PLAIN = { leftovers: 2.5, sitrusberry: 2.4, lumberry: 2.3, expertbelt: 1.5, clearamulet: 1.4, scopelens: 1, shellbell: 0.5, brightpowder: 0.4, quickclaw: 0.3 };

  function itemFor(p, o) {
    const { s, role, moves, ability, kinds, worst } = p, doubles = o.format === 'doubles', wishes = [];
    const has = (...ids) => ids.some(id => moves.includes(id)), only = moves.every(id => Data.move(id).kind !== 'status');
    const wish = (item, mark) => wishes.push([item, mark + o.random() * 3]);
    const frail = s.stats[0] + s.stats[2] + s.stats[4] < 215, pivot = moves.some(PIVOT), rocks = Data.effect('rock', s.types), slow = s.stats[5] < 60;
    const many = moves.some(id => (Data.move(id).hits || [0, 0])[1] === 5), held = p.attack === 'physical' ? 'choiceband' : 'choicespecs';
    if (OWN_ITEM[p.id]) wish(OWN_ITEM[p.id], 20);
    if (s.evolves) wish('eviolite', 16);
    if (ability === 'poisonheal' || ability === 'toxicboost') wish('toxicorb', 20);
    if (ability === 'guts' || ability === 'flareboost') wish('flameorb', 18);
    if (ability === 'protosynthesis' || ability === 'quarkdrive') wish('boosterenergy', 12);
    if (has('shellsmash')) wish('whiteherb', 11);
    if (has('reflect') && has('lightscreen')) wish('lightclay', 18);
    if (has('trick')) { wish('choicescarf', 14); wish(held, 13); }
    if (WEATHER_OF[ability] && role !== 'attacker') wish(LONGER[WEATHER_OF[ability]], 9);
    if (many) wish('loadeddice', ability === 'skilllink' ? 0 : 11);
    if (ability === 'ironfist') wish('punchingglove', 9);
    if (moves.some(id => Data.move(id).flags.includes('sound') && Data.move(id).kind === 'special')) wish('throatspray', 7);
    if (ability === 'unburden' || has('acrobatics')) wish(doubles ? 'sitrusberry' : 'normalgem', 8);
    if (role === 'attacker') {
      if (only && !has('fakeout')) {
        const run = s.stats[5] >= 60 && s.stats[5] <= 108 && o.weather !== 'trickroom';
        if (kinds.size === 1 || pivot) wish(held, 8);
        if (run) wish('choicescarf', 8);
        if (!frail && !doubles) wish('assaultvest', slow ? 9 : 6);
        if (!frail && doubles) wish('assaultvest', 9);
      }
      wish('lifeorb', ability === 'sheerforce' || ability === 'magicguard' ? 14 : 8.5);
      wish(TYPE_ITEM[p.main], 5);
      wish('expertbelt', moves.filter(id => Data.move(id).kind !== 'status').length > 3 ? 5.5 : 3);
      if (frail && ability !== 'sturdy') wish('focussash', doubles ? 9 : 7.5);
      if (moves.some(id => SETUP.physical[id] || SETUP.special[id])) {
        wish('lumberry', 6.5);
        if (!frail && worst[1] < 4 && Math.min(s.stats[2], s.stats[4]) >= 75) wish('weaknesspolicy', 5);
      }
    } else {
      wish(s.types.includes('poison') ? 'blacksludge' : 'leftovers', 9);
      wish('leftovers', 8);
      if (s.stats[2] >= 85 && !doubles) wish('rockyhelmet', 8);
      if (doubles) {
        wish('mentalherb', has('trickroom', 'tailwind', 'followme', 'ragepowder') ? 8.5 : 2);
        wish('safetygoggles', 5.5);
        wish('covertcloak', 5.5);
        wish('rockyhelmet', has('followme', 'ragepowder') ? 8.5 : 4);
      }
      if (frail && ability !== 'sturdy') wish('focussash', 9);
      wish('sitrusberry', doubles ? 9 : 6);
    }
    if (!doubles && rocks >= 2) wish('heavydutyboots', rocks > 2 ? 13 : 8);
    if (worst && worst[1] >= 4) wish(worst[0] === 'ground' ? 'airballoon' : SHIELD_BERRY[worst[0]], doubles ? 7.5 : 5);
    for (const [item, mark] of Object.entries(PLAIN)) wishes.push([item, mark]);
    wishes.push([p.attack === 'physical' ? 'muscleband' : 'wiseglasses', 1.4]);
    const fits = item => item && Data.item(item) && !o.items.has(item) && (item !== 'assaultvest' || only) && (item !== 'blacksludge' || s.types.includes('poison'));
    const sorted = wishes.filter(w => fits(w[0])).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return sorted.length ? sorted[0][0] : null;
  }

  /* the Z-Crystal for its best attack that is not free of use with it, or for the one move only it has */
  function crystalFor(p, o) {
    const fits = Data.list('items').filter(([id, it]) => it.group === 'crystal' && !o.items.has(id));
    const own = fits.find(([, it]) => it.move && p.moves.includes(it.move) && (!it.for || it.for.includes(p.id)));
    if (own) return own[0];
    const worth = m => m.power * (p.s.types.includes(m.type) ? 1.5 : 1);
    const strong = p.moves.map(id => Data.move(id)).filter(m => m.kind !== 'status' && m.power > 1).map(m => [m, worth(m)])
      .sort((a, b) => b[1] - a[1] || (a[0].id < b[0].id ? -1 : 1));
    const typed = strong.length && fits.find(([, it]) => it.type === strong[0][0].type);
    return typed ? typed[0] : null;
  }

  // ---- a set of its own making ----

  /* the kinds of the attacks that need the user's own Attack or Sp. Atk */
  const OTHER_STAT = among('foulplay bodypress superfang naturesmadness ruination seismictoss nightshade metalburst counter mirrorcoat comeuppance endeavor');
  const kindsOf = moves => new Set(moves.filter(id => !OTHER_STAT(id)).map(id => Data.move(id).kind).filter(kind => kind !== 'status'));

  const NATURES = {
    physical: { fast: 'jolly', strong: 'adamant', slow: 'brave' }, special: { fast: 'timid', strong: 'modest', slow: 'quiet' },
    both: { fast: 'naive', strong: 'mild', slow: 'quiet' },
  };
  const IMMUNE = {
    levitate: 'ground', eartheater: 'ground', flashfire: 'fire', wellbakedbody: 'fire', waterabsorb: 'water', stormdrain: 'water', dryskin: 'water',
    voltabsorb: 'electric', lightningrod: 'electric', motordrive: 'electric', sapsipper: 'grass',
  };

  function weakest(s, ability) {
    return Data.types.map(type => [type, type === IMMUNE[ability] ? 0 : Data.effect(type, s.types)]).reduce((a, b) => (b[1] > a[1] ? b : a));
  }

  function made(id, o) {
    const base = Data.species(id), s = o.as ? Data.species(o.as) : base, st = s.stats, random = o.random, doubles = o.format === 'doubles';
    const known = new Set(Data.learnset(id)), moves = [], can = move => known.has(move) && !moves.includes(move) && mayBring(move, o);
    const start = abilityFor(base, o), ability = o.as ? s.abilities[0] : start, weather = o.weather || WEATHER_OF[ability];
    const list = attacks(id, ability, { as: o.as, weather, format: o.format });
    const best = kind => list.filter(a => a.kind === kind && a.own).concat(list.filter(a => a.kind === kind)).slice(0, 3)
      .reduce((sum, a, i) => sum + a.value / (i + 1), 0);
    const physical = best('physical'), special = best('special'), attack = physical >= special ? 'physical' : 'special', power = Math.max(physical, special) / 2.2;
    const bulk = Math.sqrt(st[0] * (st[2] + st[4]) / 2), slow = o.weather === 'trickroom' || st[5] < 55;
    // attacks of the other kind count less, as the efforts go into one; two of them do not ask for the user's own stat
    const fit = list.filter(a => a.id === 'foulplay' || a.id === 'bodypress' || a.kind === attack || a.value * 0.72 > 0.62 * power * 1.3)
      .map(a => (a.kind === attack ? a : Object.assign({}, a, { value: a.value * 0.72 })));
    const good = fit.filter(a => a.value > 0.4 * Math.max(...fit.map(b => b.value)));
    const add = move => { if (moves.length < 4 && !moves.includes(move)) moves.push(move); };
    const choose = table => {
      const open = Object.keys(table).filter(m => can(m) && !moves.some(b => clash(m, b))).map(m => [m, table[m] + random() * 3]);
      return open.length ? open.reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a))[0] : null;
    };
    const ups = SETUP[attack], up = choose(ups), heal = choose(RECOVER);
    const support = Object.keys(HELP[o.format]).filter(can).reduce((sum, m) => sum + (HELP[o.format][m] >= 8 ? 2 : 1), 0);
    const attacker = power * (st[5] >= 80 ? 1.15 : 1) + random() * 14 > 78 + (support > 5 ? 10 : 0) || bulk < 62;
    const role = attacker ? 'attacker' : 'helper';
    if (o.must) add(o.must);

    if (role === 'attacker') {
      const sure = up && (ups[up] >= 7 || (ups[up] === 4 && slow)) && random() < (FASTER(up) ? 0.8 : 0.45);
      const shield = (ability === 'poisonheal' || (doubles && random() < 0.75)) && SHIELDS.find(can);
      const run = !sure && !slow && st[5] < 95 && !doubles && words('agility rockpolish autotomize').find(can);
      if (sure) add(up); else if (run && random() < 0.35) add(run);
      if (shield) add(shield);
      if (!sure && doubles && known.has('fakeout') && random() < 0.6) add('fakeout');
      if (!sure && !doubles && heal && RECOVER[heal] >= 8 && bulk > 80 && random() < 0.5) add(heal);
      const quick = good.filter(a => a.priority > 0 && a.worth >= 40).sort((a, b) => b.value - a.value || (a.id < b.id ? -1 : 1))[0];
      const first = cover(good.filter(a => a.priority <= 0), Math.min(2, 4 - moves.length), random);
      first.forEach(a => add(a.id));
      if (quick && moves.length < 4 && random() < (st[5] < 90 ? 0.75 : 0.35)) add(quick.id);
      const help = choose(HELP[o.format]);
      if (help && moves.length === 3 && !sure && HELP[o.format][help] >= 7 && random() < 0.3) add(help);
      cover(good, 4 - moves.length, random, list.filter(a => moves.includes(a.id))).forEach(a => add(a.id));
      // better something useful than an attack that hurts nobody
      for (const move of [up, SHIELDS.find(can), heal, choose(HELP[o.format]), 'substitute']) if (move && can(move) && !moves.some(b => clash(b, move))) add(move);
    } else {
      const shield = doubles && random() < 0.6 && SHIELDS.find(can);
      if (heal && RECOVER[heal] >= 8 && random() < (doubles ? 0.5 : 0.95)) add(heal);
      for (let i = 0; i < 2; i++) { const help = choose(HELP[o.format]); if (help) add(help); }
      if (shield) add(shield);
      cover(fit, Math.min(heal ? 1 : 2, 4 - moves.length), random).forEach(a => add(a.id));
      if (moves.length < 4 && !doubles && !heal && known.has('protect') && moves.some(among('toxic leechseed willowisp'))) add('protect');
      const more = choose(HELP[o.format]);
      if (more && moves.length < 4 && random() < 0.6) add(more);
      cover(fit, 4 - moves.length, random, list.filter(a => moves.includes(a.id))).forEach(a => add(a.id));
      while (moves.length < 4) { const last = choose(HELP[o.format]) || choose({ protect: 1, substitute: 1 }); if (!last) break; add(last); }
    }
    for (const a of list) add(a.id);
    for (const move of known) add(move);
    moves.splice(0, 4, ...armed(moves, list));

    const kinds = kindsOf(moves);
    const main = (list.find(a => moves.includes(a.id)) || { type: s.types[0] }).type;
    const p = { id, s, role, moves, ability, attack, kinds, worst: weakest(s, ability), main };
    return finish(p, start, o);
  }

  /* efforts, nature, values and item for the moves p.moves */
  function finish(p, ability, o) {
    const st = p.s.stats, room = o.weather === 'trickroom', mixed = p.kinds.size > 1, main = p.attack === 'physical' ? 1 : 3;
    const evs = [0, 0, 0, 0, 0, 0], ivs = [31, 31, 31, 31, 31, 31];
    let nature;
    if (p.role === 'attacker') {
      const pace = room ? 'slow' : st[5] >= 68 ? 'fast' : 'strong';
      nature = NATURES[mixed ? 'both' : p.attack][pace === 'fast' && st[5] < 82 && !mixed && o.random() < 0.5 ? 'strong' : pace];
      evs[main] = 252;
      evs[pace === 'fast' ? 5 : 0] = 252;
      evs[pace === 'fast' ? 0 : 4] = 4;
    } else {
      const press = p.moves.includes('bodypress'), side = press || st[2] >= st[4] ? 2 : 4, blunt = !p.kinds.has('physical');
      nature = room ? (side === 2 ? 'relaxed' : 'sassy') : side === 2 ? (blunt ? 'bold' : 'impish') : blunt ? 'calm' : 'careful';
      evs[0] = 252;
      evs[side] = 252;
      evs[6 - side] = 4;
    }
    if (!p.kinds.has('physical')) ivs[1] = 0;
    if (room || p.moves.includes('gyroball')) ivs[5] = 0;
    const needs = Data.species(p.id).needs, stone = o.as && (Data.species(p.id).mega || []).find(m => m.id === o.as);
    const item = needs || (stone && stone.stone) || (o.crystal && crystalFor(p, o)) || itemFor(p, o);
    return { id: p.id, item, ability, nature, moves: p.moves.slice(0, 4), evs, ivs };
  }

  // ---- written sets ----

  // the same nature with the other loss, for somebody whose attacks all need what it takes
  const OTHER_LOSS = { bold: 'impish', impish: 'bold', calm: 'careful', careful: 'calm', timid: 'jolly', jolly: 'timid' };

  const one = (value, random) => (Array.isArray(value) ? value[Math.floor(random() * value.length)] : value);
  const isDone = (move, o) => !!o.done && o.done.includes(move);
  // (who waits for Trick Room does not make itself faster)
  const mayBring = (move, o) => (move !== 'trickroom' || o.room !== false) && !(o.weather === 'trickroom' && FASTER(move)) && !isDone(move, o);

  /* what itemFor() wants to know about a written set */
  function about(id, moves, ability, evs) {
    const s = Data.species(id), hits = moves.map(m => Data.move(m)).filter(m => m.kind !== 'status');
    return {
      id, s, moves, ability, role: evs[0] > 200 && evs[1] + evs[3] < 200 ? 'helper' : 'attacker', attack: evs[1] >= evs[3] ? 'physical' : 'special',
      kinds: new Set(hits.map(m => m.kind)), worst: weakest(s, ability), main: (hits[0] || { type: s.types[0] }).type,
    };
  }

  /* of the abilities of a set one that waits for this weather, otherwise one that needs none */
  function abilityOf(set, s, o) {
    const all = [].concat(set.ability || []), own = set.moves.flat().map(move => BRINGS[move]), air = id => FITS_WEATHER[id];
    const now = all.filter(id => air(id) && (air(id) === o.weather || own.includes(air(id)))), free = all.filter(id => !air(id));
    return now.length ? one(now, o.random) : free.length ? one(free, o.random) : abilityFor(s, o);
  }

  /* the kind of attacks a nature makes weaker */
  const lostBy = nature => ({ 1: 'physical', 3: 'special' })[Data.nature(nature).down];
  const orAll = (some, all) => (some.length ? some : all);
  /* of these attacks those that do not need what the nature lowers */
  const fitting = (list, nature) => orAll(list.filter(a => a.kind !== lostBy(nature) || OTHER_STAT(a.id)), list);

  /* a slow one in a Trick Room team is as slow as it can be: the efforts for Speed go into what it withstands */
  const SLOWER = Object.fromEntries(Object.entries({ brave: 'adamant jolly lonely naughty hasty', quiet: 'modest timid mild rash', relaxed: 'impish bold', sassy: 'careful calm' })
    .flatMap(([slow, others]) => words(others).map(nature => [nature, slow])));
  function slowed(m) {
    const [hp, attack, defense, spAtk, spDef, speed] = m.evs, full = Math.min(252, hp + speed);
    return Object.assign(m, {
      nature: SLOWER[m.nature] || m.nature, evs: [full, attack, defense, spAtk, Math.min(252, spDef + hp + speed - full), 0], ivs: [...m.ivs.slice(0, 5), 0],
    });
  }

  function written(id, set, o) {
    const s = Data.species(id), ability = abilityOf(set, s, o), moves = [], room = o.weather === 'trickroom';
    const useless = item => (item === 'heavydutyboots' && o.format === 'doubles') || (item === 'choicescarf' && room);
    const left = [].concat(set.item).filter(item => !o.items.has(item) && !useless(item));
    const weather = WEATHER_OF[o.as ? Data.species(o.as).abilities[0] : ability] || o.weather;
    const good = move => (move === 'facade' ? left.some(item => ORBS.includes(item)) : mayBring(move, o) && (!WAITS_IN[move] || WAITS_IN[move] === weather));
    for (const choice of set.moves) {
      const open = [].concat(choice).filter(m => !moves.includes(m) && !isDone(m, o));
      if (open.length) moves.push(one(orAll(open.filter(good), open), o.random));
    }
    const free = left.filter(item => suits(item, moves, ability)), natures = [].concat(set.nature), used = kindsOf(moves);
    const nature = one(orAll(natures.filter(n => !used.has(lostBy(n))), natures), o.random);
    if (moves.length < 4) {
      const list = attacks(id, ability);
      for (const a of cover(fitting(list, nature), 4 - moves.length, o.random, list.filter(a => moves.includes(a.id)))) moves.push(a.id);
    }
    if (!free.length) free.push(itemFor(about(id, moves, ability, set.evs), o));
    const crystal = o.crystal && !isCrystal(set) && crystalFor({ id, s, moves }, o);
    const given = { id, item: crystal || one(free, o.random), ability, nature, moves, evs: set.evs.slice() };
    const m = o.format === 'doubles' && set.in !== 'doubles' ? pair(given, o) : given, kinds = kindsOf(m.moves);
    if (kinds.size === 1 && OTHER_LOSS[m.nature] && kinds.has(lostBy(m.nature))) m.nature = OTHER_LOSS[m.nature];
    m.ivs = set.ivs ? set.ivs.slice() : [31, kinds.has('physical') ? 31 : 0, 31, 31, 31, 31];
    if (set.gender) m.gender = set.gender;
    return room && Data.species(o.as || id).stats[5] < 75 ? slowed(m) : m;
  }

  /* does something else of the set need this move? a Z-Crystal its move or its type, Mega Rayquaza its Dragon Ascent, Thunder and Solar Beam their weather */
  function needed(item, move, moves) {
    const it = Data.item(item) || {}, m = Data.move(move), air = BRINGS[move];
    if (air) return LONGER[air] === item || moves.some(other => WAITS_IN[other] === air);
    return move === 'dragonascent' || (it.group === 'crystal' && (it.move ? it.move === move : m.type === it.type && m.kind !== 'status'));
  }

  /* a set written for one against one, changed for two against two: no traps for switches, a shield, attacks that hit both */
  const WIDE = {
    flamethrower: 'heatwave', fireblast: 'heatwave', stoneedge: 'rockslide', surf: 'muddywater', earthquake: 'highhorsepower', moonblast: 'dazzlinggleam',
    psychic: 'expandingforce',
  };
  function pair(m, o) {
    const known = new Set(Data.learnset(m.id)), tied = /^choice|assaultvest/.test(m.item || '');
    const moves = m.moves.filter(move => !NOT_IN_DOUBLES(move)).map(move => {
      const wide = WIDE[move];
      const may = wide && !(Data.item(m.item) || {}).move && known.has(wide) && !m.moves.includes(wide) && (wide !== 'expandingforce' || o.weather === 'psychic');
      return may && o.random() < 0.6 ? wide : move;
    });
    const shield = SHIELDS.find(move => known.has(move));
    if (!tied && shield && !moves.some(SHIELD)) {
      if (moves.length > 3) moves.splice(weakestMove(moves, m.item, o.must), 1);
      moves.push(shield);
    }
    const table = HELP.doubles, usable = move => known.has(move) && mayBring(move, o) && !(tied && Data.move(move).kind === 'status');
    const may = move => usable(move) && !moves.some(b => b === move || clash(b, move));
    const wishes = Object.keys(table).filter(may).map(move => [move, table[move] + o.random() * 3]);
    wishes.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    while (moves.length < 4 && wishes.length) { const [move] = wishes.shift(); if (!moves.some(b => clash(b, move))) moves.push(move); }
    const list = fitting(attacks(m.id, m.ability, { format: 'doubles', weather: o.weather }), m.nature);
    const more = cover(list, 4 - moves.length, o.random, list.filter(a => moves.includes(a.id)));
    for (const a of [...more, ...list]) if (moves.length < 4 && !moves.includes(a.id)) moves.push(a.id);
    Object.assign(m, { moves: armed(moves, list) });
    return suits(m.item, m.moves, m.ability) ? m : Object.assign(m, { item: itemFor(about(m.id, m.moves, m.ability, m.evs), o) });
  }
  /* the moves with at least one attack: the best one takes the place of the last move */
  function armed(moves, list) {
    return !list.length || moves.some(move => Data.move(move).kind !== 'status') ? moves : [...moves.slice(0, 3), list[0].id];
  }
  function weakestMove(moves, item, must) {
    const mark = move => {
      const m = Data.move(move);
      if (m.kind !== 'status') return 7 + m.power / 100;
      return HELP.doubles[move] || (SETUP.physical[move] || SETUP.special[move] ? 9 : RECOVER[move] ? 6 : 2);
    };
    return moves.map((move, i) => [i, mark(move) - i * 0.4 + (move === must || needed(item, move, moves) ? 20 : 0)]).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  }

  const groupsOf = set => [].concat(set.item).map(item => (Data.item(item) || {}).group), isCrystal = set => groupsOf(set).includes('crystal');
  // a set for somebody who attacks can have a Z-Crystal instead of its item, unless a move needs that
  const TIED = among('facade trick switcheroo fling');
  const takesCrystal = set => set.evs[1] + set.evs[3] > 200 && !set.moves.flat().some(TIED);

  function make(id, options) {
    const o = Object.assign({ format: 'singles', random: () => 0.5 }, options);
    o.items = o.items instanceof Set ? o.items : new Set(o.items || []);
    const megas = Data.species(id).mega || [], stones = megas.map(m => m.stone), stone = o.as && (megas.find(m => m.id === o.as) || {}).stone;
    let sets = o.fresh ? [] : Data.sets(id).filter(set => {
      const items = [].concat(set.item);
      if (set.in && set.in !== o.format) return false;
      if (set.moves.some(move => ((move === 'trickroom' || FASTER(move)) && !mayBring(move, o)) || (o.weather && BRINGS[move] && BRINGS[move] !== o.weather))) return false;
      if (o.as) return stone ? items.includes(stone) : set.moves.flat().includes('dragonascent');
      return !groupsOf(set).includes('stone') && !items.some(item => stones.includes(item)) && (o.crystal || !isCrystal(set));
    });
    if (o.must) sets = sets.filter(set => set.moves.includes(o.must));
    if (o.crystal) sets = sets.some(isCrystal) ? sets.filter(isCrystal) : sets.filter(takesCrystal);
    const doubles = sets.filter(set => set.in === 'doubles');
    if (doubles.length && o.random() < 0.85) return chosen(id, doubles, o);
    const helps = o.format === 'doubles' && !doubles.length && Data.learnset(id).some(among('fakeout followme ragepowder tailwind spore'));
    if (!sets.length || (helps && o.random() < 0.6)) return made(id, o);
    return chosen(id, sets, o);
  }
  function chosen(id, sets, o) {
    let left = o.random() * sets.reduce((sum, set) => sum + (set.weight || 1), 0);
    return written(id, sets.find(set => (left -= set.weight || 1) < 0) || sets[0], o);
  }

  const api = { make, attacks, WEATHER_OF, FITS_WEATHER, SETUP, NOT_IN_DOUBLES };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OrreSets = api;
})(typeof globalThis === 'object' ? globalThis : this);
