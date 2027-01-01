"""The pictures of the menus: the head and the whole body of every Pokemon and form, drawn from the models of the 11n edition, the items from the player's
Switch games, and the stages from the rooms of Pokemon XD and of the 11n edition. A picture is called after the id of what it shows: faces/ID.png and
pokemon/ID.png, shiny ID-s.png, a female that looks different ID-f.png and ID-fs.png, items/ID.png, and stages/NN.jpg after the number of the stage."""
import functools
import json
from multiprocessing import get_context
from pathlib import Path
import sys

from PIL import Image

HERE = Path(__file__).resolve().parent
SPECTACLE = HERE.parents[1] / 'spectacle'
DRAWING = [SPECTACLE / 'builders' / name for name in ('newest-faces', 'newest-corrections', 'z-body')]
sys.path[:0] = map(str, (HERE, HERE.parent / 'data', *DRAWING, SPECTACLE))

import drawing
import icons
from pack import Pack
import roster
import stages
import switch

PACKS = 'pokemon-newest-3.bin', 'pokemon-newest-forms-3.bin'
ELSEWHERE = {'meowsticfmega': (704, 2)}                     # a look that stands at another place of the packs


def wanted(looks):
    """{(row of the packs, form): the names of the pictures that show it, and those of its shiny ones}"""
    females, out = roster.females(), {}
    for key, look in looks.items():
        row = roster.packed(look.row)
        out.setdefault(ELSEWHERE.get(key, (row, look.form)), []).append((key, key + '-s'))
        if row in females and not look.form:
            out[row, roster.FEMALE] = [(key + '-f', key + '-fs')]
    return out


def jobs(kit, names):
    """(place, names, [model, shiny model]) of all looks, as they follow each other in the packs"""
    for name in PACKS:
        pack = Pack(kit / 'mods/roster' / name)
        for part in ('SPEC', 'LOOK', 'FORM'):
            for row, form, _, pieces in pack.models(part) if part in pack.parts else ():
                if (row, form) in names:
                    yield (row, form), names[row, form], pieces[:2]


def draw(out, job):
    """the pictures of one look; how many"""
    place, names, models = job
    for folder, pictures in zip(('faces', 'pokemon'), drawing.draw(place, models)):
        for both in names:
            for name, picture in zip(both, pictures):
                Image.fromarray(picture).save(out / folder / f'{name}.png', optimize=True)
    return len(names)


def build(job):
    kit, out, parts = Path(job['kit']), Path(job['out']) / 'pictures', Path(job['parts'])
    for folder in (*(out / name for name in ('pokemon', 'faces', 'items', 'stages')), parts):
        folder.mkdir(parents=True, exist_ok=True)
    text = roster.engine(kit)
    looks, megas = roster.looks(kit, text)
    if missing := icons.draw(switch.load(job, parts), icons.wanted(megas, text), out / 'items'):
        print('no picture of', ', '.join(missing), flush=True)
    if stages.build(job, out / 'stages') != len(list((kit / 'Previews').glob('*.jpg'))):
        sys.exit('The 11n edition does not have all stages. Is it complete?')
    names, library, done = wanted(looks), drawing.prepare(parts), 0
    count = sum(map(len, names.values()))
    print(count, 'looks to draw', flush=True)
    with get_context('spawn').Pool(int(job['jobs']), drawing.load, (library,)) as pool:
        for step, number in enumerate(pool.imap_unordered(functools.partial(draw, out), jobs(kit, names)), 1):
            done += number
            if step % 300 == 0:
                print(done, 'looks drawn', flush=True)
    if done != count:
        sys.exit(f'The 11n edition has no models for {count - done} looks. Is it complete?')


if __name__ == '__main__':
    build(json.loads(Path(sys.argv[1]).read_text(encoding='utf8')))
