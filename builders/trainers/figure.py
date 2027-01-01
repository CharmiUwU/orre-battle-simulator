"""A trainer's battle model of the disc, standing as he waits for his turn. Arms and legs hang on chains that the game bends towards a goal in every frame;
they are bent here by the same rules (zrig), which the plain tracks of the joints leave out. A motion also shows and hides parts, as the ball in a hand."""
import sys
from pathlib import Path

import numpy as np

SPECTACLE = Path(__file__).resolve().parents[2] / 'spectacle'
sys.path[:0] = [str(SPECTACLE / 'builders' / name) for name in ('newest-faces', 'newest-corrections', 'z-newest', 'z-body')] + [str(SPECTACLE)]

import hsd_read
import hsdpose
import look
import zrig

NORMAL, NORMAL_WITH_TANGENTS = 10, 25                # what a row of a vertex says
SHOWS, SHOWS_ALL = 11, 12                           # tracks that show a joint, and with everything below it
NOWHERE = np.zeros(3, np.float32), np.zeros(3, np.float32)


class Reader(look.Reader):
    """reads bumpy surfaces as plain ones, and bodies in which two people hang from one joint"""

    def read(self, *settings):
        actor = super().read(*settings)
        actor.reader, actor.hidden = self, np.array([joint.hidden for joint in actor.joints])
        for joint in actor.joints:                  # which of them stay hidden, the motion says (Figure)
            joint.hidden = False
        return actor

    def vertex_layout(self, o):
        rows = [dict(row, attr=NORMAL) if row['attr'] == NORMAL_WITH_TANGENTS else row for row in super().vertex_layout(o)]
        return sorted(rows, key=lambda row: row['attr'])

    def read_pobj(self, *settings):
        self.skin_root_set = False
        return super().read_pobj(*settings)


class Skeleton(zrig.Rig):
    """the joints of any model in one frame of one of its motions"""

    def __init__(self, actor, motion, frame):
        self.reader, self.actor, self.frame = actor.reader, actor, frame
        self.joints, self.tracks, self.stand = actor.joints, motion, NOWHERE
        self.bones, self.leads, self.world, self.scale, self.reach = {}, {}, {}, {}, {}
        for j, at in enumerate(self.reader.joint_off):
            self.read_constraints(j, self.reader.u32(at + 0x3C))
        self.switches(next(i for i, x in enumerate(actor.animations) if x is motion))

    def below(self, j, kind):
        return next((k for k, x in enumerate(self.joints) if x.parent == j and self.kind(k) == kind), None)

    def upper(self, j, m, base):
        """a chain that is not complete, or without a goal in this motion, stays as its tracks turn it"""
        lower = self.below(j, zrig.LOWER)
        end = self.below(lower, zrig.END) if lower in self.bones and j in self.bones else None
        return m if end is None or self.lead(end, zrig.GOAL) is None else super().upper(j, m, base)

    def lower(self, j, above):
        return super().lower(j, above) if j in self.reach else self.world[j]

    def length(self, j):
        return super().length(j) if j in self.bones else np.float32(0)

    def pose(self):
        return np.array([self.matrix(j) for j in range(len(self.joints))], float)


hsd_read.Reader = Reader                                                                # look opens every model with it
hsdpose.pose = lambda actor, motion, frame: Skeleton(actor, motion, frame).pose()       # and puts it into its pose with this


class Figure(look.Look):
    def __init__(self, data, **options):
        super().__init__(data, options=options)
        hidden = self.m.hidden.copy()
        for j, moved in self.m.animations[self.motion].joints.items():
            for track in moved.tracks:
                if track.keys and track.kind in (SHOWS, SHOWS_ALL):
                    hidden[self.under(j) if track.kind == SHOWS_ALL else j] = zrig.value(track, self.time) < .5
        for i, (me, _, _, (a, b)) in enumerate(self.parts):
            if hidden[me.joint]:
                self.left_out.add(i)
                self.visible[a:b] = False
