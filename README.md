<p align="center"><img src="docs/logo.png" alt="Orre Battle Simulator" width="640"></p>

# Orre Battle Simulator

**Pokémon XD, turned into a battle simulator.** No story, no Snag Machine: the game starts straight into its own menu, and everything in it is a battle. All 1,025 Pokémon with their newest models, attacks of every generation, Mega Evolution, Z-Moves, Dynamax, and 97 stages from Phenac Stadium to Lumiose City.

| | |
|---|---|
| **Online Battle** | Against a friend through a room of Orre Launcher. Before every battle both stand in one lobby and choose the rules, the stage and their teams |
| **Random Battle** | Two fresh teams from all generations. You take one, the computer the other |
| **Battle 100** | The hundred trainers of Mt. Battle, all new, in the scenery of the original. Every tenth is a master, the last one the champion |
| **Free Battle** | Your teams against the computer, two players on one Mac, or a battle just to watch |
| **Team Builder** | Every Pokémon and form with its moves, items, abilities, natures and values. Reads and writes the text format of Pokémon Showdown |

A controller, the keys and the mouse all work everywhere in the menu. A battle is played with the controller or the keys:

| | Controller | Keys |
|---|---|---|
| Choose | A | Return or Space |
| Back | B | Backspace or C |
| Move | D-pad or stick | Arrow keys |
| Mega Evolution, Z-Move, Dynamax | R in the list of moves | E |
| Pause and giving in | Start | P or Esc |

The same list is in the simulator under **Settings → Controls**.

| | |
|---|---|
| ![The title screen over a battle in the Neon Colosseum](docs/screenshots/title.jpg) | ![The lobby: rules on the left, both players and the stage on the right](docs/screenshots/lobby.jpg) |
| ![The stage selector with all 97 stages](docs/screenshots/stages.jpg) | ![A team of six in the Team Builder](docs/screenshots/team-builder.jpg) |
| ![The mountain of Battle 100 and its next trainer](docs/screenshots/battle-100.jpg) | ![Both teams before a double battle](docs/screenshots/versus.jpg) |
| ![Inteleon may Gigantamax in a single battle](docs/screenshots/single-battle.jpg) | ![Pikachu with its Z-Move in a double battle](docs/screenshots/double-battle.jpg) |

**You need the original [Orre Launcher](https://github.com/chasem-dev/orre-launcher/releases) (0.7.1 or 0.8.0), an Apple silicon Mac and your own games.** The simulator is built on your Mac from them. No game, and nothing taken from one, is in the download.

[**Download**](https://github.com/CharmiUwU/orre-battle-simulator/releases) · [**Installation**](docs/INSTALL.md) · [Online battles](docs/ONLINE.md) · [Battle 100](docs/BATTLE-100.md)

## Start in five steps

1. **Set up Pokémon XD in Orre Launcher** and start it once.
2. **Download the ZIP and extract it.** Install the tools: `brew install python@3.12 git node ffmpeg vgmstream`.
3. **Name your games** in the file `my-games.json`. The builder says what is missing.
4. **Build:** `python simulator.py build …`. The first time takes hours, because all Pokémon, attacks and stages are converted. If you have Spectacle 11n already, it takes about a quarter of an hour.
5. **In the launcher** enter the finished `Battle-Simulator.git` as XD's Game source with the branch `battle-simulator`, choose **Update game**, then **Play**.

Every command and all the games it needs are in the [installation guide](docs/INSTALL.md).

## Online in five steps

1. Both players install the same version of the simulator.
2. Both open **Online → Battles** in Orre Launcher.
3. One chooses **Create room** and sends the code to the other, who enters it and chooses **Join**.
4. Both games start and meet in the lobby. Choose the rules, the stage and your team, then **Ready**.
5. After the battle you are both back in the lobby for the next one.

[More about online battles](docs/ONLINE.md)

## What you need

- A Mac with Apple silicon
- Orre Launcher 0.7.1 or 0.8.0 with Pokémon XD set up
- Your own copies of XD, Colosseum, Battle Revolution, Ultra Sun, Sword, Scarlet, Legends: Arceus and Legends: Z-A, extracted as the [installation guide](docs/INSTALL.md#3-name-your-games) says
- About 45 GB of free space for the first build. The finished simulator has 8 GB
- A controller is nice to have, not a must

The simulator has its own saves in `~/.orre-battle-simulator`. The saves of your normal XD are never touched, and [the way back](docs/INSTALL.md#back-to-the-normal-xd) is one field in the launcher.

## Good to know

- **Online, both players need the same version of the simulator.** A room is for two players, others can watch with its code. If a connection stays away for more than about 45 seconds, or somebody closes the game, the battle counts for nobody.
- **The Team Builder allows every move a Pokémon could learn in any game** from Ruby and Sapphire to Legends: Z-A. It does not check whether two of them were ever possible together. A few items are still missing: most type gems, Fairy Feather, Pikashunium Z, Ogerpon's masks, Adamant Crystal, Lustrous Globe and Griseous Core.
- **There is no Terastallization.** Tera Blast and Tera Starstorm are plain attacks. Revival Blessing brings back the first fainted Pokémon of the team, without a choice. These and a few more are in the list of [known limits](docs/SOURCES.md#known-limits).
- **The computer opponent thinks for less than a second**, while you choose. At every strength it knows only what the battle has shown: your Pokémon once they have come out, their moves, items and abilities once they have been seen. One exception: it sees through Zoroark's Illusion. *Expert* looks further ahead than *Hard*, but wins only a little more often so far.
- **Names, texts and descriptions are in English.**
- **Leave the finished folder where it is.** The game reads its data from there.
- **The simulator was built and played on one Mac**, an M4 Max with macOS 27.3. If something is wrong on yours, [tell us](https://github.com/CharmiUwU/orre-battle-simulator/issues).

## More

- [How the simulator is made](docs/DEVELOPMENT.md), for those who want to change something
- [Sources, licences and tests](docs/SOURCES.md)
- [Orre Spectacle 11n](https://github.com/CharmiUwU/orre-spectacle), where the models, attacks and stages come from. It keeps the story of XD

This is a fan project. It is not made or endorsed by Nintendo, Creatures, GAME FREAK or Genius Sonority. Pokémon and all names belong to their owners.
