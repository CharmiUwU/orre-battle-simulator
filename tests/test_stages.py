"""The pictures of the stages: how the console's lists become triangles, and how materials are mixed. Needs clang, no game."""
import ctypes as ct
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace as Thing
import unittest

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'builders/pictures'), str(ROOT / 'spectacle')]
import stages

SIZE = 8
SOLID, LIGHT = ('ONE', 'ZERO'), ('SRC_ALPHA', 'ONE')
FRONT = [(-9, -9, 1), (9, -9, 1), (0, 20, 1)]              # fills the picture, seen from its front


def named(name):
    return Thing(name=name)


class Stages(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.draw = stages.opened(stages.compiled(folder.name))
        self.picture, self.depth = np.zeros((SIZE, SIZE, 3), np.float32), np.zeros((SIZE, SIZE), np.float32)

    def put(self, places, colour, shares=SOLID, side=0, firm=0., texels=None, laid='MULTIPLY'):
        """draws one triangle; the colour of the pixel in the middle"""
        view = stages.View(self.picture.ctypes.data, self.depth.ctypes.data, SIZE, SIZE, SIZE)
        count, layers = 0, (stages.Layer * stages.MOST)()
        if texels is not None:
            count, layers[0] = 1, stages.Layer(texels.ctypes.data, texels.shape[1], texels.shape[0], 1, 1, stages.LAID[laid], 0, 1)
        how = stages.Surface(layers, count, 0, *(stages.SHARE[name] for name in shares), side, 0, firm)
        corners = np.array([[*place, *colour, *[.5] * 2 * count] for place in places], np.float32)
        self.draw(ct.byref(view), ct.byref(how), corners.ctypes.data, 1)
        return [round(float(value), 2) for value in self.picture[SIZE // 2, SIZE // 2]]

    def test_light_is_added(self):
        self.assertEqual(self.put(FRONT, (.5, .2, 0, 1)), [.5, .2, 0])
        self.assertEqual(self.put(FRONT, (.5, .5, .5, .5), LIGHT, firm=stages.NEVER), [.75, .45, .25])
        self.assertEqual(self.put(FRONT, (1, 1, 1, 1), LIGHT, firm=stages.NEVER), [1, 1, 1])

    def test_what_is_behind_stays_hidden(self):
        self.put(FRONT, (1, 0, 0, 1))
        self.assertEqual(self.put([(x * 2, y * 2, 2) for x, y, _ in FRONT], (0, 1, 0, 1)), [1, 0, 0])
        self.put(FRONT, (0, 0, 0, 0), LIGHT, firm=stages.NEVER)                                 # (light hides nothing)
        self.assertEqual(self.put([(x / 2, y / 2, .5) for x, y, _ in FRONT], (0, 1, 0, 1)), [0, 1, 0])

    def test_one_side(self):
        for side, seen in ((0, [True, True]), (-1, [True, False]), (1, [False, True])):
            found = []
            for places in (FRONT, FRONT[::-1]):
                self.picture[:] = self.depth[:] = 0
                found.append(self.put(places, (1, 1, 1, 1), side=side) == [1, 1, 1])
            self.assertEqual(found, seen)

    def test_a_grey_picture_gets_its_colour(self):
        grey = np.array([[[128, 128, 128, 255]]], np.uint8)
        self.assertEqual(self.put(FRONT, (1, .4, 0, 1), texels=grey), [.5, .2, 0])
        red, yellow, nothing = (Thing(source=named('CONSTANT'), channel='RGB', value=value) for value in ((1, 0, 0, 1), (1, 1, 0, 1), (0, 0, 0, 1)))
        lava = Thing(input_a=red, input_b=yellow, input_c=Thing(source=named('TEXTURE_COLOR')), input_d=nothing, operation=named('ADD'), bias=named('ZERO'),
                     scale=named('SCALE_1'))
        np.testing.assert_allclose(stages.combined(lava, np.array([[0, 0, 0, 1], [1, 1, 1, 1], [.5, .5, .5, 1]])), [[1, 0, 0], [1, 1, 0], [1, .5, 0]])

    def test_lists_of_the_console(self):
        """every kind of order gives the triangles that its corners stand for, in the direction in which the importer turns them"""
        orders, first = b'', 0
        for kind, many in ((stages.QUADS, 4), (stages.TRIANGLES, 3), (stages.STRIP, 4), (stages.FAN, 4)):
            orders += bytes([kind, 0, many, *range(first, first + many)])
            first += many
        mesh = Thing(vertex_list=Thing(vertices=[Thing(getFormat=lambda: 'uchar')]),
                     display_list_chunk_count=2, display_list_chunk_size=32, display_list_address=0)
        parser = Thing(getTypeLength=lambda _: 1, _startOffset=lambda _: 0, read_chunk=lambda size, address, start: orders.ljust(size, b'\0'))
        corners, triangles = stages.corners_of(mesh, parser)
        self.assertEqual(corners[:, 0].tolist(), list(range(first)))
        self.assertEqual(triangles.tolist(), [[3, 2, 1], [3, 1, 0], [4, 6, 5], [8, 7, 9], [8, 9, 10], [11, 13, 12], [11, 14, 13]])


if __name__ == '__main__':
    unittest.main()
