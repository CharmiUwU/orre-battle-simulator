"""The changes of the game: export_layer.py writes them, layer.py puts them on again. Needs Git, no game and no network."""
import contextlib
import io
import json
import os
from pathlib import Path
import random
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import export_layer
import layer

BODY = '    if (count_of_all_the_fighters > number_of_places) {\n        count_of_all_the_fighters = number_of_places;\n    }\n'


class Layer(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.dir = Path(folder.name).resolve()
        self.clone, self.out = self.dir / 'clone', self.dir / 'changes'
        self.git('init', '-q', '-b', 'base', self.clone, at=self.dir)

    def git(self, *args, at=None):
        return subprocess.run(['git', '-C', at or self.clone, '-c', 'user.name=Test', '-c', 'user.email=test@localhost', *args], check=True,
                              capture_output=True, env={**os.environ, 'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_SYSTEM': '/dev/null'}).stdout

    def commit(self, branch, files):
        """a commit in which these files are new, changed or (None) gone"""
        if branch != 'base':
            self.git('switch', '-q', '-c', branch)
        for name, data in files.items():
            path = self.clone / name
            if data is None:
                path.unlink()
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data if isinstance(data, bytes) else data.encode())
        self.git('add', '-A')
        self.git('commit', '-q', '-m', branch)

    def export(self, branch='changed'):
        with contextlib.redirect_stdout(io.StringIO()):
            export_layer.export(self.clone, branch, self.out)
        return json.loads((self.out / 'edits.json').read_text())

    def test_round_trip(self):
        text = ''.join(f'line {i};\n' for i in range(40))
        self.commit('base', {'a.c': text, 'gone.c': 'old\n', 'full.txt': 'one\ntwo', 'empty.txt': '', 'dos.cmd': 'a\r\nb\r\nc\r\n',
                             'odd.inc': 'x\fy\n\u2028z\n\n\n', 'run.sh': 'true\n', 'same.c': text})
        (self.clone / 'run.sh').chmod(0o755)
        self.git('commit', '-q', '-a', '--amend', '--no-edit')
        self.commit('changed', {'a.c': '/* ä */\n' + text.replace('line 7;\nline 8;\n', '').replace('line 20;\n', 'line 20;\nmore\n') + 'end',
                                'gone.c': None, 'full.txt': '', 'empty.txt': 'now\n\n', 'dos.cmd': 'a\r\nB\r\nc\r\n\r\n',
                                'odd.inc': 'x\fy\nq\n\u2028z\n\n', 'run.sh': 'false\n', 'host/xd/new.inc': '\n\nnew'})
        edits = self.export()
        self.assertEqual(sorted(edits), ['a.c', 'dos.cmd', 'empty.txt', 'full.txt', 'gone.c', 'odd.inc', 'run.sh'])
        self.assertEqual(edits['a.c']['edits'], [[0, 0, '/* ä */\n'], [7, 2, ''], [21, 0, 'more\n'], [40, 0, 'end']])
        self.assertEqual(edits['gone.c'], {'base': layer.sha(b'old\n'), 'removed': True})
        self.assertEqual((self.out / 'src/host/xd/new.inc').read_bytes(), b'\n\nnew')
        self.git('switch', '-q', 'base')
        with contextlib.redirect_stdout(io.StringIO()):
            for command in ('check', 'apply'):
                sys.argv = ['layer.py', command, str(self.out), str(self.clone)]
                layer.main()
        self.git('add', '-A')
        self.assertEqual(self.git('diff', '--cached', '--raw', 'changed'), b'')

    def test_only_our_own_lines(self):
        """Old lines that were moved or indented are named by their number and not repeated."""
        rest = ''.join(f'other {i};\n' for i in range(9))
        inside = ''.join('    ' + line + '\n' for line in BODY.splitlines())
        self.commit('base', {'a.c': 'void f(void)\n{\n' + BODY + '}\n' + rest, 'b.c': '{\n' + inside + '}\n'})
        self.commit('changed', {'a.c': rest + 'void f(void)\n{\n    if (ready) {\n' + inside + '    }\n}\n', 'b.c': '{\n' + BODY + '}\n'})
        text = json.dumps(self.export())
        self.assertNotIn('count_of_all', text)
        self.assertIn('if (ready)', text)

    def test_many_changes(self):
        roll = random.Random(11)
        def change(rows):
            for _ in range(roll.randrange(1, 9)):
                at, n = roll.randrange(len(rows) + 1), roll.randrange(6)
                part = rows[at:at + n]
                rows[at:at + n] = roll.choice(([], ['    ' + row for row in part], part * 2, [f'{roll.random()}\n'], part[::-1]))
            return rows
        words = [f'{" " * roll.randrange(9)}{roll.choice(("}", "return;", "value = other_value_of_this_kind;", "call(a, b);"))}\n' for _ in range(99)]
        old = {f'{i}.c': roll.choices(words + ['\n'] * 9, k=roll.randrange(1, 90)) for i in range(40)}
        self.commit('base', {name: ''.join(rows) for name, rows in old.items()})
        self.commit('changed', {name: ''.join(change(list(rows))) for name, rows in old.items()})
        self.export()               # (proves every file by itself)

    def test_another_source(self):
        self.commit('base', {'a.c': 'one\n', 'b.c': 'one\n'})
        self.commit('changed', {'a.c': 'two\n', 'b.c': 'two\n', 'c.c': 'three\n'})
        self.export()
        self.git('switch', '-q', 'base')
        (self.clone / 'b.c').write_text('changed by the player\n')
        (self.clone / 'c.c').write_text('already there\n')
        with self.assertRaisesRegex(ValueError, 'not the source the changes were made for: b.c, c.c'):
            layer.apply(self.out, layer.tree(self.clone))
        self.assertEqual((self.clone / 'a.c').read_text(), 'one\n')

    def test_refused(self):
        table = next(name for name in sorted(export_layer.LOCAL) if name.startswith('host/'))
        self.commit('base', {'a.c': 'one\n', table: 'made from a game\n'})
        for i, (name, data, reason) in enumerate(((table, 'changed\n', 'made from the player'), ('b.c', b'\0', 'not a text file'),
                                                  ('b.c', b'\xff\xfe', 'not a text file'))):
            self.commit(f'wrong{i}', {name: data})
            with self.assertRaisesRegex(ValueError, reason):
                self.export(f'wrong{i}')
            self.git('switch', '-q', 'base')
        self.commit('rights', {'b.c': 'two\n'})
        (self.clone / 'b.c').chmod(0o755)
        self.git('commit', '-q', '-a', '--amend', '--no-edit')
        with self.assertRaisesRegex(ValueError, 'plain file'):
            self.export('rights')
        self.assertFalse(self.out.exists())

    def test_made_on_the_players_mac(self):
        """A new file that a builder makes stays out, whatever else the branch brings."""
        self.commit('base', {'a.c': 'one\n'})
        self.commit('changed', {'a.c': 'two\n', 'host/profiles.h': 'measured\n'})
        with patch.object(export_layer, 'LOCAL', {'host/profiles.h'}):
            self.assertEqual(list(self.export()), ['a.c'])
        self.assertEqual(list((self.out / 'src').iterdir()), [])

    def test_other_files_stay(self):
        self.commit('base', {'a.c': 'one\n'})
        self.commit('changed', {'a.c': 'two\n'})
        self.out.mkdir()
        (self.out / 'notes.txt').write_text('keep me')
        with self.assertRaisesRegex(ValueError, 'holds other files'):
            self.export()
        self.assertEqual((self.out / 'notes.txt').read_text(), 'keep me')
        (self.out / 'notes.txt').unlink()
        self.export()
        self.export()               # (its own result it replaces)
        self.assertEqual({path.name for path in self.dir.iterdir()}, {'clone', 'changes'})

    def test_places(self):
        """Nothing is written outside the source."""
        for name in ('../a.c', '/a.c', 'a/../../b.c', '.git/config', 'a\\b.c'):
            (self.out / 'src').mkdir(parents=True, exist_ok=True)
            (self.out / 'edits.json').write_text(json.dumps({name: {'base': '', 'edits': []}}))
            with self.assertRaisesRegex(ValueError, 'Not a place'):
                layer.read(self.out)


if __name__ == '__main__':
    unittest.main()
