#!/usr/bin/env python3
"""Builds Orre Battle Simulator on this Mac, from the player's own games.

    python3 simulator.py plan   --inputs ../my-games.json --work ../orre-cache
    python3 simulator.py build  --inputs ../my-games.json --work ../orre-cache --out ../Battle-Simulator
    python3 simulator.py verify ../Battle-Simulator

--work keeps finished conversions. The work folder of Spectacle 11n can be used: nothing that is finished there is converted again. With --kit
a finished folder of Spectacle 11n is used instead. A build that was stopped goes on where it was when the same command is given again.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from typing import NamedTuple

if sys.version_info < (3, 11):
    sys.exit('Use Python 3.11 or later.')
ROOT = Path(__file__).resolve().parent
sys.path[:0] = [str(ROOT / 'tools'), str(ROOT / 'spectacle')]
import game_source
import spectacle
from tools import stages                    # (this and the next are the 11n kit's, in spectacle/)
from tools.common import CONVERTERS, PINS, clone, copy_dir, files, input_digest, require, seal, sha, source, stop_with_us, verify, write_json

VERSION = '1.0.1'


class Converter(NamedTuple):
    """one of our own converters in builders/: the games it reads, other people's sources, and which of our files outside builders/"""
    games: tuple
    sources: tuple = ()
    reads: tuple = ()


# In the order they run.
NEWEST, READER = ('sword', 'scarlet', 'za'), ('ooz', 'sse2neon', 'bcdec')
PARTS = {'data': Converter(NEWEST, ('launcher', *READER), ('game', 'tools/layer.py')),
         'pictures': Converter(('xd', *NEWEST), ('launcher', *READER), ('game', 'tools/layer.py')),
         'trainers': Converter(('xd',), reads=('own/cast.json',))}
PROGRAMS = {'git': 'git', 'node': 'node', 'npm': 'node', 'ffmpeg': 'ffmpeg', 'vgmstream-cli': 'vgmstream'}          # and their names in Homebrew
MODULES = {'numpy': 'numpy', 'scipy': 'scipy', 'PIL': 'Pillow'}
FIRST_BUILD = 45                            # gigabytes for all conversions and the finished folder
READ = {}                                   # checksum of each game by its path


def read(path):
    """The checksum of a game. That takes minutes for the large ones, so the builder of Spectacle 11n and our own converters read each only once."""
    if path not in READ:
        READ[path] = input_digest(path)
    return READ[path]


spectacle.input_digest = stages.input_digest = read


def digest(rows):
    return hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()


def hidden(name):
    """files that the system or Python leaves behind"""
    return any(part.startswith('.') or part == '__pycache__' for part in name.split('/'))


def own_files(place):
    """(name in the repository, file) of everything in one of our folders, or of a single file"""
    if (ROOT / place).is_file():
        return [(place, ROOT / place)]
    return [(f'{place}/{name}', path) for name, path in files(ROOT / place) if not hidden(name)]


def packs(paths):
    """the packs of Spectacle 11n; the trainers of Pokemon Masters EX only for a player who has them"""
    return [name for name in spectacle.MODULES if spectacle.OPTIONAL.get(name) in (None, *paths)]


def games(paths, kit):
    """the games that have to be there: those of Spectacle 11n, or with a finished folder of it only what our own converters read"""
    own = {name for part in PARTS.values() for name in part.games}
    return sorted(own if kit else own | set(spectacle.required_inputs(packs(paths))))


def problems(paths, kit):
    """everything that has to be put right before a build, a sentence each"""
    found = []
    for name in games(paths, kit):
        try:
            require(name in paths, f'Missing in the list of your games: {name}')
            spectacle.check_input(name, paths[name])
        except ValueError as error:
            found.append(str(error))
    programs = ['git'] if kit else PROGRAMS
    missing = sorted({PROGRAMS[name] for name in programs if not shutil.which(name)})
    if missing:
        found.append('Missing programs. Install them with: brew install ' + ' '.join(missing))
    if not shutil.which('cc') or subprocess.run(['cc', '--version'], capture_output=True).returncode:
        found.append('Missing: the Command Line Tools of Xcode. Install them with: xcode-select --install')
    missing = [name for module, name in MODULES.items() if not importlib.util.find_spec(module)]
    if missing:
        found.append(f'Missing in this Python: {", ".join(missing)}. Install them with: {sys.executable} -m pip install {" ".join(missing)}')
    return found


def plan(args):
    """Say what a build will do and what is missing for it. Returns the paths of the games."""
    try:
        paths = spectacle.read_config(args.inputs.resolve(strict=True))
    except ValueError as error:
        raise ValueError(f'The list of your games, {args.inputs}, has a mistake: {error}') from None
    print('Orre Battle Simulator', VERSION)
    print('Games:', ', '.join(games(paths, args.kit)))
    if args.kit:
        print('Packs: from', args.kit)
    else:
        wanted = spectacle.wanted_stages(packs(paths))
        done = [name for name in wanted if any((args.work / 'stages' / name).glob('*/SHA256SUMS'))]
        print(f'Conversions of Spectacle 11n: {len(done)} of {len(wanted)} are in the work folder')
        if 'trainers' not in packs(paths):
            print('Trainers of Pokémon Masters EX: none, your list has no folder "masters". The trainers of Colosseum and XD are all there.')
        folder = next(place for place in (args.work.absolute(), *args.work.absolute().parents) if place.exists())
        free = shutil.disk_usage(folder).free >> 30
        if len(done) < len(wanted) and free < FIRST_BUILD:
            print(f'Note: a first build takes about {FIRST_BUILD} GB and {free} GB are free.')
    found = problems(paths, args.kit)
    require(not found, '\n'.join(['Before the simulator can be built:', *('  ' + row for row in found)]))
    return paths


def kit_folder(args, temp):
    """a finished folder of Spectacle 11n: the player's own, or a new one from the work folder"""
    if args.kit:
        kit = args.kit.resolve(strict=True)
        print('Checking', kit, flush=True)
        verify(kit)
    else:
        kit = temp / 'Spectacle'
        spectacle.run(argparse.Namespace(cmd='build', packs='all', inputs=args.inputs, work=args.work, out=kit, jobs=args.jobs))
    about = json.loads((kit / 'selection.json').read_text(encoding='utf-8'))
    require(about['version'] == spectacle.VERSION and about['pins'] == {name: pin for name, (_, pin) in PINS.items()}
            and set(spectacle.MODULES) - set(spectacle.OPTIONAL) <= set(about['packs']), f'{kit} is not a complete Spectacle {spectacle.VERSION}.')
    return kit, [name for name in about['packs'] if name in spectacle.MODULES]


def part(name, kit, paths, args):
    """The finished folder of one of our own converters. It is kept in the work folder and used again for the same games, packs and code."""
    needs = PARTS[name]
    for game in needs.games:
        if paths[game] not in READ:
            print('Checking source files for', game, flush=True)
        require(read(paths[game]), f'{game} holds linked files. Use a plain folder.')
    code = {file: sha(path) for place in ('builders', *needs.reads) for file, path in own_files(place)}
    packed = [row for row in (kit / 'SHA256SUMS').read_text(encoding='utf-8').splitlines()
              if row.split('  ', 1)[1].startswith(('mods/', 'Previews/', 'Exhibitions.json'))]
    token = digest([name, code, packed, PINS, {game: read(paths[game]) for game in needs.games}])[:24]
    work = args.work.resolve() / 'simulator'
    folder = work / name / token
    if folder.is_dir():
        verify(folder)
        print('Used again:', name, flush=True)
        return folder
    print('Converting:', name, flush=True)
    parts = work / 'parts' / f'{name}-{token}'
    parts.mkdir(parents=True, exist_ok=True)
    folder.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder.parent, prefix='.new-') as temp:
        out, job = Path(temp) / 'result', Path(temp) / 'job.json'
        out.mkdir()
        given = {**{game: paths[game] for game in needs.games}, **{key: source(key, args.work.resolve(), paths.get(key)) for key in needs.sources},
                 'kit': kit, 'cache': args.work.resolve(), 'own': ROOT / 'own', 'parts': parts, 'out': out}
        write_json(job, {**{key: str(path) for key, path in given.items()}, 'jobs': args.jobs or stages.busy()})
        CONVERTERS.run(ROOT / 'builders' / name / 'build.py', job)
        seal(out)
        out.rename(folder)
    shutil.rmtree(parts)
    return folder


def join(folder, out):
    """Put what a converter has made into the finished folder, whole folders at once: there are thousands of pictures."""
    for path in sorted(folder.iterdir()):
        goal = out / path.name
        if path.is_file():
            clone(path, goal)
        elif goal.exists():
            join(path, goal)
        else:
            copy_dir(path, goal)


def assemble(kit, packs, made, port, out):
    """put the finished folder together"""
    for name in packs:
        if name != 'engine':
            copy_dir(kit / 'mods' / name, out / 'mods' / name)
    simulator = out / 'simulator'
    for folder in ('ui', 'own'):
        for name, path in own_files(folder):
            clone(path, simulator / name)
    for folder in made:
        join(folder, simulator)
        (simulator / 'SHA256SUMS').unlink()             # (the folder gets a list of its own)
    folders = {}
    for name in ('mods', 'simulator'):
        seal(out / name)
        folders[name] = sha(out / name / 'SHA256SUMS')
    commits = game_source.changes(port, kit, packs)
    commits.append(('The installation on this Mac', game_source.installation(kit, commits[0][1]['build.sh'], VERSION, folders)))
    revision = game_source.write(port, commits, out / game_source.NAME)
    write_json(out / 'edition.json', {'name': 'Orre Battle Simulator', 'version': VERSION, 'packs': packs, 'source': revision})
    seal(out)


def build(args):
    out, work = args.out.absolute(), args.work.resolve()
    require(not out.exists() and not out.is_symlink(), f'{out} is there already. Nothing is ever overwritten: move it away or choose another name.')
    out = out.resolve()
    require(not any(a.is_relative_to(b) for a, b in ((out, work), (work, out), (out, ROOT), (work, ROOT))),
            'Keep the work folder, the finished folder and this download apart.')
    paths = plan(args)
    require(not any(place.is_relative_to(path) for place in (out, work) for path in paths.values()), 'Keep the new folders outside your games.')
    work.mkdir(parents=True, exist_ok=True)
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent, prefix='.battle-simulator-') as temp:
        kit, chosen = kit_folder(args, Path(temp))
        port = source('port', work, paths.get('port') or kit / game_source.KIT_NAME)
        made = [part(name, kit, paths, args) for name in PARTS]
        ready = Path(temp) / 'Battle-Simulator'
        ready.mkdir()
        assemble(kit, chosen, made, port, ready)
        count = verify(ready)
        require(not out.exists(), f'{out} is there already.')
        ready.rename(out)
    print(f'Verified {count} files in {out}')
    print(f'In Orre Launcher, Game source of Pokémon XD:\n  {out / game_source.NAME}\n  {game_source.BRANCH}')


def show():
    for number, name in enumerate(spectacle.MODULES):
        title = 'Game source' if name == 'engine' else json.loads((ROOT / 'spectacle/modules' / (name + '.json')).read_text(encoding='utf-8'))['name']
        print(f'{number:02}  {name:10}  {title}')
    for name, needs in PARTS.items():
        print(f'    {name:10}  of the simulator, from {", ".join(needs.games)}')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('list', help='the packs and converters')
    commands.add_parser('verify', help='check a finished folder').add_argument('folder', type=Path)
    for name, text in (('plan', 'check the games and programs'), ('build', 'build the simulator')):
        command = commands.add_parser(name, help=text)
        command.add_argument('--inputs', type=Path, required=True, help='the list of your games')
        command.add_argument('--work', type=Path, required=True, help='the folder for finished conversions')
        command.add_argument('--kit', type=Path, help='a finished folder of Spectacle 11n')
        if name == 'build':
            command.add_argument('--out', type=Path, required=True, help='the new folder of the simulator')
            command.add_argument('--jobs', type=int, help='conversions at once; the default leaves four cores free')
    args = parser.parse_args()
    if args.command == 'list':
        show()
    elif args.command == 'verify':
        print('Verified', verify(args.folder.resolve(strict=True)), 'files.')
    else:
        {'plan': plan, 'build': build}[args.command](args)


if __name__ == '__main__':
    stop_with_us()
    try:
        main()
    except subprocess.CalledProcessError as error:
        sys.exit(f'Stopped at: {" ".join(map(str, error.cmd))}\nFinished parts are kept. Run the same command to go on.')
    except (ValueError, OSError) as error:
        sys.exit(str(error))
    except KeyboardInterrupt:
        sys.exit('\nStopped. Finished parts are kept. Run the same command to go on.')
