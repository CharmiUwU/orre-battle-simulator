# How the simulator is made

[Back to the overview](../README.md) · [Sources and licences](SOURCES.md)

## The repository

| Folder | What is in it |
|---|---|
| `simulator.py` | The builder: `list`, `plan`, `build`, `verify` |
| `spectacle/` | Builder, converters and game changes of [Spectacle 11n](https://github.com/CharmiUwU/orre-spectacle), unchanged. `VERSION.txt` says which revision |
| `game/xd/` | Our changes of the game, on top of those of Spectacle 11n |
| `game/settings.json` | What the game is told at its start |
| `builders/` | Our own converters: names, stats, moves, items and texts (`data`), pictures of Pokémon, items and stages (`pictures`) and of the trainers (`trainers`) |
| `ui/` | The menu, a web page without packages or a build step |
| `own/` | Our own data: the trainers of Battle 100, team building, the lists of stages and trainers |
| `tools/` | Parts of the builder |
| `tests/` | Tests that need no game |
| `release/` | Makes and checks the download |

Nothing in the repository comes out of a game. Names, stats, texts, pictures, models, sounds and motions are read from the player's own games, on the player's Mac.

## What a build makes

    Battle-Simulator/
      Battle-Simulator.git     the game source for Orre Launcher, branch battle-simulator
      mods/                    the packs of Spectacle 11n
      simulator/
        ui/ own/               as in this repository
        data/ pictures/        made by our converters
      edition.json             version and packs
      SHA256SUMS               checksums of all files

Every conversion is kept in the work folder under a checksum of the games and the code that made it. It is made again only if one of them has changed. A build works in a hidden folder beside its goal and moves the result there when everything is checked, so there is never half a simulator.

Any change in `spectacle/` would make every player convert everything again. So nothing is changed there, and our own tools and converters stay outside. A test compares the folder with its published checksum.

## The game source

`tools/game_source.py` writes a bare Git repository with three commits on the [XD port](https://git.softwareauralabs.com/chase/pokemon-colosseum):

1. **Spectacle 11n**: its changes, and tables that were read from the player's games.
2. **Orre Battle Simulator**: the changes in `game/xd`.
3. **The installation on this Mac**: `tools/installation.json` with the settings and checksums, and `tools/check_installation.py`. `build.sh` starts this check before the compiler. It refuses a moved, changed or incomplete folder and writes the paths into `host/orre11_paths.h`.

The same content always gives the same commit. Do not publish this repository: it has data from your games.

### Changing the game

`game/xd` holds only our own lines. `edits.json` names the lines of the old files that give way and what comes in their place, `src/` has the new files. [tools/layer.py](../tools/layer.py) describes the form. Nobody has to write it by hand:

```sh
git clone ../Battle-Simulator/Battle-Simulator.git ../game
cd ../game
git tag base HEAD~2
git switch -c change HEAD~1
```

Change the game there and commit. To try it, put it together with the installation on your Mac and enter the full path of `game` as Game source in the launcher, with the branch `battle-simulator` as before:

```sh
git switch battle-simulator
git merge change
```

When it is good, write the changes back and build:

```sh
python3 tools/export_layer.py ../game change game/xd
python3 simulator.py build --inputs ../my-games.json --work ../orre-cache --out ../Battle-Simulator-2
```

The export is only written if the old source and the changes give the new source again, byte for byte. It refuses changes in tables that were read from a game.

Whatever makes a battle go otherwise (a rule, a number of a move, the order in which random numbers are drawn, the messages between two games) needs a higher `COLO_BATTLE_VERSION` in `host/battleversion.h`. Orre Launcher lets two games into one room only if they have the same number.

### Changing the menu

The menu runs in a web view over the game's window. It gets its files from the folder `simulator` and nothing from a network. In a normal browser `ui/js/mock.js` plays the part of the game:

```sh
cd ../Battle-Simulator/simulator
python3 -m http.server 8850 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8850/ui/index.html`. To work on it, replace the folder `ui` by a link to `ui` of this repository. Put the original back before you compile, because the check looks at every file.

The page and the game talk in small JSON messages, `cmd` to the game and `ev` to the page. The files in `ui/js/logic` know nothing of the page. They hold the rules: teams, random teams, the computer opponent, Battle 100 and the lobby. Node runs their tests.

## Tests

No game is needed.

```sh
../orre-python/bin/python -m unittest tests/test_*.py tests/*/test_*.py
node --test
```

Some tests of the team building and the computer opponent need the names and moves of a finished build. They are left out without it:

```sh
ORRE_SIM_DIR=../Battle-Simulator/simulator node --test
```

The rooms can be tried with the launcher's own code. Two lobbies then meet over a small room server on your Mac:

```sh
ORRE_LAUNCHER=../orre-launcher/src node --test tests/online/launcher.test.cjs
```

With the source of Orre Launcher and a finished build, this checks that the launcher takes it:

```sh
node tests/check_source.cjs ../orre-launcher ../Battle-Simulator
```

## The download

```sh
python3 release/build_archive.py ../release
```

It takes the last commit, leaves out `tests` and `release`, reviews every file and writes the ZIP and `SHA256SUMS`. The same commit gives the same ZIP. Nothing is uploaded.
