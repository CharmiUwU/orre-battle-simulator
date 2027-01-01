#!/usr/bin/env python3
"""Put our own changes on the source of Spectacle 11n.

The changes are a folder with edits.json and src/. edits.json has a row for every file of that source that changes:

    "host/main.c": {"base": "SHA256 of the file the change was made for", "edits": [[LINE, COUNT, NEW], ...]}
    "host/menu.m": {"base": "SHA256", "removed": true}

COUNT lines from LINE (the first line is 0) give way to NEW. NEW is a text, or a list of texts and of lines of the old file that are used
again: [LINE, COUNT, SHIFT], with SHIFT spaces more or fewer in front. So the folder holds nothing but our own lines.
src/ has the new files, each at its place.

    python3 tools/layer.py check CHANGES SOURCE     do the changes fit this checked-out source?
    python3 tools/layer.py apply CHANGES SOURCE     change the files of the checked-out source
"""
import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import subprocess
import sys


def require(condition, reason):
    if not condition:
        raise ValueError(str(reason))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def lines(data):
    """the lines of a file with their ends; only a line feed ends a line"""
    return io.StringIO(data.decode('utf-8'), newline='\n').readlines()


def shifted(line, shift):
    """a line of the old file with more or fewer spaces in front; an empty line stays as it is"""
    if not line.strip():
        return line
    require(shift >= 0 or line[:-shift] == ' ' * -shift, 'A line of the old file does not begin with enough spaces.')
    return ' ' * shift + line if shift >= 0 else line[-shift:]


def edited(name, data, edits):
    old = lines(data)
    new, place = [], 0
    for start, count, text in edits:
        require(place <= start <= start + count <= len(old), 'An edit of ' + name + ' is out of place.')
        new += old[place:start]
        for piece in [text] if isinstance(text, str) else text:
            if isinstance(piece, str):
                new.append(piece)
            else:
                first, number, shift = piece
                require(0 <= first < first + number <= len(old), 'An edit of ' + name + ' uses lines that do not exist.')
                new += [shifted(line, shift) for line in old[first:first + number]]
        place = start + count
    return ''.join(new + old[place:]).encode('utf-8')


def read(folder):
    """(edits, new files) of a folder of changes"""
    folder = Path(folder)
    edits = json.loads((folder / 'edits.json').read_text(encoding='utf-8'))
    own = {}
    for path in sorted((folder / 'src').rglob('*')):
        require(not path.is_symlink(), f'Linked file in the changes: {path}')
        if path.is_file() and not path.name.startswith('.'):
            own[path.relative_to(folder / 'src').as_posix()] = path.read_bytes()
    for name in (*edits, *own):
        place = PurePosixPath(name)
        require(name == place.as_posix() and '\\' not in name and not place.is_absolute() and not {'..', '.git'}.intersection(place.parts),
                'Not a place in the source: ' + name)
    both = sorted(set(edits).intersection(own))
    require(not both, 'Both an edit and a new file: ' + ', '.join(both))
    return edits, own


def apply(folder, source):
    """{name: new content, or None for a file that goes away}. source(names) gives {name: content} for those of the old files that exist."""
    edits, own = read(folder)
    old = source([*edits, *own])
    wrong = sorted([name for name, row in edits.items() if name not in old or sha(old[name]) != row['base']] + [name for name in own if name in old])
    require(not wrong, 'This is not the source the changes were made for: ' + ', '.join(wrong[:5]) + (' ...' if len(wrong) > 5 else ''))
    return {**{name: None if row.get('removed') else edited(name, old[name], row['edits']) for name, row in edits.items()}, **own}


def tree(root):
    """source() for a checked-out source"""
    root = Path(root).resolve(strict=True)

    def source(names):
        for name in names:
            require((root / name).resolve() == root / name, 'Linked file in the source: ' + name)
        return {name: (root / name).read_bytes() for name in names if (root / name).is_file()}
    return source


def commit(repository, revision):
    """source() for a commit in a Git repository"""
    def source(names):
        asked = ''.join(f'{revision}:{name}\n' for name in names).encode('utf-8')
        answer = io.BytesIO(subprocess.run(['git', '-C', repository, 'cat-file', '--batch'], input=asked, stdout=subprocess.PIPE, check=True).stdout)
        found = {}
        for name in names:
            head = answer.readline()
            if not head.endswith(b' missing\n'):
                found[name] = answer.read(int(head.split()[-1]))
                answer.read(1)
        return found
    return source


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('command', choices=('check', 'apply'))
    parser.add_argument('changes', type=Path)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    result = apply(args.changes, tree(args.source))
    if args.command == 'apply':
        for name, data in result.items():
            path = args.source / name
            if data is None:
                path.unlink()
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
    print(len(result), 'files fit' if args.command == 'check' else 'files changed')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as error:
        sys.exit(str(error))
