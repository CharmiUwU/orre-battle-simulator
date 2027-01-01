"""The simulator's game source: a local Git repository that Orre Launcher takes as its "Game source".

It has the port in the revision that Spectacle 11n was made for, and three commits on it: the changes of Spectacle 11n, our own changes (game/xd)
and the check of the installation (check_installation.py). The same content always gives the same commits."""
import json
from pathlib import Path
import subprocess

import check_installation
import layer
from layer import require
from tools.engine import BRANCH as KIT_BRANCH, REPOSITORY as KIT_NAME, patched_sources          # (of the 11n kit in spectacle/)

ROOT = Path(__file__).resolve().parents[1]
NAME, BRANCH = check_installation.NAME, check_installation.BRANCH
CHECK, RECORD = 'tools/check_installation.py', 'tools/installation.json'
KIT_CHECK, KIT_RECORD = 'tools/orre11.py', 'tools/orre11_settings.json'                         # what 11n has in their stead
# The settings of 11n that need a file the simulator does not have, and the simulator's own. "@/" is the finished folder, null takes one away.
SETTINGS = ROOT / 'game/settings.json'


def git(repository, *args, data=None):
    done = subprocess.run(['git', '-C', repository, '-c', 'core.hooksPath=/dev/null', *args], input=data, stdout=subprocess.PIPE, check=True)
    return done.stdout.decode('utf-8').strip()


def changes(port, kit, packs):
    """[(title, {name: new content, or None for a file that goes away})] of Spectacle 11n and of the simulator, for a checked-out port"""
    first = patched_sources(port, kit / 'engine/generated', packs)

    def source(names):
        known = {name: first[name] for name in names if name in first}
        return {**layer.tree(port)([name for name in names if name not in known]), **known}
    own = layer.apply(ROOT / 'game/xd', source)
    fixed = {'build.sh', KIT_CHECK, KIT_RECORD, CHECK, RECORD}.intersection(own)
    require(not fixed, 'game/xd may not change ' + ', '.join(sorted(fixed)))
    return [('Spectacle 11n', first), ('Orre Battle Simulator', own)]


def installation(kit, script, version, folders):
    """what the last commit changes. script: build.sh of 11n. folders: {folder of the installation: checksum of its list of checksums}"""
    record = json.loads(layer.commit(kit / KIT_NAME, KIT_BRANCH)([KIT_RECORD])[KIT_RECORD])
    settings = {**record['settings'], **json.loads(SETTINGS.read_text(encoding='utf-8'))}
    settings = {key: value for key, value in settings.items() if value is not None}
    old, new = f'"$P/{KIT_CHECK}"'.encode(), f'"$P/{CHECK}"'.encode()
    require(script.count(old) == 1, 'Unexpected build script in the game source.')
    about = {'version': version, 'decomp': record['decomp'], 'folders': folders, 'settings': settings}
    return {KIT_CHECK: None, 'build.sh': script.replace(old, new), CHECK: (ROOT / CHECK).read_bytes(),
            RECORD: (json.dumps(about, indent=1, sort_keys=True, ensure_ascii=False) + '\n').encode('utf-8')}


def write(port, commits, repository):
    """Make a bare repository with the commit that is checked out in port and one more for each of commits. Returns the id of the last."""
    pin, date = git(port, 'show', '-s', '--format=%H %ct', 'HEAD').split()
    modes = {name: about.split()[0] for about, name in (row.split('\t', 1) for row in git(port, 'ls-tree', '-r', '-z', pin).split('\0') if row)}
    stream = [b'reset refs/heads/%s\nfrom %s\n\n' % (BRANCH.encode(), pin.encode())]
    for title, files in commits:
        title = title.encode('utf-8')
        stream.append(b'commit refs/heads/%s\ncommitter Local Orre build <build@localhost> %s +0000\ndata %d\n%s\n'
                      % (BRANCH.encode(), date.encode(), len(title), title))
        for name, data in sorted(files.items()):
            stream.append(b'D %s\n' % name.encode('utf-8') if data is None else
                          b'M %s inline %s\ndata %d\n%s\n' % (modes.get(name, '100644').encode(), name.encode('utf-8'), len(data), data))
    subprocess.run(['git', 'init', '-q', '--bare', '--template=', '-b', BRANCH, repository], check=True)
    git(repository, 'fetch', '-q', '--no-tags', '--depth=1', str(port), pin)
    git(repository, 'fast-import', '--quiet', data=b''.join(stream) + b'done\n')
    (repository / 'FETCH_HEAD').unlink()
    git(repository, 'repack', '-a', '-d', '-q')
    git(repository, 'fsck', '--no-dangling')
    return git(repository, 'rev-parse', '--verify', BRANCH)
