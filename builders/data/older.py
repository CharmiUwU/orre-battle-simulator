"""The third to the seventh generation, from the files of Orre Launcher (MIT), which were made from the data of Pokemon Showdown (MIT)."""
import json
from pathlib import Path

from roster import to_id
from switch import Record

NEWEST = 'gen7.json'                                # it has the facts of all Pokemon up to its generation
LEARNSETS = 'gen3-learnsets.json', 'gen4-learnsets.json', 'gen6-learnsets.json', 'gen7-learnsets.json'
EVOLUTIONS = 'gen4.json', 'gen6.json', NEWEST
STATS = 'hp', 'attack', 'defense', 'spAttack', 'spDefense', 'speed'
GENDER = {0: 'M', 100: 'F', 'genderless': 'N'}


def load(launcher):
    """({id: Record}, {number of a move: a short text})"""
    folder = Path(launcher) / 'src/generations'
    files = {name: json.loads((folder / name).read_text(encoding='utf8')) for name in {*LEARNSETS, *EVOLUTIONS}}
    rows = files[NEWEST]['species']
    ids = {number: to_id(row['name']) for number, row in rows.items()}
    moves, becomes = {key: set() for key in ids.values()}, {key: [] for key in ids.values()}
    for name in LEARNSETS:
        for number, known in files[name]['species'].items():
            learned = moves[ids[number]]
            learned.update(move for _, move in known.get('levelUp', ()))
            learned.update(*(known.get(kind, ()) for kind in ('tm', 'tutor', 'egg', 'event')))
    for name in EVOLUTIONS:
        for number, row in files[name]['species'].items():
            becomes[ids[number]] += [ids[str(step['into'])] for step in row.get('evolutions', ()) if str(step['into']) in ids]
    out = {}
    for number, row in rows.items():
        first, second = [*row['abilities'], None][:2]
        gender = GENDER[row['gender']] if row['gender'] in GENDER else 1 - row['gender'] / 100
        out[ids[number]] = Record([x.lower() for x in row['types']], [row['stats'][x] for x in STATS], [first, second or first, row.get('hidden') or first],
                                  gender, row['weight'], moves[ids[number]], becomes[ids[number]])
    return out, {int(number): row['description'] for number, row in files[NEWEST]['moves'].items()}
