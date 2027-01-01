"""Every Pokemon and every form by its id: which row of the game it is, which number its look has there, and what it is called in a team."""
import json
from pathlib import Path
import re
import sys
import typing
import unicodedata

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MEGA = re.compile(r'^\s*\{ (\d+), (\w+), (\d+), (\d), \{ ([\d, ]+) \}, \{ (\d+), (\d+) \}, (\d+), (\d+), "[^"]*" \},\s*'
                  r'/\* ([^,]+), ([^,]+), ([^,(]+?)(?: \([^)]*\))? \*/', re.M)
MEGAS = {'gen6_megas.h': 6, 'gen9_megas.h': 9, 'gen9_megas2.h': 9}                      # the engine's tables, and the generation that brought them
GIANT = 112                         # the number of every Gigantamax look
FEMALE = 32768                      # and the one the packs give the look of a female
OWN_ROWS = 413                      # up to here the packs have a Pokemon in the same row as the game,
PACKED = 2                          # and those after it so many rows earlier
# The list has the later games' numbers of these two abilities; in this game Air Lock has kept its first one
ABILITY_ROWS = {'airlock': 77, 'tangledfeet': 124}
# Whose Mega Evolution it is, where the engine's name for it says something else
SAME = {'Meowstic-M': 'Meowstic', 'Tatsugiri-Curly': 'Tatsugiri', 'Floette': 'Floette-Eternal'}


class Look(typing.NamedTuple):
    name: str           # as in a team: Rotom-Wash; '' for the first form, whose name is in the texts of the games
    base: str           # the id of the Pokemon it is a form of; its own id for the first form
    parent: str         # the id of the look it changes from; its own id for a Pokemon that has a row
    row: int            # the game's number for it
    form: int           # the number of its look there
    kind: str           # '' = a Pokemon of its own for the game, or mega, primal, ultra, giant, battle, item, look


class Mega(typing.NamedTuple):
    stone: str          # the id of its item, or '' (Rayquaza)
    stats: list
    types: list         # by the game's numbers
    ability: str
    weight: float
    generation: int


def to_id(name):
    plain = unicodedata.normalize('NFKD', name.replace('♀', 'F').replace('♂', 'M'))
    return re.sub('[^a-z0-9]', '', plain.lower())


def own(name):
    return json.loads((HERE / f'{name}.json').read_text(encoding='utf8'))


def engine(kit):
    """text(name) of a file in the game's folder host/, as the simulator has it: that of Spectacle 11n with our changes"""
    sys.path.insert(0, str(ROOT / 'tools'))
    import layer
    old = layer.commit(Path(kit) / 'Orre-11n.git', 'spectacle-11n')
    changed = layer.apply(ROOT / 'game/xd', old)

    def text(name):
        place = 'host/' + name
        return (changed[place] if place in changed else old([place])[place]).decode('utf-8')
    return text


def packed(row):
    """the row of the packs for one of the game"""
    return row - (PACKED if row > OWN_ROWS else 0)


def females():
    """the rows of the packs whose females have a look of their own"""
    looks = json.loads((ROOT / 'spectacle/builders/newest-faces/rows.json').read_text(encoding='utf8'))['FORM']
    return {int(row) for row, form in (key.split(':') for key in looks) if int(form) == FEMALE}


def rows(kit):
    """{kind: {id: row}} of everything the 11n edition knows by name. Kinds: s = Pokemon, m = moves, i = items, a = abilities"""
    out = {}
    for line in (Path(kit) / 'mods/roster/names-2.tsv').read_text(encoding='ascii').splitlines():
        kind, name, row = line.split('\t')
        out.setdefault(kind, {})[name.lower()] = int(row)
    out['a'].update(ABILITY_ROWS)
    return out


def firsts(known):
    """a table of rows() without the further names of a row: the first one is its own"""
    out = {}
    for key, row in known.items():
        out.setdefault(row, key)
    return {key: row for row, key in out.items()}


def megas(text):
    """{name of the look: (its number, Mega)}: every Mega Evolution, Primal Reversion and Ultra Burst with what the engine's tables say about it"""
    out = {}
    for name, generation in MEGAS.items():
        for m in MEGA.finditer(text(name)):
            stone = to_id(m[11]) if int(m[2], 0) else ''
            out[m[10]] = int(m[3]), Mega(stone, [int(x) for x in m[5].split(',')], [int(m[6]), int(m[7])], to_id(m[12]), int(m[9]) / 10, generation)
    return out


def numbered(looks):
    return ((int(n), name) for n, name in looks.items()) if isinstance(looks, dict) else enumerate(looks, 1)


def looks(kit, text):
    """({id: Look}, {id: Mega})"""
    table, known = own('forms'), rows(kit)['s']
    out, stones = {}, {}

    def add(name, parent, row, form, kind):
        key = to_id(name)
        if key in out:
            raise ValueError(f'Two forms are called {name}')
        out[key] = Look(name, to_id(name.split('-')[0]), parent, row, form, kind)
        return key
    for name in table['rows']:
        add(name, to_id(name), known[to_id(name)], 0, '')
    forms = {look.row for look in out.values()}
    out.update({key: Look('', key, key, row, 0, '') for key, row in firsts(known).items() if row not in forms})
    for name, (form, mega) in megas(text).items():
        holder, kind = re.match('(.+)-(Mega|Primal|Ultra)', name).groups()
        holder = SAME.get(holder, holder)
        stones[add(name, to_id(holder), known.get(to_id(holder)) or known[to_id(name.split('-')[0])], form, kind.lower())] = mega
    for name in table['giant']:
        add(name + '-Gmax', to_id(name), known[to_id(name)], GIANT, 'giant')
    for kind in ('battle', 'item', 'look'):
        for name, others in table[kind].items():
            for form, end in numbered(others):
                add(end if end.startswith(name.split('-')[0]) else f'{name}-{end}', to_id(name), known[to_id(name)], form, kind)
    for key, parent in table['a row only in battle'].items():
        out[key] = out[key]._replace(parent=parent, kind='battle')
    return out, stones


def places(looks, numbers):
    """{(National number, number of the form in the Switch games): id}. numbers: {id of a first form: its National number}"""
    out = {(number, 0): key for key, number in numbers.items()}
    for name, others in own('forms')['numbers in the Switch games'].items():
        for form, end in numbered(others):
            if end:
                out[numbers[to_id(name)], form] = to_id(f'{name}-{end}')
    for key, look in looks.items():
        if look.kind in ('battle', 'item') and look.form and look.parent == look.base:
            out.setdefault((numbers[look.base], look.form), key)
    return out
