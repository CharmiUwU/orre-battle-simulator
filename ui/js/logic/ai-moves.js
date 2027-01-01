/* What each move does, as far as the computer opponent has to know it.
 *
 * The numbers of a move (type, power, accuracy, PP, priority, category) come from the game's own data (OrreData).
 * Here is only what those numbers do not say: a line per group of moves, "names : words". A word may carry a value
 * after a colon and a chance in percent after an @.
 *
 *   foe:atk-1@20    changes the target's stats (as an added effect: only where a chance is given)
 *   me:atk+2        changes the user's stats, by its own choice or as an added effect
 *   self:def-1      changes the user's stats after the hit, always and whatever its ability
 *   brn par psn tox slp frz conf flinch tri dire    a condition for the target
 *   drain recoil cost heal mend    parts of the damage or of the HP, in percent
 *   power:NAME      the power depends on something (ai-rules.js has each of them)
 *   side: foeside: weather: terrain:    what is set up
 */
(function (root) {
  'use strict';

  const EFFECTS = `
absorb megadrain gigadrain leechlife drainpunch hornleech paraboliccharge bitterblade bouncybubble : drain:50
drainingkiss oblivionwing : drain:75
matchagotcha : drain:50 brn@20 thaw
dreameater : drain:50 onsleep

doublekick doublehit bonemerang geargrind dualchop dualwingbeat dragondarts tachyoncutter twinbeam : hits:2
doubleironbash : hits:2 flinch@30
twineedle : hits:2 psn@20
triplekick tripleaxel : hits:3 power:climb
tripledive : hits:3
surgingstrikes : hits:3 crit
populationbomb : hits:10
furyattack furyswipes cometpunch doubleslap barrage pinmissile spikecannon bonerush armthrust bulletseed iciclespear rockblast tailslap watershuriken : hits:2-5
scaleshot : hits:2-5 self:spe+1,def-1
beatup : power:beatup

takedown submission wildcharge headcharge : recoil:25
doubleedge bravebird woodhammer wavecrash : recoil:33
flareblitz : recoil:33 brn@10 thaw
volttackle : recoil:33 par@10
headsmash lightofruin : recoil:50
jumpkick highjumpkick supercellslam : crash
axekick : crash conf@30
mindblown steelbeam chloroblast shadowend : cost:50
struggle : cost:25
explosion selfdestruct : faint
mistyexplosion : faint power:misty
finalgambit : faint fixed:hp

aeroblast aircutter attackorder crabhammer crosschop drillrun karatechop leafblade nightslash psychocut razorleaf shadowclaw slash spacialrend stoneedge snipeshot aquacutter ivycudgel shadowblast : sharp
esperwing : sharp me:spe+1@100
blazekick : sharp brn@10
crosspoison poisontail : sharp psn@10
triplearrows : sharp foe:def-1@50 flinch@30
direclaw : dire@50
frostbreath stormthrow wickedblow flowertrick zippyzap : crit

bite stomp headbutt rollingkick airslash astonish heartstamp iciclecrash ironhead needlearm rockslide steamroller zingzap mountaingale floatyfall blazingtorque : flinch@30
extrasensory hyperfang boneclub : flinch@10
darkpulse dragonrush fierywrath twister waterfall zenheadbutt : flinch@20
snore : flinch@30 whileasleep
fakeout : first flinch@100
firstimpression : first
skyattack : charge sharp flinch@30
icefang : frz@10 flinch@10
firefang : brn@10 flinch@10
thunderfang : par@10 flinch@10

ember firepunch flamethrower fireblast heatwave shadowfire : brn@10
flamewheel pyroball : brn@10 thaw
blueflare sandsearstorm : brn@20
lavaplume searingshot : brn@30
scald steameruption scorchingsands : brn@30 thaw
sacredfire : brn@50 thaw
inferno sizzlyslide : brn@100
infernalparade : brn@30 power:hex
iceburn : charge brn@30
burningjealousy : brnraised
fusionflare : thaw
thunderbolt thunderpunch thundershock shadowbolt : par@10
boltstrike wildboltstorm : par@20
thunder bodyslam dragonbreath lick spark discharge forcepalm secretpower splishysplash combattorque : par@30
bounce : charge hide par@30
freezeshock : charge par@30
nuzzle zapcannon buzzybuzz : par@100
icebeam icepunch blizzard powdersnow freezingglare shadowchill : frz@10
freezedry : frz@10 freezedry
poisonsting poisonjab gunkshot sludge sludgebomb noxioustorque : psn@30
smog : psn@40
sludgewave : psn@10
shellsidearm : psn@20 best
poisonfang malignantchain : tox@50
mortalspin : psn@100 spin
barbbarrage : psn@50 power:venoshock
confusion psybeam signalbeam : conf@10
dizzypunch waterpulse rockclimb strangesteam : conf@20
hurricane magicaltorque : conf@30
dynamicpunch chatter : conf@100
triattack : tri@20
relicsong wickedtorque : slp@10

acid bugbuzz earthpower energyball flashcannon focusblast psychic : foe:spd-1@10
shadowball : foe:spd-1@20
lusterpurge : foe:spd-1@50
appleacid : foe:spd-1@100
seedflare : foe:spd-2@40
acidspray luminacrash : foe:spd-2@100
aurorabeam playrough : foe:atk-1@10
springtidestorm : foe:atk-1@30
breakingswipe lunge tropkick chillingwater bittermalice : foe:atk-1@100
crunch liquidation shadowbone : foe:def-1@20
irontail : foe:def-1@30
crushclaw rocksmash razorshell : foe:def-1@50
firelash thunderouskick : foe:def-1@100
gravapple : foe:def-1@100 power:grav
moonblast : foe:spa-1@30
mistball : foe:spa-1@50
mysticalfire snarl strugglebug skittersmack spiritbreak : foe:spa-1@100
bubble bubblebeam constrict : foe:spe-1@10
bleakwindstorm : foe:spe-1@30
bulldoze electroweb glaciate icywind lowsweep mudshot rocktomb drumbeating pounce syrupbomb : foe:spe-1@100
mudbomb mirrorshot muddywater : foe:acc-1@30
nightdaze : foe:acc-1@40
leaftornado octazooka : foe:acc-1@50
mudslap : foe:acc-1@100
metalclaw : me:atk+1@10
meteormash : me:atk+1@20
poweruppunch : me:atk+1@100
chargebeam : me:spa+1@70
fierydance : me:spa+1@50
torchsong mysticalpower : me:spa+1@100
steelwing : me:def+1@10
diamondstorm : me:def+2@50
psyshieldbash : me:def+1@100
flamecharge aquastep trailblaze aurawheel : me:spe+1@100
rapidspin : me:spe+1@100 spin
ancientpower ominouswind silverwind : me:atk+1,def+1,spa+1,spd+1,spe+1@10
orderup : power:none

closecombat dragonascent headlongrush armorcannon : self:def-1,spd-1
superpower : self:atk-1,def-1
overheat dracometeor leafstorm psychoboost fleurcannon : self:spa-2
makeitrain : self:spa-1
hammerarm icehammer : self:spe-1
spinout : self:spe-2
clangingscales : self:def-1
hyperspacefury : self:def-1 pierce
vcreate : self:def-1,spd-1,spe-1
glaiverush : exposed

solarbeam solarblade : charge:sun power:solar
razorwind : charge sharp
skullbash : charge up:def+1
meteorbeam : charge up:spa+1
electroshot : charge:rain up:spa+1
fly dig dive skydrop : charge hide
phantomforce shadowforce : charge hide pierce
geomancy : charge me:spa+2,spd+2,spe+2
hyperbeam gigaimpact blastburn frenzyplant hydrocannon rockwrecker roaroftime prismaticlaser eternabeam meteorassault : rest
outrage thrash petaldance ragingfury : rage
uproar : uproar
rollout iceball : power:rollout
bloodmoon gigatonhammer : notwice

bind wrap clamp firespin whirlpool sandtomb magmastorm infestation thundercage snaptrap : bind
anchorshot spiritshackle thousandwaves : hold
jawlock : hold
meanlook block spiderweb shadowhold : hold
octolock : hold octolock
fairylock : hold
roar whirlwind : drag
dragontail circlethrow : drag
uturn voltswitch flipturn : leave
partingshot : leave foe:atk-1,spa-1
teleport : leave
batonpass : leave pass
chillyreception : leave weather:snow
shedtail : leave shedtail

eruption waterspout dragonenergy : power:hp
flail reversal : power:low
lowkick grassknot : power:weight
heavyslam heatcrash : power:ratio
gyroball : power:gyro
electroball : power:electro
storedpower powertrip : power:boosts
punishment : power:foeboosts
crushgrip wringout : power:foehp
hardpress : power:hardpress
hex : power:hex
venoshock : power:venoshock
brine : power:brine
facade : power:facade
acrobatics : power:acrobatics
knockoff : power:knockoff take
payback : power:payback
avalanche revenge : power:revenge
assurance : power:assurance
boltbeak fishiousrend : power:first
pursuit : power:pursuit
weatherball : power:weather
terrainpulse : power:terrain
expandingforce : power:expanding
risingvoltage : power:rising
psyblade : power:psyblade
hydrosteam : power:hydrosteam thaw
lastrespects : power:lastrespects
ragefist : power:ragefist
retaliate : power:retaliate
furycutter : power:furycutter
echoedvoice : power:echo
round : power:none
magnitude : power:magnitude
present : power:present
spitup : power:spitup
fling : power:fling
naturalgift : power:naturalgift
smellingsalts : power:onpar
wakeupslap : power:onslp
stompingtantrum temperflare : power:none
lashout : power:none
trumpcard : power:trumpcard
return frustration pikapapow veeveevolley : power:bond
hiddenpower : power:sixty
collisioncourse electrodrift : power:strong
dynamaxcannon behemothblade behemothbash : power:giant
ficklebeam : power:fickle
grassyglide : power:none glide
bodypress : attackwith:def
foulplay : attackwith:foe
psyshock psystrike secretsword : against:def
chipaway sacredsword darkestlariat : ignoreboosts
sunsteelstrike moongeistbeam : breaker
photongeyser : breaker best
terablast terastarstorm : best
thousandarrows : grounds arrows
smackdown : grounds
flyingpress : flyingpress
falseswipe holdback : spare
endeavor : fixed:endeavor
superfang naturesmadness ruination : fixed:half
seismictoss nightshade psywave : fixed:level
sonicboom : fixed:20
dragonrage : fixed:40
counter : fixed:counter
mirrorcoat : fixed:mirrorcoat
metalburst comeuppance : fixed:metalburst
bide : fixed:bide
fissure guillotine horndrill sheercold : ohko
brickbreak psychicfangs ragingbull : shatter
shadowshed : shatterall
clearsmog : wipe
freezyfrost : wipeall
spectralthief : steal
bugbite pluck : eat
thief covet : grab
incinerate : burnberry
sparklingaria : curebrn
throatchop : nosound
psychicnoise : healblock
saltcure : salt
icespinner : clearterrain
steelroller : clearterrain needsterrain
stoneaxe : foeside:stealthrock
ceaselessedge : foeside:spikes
futuresight doomdesire : later
focuspunch : focus
beakblast : beak
shelltrap : trap
suckerpunch thunderclap : ambush
upperhand : upperhand flinch@100
feint hyperspacehole hyperdrill mightycleave : pierce
pollenpuff : mendally:50
fellstinger : killboost
burnup doubleshock : losetype
poltergeist : needsitem
lastresort : lastresort
belch : belch
synchronoise : synchro
baddybad : side:reflect
glitzyglow : side:lightscreen
sappyseed : seed
sparklyswirl : cureteam
shadowhalf : halveall

swordsdance : me:atk+2
nastyplot : me:spa+2
tailglow : me:spa+3
dragondance : me:atk+1,spe+1
quiverdance : me:spa+1,spd+1,spe+1
calmmind : me:spa+1,spd+1
takeheart : me:spa+1,spd+1 cureself
bulkup : me:atk+1,def+1
coil : me:atk+1,def+1,acc+1
honeclaws : me:atk+1,acc+1
howl : me:atk+1 allies
sharpen meditate : me:atk+1
growth : me:atk+1,spa+1 grow
workup : me:atk+1,spa+1
shiftgear : me:atk+1,spe+2
shellsmash : me:atk+2,spa+2,spe+2,def-1,spd-1
victorydance : me:atk+1,def+1,spe+1
tidyup : me:atk+1,spe+1 clear
agility rockpolish autotomize : me:spe+2
irondefense barrier acidarmor shelter : me:def+2
cottonguard : me:def+3
amnesia : me:spd+2
cosmicpower defendorder stockpile : me:def+1,spd+1
charge : me:spd+1 charged
harden withdraw defensecurl : me:def+1
doubleteam : me:eva+1
minimize : me:eva+2
bellydrum : me:atk+12 pay:50
filletaway : me:atk+2,spa+2,spe+2 pay:50
clangoroussoul : me:atk+1,def+1,spa+1,spd+1,spe+1 pay:33
noretreat : me:atk+1,def+1,spa+1,spd+1,spe+1 stay
stuffcheeks : me:def+2 needsberry
acupressure : random
gearup : plusminus
magneticflux : plusminus
growl babydolleyes playnice : foe:atk-1
charm featherdance : foe:atk-2
leer tailwhip : foe:def-1
screech shadowdown : foe:def-2
tickle : foe:atk-1,def-1
confide : foe:spa-1
eerieimpulse : foe:spa-2
captivate : foe:spa-2 opposite
metalsound faketears : foe:spd-2
scaryface cottonspore stringshot : foe:spe-2
nobleroar tearfullook : foe:atk-1,spa-1
memento : faint foe:atk-2,spa-2
flash kinesis sandattack smokescreen : foe:acc-1
sweetscent shadowmist : foe:eva-2
strengthsap : foe:atk-1 sap
venomdrench : foe:atk-1,spa-1,spe-1 onpoison
tarshot : foe:spe-1 tar
spicyextract : foe:atk+2,def-2
willowisp : brn
thunderwave stunspore glare : par
toxic : tox
poisonpowder poisongas : psn
toxicthread : psn foe:spe-1
spore sleeppowder hypnosis sing grasswhistle lovelykiss darkvoid : slp
yawn : yawn
confuseray supersonic sweetkiss teeterdance shadowpanic : conf
swagger : foe:atk+2 conf
flatter : foe:spa+1 conf
attract : attract
leechseed : seed
curse : curse
nightmare : nightmare
perishsong : perish
destinybond : bond
grudge : grudge
spite eeriespell : spite
taunt : taunt
encore : encore
disable : disable
torment : torment
imprison : imprison
healblock : healblock
embargo : embargo
gastroacid : gastroacid
worryseed simplebeam entrainment doodle roleplay skillswap : swapability
corrosivegas : take
recover softboiled milkdrink slackoff healorder roost : heal:50
shoreup : heal:sand
moonlight morningsun synthesis : heal:weather
rest : rest
wish : wish
swallow : heal:stock
healpulse floralhealing : mend:50
decorate : mendboost:atk+2,spa+2
lifedew : heal:25 allies
junglehealing lunarblessing : heal:25 allies cureself
aquaring ingrain : ring
purify : purify
painsplit : split
aromatherapy healbell : cureteam
refresh : cureself
healingwish lunardance : faint passheal
revivalblessing : revive
protect detect : protect
endure : endure
kingsshield : protect:king
spikyshield : protect:spiky
banefulbunker : protect:bunker
burningbulwark : protect:bulwark
obstruct : protect:obstruct
silktrap : protect:silk
wideguard : guard:wide
quickguard : guard:quick
matblock : guard:mat first
craftyshield : guard:crafty
substitute : substitute
reflect : side:reflect
lightscreen : side:lightscreen
auroraveil : side:auroraveil
tailwind : side:tailwind
safeguard : side:safeguard
mist : side:mist
luckychant : side:luckychant
spikes : foeside:spikes
toxicspikes : foeside:toxicspikes
stealthrock : foeside:stealthrock
stickyweb : foeside:stickyweb
defog : foe:eva-1 clear
courtchange : courtchange
raindance : weather:rain
sunnyday : weather:sun
sandstorm : weather:sandstorm
hail snowscape : weather:hail
shadowsky : weather:shadow_sky
electricterrain : terrain:electric
grassyterrain : terrain:grassy
mistyterrain : terrain:misty
psychicterrain : terrain:psychic
trickroom : trickroom
gravity : gravity
magicroom wonderroom mudsport watersport iondeluge electrify : odd
followme ragepowder spotlight : redirect
helpinghand : help
coaching : allyboost:atk+1,def+1
aromaticmist : allyboost:spd+1
dragoncheer : allyfocus
allyswitch afteryou quash instruct : order
haze shadowhaze : haze
topsyturvy : invert
psychup heartswap powerswap guardswap powersplit guardsplit powertrick powershift speedswap : swapstats
trick switcheroo : trick
bestow recycle : odd
transform : transform
mimic sketch metronome copycat mefirst mirrormove assist naturepower snatch magiccoat : call
sleeptalk : call whileasleep
focusenergy : focus:energy
laserfocus lockon mindreader : odd
magnetrise : float
telekinesis foresight miracleeye odorsleuth : odd
soak magicpowder trickortreat forestscurse conversion conversion2 camouflage reflecttype : retype
splash celebrate holdhands happyhour teatime powder rototiller flowershield : nothing
psychoshift : passstatus
mortalspin : psn@100 spin
rage : power:none
`;

  /* two kinds of moves that the data have no flag for: those that Mega Launcher makes stronger, and those that hit a Pokemon twice as hard that
   * has used Minimize */
  const KINDS = {
    pulse: 'aurasphere darkpulse dragonpulse healpulse originpulse terrainpulse waterpulse',
    stomps: 'stomp steamroller bodyslam flyingpress dragonrush heatcrash heavyslam maliciousmoonsault supercellslam'
  };

  const STATS = { atk: 0, def: 1, spa: 2, spd: 3, spe: 4, acc: 5, eva: 6 };
  const CONDITIONS = { brn: 1, par: 1, psn: 1, tox: 1, slp: 1, frz: 1, conf: 1, flinch: 1, tri: 1, dire: 1 };

  /* "atk+2,spe-1" as seven numbers, in the order of STATS */
  function boosts(text) {
    const out = [0, 0, 0, 0, 0, 0, 0];
    for (const part of text.split(',')) {
      const m = /^([a-z]+)([+-]\d+)$/.exec(part);
      if (m && m[1] in STATS) out[STATS[m[1]]] = +m[2];
    }
    return out;
  }

  function parse(words) {
    const fx = { added: [] };
    for (const word of words.split(/\s+/)) {
      if (!word) continue;
      const at = word.indexOf('@');
      const chance = at < 0 ? 0 : +word.slice(at + 1) / 100;
      const body = at < 0 ? word : word.slice(0, at);
      const colon = body.indexOf(':');
      const name = colon < 0 ? body : body.slice(0, colon);
      const value = colon < 0 ? '' : body.slice(colon + 1);
      if (name === 'foe' || name === 'me') {
        if (chance) fx.added.push({ chance, who: name, boosts: boosts(value) });
        else fx[name] = boosts(value);
      } else if (name === 'self' || name === 'up' || name === 'allyboost' || name === 'mendboost') fx[name] = boosts(value);
      else if (CONDITIONS[name] === 1) {
        if (chance) fx.added.push({ chance, who: 'foe', condition: name });
        else fx.condition = fx.condition ? fx.condition + ' ' + name : name;
      } else if (name === 'hits') {
        const range = value.split('-');
        fx.hits = [+range[0], +(range[1] || range[0])];
      } else if (value === '') fx[name] = true;
      else fx[name] = isNaN(+value) ? value : +value;
    }
    return fx;
  }

  const table = Object.create(null);
  for (const line of EFFECTS.split('\n')) {
    const colon = line.indexOf(' : ');
    if (colon < 0) continue;
    const words = line.slice(colon + 3);
    for (const id of line.slice(0, colon).trim().split(/\s+/)) table[id] = words;
  }
  const kinds = Object.create(null);
  for (const kind in KINDS) for (const id of KINDS[kind].split(' ')) (kinds[id] || (kinds[id] = {}))[kind] = true;

  const NOTHING = Object.freeze({});
  const api = {
    /* what a move does beyond its numbers */
    effect: id => parse(table[id] || ''),
    known: id => id in table,
    ids: () => Object.keys(table),
    /* { pulse: true } or { stomps: true } or neither */
    kinds: id => kinds[id] || NOTHING,
    boosts
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.OrreAIMoves = api;
})(typeof globalThis === 'object' ? globalThis : this);
