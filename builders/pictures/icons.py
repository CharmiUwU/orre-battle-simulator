"""The pictures of the items as the player's games have them: large in Scarlet and Legends: Z-A, and for what those two do not have any more the small ones
of Sword. Those are older still, drawn point by point with a white line around them; here they become large ones with smooth outlines."""
from PIL import Image
import numpy as np
from scipy.ndimage import binary_dilation
from scipy.special import ndtr

import items
import portraits
import roster

SIDE = 160                          # of the large ones. An item that is not in the game shows a small question mark there
DOT = 2                             # the side of a point in a small one
WHITE = 200                         # from here on a colour belongs to the white line
LIKE = 22                           # colours that are no further apart count as one
SOFT, FINE = .7, 16                 # how far a point's colour reaches, in points, and how finely its edge is drawn
LONGEST, TIMES = 144, 7.5           # how long a small one may become, and how many times as large


def wanted(megas, text):
    """the ids of all items of the menus"""
    listed = {key for group in roster.own('choices')['items'].values() for key in group}
    return sorted(listed | {mega.stone for mega in megas.values() if mega.stone} | {*items.crystals(text)})


def bare(points):
    """a small picture without its white line, which is one or two points wide"""
    clear, white = points[:, :, 3] == 0, points[:, :, :3].min(2) >= WHITE
    clear |= binary_dilation(clear, np.ones((3, 3)), border_value=1) & white
    clear |= binary_dilation(clear, border_value=1) & white
    return points * ~clear[:, :, None]


def smooth(points):
    """a square picture FINE times as large: each place has the colour that most of its surroundings have"""
    colours, count = np.unique(points.reshape(-1, 4).astype(int), axis=0, return_counts=True)
    kept = []
    for colour in colours[np.argsort(-count)]:
        if all(np.abs(colour - other).max() > LIKE for other in kept):
            kept.append(colour)
    kept = np.array(kept)
    which = np.abs(points[:, :, None].astype(int) - kept).max(3).argmin(2)
    within = ndtr(((np.arange(len(points) * FINE)[:, None] + .5) / FINE - np.arange(len(points) + 1)) / SOFT)
    reach = within[:, :-1] - within[:, 1:]
    return kept[np.argmax([reach @ (which == number) @ reach.T for number in range(len(kept))], axis=0)]


def large(points):
    """a small picture as large as the others"""
    picture = smooth(np.pad(bare(points), ((1, 1), (1, 1), (0, 0)))).astype(np.float32) / 255
    ys, xs = np.nonzero(picture[:, :, 3])
    picture = picture[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = (max(1, round(side * min(LONGEST / max(picture.shape[:2]), TIMES / FINE))) for side in picture.shape[:2])
    out = np.zeros((SIDE, SIDE, 4), np.uint8)
    out[(SIDE - h) // 2:, (SIDE - w) // 2:][:h, :w] = portraits.shrink(picture, w, h)
    return out


def draw(games, keys, out):
    """a file for each item; the ids of those that no game has a picture of"""
    import bntx                     # (it asks for the decoder that switch.load compiles)
    scarlet, sword, za = games
    listed = [(game, {roster.to_id(name): number for number, name in reversed([*enumerate(game.words('itemname'))])}) for game in (scarlet, za, sword)]
    missing = []
    for key in keys:
        name = items.NEW_NAMES.get(key, key)
        for game, numbers in listed:
            data = game.icon(numbers[name]) if name in numbers else None
            picture = bntx.textures(data)[0] if data else None
            if picture and (game is sword or picture['width'] == SIDE):
                width, height, pixels = bntx.decode(picture)
                pixels = np.frombuffer(pixels, np.uint8).reshape(height, width, 4)
                Image.fromarray(large(pixels[::DOT, ::DOT]) if game is sword else pixels).save(out / f'{key}.png', optimize=True)
                break
        else:
            missing.append(key)
    return missing
