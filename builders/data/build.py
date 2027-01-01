"""The facts the menus show and check teams with: species.json, moves.json, items.json, abilities.json and learnsets.json.

What a Pokemon is and can learn, the attacks and all names and texts come from the player's Scarlet, Sword and Legends: Z-A, in this order. What none of
them has any more comes from the files of Orre Launcher for the older generations. Which rows the game has, and its Mega Evolutions and Z-Moves, are read
from the simulator's own source. Every entry has the number of its row in the game under "engine"."""
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import items
import moves
import older
import roster
from roster import to_id
import switch

LAST = (151, 1), (251, 2), (386, 3), (493, 4), (649, 5), (721, 6), (809, 7), (905, 8), (1025, 9)        # the last Pokemon of each generation
REGION = {'Alola': 7, 'Galar': 8, 'Hisui': 8, 'Paldea': 9, 'Gmax': 8, 'Ultra': 7, 'Primal': 6}          # and that of a form by a word of its name
LATER = {'zygarde10': 7, 'zygardecomplete': 7, 'greninjabond': 7, 'greninjaash': 7, 'dialgaorigin': 8, 'palkiaorigin': 8, 'basculinwhitestriped': 8,
         'ursalunabloodmoon': 9}
CLASSES = 'restricted', 'mythical', 'legendary', 'ultra', 'paradox'
UNUSABLE = "This move can't be used. It's recommended"                      # begins the text of a move that a game no longer has
NO_TEXT = '', '- - -', 'N/A', '-----'
FEW = 8                             # a form with fewer moves of its own has those of its Pokemon too
ONLY_IN_BATTLE = 'mega', 'primal', 'ultra', 'giant', 'battle'
ENGINE_TYPES = switch.TYPES[:items.UNKNOWN_TYPE] + ['???'] + switch.TYPES[items.UNKNOWN_TYPE:]
TWO_TEXTS = 852                     # Scarlet and Z-A have two texts for this move, so those of all later ones stand one place further back


def words(games, names, about=None):
    """{id: (its number, name, text)} of one kind of thing, from the first game that has it"""
    out = {}
    for game in games:
        lines, more = game.words(names), game.words(about) if about else []
        longer = len(more) > len(lines)
        for number, name in enumerate(lines):
            key, text = to_id(name), more[number + (longer and number >= TWO_TEXTS)] if about else ''
            if text in NO_TEXT or text.startswith(UNUSABLE):
                text = ''
            if key and (key not in out or text and not out[key][2]):
                out[key] = *out.get(key, (number, name))[:2], text
    return out


def numbers(looks, games):
    """{id of a first form: National number}"""
    listed = {to_id(game.words('monsname')[place]): number for game in games for place, number in game.numbers().items()}
    return {key: listed[key] for key, look in looks.items() if key == look.base}


def gather(games, old, looks, places):
    """({id: the newest Record of it}, {id: the numbers of all moves it can learn in one of the games}, {id: [what it evolves into]})"""
    forms, newest, learned, becomes = roster.own('forms'), {}, {}, {}

    def take(key, record, into):
        newest.setdefault(key, record._replace(abilities=[to_id(name) for name in record.abilities]))
        learned.setdefault(key, set()).update(record.moves)
        into = [other for other in into if other and other != key]
        becomes[key] = [*dict.fromkeys((*becomes.get(key, ()), *into))]
    for game in games:
        found = game.pokemon()
        for (number, form), record in found.items():
            key = places.get((number, form))
            if not key:
                continue
            if key in forms['stats of another form']:
                record = record._replace(stats=found[number, forms['stats of another form'][key]].stats)
            hidden = found.get((number, forms['hidden ability of another form'].get(key)))
            if hidden:
                record = record._replace(abilities=[*record.abilities[:2], hidden.abilities[0]])
            take(key, record, [places.get(into) for into in record.becomes])
    for key, record in old.items():
        take(key, record, record.becomes)
    for key, before in forms['evolved from'].items():
        becomes[before].append(key)
    for key, facts in forms['facts'].items():
        newest[key] = newest[looks[key].parent]._replace(**facts)
    return newest, learned, becomes


def generation(key, look, number, mega):
    if mega and look.kind == 'mega':
        return mega.generation
    region = [REGION[word] for word in look.name.split('-')[1:] if word in REGION]
    return region[0] if region else LATER.get(key) or next(generation for last, generation in LAST if number <= last)


def species(looks, megas, names, national, newest, becomes, own):
    """{id: entry of species.json}"""
    first = {look.row: key for key, look in looks.items() if not look.form}
    females, giants, out = roster.females(), {look.row for look in looks.values() if look.kind == 'giant'}, {}
    for key, look in looks.items():
        number, name, mega = national[look.base], look.name or names[look.base][1], megas.get(key)
        holder = look.parent if not look.form else first[look.row]
        facts = newest.get(key) or newest[holder]
        kind = next((name for name in CLASSES if number in own[name]), None)
        if mega:
            facts = facts._replace(types=[ENGINE_TYPES[n] for n in mega.types], stats=mega.stats, abilities=[mega.ability] * 3, weight=mega.weight)
        one, two, hidden = facts.abilities
        form = name[len(names[look.base][1]) + 1:].replace('Pokeball', 'Poké Ball') if look.name else ''
        entry = {
            'num': number, 'name': name, 'base': look.base, 'form': form, 'types': [*dict.fromkeys(facts.types)], 'stats': facts.stats,
            'abilities': [one, two if two != one else None, hidden if hidden != one else None], 'gender': facts.gender, 'weight': facts.weight,
            'gen': generation(key, look, number, mega), 'battleOnly': look.kind in ONLY_IN_BATTLE, 'kind': look.kind,
            'holder': holder if holder != key else None, 'engine': {'row': look.row, 'form': look.form}}
        if key == look.base:
            entry['forms'] = [other for other, x in looks.items() if x.base == key and other != key]
        entry['mega'] = [{'stone': megas[other].stone or None, 'id': other} for other, x in looks.items() if x.kind in ('mega', 'primal') and x.parent == key]
        entry.update(gmax=not look.form and look.row in giants, legend=kind in CLASSES[:3], **{'class': kind})
        if key in own['needs']:
            entry['needs'] = own['needs'][key]
        if not look.kind and roster.packed(look.row) in females:
            entry['female'] = True
        out[key] = entry
    for key, into in becomes.items():
        if not out[key]['kind']:                    # (the first form in front)
            into = sorted((other for other in into if not out[other]['kind']), key=lambda other: other != out[other]['base'])
            if into:
                out[key]['evolves'] = into
            for other in into:
                out[other].setdefault('from', key)
    return out


def learnsets(entries, attacks, learned, own):
    """{id: [ids of moves]}: everything a Pokemon can learn in one of the games, and what it could learn before it evolved"""
    ids, out = {move['num']: key for key, move in attacks.items()}, {}

    def moves_of(key):
        if key not in out:
            entry = entries[key]
            out[key] = learned.get(key, set()).union(moves_of(entry['from']) if 'from' in entry else ())
            if entry['base'] != key and len(out[key]) < FEW:              # a form the games have no list for
                out[key] |= moves_of(entry['base'])
        return out[key]
    for key, entry in entries.items():
        if not entry['kind']:
            moves_of(key)
    for key, more in own['also learn'].items():
        out[key] = moves_of(entries[key]['holder'] or key).union(attacks[move]['num'] for move in more)
    out['smeargle'] = {move['num'] for key, move in attacks.items() if key not in own['not for sketch']}
    missing = sorted({number for known in out.values() for number in known if number not in ids})
    if missing:
        print('Moves the game does not have:', *missing)
    return {key: [ids[number] for number in sorted(out[key]) if number in ids] for key in entries if key in out}


def abilities(entries, rows, games, text):
    """{id: entry of abilities.json}. An ability has the row after its National number; those only Mega Evolutions of Z-A have are named by the engine"""
    named, later = words(games, 'tokusei', 'tokuseiinfo'), text('gen9_abilities.h')
    names, texts = ({int(row): line for row, line in re.findall(pattern, later)} for pattern in (r'\{ (\d+), "([^"]+)", \d \}', r'M9A_DOC \+ (\d+), "([^"]+)"'))
    used = {ability for entry in entries.values() for ability in entry['abilities'] if ability}
    known, out = {**rows, **{key: named[key][0] + 1 for key in sorted(used - {*rows})}}, {}
    for key, row in known.items():
        name, about = named[key][1:] if key in named else (names[row], texts[row])
        out[key] = {'name': name, 'text': about, 'engine': row}
    return out


def check(files):
    """everything has a name, and nothing asks for something that is not there"""
    entries, attacks, held, skills, known = (files[name] for name in ('species', 'moves', 'items', 'abilities', 'learnsets'))
    wrong = [f'the Pokemon {number}' for number in {*range(1, LAST[-1][0] + 1)} - {entry['num'] for entry in entries.values()}]
    wrong += [f'the ability {x}' for entry in entries.values() for x in entry['abilities'] if x and x not in skills]
    wrong += [f'the item {x}' for entry in entries.values() for x in (*(mega['stone'] for mega in entry['mega']), entry.get('needs')) if x and x not in held]
    wrong += [f'the moves of {key}' for key, entry in entries.items() if not entry['kind'] and not known[key]]
    wrong += [f'the holder of {key}' for key, item in held.items() if any(x not in entries for x in item.get('for', ()))]
    wrong += [f'the text of {key}' for name in ('items', 'abilities') for key, entry in files[name].items() if not entry['text']]
    wrong += [f'the text of {key}' for key in {move for moves in known.values() for move in moves} if not attacks[key]['text']]
    if wrong:
        sys.exit('The facts of the simulator are not complete. Missing: ' + ', '.join(sorted({*wrong})[:20]))


def build(job):
    text, rows, own = roster.engine(job['kit']), roster.rows(job['kit']), roster.own('choices')
    looks, megas = roster.looks(job['kit'], text)
    games = switch.load(job, job['parts'])
    old, old_texts = older.load(job['launcher'])
    national = numbers(looks, games)
    newest, learned, becomes = gather(games, old, looks, roster.places(looks, national))
    entries = species(looks, megas, words(games, 'monsname'), national, newest, becomes, own)
    named, facts, attacks = words(games, 'wazaname', 'wazainfo'), moves.table([games[0], games[2]]), {}
    for key, row in sorted(roster.firsts(rows['m']).items(), key=lambda move: move[1]):
        number, name, about = named[key]
        attacks[key] = {'name': name, **facts[number], 'text': about or old_texts.get(number) or own['text'].get(key, ''), 'engine': row}
    named, z_moves = words(games, 'itemname', 'iteminfo'), {n: name for game in games[1::-1] for n, name in enumerate(game.words('wazaname')) if name}
    held = {}
    for key, facts in items.table(roster.firsts(rows['i']), own, entries, attacks, z_moves, text).items():
        name, about = named[items.NEW_NAMES.get(key, key)][1:]
        held[key] = {'name': name, 'text': about, **facts}
    files = {'species': entries, 'moves': attacks, 'items': held, 'abilities': abilities(entries, roster.firsts(rows['a']), games, text),
             'learnsets': learnsets(entries, attacks, learned, own)}
    check(files)
    out = Path(job['out']) / 'data'
    out.mkdir(parents=True, exist_ok=True)
    for name, table in files.items():
        (out / f'{name}.json').write_text(json.dumps(table, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
        print(len(table), name)


if __name__ == '__main__':
    build(json.loads(Path(sys.argv[1]).read_text(encoding='utf8')))
