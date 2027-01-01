"""The download: what gets in, what is refused. Needs Git, no game and no network."""
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'release'))
import build_archive

PNG, FONT = b'\x89PNG\r\n\x1a\n....', b'\0\1\0\0....'
GOOD = {'README.md': b'# Simulator\n', 'simulator.py': b'print(1)\n', 'tests/test_it.py': b'pass\n', '.gitignore': b'*.zip\n', 'own/a.json': b'{"a": "\xc3\xa9"}',
        'ui/art/logo.png': PNG, 'docs/screenshots/Menu.jpg': b'\xff\xd8\xff....', 'ui/fonts/Inter-SemiBold.ttf': FONT}


class Release(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name).resolve()
        self.root = self.dir / 'repository'
        self.root.mkdir()

    def git(self, *args):
        subprocess.run(['git', '-C', self.root, '-c', 'user.name=Test', '-c', 'user.email=test@localhost', *args], check=True, capture_output=True,
                       env={**os.environ, 'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_SYSTEM': '/dev/null'})

    def commit(self, rows):
        if not (self.root / '.git').is_dir():
            self.git('init', '-q')
        for name, data in rows.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        self.git('add', '-A', '-f')
        self.git('commit', '-q', '-m', 'made')

    def build(self, name='out'):
        with contextlib.redirect_stdout(io.StringIO()):
            build_archive.build(self.dir / name, self.root)
        (path,) = (self.dir / name).glob('*.zip')
        return path

    def test_the_archive(self):
        self.commit(GOOD)
        path = self.build()
        (self.root / 'README.md').write_text('not committed')
        (self.root / 'notes.txt').write_text('not committed')
        self.assertEqual(path.read_bytes(), self.build('again').read_bytes())
        with zipfile.ZipFile(path) as archive:
            inside = {name.split('/', 1)[1]: archive.read(name) for name in archive.namelist()}
            self.assertEqual({name.split('/', 1)[0] for name in archive.namelist()}, {path.stem})
        listed = dict(reversed(row.split('  ', 1)) for row in inside.pop('SHA256SUMS').decode().splitlines())
        self.assertEqual(inside, {name: data for name, data in GOOD.items() if name not in ('tests/test_it.py', '.gitignore')})
        self.assertEqual(listed, {name: hashlib.sha256(data).hexdigest() for name, data in inside.items()})

    def test_a_changed_archive_and_an_old_one(self):
        self.commit(GOOD)
        path = self.build()
        self.commit({'README.md': b'# Better\n'})
        with self.assertRaisesRegex(ValueError, 'not the last commit'):
            build_archive.check(path.parent, self.root)
        path.write_bytes(path.read_bytes() + b'.')
        with self.assertRaisesRegex(ValueError, 'checksum'):
            build_archive.check(path.parent, self.root)
        with self.assertRaisesRegex(ValueError, 'new folder'):
            self.build()

    def test_what_is_refused(self):
        slash = '/'
        for name, data, reason in (('a.bin', b'x', 'kind'), ('run.sh', b'x', 'kind'), ('art/logo.png', PNG, 'kind'), ('ui/fonts/Other.ttf', FONT, 'kind'),
                                   ('docs/a.png', b'GIF', 'picture'), ('docs/a.jpg', b'\xff\xd8\xff' + bytes(build_archive.PICTURE), 'picture'),
                                   ('ui/fonts/Inter-SemiBold.ttf', b'<html>', 'font'), ('a.txt', b'\xff\xfe', 'not text'), ('a.c', b'a\0b', 'not text'),
                                   ('a.py', b'x = "' + b'A7b/' * 64 + b'"', 'data'), ('a.md', f'in {slash}Users{slash}somebody{slash}games'.encode(), 'path'),
                                   ('a.md', b'write to some.body' + b'@example.com', 'address'), ('a.txt', b'http://192.' + b'168.1.20/', 'address'),
                                   ('a.txt', b'-----BEGIN PRIVATE' + b' KEY-----', 'key'), ('own/a.json', b'{', 'JSON'),
                                   ('own/a.json', b'[' + b'1, ' * build_archive.TABLE + b'1]', 'KB')):
            with self.subTest(name=name, reason=reason):
                self.assertIn(reason, build_archive.review(name, data) or 'let through')
        for name, data in {**GOOD, 'a.py': b'grid = left@right.reshape(3)', 'spectacle/builders/a.json': b'[' + b'1, ' * build_archive.TABLE + b'1]'}.items():
            self.assertIsNone(build_archive.review(name, data), name)

    def test_what_is_still_open(self):
        rows = {'README.md': b'# Simulator\n\nTODO: pictures\n', 'docs/A.md': b'No TODO here\n', 'spectacle/B.md': b'TODO: theirs\n', 'a.py': b'TODO = 1\n'}
        self.assertEqual(build_archive.open_points(rows), ['README.md:3: TODO: pictures'])

    def test_a_file_that_can_be_started(self):
        self.commit(GOOD)
        (self.root / 'simulator.py').chmod(0o755)
        self.git('commit', '-q', '-a', '-m', 'rights')
        with self.assertRaisesRegex(ValueError, 'Not a plain file'):
            self.build()


@unittest.skipUnless((ROOT / '.git').exists(), 'only in the repository')
class Repository(unittest.TestCase):
    def test_every_committed_file(self):
        needed = {'simulator.py', 'README.md', 'spectacle/VERSION.txt', 'game/xd/edits.json', 'ui/index.html'}
        self.assertEqual(needed - set(build_archive.contents(ROOT)), set())

    def test_the_page_finds_its_files(self):
        found = build_archive.committed(ROOT)
        sheets = [name for name in found if name.startswith('ui/css/')]
        for page, pattern in (('ui/index.html', r'(?:src|href)="([^"]+)"'), *((name, r'url\("([^"#]+)"\)') for name in sheets)):
            for link in re.findall(pattern, found.get(page, b'').decode('utf-8')):
                with self.subTest(page=page, link=link):
                    self.assertTrue(os.path.normpath(Path(page).parent / link) in found, 'no such file')

    def test_the_zones_of_battle_100(self):
        zones = json.loads((ROOT / 'own/hundred.json').read_text(encoding='utf-8'))['zones']
        self.assertEqual(re.findall(r'^\| (\d+) to (\d+) \| \*\*(.+?)\*\*', (ROOT / 'docs/BATTLE-100.md').read_text(encoding='utf-8'), re.M),
                         [(str(10 * n + 1), str(10 * n + 10), zone['name']) for n, zone in enumerate(zones)])

    def test_links_in_the_documents(self):
        """every link inside the repository leads to a file, and to a heading that is there"""
        found = build_archive.committed(ROOT)
        pages = {name: data.decode('utf-8') for name, data in found.items() if name.endswith('.md') and not name.startswith('spectacle/')}

        def headings(text):
            rows = re.findall(r'^#+ (.+)$', text, re.M)
            return {re.sub(r'[^\w\s-]', '', re.sub(r'\[([^]]*)]\([^)]*\)', r'\1', row)).strip().lower().replace(' ', '-') for row in rows}
        for name, text in pages.items():
            for link in re.findall(r'\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"', text):
                link = ''.join(link)
                if re.match(r'\w+:', link):
                    continue
                file, _, place = link.partition('#')
                target = os.path.normpath(Path(name).parent / file) if file else name
                with self.subTest(page=name, link=link):
                    self.assertTrue(target in found, 'no such file')
                    if place:
                        self.assertIn(place, headings(pages[target]))


if __name__ == '__main__':
    unittest.main()
