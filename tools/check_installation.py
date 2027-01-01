"""Checks the installation before the game is compiled, and tells the game where its data is.

The builder puts this file into the game source, and the game's build.sh starts it in the copy that Orre Launcher makes. It may run there with an
older Python than the builder needs (3.9 or later)."""
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys

NAME, BRANCH = 'Battle-Simulator.git', 'battle-simulator'


def require(condition, reason):
    if not condition:
        raise SystemExit('Orre Battle Simulator: ' + reason)


def git(folder, *args):
    return subprocess.check_output(['git', '-C', str(folder), *args]).decode('utf-8').strip()


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(1 << 20), b''):
            digest.update(block)
    return digest.hexdigest()


def check_folder(folder, listed):
    """Every file of a finished folder is as it was made. The game source knows the checksum of the folder's list."""
    listing = folder / 'SHA256SUMS'
    require(listing.is_file() and sha(listing) == listed,
            'The folder "' + folder.name + '" belongs to another build. Build the simulator again, then choose "Update game" in Orre Launcher.')
    for row in listing.read_text(encoding='utf-8').splitlines():
        expected, name = row.split('  ', 1)
        path = folder / name
        require(path.is_file() and path.resolve() == path and sha(path) == expected,
                'Missing or changed: ' + folder.name + '/' + name + '. Put the file back or build the simulator again.')


def main(game):
    require(os.environ.get('COLO_GAME') == 'xd', 'Choose Pokémon XD in Orre Launcher. The simulator is made from that game.')
    require(sys.platform == 'darwin' and platform.machine() == 'arm64', 'The simulator needs a Mac with Apple silicon.')
    origin = Path(git(game, 'remote', 'get-url', 'origin'))
    require(origin.is_absolute() and origin.name == NAME, 'The game repository has to be the full path of ' + NAME + '.')
    require(origin.is_dir(), str(origin) + ' is not there any more. Move the folder back, or enter its new path under "Game source" in Orre Launcher, '
            'click "Use this source" and then "Rebuild game".')
    require(git(game, 'rev-parse', 'HEAD') == git(origin, 'rev-parse', BRANCH),
            'The simulator has been built again. Choose the branch ' + BRANCH + ' and then "Update game" in Orre Launcher.')
    root = origin.resolve(strict=True).parent
    require(len(os.fsencode(root)) < 240 and not set(';\r\n').intersection(str(root)), 'Move the simulator to a shorter path without semicolons.')
    record = json.loads((game / 'tools/installation.json').read_text(encoding='utf-8'))
    require(git(game / 'deps/pkmn-xd', 'rev-parse', 'HEAD') == record['decomp'], 'Clear both Decomp fields under "Game source" in Orre Launcher.')
    for name, listed in record['folders'].items():
        check_folder(root / name, listed)
    rows = []
    for key, value in record['settings'].items():
        if value.startswith('@/'):
            path = root / value[2:]
            require(path.exists() and path.resolve() == path, 'Missing: ' + value[2:])
            value = str(path)
        rows.append('    {' + json.dumps(key) + ', ' + json.dumps(value, ensure_ascii=False) + '},\n')
    header = game / 'host/orre11_paths.h'
    text = 'static const char *const orre11_settings[][2] = {\n' + ''.join(rows) + '};\n'
    if not header.is_file() or header.read_text(encoding='utf-8') != text:          # (written only if it is new: everything that reads it compiles again)
        header.write_text(text, encoding='utf-8')
    print('Orre Battle Simulator ' + record['version'] + ': everything is in place', flush=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve(strict=True))
