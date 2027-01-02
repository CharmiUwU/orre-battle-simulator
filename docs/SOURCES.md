# Sources and licences

[Back to the overview](../README.md) · [How it is made](DEVELOPMENT.md)

The repository holds programs, our own choices and measurements. It holds no meshes, pictures, sounds, texts, motions or tables from a game. Those are read on your Mac from your games and stay there. Do not publish the finished folder, its game source, the work folder or the list of your games.

This is a fan project. It is not made or endorsed by Nintendo, Creatures, GAME FREAK or Genius Sonority.

## What comes from where

| Part | Source |
|---|---|
| The game, its battle scenes, menus, stages, trainers and Mt. Battle | Your Pokémon XD |
| Pokémon, attacks, Mega Evolution, Z-Moves, Dynamax, 53 more stages | Your other games, through the converters of [Spectacle 11n](https://github.com/CharmiUwU/orre-spectacle) in `spectacle/`. Its [list of sources](https://github.com/CharmiUwU/orre-spectacle/blob/main/docs/SOURCES.md) says which game gives what |
| Names, stats, types, abilities, evolutions, moves, items and their texts in the menu | Your Scarlet, Sword and Legends: Z-A. For 36 Pokémon that are in none of them, and for the texts of 70 old moves, the lists of Orre Launcher |
| What each Pokémon can learn | The same three games, and for the third to the seventh generation the lists of Orre Launcher |
| Mega Evolutions, Z-Crystals and Gigantamax in the menu | The tables of the game source |
| What the moves and abilities of generations 8 and 9 do in a battle | Our own program code in `game/`. Its list of these moves follows Pokémon Showdown |
| Pictures of Pokémon | Drawn from the converted models in the packs |
| Pictures of items | Your Scarlet, Legends: Z-A and Sword |
| Pictures of stages | Drawn from the rooms on your XD disc and from the 53 added stages in the packs |
| Pictures of the trainers | Drawn from their battle models on your XD disc, those of the Pokémon Masters EX guests from the models you added |
| The menu, its drawings and the logo | Our own work |
| The hundred battles of Battle 100, their teams and lines | Our own work |
| Ready-made sets, random teams, how strong a Pokémon is, the computer opponent | Our own work. The names of moves, items and Pokémon in it are identifiers |

Orre Launcher's lists and our list of the newest moves were made from the data of [Pokémon Showdown](https://github.com/smogon/pokemon-showdown). It is under the MIT licence, like Orre Launcher.

## Projects it builds on

The builder downloads these on the first build and checks the revision. [spectacle/tools/common.py](../spectacle/tools/common.py) has the full list.

| Project | Commit | Use and licence |
|---|---|---|
| [Orre Launcher](https://github.com/chasem-dev/orre-launcher) | `98673953f381d5bf8d90f70690c7859244904a2f` | Its converters. MIT, [notice](../spectacle/tools/stock/ORRE-LICENSE) |
| [XD port](https://git.softwareauralabs.com/chase/pokemon-colosseum) | `d15748a07d0208da94130954c825be93e7b5d83f` | The game source everything is built on |
| [XD decompilation](https://github.com/chasem-dev/Pokemon-XD-Decomp) | `919b71308ac76bf788b5ad8b67c8f7830793eaf1` | Fetched by Orre Launcher to compile the game. CC0 1.0 notice in the source |
| [ooz](https://github.com/powzix/ooz) | `05038060aa68f9187ae9923b2388ca8db40e58d1` | Reads compressed files on your Mac. GPL-3.0-or-later, notice in `kraken.cpp` |
| [sse2neon](https://github.com/DLTcollab/sse2neon) | `2272251cc3ad9cba8b8c47c4065811cfb396b802` | Compiles ooz for Apple silicon. MIT |
| [bcdec](https://github.com/iOrange/bcdec) | `80859ed3b7afb1c527a2a99d70c61457bea72d0c` | Reads textures. MIT or public domain |

[vgmstream](https://github.com/vgmstream/vgmstream) and [FFmpeg](https://ffmpeg.org/) are installed by you. More references of the converters are in the list of Spectacle 11n.

The menu brings two typefaces along, both under the SIL Open Font License 1.1:

- **Inter** SemiBold 4.1, copyright 2016 The Inter Project Authors, [github.com/rsms/inter](https://github.com/rsms/inter), [licence](../ui/fonts/Inter-OFL.txt)
- **Barlow Condensed** Bold and ExtraBold 1.408, copyright 2017 The Barlow Project Authors, [github.com/jpt/barlow](https://github.com/jpt/barlow), [licence](../ui/fonts/BarlowCondensed-OFL.txt)

## Tests

We used an Apple M4 Max with 128 GB of memory running macOS 27.3.1, and the modules and the build script of Orre Launcher 0.8.0. The Mac was busy with other work the whole time.

The first four checks and the last one were made with version 1.0 and again with 1.0.1, apart from this page. The 290 test battles for the moves were played with the rules of 1.0.1. The others were made while 1.0 was being finished. What they found was repaired or stands below as a known limit, and not all of them were repeated afterwards. In every one of them the buttons and keys were sent to the game by a test program.

| Check | Observed result |
|---|---|
| Download | The ZIP was extracted into an empty folder. All inner checksums passed. |
| Build | With the finished folder of Spectacle 11n it took 13 minutes with two processes. Two versions before the release took 15 and 21 minutes, depending on how busy the Mac was. The 29 conversions of Spectacle 11n were taken as they were. They were not made again from an empty folder for the simulator: that part of the builder is the one of Spectacle 11n, unchanged. All 8,017 files of the finished folder were verified. The game source in it was compared with the tested one: the same, file by file, but for the three files that belong to the installation. The Python environment was that of an earlier test. After the release the published ZIP was built once more, as by a player who has the twelve games and nothing else: without a finished Spectacle 11n, without the optional trainers and song. The conversions were already in the work folder. It took 31 minutes, and all 7,698 files were verified. This game source differs from the other one only in the settings of the installation. It was compiled, and a random battle, a battle on another stage and the first battle of Battle 100 were played with it. 1.0.1 was built from its ZIP in both ways, again with the conversions in the work folder: in 7 minutes with the finished folder of Spectacle 11n and in 11 minutes without it. The first folder differs from that of 1.0 only in what the new version changes, and the second from the first only in the optional trainers, the song and the settings of the installation. It was compiled too, and the same three battles were played in it for a few turns. |
| In the launcher | The launcher’s own code accepted the local repository and checked it out, and its build script compiled it. That took 17 minutes with the compile cache of the version before. That version, from an empty cache, had taken 28 minutes on a very busy Mac, and an earlier one 8 minutes, always with two processes. With the fields cleared the launcher went back to the original release. The modules of 0.7.1 gave the same result up to the checkout. Both versions have the same build script. With 1.0.1 and the compile cache of 1.0 it took less than three minutes. |
| The finished program | Started in its window, off the screen, once with the version before the release and once with the release. Both times: title, menu, set-up, a random battle of three against three to its end with a pause in it, the result, the menu again and *Exit*. In five minutes the menu of the first one was asked 131 times whether it is still there. It always answered, four times only after one to four seconds, while the Mac was at its fullest. In a run of an older version one answer was missing for more than eight seconds. 1.0.1 went the same way, but its battle was given up after nine turns. The menu was asked 217 times in eight minutes and always answered, once only after more than a second. |
| Battles | A run of 29 minutes with the menus and battles in turn: no crash, no hang, and no battle lost by a fault. Every choice inside its battles was made with the controller’s buttons. The battles for the menu tests were started by a test script with teams of its own. With the controller alone it went one way from the title on: Team Builder, a free battle with a saved team, giving in, the result and the menu. One whole double battle with the keyboard alone. Two people on one Mac in a double battle, with giving in. |
| Moves, abilities and items | All 848 moves were read out of the running game and compared with a reference: power, accuracy, PP, priority, type and target. 847 of them were used at least once in a battle; for 219 attacks the damage was compared with a damage calculator. Before the last repairs 155,065 questions about damage were put to the running game: about 98 of 100 agreed with the calculator, the rest was looked through by kind. With the rules of 1.0.1 290 test battles were played to their end: 1,944 turns with 1,993 checks of what happens in them. 1,973 were right, and 5 could not be decided because an attack missed or was a critical hit. Of the other 15, 12 were mistakes of the tests or chance. In the last 3 the battle was right, but not the description of it that the computer opponent goes by (number 7 of the [known limits](#known-limits)). The finished program of 1.0.1 then played a corrected set of 276 battles: all 1,939 checks that could be decided were right. |
| Random teams | 120 teams were begun in the running game, and each of their 720 members was compared with what the menu had said: Pokémon, level, ability, item, moves, stats and their names. No difference. Seven battles of the computer against itself ended by themselves. |
| Battle 100 | The teams of all hundred trainers passed the rules of the game. About 1,600 of these battles were played by the computer on both sides without the game itself, and 34 whole ones in the game. For the pages after a zone, the summit and the hall of fame, a test script set the climb to the trainers 10 and 100 and their Pokémon to level 1. The battles before them were real. |
| Rooms | 21 battles between two running games on one Mac, 155 turns with the whole state of both games compared after every turn: no difference. Two evenings with lobby, two battles each and leaving, one with each version of the launcher’s code. A set of three with different settings of the launcher. A connection that was away for 20 seconds, and one that never came back. A spectator’s game, with the recorded messages of two players. Over the launcher’s real room server: a battle of eight turns, and an evening of two battles with a chosen stage, a greeting, the score and leaving. Its 18 turns were compared: no difference. With 1.0.1 two running games had one more evening of two battles: no difference in 14 turns. |
| Pictures | All 97 stages, 175 trainers and the heads and bodies of all Pokémon were looked at. |
| Automatic tests | The tests of the builder, of the menu’s logic and of the rooms passed. |

Not tested: other Macs and macOS versions, the launcher’s own window, a controller in the hand, three running games in one room, a room in which the time to choose runs out, and every Pokémon and stage in a battle. Not every effect of every move was checked. No person has climbed Battle 100 from the first trainer to the last, or beaten the champion at his real level, in the game.

## Known limits

Moves, abilities and items:

1. **There is no Terastallization.** Tera Blast and Tera Starstorm are plain attacks, and the Tera forms of Ogerpon and Terapagos do not appear.
2. **Revival Blessing** brings back the first fainted Pokémon of the team. You cannot choose another one.
3. **Teleport** fails in a battle against a trainer. It does not switch the user out.
4. **Commander:** a Tatsugiri in Dondozo's mouth is still asked for a move. Whatever you choose, it does nothing, as it should.
5. **Nihil Light** does not hit Fairy types and does not ignore the target's stat changes.
6. **Trick, Switcheroo, Thief and Covet** fail if the item of one of the two was knocked off before.
7. **Role Play, Skill Swap, Worry Seed and the like** work, but the computer opponent still goes by the old ability.
8. **Not in the list of items:** all type gems but the Normal Gem, Fairy Feather, Ogerpon's masks, Adamant Crystal, Lustrous Globe, Griseous Core and Pikashunium Z. The Adamant, Lustrous and Griseous Orb are there.
9. **The four forms of Ogerpon** are chosen like Pokémon of their own and can hold any item. So can Dialga and Palkia in their Origin Forme.

What you see:

10. **Snow** (Snowscape, Chilly Reception, Snow Warning) works as snow but looks like hail.
11. **Long robes:** when Eagun, Infin, Inity or Snattle dance for a Z-Move or throw the Dynamax ball, a foot or a knee can show through.

Playing:

12. **Giving in** while a fainted Pokémon has to be replaced: the next ones still come out before the battle ends.
13. **Heal Pulse** in a double battle: the sign for the target starts at a foe. Move it to your partner first.
14. **A team copied from Pokémon Showdown** comes without its Tera types, happiness and Dynamax level.
15. **If you watch a room** and are a whole battle behind, you go on with the next one.
16. **Should the menu break down,** it comes back by itself, at once or after half a minute, and the battle goes on. Such a battle does not count for Battle 100, and an online room is left.
17. **The optional trainers online:** if the other player does not have them, Michael or Wes stands in for your trainer on their screen.

**How hard Battle 100 is:** we had the computer play about 1,600 of its battles against itself at level 50. With a good all-round team it won about every second battle of the last zone and three in ten against the champion. For you it may be easier or harder. Single battles in the last three zones took 24 to 30 turns on average.
