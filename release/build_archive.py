#!/usr/bin/env python3
"""Make the download of Orre Battle Simulator from the last commit, and check it.

    python3 release/build_archive.py ../release            writes Orre-Battle-Simulator-VERSION.zip and SHA256SUMS into a new folder
    python3 release/build_archive.py --check ../release    compares them with the last commit

Only committed files get in, and only text, our own pictures and the fonts of the menu. Everything is read before: nothing from a game, no path of
somebody's own disk, no address and no key may be in it. The same commit always gives the same file. What the documents still leave open is listed.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'tools'), str(ROOT)]
import layer
from layer import require, sha

NAME = 'Orre-Battle-Simulator-'
# What only somebody who works on the simulator needs. It is reviewed as well, but no part of the download.
LEFT_OUT = 'tests/', 'release/', '.gitignore'
TEXT = {'.py', '.c', '.cc', '.h', '.cpp', '.m', '.inc', '.js', '.cjs', '.css', '.html', '.json', '.patch', '.md', '.txt', '.svg'}
BARE = {'.gitignore', 'spectacle/tools/stock/ORRE-LICENSE'}
FONTS = {f'ui/fonts/{name}.ttf' for name in ('Inter-SemiBold', 'BarlowCondensed-Bold', 'BarlowCondensed-ExtraBold')}          # (their licences lie beside them)
PICTURES = re.compile(r'(docs|ui/art)/[\w./-]+\.(png|jpg)')
PICTURE, TABLE = 1_500_000, 300_000                    # the most bytes of a picture, and of one of our own JSON files
# (written so that they do not find themselves)
PRIVATE = {'a path of somebody\'s disk': r'/(Users|Volumes|private|home)/|(?<![\w}])/[t]mp/', 'a key': r'\bgh[pousr]_[A-Za-z0-9]{15}|PRIVATE[ ]KEY',
           'an address': r'\b192[.]168[.]\d|[\w.+-]+@[\w.-]+\.(com|org|net|io|dev|me|de|es|edu)\b'}
DATA = re.compile(r'[A-Za-z0-9+/]{256}')


def version():
    return re.search(r"^VERSION = '([\d.]+)'$", (ROOT / 'simulator.py').read_text(encoding='utf-8'), re.M)[1]


def committed(root):
    """{name: content} of the last commit"""
    rows = subprocess.run(['git', '-C', root, 'ls-tree', '-r', '-z', 'HEAD'], stdout=subprocess.PIPE, check=True).stdout.decode('utf-8').split('\0')[:-1]
    about = {name: mode for mode, name in ((row.split()[0], row.split('\t', 1)[1]) for row in rows)}
    wrong = [name for name, mode in about.items() if mode != '100644']
    require(not wrong, 'Not a plain file: ' + ', '.join(wrong))
    return layer.commit(root, 'HEAD')(list(about))


def review(name, data):
    """what is wrong with a file, or None"""
    if name in FONTS:
        return None if data[:4] == b'\0\1\0\0' else 'not a font'
    if PICTURES.fullmatch(name):
        kinds = {'.png': b'\x89PNG\r\n\x1a\n', '.jpg': b'\xff\xd8\xff'}
        return None if data.startswith(kinds[PurePosixPath(name).suffix]) and len(data) < PICTURE else 'not a picture of the right kind and size'
    if name not in BARE and PurePosixPath(name).suffix not in TEXT:
        return 'a kind of file that has no place here'
    try:
        text = data.decode('utf-8')
    except UnicodeDecodeError:
        return 'not text'
    if '\0' in text:
        return 'not text'
    if DATA.search(text):
        return 'data in a line of text'
    for what, pattern in PRIVATE.items():
        if re.search(pattern, text):
            return what
    if name.endswith('.json') and not name.startswith('spectacle/'):
        try:
            json.loads(text)
        except ValueError:
            return 'not JSON'
        return f'more than {TABLE // 1000} KB' if len(data) > TABLE else None
    return None


def contents(root):
    """{name: content} of the download, everything reviewed"""
    found = committed(root)
    wrong = [f'{name}: {reason}' for name, data in sorted(found.items()) if (reason := review(name, data))]
    require(not wrong, '\n'.join(wrong))
    out = {name: data for name, data in found.items() if not name.startswith(LEFT_OUT)}
    out['SHA256SUMS'] = ''.join(f'{sha(data)}  {name}\n' for name, data in sorted(out.items())).encode('utf-8')
    return out


def open_points(rows):
    """the lines of our documents that still have to be written"""
    return [f'{name}:{number}: {line}' for name, data in sorted(rows.items()) if name.endswith('.md') and not name.startswith('spectacle/')
            for number, line in enumerate(data.decode('utf-8').splitlines(), 1) if line.startswith('TODO')]


def check(folder, root=ROOT):
    """the finished archive holds exactly what the last commit gives"""
    name = NAME + version()
    require({path.name for path in folder.iterdir()} == {name + '.zip', 'SHA256SUMS'}, f'Other files in {folder}')
    data = (folder / (name + '.zip')).read_bytes()
    require((folder / 'SHA256SUMS').read_text() == f'{sha(data)}  {name}.zip\n', 'The archive does not fit its checksum.')
    with zipfile.ZipFile(folder / (name + '.zip')) as archive:
        require(archive.testzip() is None and all(row.external_attr >> 16 == 0o100644 for row in archive.infolist()), 'The archive is damaged.')
        inside = [(row.filename, archive.read(row)) for row in archive.infolist()]
    wanted = contents(root)
    require(inside == [(f'{name}/{key}', value) for key, value in sorted(wanted.items())], 'The archive is not the last commit.')
    print(f'{name}.zip: {len(inside)} files, {len(data):,} bytes, SHA256 {sha(data)}')
    for row in open_points(wanted):
        print('Not finished:', row)


def build(folder, root=ROOT):
    require(not folder.exists() and not folder.is_relative_to(root), 'Choose a new folder outside the repository.')
    name = NAME + version()
    folder.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder.parent) as temp:
        ready = Path(temp) / 'release'
        ready.mkdir()
        path = ready / (name + '.zip')
        with zipfile.ZipFile(path, 'x', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for key, data in sorted(contents(root).items()):
                row = zipfile.ZipInfo(f'{name}/{key}', (2026, 1, 1, 0, 0, 0))
                row.external_attr = 0o100644 << 16
                archive.writestr(row, data, zipfile.ZIP_DEFLATED)
        (ready / 'SHA256SUMS').write_text(f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n')
        check(ready, root)
        ready.rename(folder)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('folder', type=Path)
    parser.add_argument('--check', action='store_true', help='check a finished folder')
    args = parser.parse_args()
    (check if args.check else build)(args.folder.resolve())


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
