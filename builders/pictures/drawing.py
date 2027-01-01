"""The head and the whole body of a look, without a background, drawn from its two models (normal and shiny) with the drawing that Spectacle 11n has for its
own portraits, and seen from the same places."""
import json
from pathlib import Path

import numpy as np

import framing
import look3d
from look import Look
import portraits
import raster
from roster import GIANT

HEAD, BODY = 192, 256               # the sides of the pictures
TALL = 232                          # the longer side of a body in its picture. It stands on the lower edge, as in the game's own
UNOWN = 201
TABLES = Path(framing.__file__).parent
EYES, FRAMES, ROWS = (json.loads((TABLES / f'{name}.json').read_text(encoding='utf8')) for name in ('eyes', 'frames', 'rows'))
# {(row, form): the name of the look there}. The first ones are set by hand under another name than that of their row
NAMES = {(774, 0): 'kept/SPEC-774-0', (775, 0): 'kept/SPEC-775-0', (870, 3): 'kept/FORM-884-3', (887, 1): 'kept/FORM-887-1', (404, 1): 'by-hand/404-1',
         (405, 1): 'by-hand/405-1'}
NAMES.update({tuple(map(int, (key + ':0').split(':')[:2])): name for part in ('SPEC', 'LOOK', 'FORM') for key, name in ROWS[part].items()})


def prepare(folder):
    """compile what draws; the path is for load()"""
    look3d.prepare(folder)
    return raster.prepare(folder)


load = raster.load                  # for every process that draws


def named(place):
    """(the name of a look in the tables of Spectacle 11n, what frames its head)"""
    row, form = place
    if form == GIANT:
        return f'giant/{row}-{form}', framing.giant
    if row == UNOWN and form:
        return f'form/{row}-{form}', framing.round_whole
    return NAMES[place], framing.best


def settings(name):
    """what is set by hand for a look; a female one is seen as the male one is"""
    own = FRAMES.get(name, FRAMES.get(name.replace('female/', 'base/'), {}))
    return FRAMES[own] if isinstance(own, str) else own


def draw(place, models):
    """([head, shiny head], [body, shiny body]). Where both models stand the same, both are seen from the same place"""
    name, view = named(place)
    looks = normal, shiny = [Look(model, EYES.get(name, ''), settings(name)) for model in models]
    first = view(normal)
    same = len(normal.points) == len(shiny.points) and len(normal.parts) == len(shiny.parts) and \
        float(np.abs(normal.points - shiny.points).max()) < .02 * first[2]
    if same:
        shiny.hidden, shiny.left_out = normal.hidden, normal.left_out
    heads = [portraits.clear(look.draw(at, HEAD, fine=4)) for look, at in ((normal, first), (shiny, first if same else view(shiny)))]
    for look in looks:
        look.hidden = None
    first = framing.whole(normal)
    bodies = [portraits.clear(look.draw(at, BODY, fine=3)) for look, at in ((normal, first), (shiny, first if same else framing.whole(shiny)))]
    return heads, standing(bodies)


def standing(bodies):
    """bodies with the game's thin black line, as large as they may be, on the lower edge of their pictures"""
    bodies = [portraits.lined(body) for body in bodies]
    ys, xs = np.nonzero(np.maximum(bodies[0][:, :, 3], bodies[1][:, :, 3]) > .1)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    scale = TALL / max(x1 - x0, y1 - y0)
    w, h = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
    left, out = (BODY - w) // 2, []
    for body in bodies:
        picture = np.zeros((BODY, BODY, 4), np.uint8)
        picture[BODY - h:, left:left + w] = portraits.shrink(body[y0:y1, x0:x1], w, h)
        out.append(picture)
    return out
