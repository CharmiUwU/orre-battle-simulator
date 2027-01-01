"""Our lists of trainers and stages: nothing is in them twice, and every name leads to something."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
BODIES = ROOT / 'game/xd/src/host/xd_bodies.inc'


def own(name):
    return json.loads((ROOT / 'own' / name).read_text(encoding='utf-8'))


def ids(rows):
    return [row['id'] for row in rows]


class Lists(unittest.TestCase):
    def test_trainers(self):
        cast = own('cast.json')
        people, groups = cast['trainers'], ids(cast['groups'])
        self.assertEqual(len(set(ids(people))), len(people))
        self.assertEqual({one['group'] for one in people}, set(groups))
        # (without a model somebody is a guest, whose folder the player has or has not)
        self.assertEqual({one['group'] for one in people if 'model' not in one}, {'masters'})
        bodies = {name for row in re.findall(r'^    \{"([a-z0-9_ ]+)", \{', BODIES.read_text(encoding='utf-8'), re.M) for name in row.split()}
        self.assertEqual({one['model'] for one in people if 'model' in one} - bodies, set(), 'no joints for the dances in xd_bodies.inc')

    def test_stages(self):
        venues = own('venues.json')
        stages, songs = venues['stages'], ids(venues['music'])
        self.assertEqual(len(set(ids(stages))), len(stages))
        for part, names in (('group', ids(venues['groups'])), ('kind', ids(venues['kinds'])), ('time', ids(venues['times'])), ('bgm', songs)):
            self.assertEqual({stage[part] for stage in stages} - set(names), set(), part)
        mountain = venues['mountain']
        self.assertEqual(len(mountain['zones']), 10)
        self.assertLessEqual({*mountain['zones'], mountain['summit'], mountain['gate'], mountain['hall']}, set(ids(stages)))

    def test_battle_100(self):
        cast, venues = ids(own('cast.json')['trainers']), own('venues.json')
        for zone in own('hundred.json')['zones']:
            parts = [zone, zone['master'], *zone['trainers']]
            self.assertEqual({part['arena'] for part in parts if 'arena' in part} - set(ids(venues['stages'])), set(), zone['name'])
            self.assertEqual({part['music'] for part in parts if 'music' in part} - set(ids(venues['music'])), set(), zone['name'])
            self.assertEqual({one['trainer'] for one in zone['trainers']} - set(cast), set(), zone['name'])


if __name__ == '__main__':
    unittest.main()
