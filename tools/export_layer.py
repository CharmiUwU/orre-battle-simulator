#!/usr/bin/env python3
"""Write what a branch of the game changes as a folder of our own changes (layer.py tells its form and puts it on again).

    python3 tools/export_layer.py CLONE BRANCH OUT [--base TAG]

CLONE is a Git folder with the source of Spectacle 11n as TAG ("base") and the changed game as BRANCH. OUT is a new folder, or one that this
program has made before. It is written only if the changes, put on the base, give every file of the branch again, byte for byte.

Files that a builder makes on the player's Mac are no part of the changes. The ones 11n does not know stand in game/local_files.txt of this
repository, if there is one, a path on each line. They may be in the branch and are left out.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'tools'), str(ROOT / 'spectacle')]
import layer
from layer import require
from tools.engine import GENERATED       # (of the 11n kit in spectacle/)

# Files that are made again on every Mac from the player's own games and packs.
LISTED = ROOT / 'game/local_files.txt'
LOCAL = {*GENERATED.values(), 'tools/orre11_settings.json', *(LISTED.read_text(encoding='utf-8').split() if LISTED.is_file() else ())}
# Lines of the old file are used again when a run of them has at least this many letters and digits. A lone brace or return is written anew.
WEIGHT = 40


def diff(clone, base, branch, *how):
    return subprocess.run(['git', '-C', clone, 'diff', '--no-renames', '--no-color', '--no-ext-diff', '--no-textconv', *how, base, branch],
                          stdout=subprocess.PIPE, check=True).stdout


def text(name, data):
    try:
        require('\0' not in data.decode('utf-8'), name + ' is not a text file.')
    except UnicodeDecodeError:
        raise ValueError(name + ' is not a text file in UTF-8.') from None
    return data


def indent(line):
    return len(line) - len(line.lstrip(' '))


def pieces(new, old, places):
    """The new lines of one edit: a text, or a list of texts and [line, count, shift] for runs of old lines that were moved or indented."""
    def same(line, other, shift):
        if not line.strip():
            return line == other
        return line.lstrip(' ') == other.lstrip(' ') and indent(line) - indent(other) == shift

    out, i = [''], 0
    while i < len(new):
        run = [0, 0, 0]
        for first in places.get(new[i].lstrip(' '), ()):
            shift, count = indent(new[i]) - indent(old[first]), 1
            while i + count < len(new) and first + count < len(old) and same(new[i + count], old[first + count], shift):
                count += 1
            if count > run[1]:
                run = [first, count, shift]
        if len(re.findall('[A-Za-z0-9]', ''.join(new[i:i + run[1]]))) >= WEIGHT:
            out += [run, '']
            i += run[1]
        else:
            out[-1] += new[i]
            i += 1
    return out[0] if len(out) == 1 else [piece for piece in out if piece]


def edits(patch, old, new):
    """[[line, count, new], ...] for one file: its part of a patch without surrounding lines, and both versions"""
    old, new = layer.lines(old), layer.lines(new)
    places = {}
    for number, line in enumerate(old):
        if line.strip():
            places.setdefault(line.lstrip(' '), []).append(number)
    out = []
    for hunk in re.findall(rb'^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@', patch, re.M):
        start, count, first, number = (int(value or 1) for value in hunk)
        start, first = start - (count > 0), first - (number > 0)            # (an empty side names the line before it)
        out.append([start, count, pieces(new[first:first + number], old, places)])
    return out


def changes(clone, base, branch):
    """(rows of edits.json, new files, every changed or new file as the branch has it) between two commits"""
    raw = diff(clone, base, branch, '--raw', '-z').decode('utf-8').split('\0')[:-1]
    names = raw[1::2]
    before, after = (layer.commit(clone, revision)(names) for revision in (base, branch))
    patches = re.split(rb'^diff --git ', diff(clone, base, branch, '-U0', '--minimal', '--text'), flags=re.M)[1:]
    rows, own = {}, {}
    for about, name, patch in zip(raw[::2], names, patches, strict=True):
        mode, new_mode, _, _, status = about.lstrip(':').split()
        if name in LOCAL:
            require(status == 'A', name + ' is made from the player\'s games on every Mac. Change the code that makes it or reads it.')
            print('Left out, made on the player\'s Mac:', name)
            del after[name]
            continue
        require(new_mode == {'A': '100644', 'D': '000000', 'M': mode}.get(status), name + ' must be a plain file with the rights it had.')
        if status == 'A':
            own[name] = text(name, after[name])
        else:
            change = {'removed': True} if status == 'D' else {'edits': edits(patch, text(name, before[name]), text(name, after[name]))}
            rows[name] = {'base': layer.sha(before[name]), **change}
    return rows, own, after


def table(rows):
    """edits.json with every edit on a line of its own, so that Git shows a later change well"""
    out = []
    for name, row in sorted(rows.items()):
        body = json.dumps(row, ensure_ascii=False)
        if 'edits' in row:
            body = '{"base": "%s", "edits": [\n%s]}' % (row['base'], ',\n'.join('  ' + json.dumps(edit, ensure_ascii=False) for edit in row['edits']))
        out.append(f' {json.dumps(name, ensure_ascii=False)}: {body}')
    return '{\n' + ',\n'.join(out) + '\n}\n'


def export(clone, branch, out, base='base'):
    rows, own, wanted = changes(clone, base, branch)
    require(not out.is_symlink() and (not out.exists() or {path.name for path in out.iterdir()} <= {'edits.json', 'src'}),
            f'{out} holds other files. Choose a new folder.')
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent, prefix='.layer-') as temp:
        ready = Path(temp) / 'new'
        (ready / 'src').mkdir(parents=True)
        (ready / 'edits.json').write_text(table(rows), encoding='utf-8')
        for name, data in own.items():
            path = ready / 'src' / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        made = layer.apply(ready, layer.commit(clone, base))
        wrong = sorted(name for name in {*made, *rows, *wanted} if made.get(name) != wanted.get(name))
        require(not wrong and set(made) == {*rows, *wanted}, 'The changes do not give the branch again: ' + ', '.join(wrong[:5]))
        if out.exists():
            out.rename(Path(temp) / 'old')
        ready.rename(out)
    removed = sum('removed' in row for row in rows.values())
    print(f'{len(own)} new files, {len(rows) - removed} changed, {removed} removed; base + changes = {branch}, byte for byte')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('clone', type=Path)
    parser.add_argument('branch')
    parser.add_argument('out', type=Path)
    parser.add_argument('--base', default='base', metavar='TAG')
    args = parser.parse_args()
    export(args.clone.resolve(strict=True), args.branch, args.out.absolute(), args.base)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
