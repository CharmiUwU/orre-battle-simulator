"""Attacks: their numbers and what else is to be known about them, from Scarlet's table of moves. It still has every older one, with its newest numbers,
and they are those the simulator plays with. Moves that came after Scarlet are read from Legends: Z-A."""
import struct

from switch import TYPES

# Fields of a row
NUMBER, TYPE, QUALITY, KIND, POWER, ACCURACY, PP, PRIORITY, MOST, LEAST = 0, 2, 3, 4, 5, 6, 7, 8, 9, 10
CONDITION, FLINCH, DRAIN, TARGET, STATS = 11, 13, 15, 17, 18
FLAGS = {20: 'contact', 21: 'charge', 22: 'recharge', 27: 'punch', 28: 'sound', 29: 'dance', 33: 'heal', 48: 'powder', 49: 'bite', 50: 'bullet',
         54: 'slicing', 55: 'wind'}
SPECIAL_EFFECT = 53                                 # an effect after the hit that no other field tells
ON_ITSELF = 7                                       # the quality of an attack that changes the stats of its user
SURE = 101                                          # the accuracy of a move that never misses
KINDS = 'status', 'physical', 'special'
# Whom a move is for, by its number there. The own side, the whole field and an ally count as "self": nobody has to be chosen
TARGETS = {**dict.fromkeys((1, 2, 6, 7, 8, 10, 12), 'self'), 0: 'one', 3: 'one', 4: 'others', 5: 'foes', 9: 'random', 11: 'foe side', 13: 'set'}
LAST = (165, 1), (251, 2), (354, 3), (467, 4), (559, 5), (621, 6), (742, 7), (850, 8), (920, 9)        # the last move of each generation


def table(games):
    """{National number: entry of moves.json without its name and text}. games: Scarlet and Legends: Z-A"""
    out = {}
    for game in games:
        data, rows = game.rows('waza_array')
        for row in rows:
            number = row.sc(NUMBER, 'H')
            if number not in out:
                out[number] = {**entry(data, row, game.later), 'gen': next(generation for last, generation in LAST if number <= last), 'num': number}
    return out


def entry(data, row, later):
    """later: how many places the fields from TARGET on stand behind Scarlet's"""
    accuracy, most, drain = row.sc(ACCURACY, 'B'), row.sc(MOST, 'B'), row.sc(DRAIN, 'b')
    out = {'type': TYPES[row.sc(TYPE, 'B')], 'kind': KINDS[row.sc(KIND, 'B')], 'power': row.sc(POWER, 'B'), 'accuracy': 0 if accuracy == SURE else accuracy,
           'pp': row.sc(PP, 'B'), 'priority': row.sc(PRIORITY, 'b'), 'target': TARGETS[row.sc(TARGET + later, 'B')],
           'flags': [word for field, word in FLAGS.items() if row.sc(field + later, '?')]}
    if most > 1:
        out['hits'] = [row.sc(LEAST, 'B'), most]
    if drain:                                       # percent of the damage, less than 0 for recoil
        out['drain'] = drain
    side = max(row.sc(FLINCH, 'B'), chance(data, row, later), 100 if row.sc(SPECIAL_EFFECT + later, '?') else 0)
    if side:                                        # how often it does something after the hit
        out['side'] = side
    return out


def chance(data, row, later):
    """The highest chance of a condition or of a change of stats; a price the user pays for a strong attack is none"""
    condition, stats = row.struct_at(CONDITION), row.struct_at(STATS + later)
    changes = [struct.unpack_from('<BbB', data, stats + 3 * i) for i in range(3)] if stats else []
    own = row.sc(QUALITY, 'B') == ON_ITSELF
    return max([data[condition + 2] if condition else 0] + [often for stat, step, often in changes if stat and (step > 0 or not own)])
