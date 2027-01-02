"""The builder with small invented packs, and the check in the game source. Needs Git, no game and no network."""
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import simulator
from simulator import game_source, spectacle
from game_source import check_installation

PARTS = simulator.PARTS
PINS = {name: pin for name, (_, pin) in simulator.PINS.items()}
PACKS = [name for name in spectacle.MODULES if name != 'trainers']
SCRIPT = 'set -e\npython3 -I -B "$P/tools/orre11.py" "$P"\n'
CONVERTER = '''
import json, pathlib, sys
job = json.loads(pathlib.Path(sys.argv[1]).read_text())
runs = pathlib.Path(job['cache'], 'runs')
runs.write_text(runs.read_text() + 'x' if runs.exists() else 'x')
half = pathlib.Path(job['parts'], 'half')
if not half.exists():
    half.write_text('finished half')
    if pathlib.Path(job['cache'], 'stop').exists(): sys.exit('The disc cannot be read.')
out = pathlib.Path(job['out'], 'data')
out.mkdir()
(out / 'numbers.json').write_text(pathlib.Path(job['xd']).read_text() + half.read_text())
'''


def write(folder, rows):
    for name, text in rows.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8')


def git(folder, *args):
    return subprocess.run(['git', '-C', folder, '-c', 'user.name=Test', '-c', 'user.email=test@localhost', *args], check=True, capture_output=True,
                          text=True, env={**os.environ, 'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_SYSTEM': '/dev/null'}).stdout.strip()


def repository(folder, branch, rows):
    folder.mkdir()
    git(folder, 'init', '-q', '-b', branch)
    write(folder, rows)
    git(folder, 'add', '-A')
    git(folder, 'commit', '-q', '-m', 'made')


class Simulator(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name).resolve()
        self.code, self.kit, self.work, self.out = (self.dir / name for name in ('code', 'kit', 'work', 'Battle-Simulator'))
        write(self.code, {'builders/numbers/build.py': CONVERTER, 'own/places.json': '[]', 'ui/index.html': '<p>menu', 'ui/.DS_Store': '',
                          'game/settings.json': '{"ORRE_SIM_DIR": "@/simulator", "OLD": null}',
                          'game/xd/edits.json': '{}', 'game/xd/src/host/sim.c': 'int sim;\n',
                          'tools/check_installation.py': (ROOT / 'tools/check_installation.py').read_text(encoding='utf-8')})
        repository(self.dir / 'port', 'main', {'build.sh': 'set -e\n', 'host/main.c': 'int main;\n', 'run.sh': 'true\n'})
        repository(self.dir / 'decomp', 'main', {'notes.txt': 'decomp\n'})
        record = {'decomp': git(self.dir / 'decomp', 'rev-parse', 'HEAD'), 'settings': {'OLD': '@/Previews', 'PACK': '@/mods/roster/pack.txt', 'ON': '1'}}
        repository(self.dir / 'source', game_source.KIT_BRANCH, {game_source.KIT_RECORD: json.dumps(record)})
        write(self.kit, {**{f'mods/{name}/pack.txt': name for name in PACKS if name != 'engine'}, 'Previews/05.jpg': 'picture', 'Trainers.txt': '',
                         'selection.json': json.dumps({'version': spectacle.VERSION, 'packs': PACKS, 'pins': PINS})})
        git(self.dir, 'clone', '-q', '--bare', self.dir / 'source', self.kit / game_source.KIT_NAME)
        simulator.seal(self.kit)
        write(self.dir, {'xd.iso': 'disc', 'games.json': '{"xd": "xd.iso"}'})
        first = {'build.sh': SCRIPT.encode(), 'tools/orre11.py': b'check\n', 'host/battle.c': b'int battle;\n'}
        for place, name, value in ((simulator, 'ROOT', self.code), (game_source, 'ROOT', self.code), (game_source, 'SETTINGS', self.code / 'game/settings.json'),
                                   (simulator, 'PARTS', {'numbers': simulator.Converter(('xd',))}), (simulator, 'MODULES', {}), (simulator, 'source', lambda *_: self.dir / 'port'),
                                   (spectacle, 'check_input', lambda *_: None), (game_source, 'patched_sources', lambda *_: first),
                                   (simulator.CONVERTERS, 'stopped', False)):
            self.enterContext(patch.object(place, name, value))

    def run_it(self, *args):
        """what the program prints"""
        simulator.READ.clear()                          # (every start reads the games anew)
        said = io.StringIO()
        with contextlib.redirect_stdout(said), patch.object(sys, 'argv', ['simulator.py', *map(str, args)]):
            simulator.main()
        return said.getvalue()

    def build(self, out=None):
        return self.run_it('build', '--inputs', self.dir / 'games.json', '--work', self.work, '--kit', self.kit, '--out', out or self.out)

    def runs(self):
        return len((self.work / 'runs').read_text())

    def test_the_finished_folder(self):
        self.build()
        self.assertEqual({path.name for path in self.out.iterdir()}, {'Battle-Simulator.git', 'mods', 'simulator', 'edition.json', 'SHA256SUMS'})
        self.assertEqual(sorted(name for name, _ in simulator.files(self.out / 'simulator')),
                         ['SHA256SUMS', 'data/numbers.json', 'own/places.json', 'ui/index.html'])
        self.assertEqual((self.out / 'mods/roster/pack.txt').read_text(), 'roster')
        self.assertIn('Verified', self.run_it('verify', self.out))
        source = self.out / game_source.NAME
        self.assertEqual(git(source, 'log', '--format=%s', game_source.BRANCH).splitlines(),
                         ['The installation on this Mac', 'Orre Battle Simulator', 'Spectacle 11n', 'made'])
        self.assertEqual(git(source, 'show', 'HEAD:host/sim.c'), 'int sim;')
        self.assertEqual(git(source, 'show', 'HEAD:build.sh'), SCRIPT.strip().replace('orre11.py', 'check_installation.py'))
        self.assertNotIn('orre11.py', git(source, 'ls-tree', '-r', '--name-only', 'HEAD'))
        record = json.loads(git(source, 'show', 'HEAD:tools/installation.json'))
        self.assertEqual(record['settings'], {'ON': '1', 'ORRE_SIM_DIR': '@/simulator', 'PACK': '@/mods/roster/pack.txt'})
        self.assertEqual([path.name for path in self.dir.iterdir() if path.name.startswith('.')], [])

    def test_converters_that_share_a_folder(self):
        write(self.dir, {'first/pictures/faces/a.png': '1', 'first/list.json': '', 'second/pictures/trainers/b.png': '2', 'second/pictures/c.png': '3'})
        for name in ('first', 'second'):
            simulator.join(self.dir / name, self.dir / 'both')
        self.assertEqual(sorted(name for name, _ in simulator.files(self.dir / 'both')),
                         ['list.json', 'pictures/c.png', 'pictures/faces/a.png', 'pictures/trainers/b.png'])
        with self.assertRaises(ValueError):                             # (none of them may take the place of another's file)
            simulator.join(self.dir / 'first/pictures/faces', self.dir / 'both/pictures/faces')

    def test_the_same_again_and_a_changed_converter(self):
        self.build()
        self.build(self.dir / 'second')
        self.assertEqual(self.runs(), 1)
        self.assertEqual(*(git(folder / game_source.NAME, 'rev-parse', game_source.BRANCH) for folder in (self.out, self.dir / 'second')))
        (self.dir / 'xd.iso').write_text('another disc')
        self.build(self.dir / 'third')
        self.assertEqual(self.runs(), 2)
        self.assertEqual((self.dir / 'third/simulator/data/numbers.json').read_text(), 'another discfinished half')
        with (self.code / 'builders/numbers/build.py').open('a') as file:
            file.write('# better\n')
        self.build(self.dir / 'fourth')
        self.assertEqual(self.runs(), 3)
        for reads, runs in (((), 3), (('own/places.json',), 4)):         # (only the converter that reads a file of own/ has to run again for it)
            (self.code / 'own/places.json').write_text(f'[{runs}]')
            with patch.object(simulator, 'PARTS', {'numbers': simulator.Converter(('xd',), reads=reads)}):
                self.build(self.dir / f'run-{runs}')
            self.assertEqual(self.runs(), runs)

    def test_every_game_is_read_once(self):
        simulator.READ.clear()
        with contextlib.redirect_stdout(io.StringIO()):
            simulator.stages.Stages({'usum': self.dir / 'xd.iso'}, self.work, 1).token('11g-mega')
        self.assertEqual(list(simulator.READ), [self.dir / 'xd.iso'])          # (the checksum that a conversion of Spectacle 11n asked for is there for our own)

    def test_a_stopped_build_goes_on(self):
        self.work.mkdir()
        (self.work / 'stop').touch()
        with self.assertRaises(subprocess.CalledProcessError), contextlib.redirect_stderr(io.StringIO()):
            self.build()
        self.assertFalse(self.out.exists())
        (half,) = self.work.glob('simulator/parts/*/half')
        self.assertEqual(list(self.dir.glob('.*')), [])
        self.build()
        self.assertEqual(self.runs(), 2)
        self.assertFalse(half.exists())
        self.assertTrue((self.out / 'simulator/data/numbers.json').is_file())

    def test_nothing_is_overwritten_or_mixed(self):
        write(self.out, {'mine.txt': 'keep'})
        with self.assertRaisesRegex(ValueError, 'there already'):
            self.build()
        self.assertEqual((self.out / 'mine.txt').read_text(), 'keep')
        for place in (self.work / 'finished', self.code / 'finished'):
            with self.assertRaisesRegex(ValueError, 'apart'):
                self.build(place)
        self.assertFalse(self.work.exists())

    def test_everything_missing_is_named_at_once(self):
        (self.dir / 'games.json').write_text('{}')
        with patch.object(simulator.shutil, 'which', lambda name: None), patch.object(simulator, 'MODULES', {'no_such_module': 'numpy'}), \
                self.assertRaises(ValueError) as stopped:
            self.run_it('plan', '--inputs', self.dir / 'games.json', '--work', self.work)
        for word in ('your games: xd', 'your games: sword', 'brew install ffmpeg git node vgmstream', 'xcode-select --install', 'pip install numpy'):
            self.assertIn(word, str(stopped.exception))
        (self.dir / 'games.json').write_text('{"xd": "xd.iso", ')
        with self.assertRaisesRegex(ValueError, 'games.json, has a mistake'):
            self.build()
        self.assertFalse(self.work.exists())

    def test_a_changed_or_other_kit(self):
        with (self.kit / 'mods/roster/pack.txt').open('a') as file:
            file.write('?')
        with self.assertRaisesRegex(ValueError, 'Checksum mismatch'):
            self.build()
        (self.kit / 'selection.json').write_text(json.dumps({'version': spectacle.VERSION, 'packs': PACKS[:3], 'pins': PINS}))
        simulator.seal(self.kit)
        with self.assertRaisesRegex(ValueError, 'not a complete Spectacle'):
            self.build()
        self.assertFalse(self.out.exists())

    def check(self, copy, game='xd', machine='arm64'):
        with patch.dict(os.environ, {'COLO_GAME': game}), patch.object(check_installation.platform, 'machine', lambda: machine), \
                patch.object(check_installation.sys, 'platform', 'darwin'), contextlib.redirect_stdout(io.StringIO()):
            check_installation.main(copy)
        return (copy / 'host/orre11_paths.h').read_text()

    def test_the_check_before_the_compiler(self):
        self.build()
        copy = self.dir / 'launcher/xd'
        git(self.dir, 'clone', '-q', self.out / game_source.NAME, copy)
        git(self.dir, 'clone', '-q', self.dir / 'decomp', copy / 'deps/pkmn-xd')
        header = self.check(copy)
        self.assertIn(f'{{"ORRE_SIM_DIR", "{self.out}/simulator"}},', header)
        self.assertIn('{"ON", "1"},', header)
        for wrong in ({'game': 'colosseum'}, {'machine': 'x86_64'}):
            with self.assertRaises(SystemExit):
                self.check(copy, **wrong)

        def refused(words):
            with self.assertRaisesRegex(SystemExit, words):
                self.check(copy)
        page = self.out / 'simulator/ui/index.html'
        page.write_text('<p>other')
        refused('changed: simulator/ui/index.html')
        page.unlink()
        refused('Missing or changed: simulator/ui/index.html')
        page.write_text('<p>menu')
        self.check(copy)
        self.out.rename(self.dir / 'moved')
        refused('Rebuild game')
        (self.dir / 'moved').rename(self.out)
        with (self.out / 'mods/SHA256SUMS').open('a') as file:
            file.write('0  more\n')
        refused('another build')
        self.out.rename(self.dir / 'first')
        (self.code / 'ui/index.html').write_text('<p>new menu')
        self.build()
        refused('Update game')
        git(copy, 'fetch', '-q')
        git(copy, 'reset', '-q', '--hard', 'origin/battle-simulator')
        self.check(copy)
        write(copy / 'deps/pkmn-xd', {'more.txt': ''})
        git(copy / 'deps/pkmn-xd', 'add', '-A')
        git(copy / 'deps/pkmn-xd', 'commit', '-q', '-m', 'another')
        refused('Decomp')


class Spectacle(unittest.TestCase):
    def test_the_copy_is_unchanged(self):
        """Finished conversions of Spectacle 11n are only used again while every file of its builder is the same."""
        folder = ROOT / 'spectacle'
        rows = sorted((name, simulator.sha(path)) for name, path in simulator.files(folder) if name != 'VERSION.txt' and not simulator.hidden(name))
        about = (folder / 'VERSION.txt').read_text(encoding='utf-8')
        self.assertIn(f'{len(rows)} files', about)
        self.assertIn(hashlib.sha256(''.join(f'{digest}  {name}\n' for name, digest in rows).encode()).hexdigest(), about)

    @unittest.skipUnless(shutil.which('git') and sys.platform == 'darwin', 'only on a Mac')
    def test_what_the_converters_read_is_there(self):
        with patch.object(simulator, 'ROOT', ROOT):
            for name, needs in PARTS.items():
                for place in (f'builders/{name}', *needs.reads):
                    self.assertTrue(simulator.own_files(place), place)
                self.assertLessEqual(set(needs.sources), set(PINS))

    def test_the_list_of_packs(self):
        done = subprocess.run([sys.executable, '-I', '-B', ROOT / 'simulator.py', 'list'], capture_output=True, text=True, check=True)
        self.assertIn('Z-Moves and trainer dances', done.stdout)


if __name__ == '__main__':
    unittest.main()
