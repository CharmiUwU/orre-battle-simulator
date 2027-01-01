"""The pictures of the trainers for the menus, drawn from their battle models: everybody of own/cast.json from the player's disc of XD, and the trainers of
Pokemon Masters EX if the 11n edition has them. trainers/ID.png is the whole person and trainers/ID-h.png the head, with - in the place of the : in the id."""
import json
from multiprocessing import Pool
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from figure import Figure        # (first of all: it adds the folders of the readers)
import look3d
import portrait
import raster
from tools.gcdisc import Disc, Fsys

MASTERS = 'mods/trainers/masters'


def start(work):
    """a process that draws: with the loops compiled in the work folder"""
    raster.load(raster.prepare(work))
    look3d.prepare(work)


def draw(job):
    file, model, source = job
    try:
        if model:
            archive = Fsys(Disc(source).read(f'pkx_{model}.fsys'))
            data = archive.extract(archive.entries[0])
        else:
            data = Path(source).read_bytes()
        figure = Figure(data)
        portrait.whole(figure).save(file, 'PNG', optimize=True)
        portrait.head(figure).save(file.with_name(file.stem + '-h.png'), 'PNG', optimize=True)
    except Exception as error:
        return f'{file.stem}: {error!r}'


def build(job):
    out, kit = Path(job['out']) / 'pictures/trainers', Path(job['kit'])
    out.mkdir(parents=True, exist_ok=True)
    cast = json.loads((Path(job['own']) / 'cast.json').read_text(encoding='utf8'))['trainers']
    todo = [(out / (one['id'].replace(':', '-') + '.png'), one['model'], job['xd']) for one in cast if 'model' in one]
    todo += [(out / f'masters-{path.parent.name}.png', None, path) for path in sorted((kit / MASTERS).glob('*/battle.pkx'))]
    start(job['parts'])
    print(len(todo), 'trainers', flush=True)
    with Pool(int(job['jobs']), start, (job['parts'],)) as pool:
        wrong = [error for error in pool.imap_unordered(draw, todo) if error]
    if wrong:
        sys.exit(f'{len(wrong)} pictures of trainers could not be drawn. The first: {sorted(wrong)[0]}')


if __name__ == '__main__':
    build(json.loads(Path(sys.argv[1]).read_text(encoding='utf8')))
