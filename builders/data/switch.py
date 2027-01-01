"""The player's Switch games as far as the menus need them: their texts, their Pokemon and their attacks.

Sword and Shield keep a file for each kind of data. Scarlet and Violet and Legends: Z-A have everything of a Pokemon in one record of a FlatBuffers table,
in a pack of files whose compression the decoder of Spectacle 11n undoes. Pokemon are found by (National number, number of the form there)."""
import functools
import importlib.util
from pathlib import Path
import struct
import sys
import typing

import texts

SPECTACLE = Path(__file__).resolve().parents[2] / 'spectacle'
SOURCES = 'ooz', 'sse2neon', 'bcdec'                # what the decoder is compiled from
SAME_NAME = {266: 'As One (Glastrier)', 267: 'As One (Spectrier)'}           # two abilities the games call the same
TYPES = 'normal fighting flying poison ground rock bug ghost steel fire water grass electric psychic ice dragon dark fairy'.split()      # by their numbers


class Record(typing.NamedTuple):
    types: list
    stats: list         # HP, Attack, Defense, Sp. Atk, Sp. Def, Speed
    abilities: list     # their names: first, second, hidden
    gender: object      # 'M', 'F', 'N' for none, or the share of males
    weight: float       # in kilograms
    moves: set          # the numbers of all it can learn
    becomes: list       # what it evolves into


def bits(data, at, count):
    return [i for i in range(count) if data[at + i // 8] >> i % 8 & 1]


class Game:
    @functools.cache
    def words(self, name):
        """the lines of one of its text files"""
        lines = [texts.flat(line) for line in texts.lines(self.text_file(name))]
        if name == 'tokusei':
            lines = [SAME_NAME.get(number, line) for number, line in enumerate(lines)]
        return lines


class Sword(Game):
    RECORD, LEVELS = 0xB0, 260                      # bytes of a Pokemon in personal_total.bin, and of its 65 pairs of a move and a level
    EVOLUTION = struct.Struct('<3HbB')              # the way, what it needs, the Pokemon, its form, the level
    GENDER = {0: 'M', 254: 'F', 255: 'N', 31: .875, 63: .75, 127: .5, 191: .25, 225: .125}
    # The two lists of moves that people teach, in the order of their bits
    TAUGHT = 'Grass Pledge', 'Fire Pledge', 'Water Pledge', 'Frenzy Plant', 'Blast Burn', 'Hydro Cannon', 'Draco Meteor', 'Steel Beam'
    TAUGHT_ON_THE_ISLE = ('Terrain Pulse', 'Burning Jealousy', 'Flip Turn', 'Rising Voltage', 'Grassy Glide', 'Triple Axel', 'Coaching', 'Corrosive Gas',
                          'Scorching Sands', 'Dual Wingbeat', 'Expanding Force', 'Skitter Smack', 'Meteor Beam', 'Poltergeist', 'Scale Shot', 'Lash Out',
                          'Steel Roller', 'Misty Explosion')
    # A machine is found by its text, which is that of its move. These moves share theirs with others
    SAME_TEXT = {'TM25': 'Protect', 'TM28': 'Giga Drain', 'TM56': 'U-turn', 'TM80': 'Volt Switch', 'TR22': 'Sludge Bomb', 'TR24': 'Outrage', 'TR25': 'Psyshock'}

    def __init__(self, romfs):
        self.data, self.texts, self.icons = (Path(romfs) / 'bin' / name for name in ('pml', 'message/English/common', 'appli/icon_item'))

    def text_file(self, name):
        return (self.texts / f'{name}.dat').read_bytes()

    def icon(self, number):
        """the picture of an item, or None"""
        path = self.icons / f'item_{number:04}.bntx'
        return path.read_bytes() if path.is_file() else None

    def numbers(self):
        """{place in the list of names: National number}"""
        return {n: n for n in range(1, len(self.words('monsname')))}

    def teachers(self):
        """what each bit of a Pokemon's record teaches: [(where the bits begin, the numbers of the moves)]"""
        number, by_text, machine = {name: n for n, name in enumerate(self.words('wazaname'))}, {}, {}
        for n, line in enumerate(self.words('wazainfo')):
            by_text.setdefault(line, []).append(n)
        for name, line in zip(self.words('itemname'), self.words('iteminfo')):
            if name[:2] in ('TM', 'TR') and name[2:].isdigit() and len(name) == 4:
                found = [number[self.SAME_TEXT[name]]] if name in self.SAME_TEXT else by_text.get(line, [])
                if len(found) != 1:
                    raise ValueError(f'No move for {name} in Sword')
                machine[name] = found[0]
        machines, records = ([machine[f'{kind}{n:02}'] for n in range(100)] for kind in ('TM', 'TR'))
        return [(0x28, machines), (0x38, [number[name] for name in self.TAUGHT]), (0x3C, records), (0xA8, [number[name] for name in self.TAUGHT_ON_THE_ISLE])]

    def eggs(self, national, form):
        def read(n):
            path = self.data / f'tamagowaza/tamagowaza_{n:04}.bin'
            if not path.is_file():
                return 0, set()
            other, count, *found = struct.unpack('<%dH' % (path.stat().st_size // 2), path.read_bytes())
            return other, set(found[:count])
        other, found = read(national)
        return read(other + form - 1)[1] if form and other else found

    def pokemon(self):
        data, levels = (self.data / 'personal/personal_total.bin').read_bytes(), (self.data / 'waza_oboe/wazaoboe_total.bin').read_bytes()
        teachers, abilities, out = self.teachers(), self.words('tokusei'), {}

        def add(national, form, row):
            own = data[row * self.RECORD:(row + 1) * self.RECORD]
            if not own[0x21] >> 6 & 1:              # not in this game
                return
            moves = {moves[i] for at, moves in teachers for i in bits(own, at, len(moves))} | self.eggs(national, form)
            moves |= {move for move, _ in struct.iter_unpack('<2H', levels[row * self.LEVELS:(row + 1) * self.LEVELS])}
            steps = self.EVOLUTION.iter_unpack((self.data / f'evolution/evo_{row:03}.bin').read_bytes())
            out[national, form] = Record([TYPES[n] for n in own[6:8]], [own[i] for i in (0, 1, 2, 4, 5, 3)],
                                         [abilities[n] for n in struct.unpack_from('<3H', own, 0x18)], self.GENDER[own[0x12]],
                                         struct.unpack_from('<H', own, 0x26)[0] / 10, moves - {0, 0xFFFF},
                                         [(into, max(shape, 0)) for way, _, into, shape, _ in steps if way and into])
        for national in self.numbers():
            add(national, 0, national)
            first, forms = struct.unpack_from('<HB', data, national * self.RECORD + 0x1E)
            for form in range(1, forms) if first else ():
                add(national, form, first + form - 1)
        return out


class Newer(Game):
    """Scarlet and Violet, or Legends: Z-A. earlier: how many places in front of Scarlet's the fields of a Pokemon stand from its types on;
    later: how many behind Scarlet's those of an attack from its target on"""
    GENDER = {12: .875, 25: .75, 50: .5, 75: .25, 89: .125}

    def __init__(self, romfs, words, icons, earlier, later):
        import fb
        import trpfs
        self.files, self.table, self.texts, self.icons, self.earlier, self.later = trpfs.FS(Path(romfs) / 'arc'), fb.T, words, icons, earlier, later

    def text_file(self, name):
        return self.files.read(f'{self.texts}/dat/English/common/{name}.dat')

    def icon(self, number):
        """the picture of an item, or None"""
        return self.files.read(f'{self.icons}/tex/icon_item/item_{number:04}/item_{number:04}.bntx')

    def rows(self, name):
        data = self.files.read(f'avalon/data/{name}.bin')
        return data, self.table.root(data).vtables(0)

    @functools.cache
    def rows_of_pokemon(self):
        """(the file, [(a row, its place in the list of names, its form, its National number)])"""
        data, rows = self.rows('personal_array')
        return data, [(row, *struct.unpack_from('<3H', data, row.struct_at(0))) for row in rows]

    def numbers(self):
        """{place in the list of names: National number}"""
        return {place: number for _, place, _, number in self.rows_of_pokemon()[1] if number}

    def pokemon(self):
        data, rows = self.rows_of_pokemon()
        national, out = self.numbers(), {}
        first, second, *abilities, _, _, gender = range(5 - self.earlier, 13 - self.earlier)
        names = self.words('tokusei')
        stats, evolutions, *learned, levels = (place - self.earlier for place in (22, 23, 24, 25, 26, 27))
        for row, _, form, number in rows:
            if not number or not row.sc(1, '?'):    # not in this game
                continue
            count, at = row.vec(levels)
            moves = {struct.unpack_from('<H', data, at + 4 * i)[0] for i in range(count)}.union(*(row.vsc(field, 'H') for field in learned))
            count, at = row.vec(evolutions)
            steps = [struct.unpack_from('<2H', data, at + 16 * i + 12) for i in range(count)]
            group, females = struct.unpack_from('<2B', data, row.struct_at(gender))
            own, body = row.struct_at(stats), row.struct_at(0)
            out[number, form] = Record([TYPES[row.sc(field, 'B')] for field in (first, second)], [*data[own:own + 6]],
                                       [names[row.sc(field, 'H')] for field in abilities], {1: 'M', 2: 'F', 3: 'N'}.get(group) or self.GENDER[females],
                                       struct.unpack_from('<H', data, body + 10)[0] / 10,
                                       moves - {0, 0xFFFF}, [(national.get(into, 0), shape) for into, shape in steps])
        return out


def load(job, folder):
    """the three games, the newest facts first. folder: a place for the decoder, which is compiled here"""
    sys.path[:0] = [str(SPECTACLE / 'builders' / name) for name in ('gmax-models', 'motion')]
    about = importlib.util.spec_from_file_location('gmax_models', SPECTACLE / 'builders/gmax-models/build.py')
    models = importlib.util.module_from_spec(about)
    about.loader.exec_module(models)
    models.compile_tools({'work': job['cache'], **{name: job.get(name) for name in SOURCES}}, Path(folder))
    return [Newer(job['scarlet'], 'message', 'appli', 0, 0), Sword(job['sword']), Newer(job['za'], 'ik_message', 'ui', 2, 1)]
