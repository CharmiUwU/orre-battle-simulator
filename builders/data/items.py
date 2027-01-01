"""The items that do something in a battle: our own list of them, the Mega Stones and the Z-Crystals of the engine's tables."""
import re

from roster import to_id
from switch import TYPES

# A row of the engine's crystals: the type of its moves, or 0xFF for a Pokemon's own: that Pokemon, the move it changes; then the number of its Z-Move
CRYSTAL = re.compile(r'^\s*\{ (\w+), (\d+), (\d+), \d+, \d+, \d, (\d+), \{ [\d, ]+ \}, \{ [\d, ]+ \} \},\s*/\* ([^:*]+?)(?::[^*]*)? \*/', re.M)
Z_MOVES = [622 + 2 * n for n in range(18)]          # of the types, in the order of their numbers
NEW_NAMES = {'stick': 'leek'}       # an item the newest games call by another name
UNKNOWN_TYPE = 9                                    # the engine counts its type "???" after Steel, the later games do not


def crystals(text):
    """{id: (type or None, National number of the Pokemon, number of the move, number of the Z-Move)}"""
    out = {}
    for own, pokemon, move, z_move, name in CRYSTAL.findall(text('gen6_zmoves.h')):
        kind = None if own == '0xFF' else int(own) - (int(own) > UNKNOWN_TYPE)
        out[to_id(name)] = (None, int(pokemon), int(move), int(z_move)) if kind is None else (TYPES[kind], None, None, Z_MOVES[kind])
    return out


def table(rows, own, species, moves, z_moves, text):
    """{id: entry of items.json without its name and text}. rows: {id: number} of the items the game knows. z_moves: the names of all moves by their numbers"""
    out = {key: {'group': group} for group, keys in own['items'].items() for key in keys if key in rows}
    holders = {}
    for key, entry in species.items():
        for mega in entry['mega']:
            if mega['stone'] and entry['kind'] in ('', 'look'):
                holders.setdefault(mega['stone'], []).append(key)
    out.update({stone: {'group': 'stone', 'for': keys} for stone, keys in holders.items() if stone not in out})
    names = {move['num']: key for key, move in moves.items()}
    first = {entry['num']: key for key, entry in species.items() if key == entry['base']}
    for key, (kind, pokemon, move, z_move) in crystals(text).items():
        out[key] = {'group': 'crystal', 'zmove': z_moves[z_move], **({'type': kind} if kind else {'move': names[move], 'for': [first[pokemon]]})}
    for key, keys in own['for'].items():
        if key in out:
            out[key]['for'] = keys
    return {key: {**out[key], 'engine': row} for key, row in rows.items() if key in out}
