"""The pictures of a trainer for the menus: the whole person standing on the lower edge, and his head and shoulders. He is turned a little and lit from the front,
with a black line around; the rest is clear."""
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

from framing import rotation

WIDTH, HEIGHT, LINE, FINE = 768, 1024, 5, 3         # the whole person: the picture, the width of the line, and how much finer all is drawn
TALL, LEAST = 19, .82                               # from this height on somebody fills the picture; a child still fills this share of it
HEAD, HEAD_LINE, HEAD_FINE = 256, 3, 4              # the head: the same
SHARE, OVER, EDGE = .7, .12, .03                    # what the head takes of its picture, the room above it, and the least room above hair and hats
WIDEST, MANE = 1.25, .5                             # a head counts as wide as this many of its heights at most; what rises higher than this over it may leave the picture
VIEW = rotation(-18, 3)                             # how far to the side and from how far above he is seen


def drawn(figure, middle, side, width, height, line, fine, **options):
    """a picture of him, in the middle of it this place; `side` is as long as the picture is high"""
    image = np.clip(figure.draw((VIEW, np.array([*middle, 0]) @ VIEW, side), height * fine, **options), 0, 1)
    edge = (height - width) // 2 * fine
    image = image[:, edge:edge + width * fine]
    around = np.clip(line * fine + .5 - distance_transform_edt(image[:, :, 3] < .5), 0, 1)
    image[:, :, 3] += (1 - image[:, :, 3]) * around        # (the line lies behind him)
    image = image.reshape(height, fine, width, fine, 4).mean((1, 3))
    clearness = image[:, :, 3:]
    colour = np.where(clearness > 1e-4, image[:, :, :3] / np.maximum(clearness, 1e-4), 0)
    return Image.fromarray((np.concatenate([np.clip(colour, 0, 1), clearness], 2) * 255 + .5).astype(np.uint8))


def whole(figure):
    places, height = figure.points @ VIEW.T, figure.points[:, 1]
    places = places[figure.visible & (height > -.02 * height[figure.visible].max())]        # (the tip of a cane is under the floor)
    low, high = places.min(0), places.max(0)
    wide, tall = (high - low)[:2]
    share = np.clip(np.sqrt(tall / TALL), LEAST, 1)
    side = max(tall / (1 - 2 * LINE / HEIGHT) / share, wide / ((WIDTH - 2 * LINE) / HEIGHT))
    return drawn(figure, [(low[0] + high[0]) / 2, low[1] + side * (.5 - LINE / HEIGHT)], side, WIDTH, HEIGHT, LINE, FINE)


def head(figure):
    """His head is what the joint carries that carries most, if high points count much more than low ones. Of two that carry about the same it is the upper one."""
    joints, main, height = len(figure.m.joints), figure.main[figure.visible], figure.points[figure.visible][:, 1].clip(0)
    carried = np.bincount(main, height ** 3, joints)
    middle = np.bincount(main, height, joints) / np.maximum(np.bincount(main, minlength=joints), 1)
    joint = np.where(figure.under(carried.argmax()) & (carried > .8 * carried.max()), middle, 0).argmax()
    places = figure.points @ VIEW.T
    low, high = (edge(places[figure.visible & (figure.main == joint)], 0) for edge in (np.min, np.max))
    wide, tall = (high - low)[:2]
    hair = places[figure.visible & figure.under(joint)[figure.main]][:, 1].max() - high[1]
    hair *= hair < MANE * tall
    side = max(np.clip(wide, tall, WIDEST * tall) / SHARE, (tall + hair) / (SHARE + OVER - EDGE))
    middle = [(low[0] + high[0]) / 2, high[1] + max(side * OVER, hair + side * EDGE) - side / 2]
    person = figure.under(figure.above(joint)[-3])[figure.main]        # (without the peon who holds Krane)
    parts = {i for i, (_, _, _, (a, b)) in enumerate(figure.parts) if person[a:b].any()}
    return drawn(figure, middle, side, HEAD, HEAD, HEAD_LINE, HEAD_FINE, only=parts)
