/* A small sample in the format of the simulator's data files, so that the computer opponent can be tested without them.
 * The Pokemon are made up by each test (types, base stats, abilities); the moves are the common ones. */
'use strict';
const OrreData = require('../../ui/js/logic/data.js'), R = require('../../ui/js/logic/ai-rules.js');

/* name type kind power accuracy PP priority */
const MOVES = `
tackle normal physical 40 100 35
bodyslam normal physical 85 100 15
return normal physical 0 100 20
doubleedge normal physical 120 100 15
quickattack normal physical 40 100 30 1
extremespeed normal physical 80 100 5 2
fakeout normal physical 40 100 10 3
explosion normal physical 250 100 5
rapidspin normal physical 50 100 40
facade normal physical 70 100 20
hypervoice normal special 90 100 10
hyperbeam normal special 150 90 5
triattack normal special 80 100 10
superfang normal physical 0 90 10
flamethrower fire special 90 100 15
fireblast fire special 110 85 5
flareblitz fire physical 120 100 15
overheat fire special 130 90 5
heatwave fire special 95 90 10
firepunch fire physical 75 100 15
eruption fire special 150 100 5
surf water special 90 100 15
hydropump water special 110 80 5
scald water special 80 100 15
waterfall water physical 80 100 15
aquajet water physical 40 100 20 1
liquidation water physical 85 100 10
thunderbolt electric special 90 100 15
thunder electric special 110 70 10
wildcharge electric physical 90 100 15
voltswitch electric special 70 100 20
discharge electric special 80 100 15
energyball grass special 90 100 10
gigadrain grass special 75 100 10
leafstorm grass special 130 90 5
seedbomb grass physical 80 100 15
solarbeam grass special 120 100 10
woodhammer grass physical 120 100 15
icebeam ice special 90 100 10
blizzard ice special 110 70 5
iceshard ice physical 40 100 30 1
icepunch ice physical 75 100 15
freezedry ice special 70 100 20
closecombat fighting physical 120 100 5
drainpunch fighting physical 75 100 10
aurasphere fighting special 80 0 20
focusblast fighting special 120 70 5
machpunch fighting physical 40 100 30 1
focuspunch fighting physical 150 100 20 -3
sludgebomb poison special 90 100 10
gunkshot poison physical 120 80 5
poisonjab poison physical 80 100 20
earthquake ground physical 100 100 10
earthpower ground special 90 100 10
bulldoze ground physical 60 100 20
bravebird flying physical 120 100 15
airslash flying special 75 95 15
hurricane flying special 110 70 10
acrobatics flying physical 55 100 15
psychic psychic special 90 100 10
psyshock psychic special 80 100 10
zenheadbutt psychic physical 80 90 15
futuresight psychic special 120 100 10
uturn bug physical 70 100 20
bugbuzz bug special 90 100 10
xscissor bug physical 80 100 15
stoneedge rock physical 100 80 5
rockslide rock physical 75 90 10
powergem rock special 80 100 20
shadowball ghost special 80 100 15
shadowclaw ghost physical 70 100 15
shadowsneak ghost physical 40 100 30 1
nightshade ghost special 0 100 15
hex ghost special 65 100 10
dracometeor dragon special 130 90 5
dragonclaw dragon physical 80 100 15
dragonpulse dragon special 85 100 10
outrage dragon physical 120 100 10
darkpulse dark special 80 100 15
crunch dark physical 80 100 15
knockoff dark physical 65 100 20
suckerpunch dark physical 70 100 5 1
foulplay dark physical 95 100 15
ironhead steel physical 80 100 15
flashcannon steel special 80 100 10
bulletpunch steel physical 40 100 30 1
gyroball steel physical 0 100 5
moonblast fairy special 95 100 15
playrough fairy physical 90 90 10
dazzlinggleam fairy special 80 100 10
sheercold ice special 0 30 5
swordsdance normal status 0 0 20
nastyplot dark status 0 0 20
calmmind psychic status 0 0 20
dragondance dragon status 0 0 20
bulkup fighting status 0 0 20
agility psychic status 0 0 30
irondefense steel status 0 0 15
bellydrum normal status 0 0 10
shellsmash normal status 0 0 15
quiverdance bug status 0 0 20
willowisp fire status 0 85 15
thunderwave electric status 0 90 20
toxic poison status 0 90 10
spore grass status 0 100 15
sleeppowder grass status 0 75 15
confuseray ghost status 0 100 10
yawn normal status 0 0 10
leechseed grass status 0 90 10
recover normal status 0 0 5
roost flying status 0 0 5
softboiled normal status 0 0 5
rest psychic status 0 0 5
wish normal status 0 0 10
healpulse psychic status 0 0 10
protect normal status 0 0 10 4
substitute normal status 0 0 10
stealthrock rock status 0 0 20
spikes ground status 0 0 20
toxicspikes poison status 0 0 20
stickyweb bug status 0 0 20
defog flying status 0 0 15
reflect psychic status 0 0 20
lightscreen psychic status 0 0 30
auroraveil ice status 0 0 20
tailwind flying status 0 0 15
trickroom psychic status 0 0 5 -7
raindance water status 0 0 5
sunnyday fire status 0 0 5
sandstorm rock status 0 0 10
electricterrain electric status 0 0 10
grassyterrain grass status 0 0 10
taunt dark status 0 100 20
encore normal status 0 100 5
disable normal status 0 100 20
haze ice status 0 0 30
roar normal status 0 0 20 -6
whirlwind normal status 0 0 20 -6
perishsong normal status 0 0 5
destinybond ghost status 0 0 5
memento dark status 0 100 10
healingwish psychic status 0 0 10
helpinghand normal status 0 0 20 5
followme normal status 0 0 20 2
ragepowder bug status 0 0 20 2
wideguard rock status 0 0 10 3
trick psychic status 0 100 10
aromatherapy grass status 0 0 5
partingshot dark status 0 100 20
batonpass normal status 0 0 40
painsplit normal status 0 0 20
growl normal status 0 100 40
splash normal status 0 0 40
revivalblessing normal status 0 0 1
sleeptalk normal status 0 0 10
`;

/* whom they are aimed at, if not at one Pokemon (attacks) or at the user (the rest) */
const TARGETS = {
  others: 'explosion surf discharge earthquake bulldoze', foes: 'hypervoice heatwave eruption blizzard rockslide dazzlinggleam growl', random: 'outrage', 'foe side': 'stealthrock spikes toxicspikes stickyweb',
  one: 'willowisp thunderwave toxic spore sleeppowder confuseray yawn leechseed healpulse defog taunt encore disable roar whirlwind memento trick partingshot painsplit'
};
/* (physical moves touch their target, but for these) */
const FAR = 'explosion seedbomb iceshard gunkshot earthquake bulldoze stoneedge rockslide';
const FLAGS = {
  sound: 'hypervoice bugbuzz roar perishsong partingshot growl', wind: 'heatwave blizzard hurricane tailwind sandstorm whirlwind', punch: 'firepunch icepunch drainpunch machpunch focuspunch bulletpunch',
  bullet: 'energyball seedbomb aurasphere focusblast sludgebomb shadowball gyroball', slicing: 'airslash xscissor', bite: 'crunch', powder: 'spore sleeppowder'
};

const ITEMS = `leftovers lifeorb choiceband choicespecs choicescarf focussash assaultvest eviolite rockyhelmet sitrusberry lumberry
  heavydutyboots airballoon expertbelt flameorb toxicorb blacksludge lightclay testite testitex testitey normaliumz firiumz groundiumz`;

/* The common abilities of the invented Pokemon: any name works, it only has to exist. */
const ABILITIES = `none levitate intimidate drizzle drought sandstream snowwarning swiftswim chlorophyll hugepower guts technician adaptability
  regenerator magicguard magicbounce multiscale sturdy prankster protean speedboost sheerforce ironfist flashfire waterabsorb voltabsorb
  lightningrod stormdrain sapsipper thickfat wonderguard shadowtag arenatrap naturalcure poisonheal serenegrace skilllink unaware contrary
  defiant competitive disguise moldbreaker clearbody innerfocus owntempo limber immunity insomnia waterveil flamebody static roughskin
  ironbarbs soundproof bulletproof overcoat filter solidrock tintedlens infiltrator scrappy noguard compoundeyes hustle moxie beastboost
  electricsurge grassysurge psychicsurge mistysurge telepathy friendguard fluffy furcoat queenlymajesty goodasgold purifyingsalt`;

const list = text => text.trim().split(/\s+/);

function make() {
  const moves = {}, items = {}, abilities = {}, species = {}, learnsets = {};
  let row = 1;
  for (const line of MOVES.trim().split('\n')) {
    const [id, type, kind, power, accuracy, pp, priority] = line.split(' ');
    const target = Object.keys(TARGETS).find(where => list(TARGETS[where]).includes(id)) || (kind === 'status' ? 'self' : 'one');
    const flags = Object.keys(FLAGS).filter(flag => list(FLAGS[flag]).includes(id)).concat(kind === 'physical' && !list(FAR).includes(id) ? 'contact' : []);
    moves[id] = { name: id, type, kind, power: +power, accuracy: +accuracy, pp: +pp, priority: +(priority || 0), num: row++, target, flags };
  }
  for (const id of list(ITEMS)) items[id] = Object.assign({ name: id, group: 'held' }, /iumz$/.test(id) ? { group: 'crystal', type: CRYSTALS[id] } : /ite[xy]?$/.test(id) && id !== 'eviolite' ? { group: 'stone' } : {});
  for (const id of list(ABILITIES)) abilities[id] = { name: id };
  let rows = 0;
  OrreData.use({ species, moves, items, abilities, learnsets, sets: {} });
  R.renew();
  /* a new Pokemon: { types: 'fire flying', stats: [6], abilities, mega: [{ stone, id }], learns, weight, evolves } */
  const add = (id, about) => {
    species[id] = { num: 2000 + ++rows, name: id, id, base: about.base || id, form: about.form || '', kind: about.kind || '', holder: about.holder || null, types: list(about.types || 'normal'),
      stats: about.stats || [80, 80, 80, 80, 80, 80], abilities: about.abilities || ['none'], gender: 'N', weight: about.weight || 60, evolves: about.evolves, mega: about.mega || [], forms: [], engine: { row: 3000 + rows } };
    learnsets[id] = about.learns || [];
    R.renew();
    return id;
  };
  return Object.assign(Object.create(OrreData), { add });
}
const CRYSTALS = { normaliumz: 'normal', firiumz: 'fire', groundiumz: 'ground' };

module.exports = { make };
