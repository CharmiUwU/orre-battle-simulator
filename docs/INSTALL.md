# Installing Orre Battle Simulator

[Back to the overview](../README.md) · [Online battles](ONLINE.md) · [Back to the normal XD](#back-to-the-normal-xd)

You need an **Apple silicon Mac, the original [Orre Launcher](https://github.com/chasem-dev/orre-launcher/releases) (0.7.1 or 0.8.0) and your own games**. The simulator is not an app of its own. A builder makes it on your Mac from your games, and Orre Launcher compiles and starts it in place of Pokémon XD.

Already playing [Orre Spectacle 11n](https://github.com/CharmiUwU/orre-spectacle)? Then most of the work is done. Start with [this section](#with-spectacle-11n).

## 1. Set up XD in Orre Launcher

1. Open the launcher and select **Pokémon XD** on the Play page.
2. Click **Download setup files**, then **Choose disc image**. Select your North American XD ISO.
3. Choose **Begin setup** and wait for **Ready to play**.
4. Start XD once to see that it runs, then quit the game.

## 2. Get the simulator and its tools

Download `Orre-Battle-Simulator-1.0.1.zip` and `SHA256SUMS` from the [release page](https://github.com/CharmiUwU/orre-battle-simulator/releases). `shasum -a 256 Orre-Battle-Simulator-1.0.1.zip` has to print the number that stands in `SHA256SUMS`.

Extract the ZIP into a folder of its own with plenty of room, for example `Simulator` in your home folder. The builder puts the work folder and the finished simulator beside the extracted folder. Use a short path without semicolons.

The tools come with [Homebrew](https://brew.sh/) and Apple's Command Line Tools. Install what you lack.

```sh
xcode-select --install
```

```sh
brew install python@3.12 git node ffmpeg vgmstream
```

Open Terminal in the extracted folder, the one with `simulator.py` in it: type `cd` and a space, drag the folder into the window and press Return. All commands below are given there.

```sh
shasum -a 256 -c --quiet SHA256SUMS
python3.12 -m venv ../orre-python
../orre-python/bin/python -m pip install numpy==2.5.5 scipy==1.18.1 Pillow==13.0.0
cp -n inputs.example.json ../my-games.json
```

## 3. Name your games

Open `my-games.json` in a text editor and enter where your games are. Keep the quotes. A path counts from the JSON file, or it is a full path. Use extracted folders and data that is already decrypted. The builder takes no keys.

| Name | Your game |
|---|---|
| `xd` | Pokémon XD, US disc image, `GXXE01` |
| `colo` | Pokémon Colosseum, US disc image, `GC6E01` |
| `usum` | Ultra Sun, decrypted `.3ds`, `CTR-P-A2AA` |
| `pbr` | Battle Revolution, PAL, the extracted folder with `common.fsys` and `pkx_001.fsys` |
| `pbr-stages` | The folder with its eleven stage files, `bf_00.fsys` to `bf_10.fsys` |
| `sword-base`, `sword` | Sword without and with its update, the RomFS folder that **contains** `bin` |
| `scarlet-base`, `scarlet` | Scarlet without and with its update, the RomFS folder that contains `arc` |
| `za-base`, `za` | Legends: Z-A without and with its update, the RomFS folder that contains `arc` |
| `arceus` | Legends: Arceus, the RomFS folder that contains `bin` |
| `theme` | Optional. A song of your own for Ash-Greninja |
| `masters` | Optional. [Trainers of Pokémon Masters EX](#trainers-of-pokémon-masters-ex) |
| `trainers` | Optional. The ones of them you want |

The two disc images have 1,459,978,240 bytes each. Leave optional entries empty: `""`. Your list stays on your Mac.

This command checks the games, the tools and the free space. It names everything that is missing at once. Repeat it until it has nothing left to say.

```sh
../orre-python/bin/python -I -B simulator.py plan --inputs ../my-games.json --work ../orre-cache
```

## 4. Build

```sh
../orre-python/bin/python -I -B simulator.py build --inputs ../my-games.json --work ../orre-cache --out ../Battle-Simulator
```

The first build converts the Pokémon, attacks and stages of all these games. That takes hours: about five on an M4 Max that was busy with other things. It needs about 45 GB, 34 of them for the work folder. The builder leaves four processor cores free. Add `--jobs 2` on a Mac with little memory.

Control-C stops it. Give the same command again and it goes on with the first part that is not finished. Keep the work folder for updates: what has not changed is used again. You can also delete it when the build is done.

At the end the builder checks every file and prints the two lines for the launcher.

## 5. Choose it in the launcher

Open **XD → Settings → Manage game → Game source**. The search field of the settings finds it as well.

| Field | Value |
|---|---|
| Game repository | The full path the builder has printed. It ends with `Battle-Simulator/Battle-Simulator.git` |
| Branch, tag or commit | `battle-simulator` |
| Decomp repository and its branch | Leave both empty |

Click **Use this source**, then **Update game**. The launcher compiles the game, which takes a few minutes. When it says **Ready to play**, press **Play**. The simulator starts with its own menu.

Keep the whole folder `Battle-Simulator` where it is. The game reads its data from there. If you have to move it, enter the new path, click **Use this source** and then **Rebuild game**, which stands on the same page. **Update game** is not enough: the version is still the same, so the launcher sees nothing to do.

## With Spectacle 11n

The simulator uses the same conversions. Do the steps above with the `my-games.json` and the Python environment you have, and take one of these:

- **You still have the work folder of 11n.** Give it as `--work`. Nothing that is finished is converted again, and the build takes about a quarter of an hour.
- **You only have the finished folder `Spectacle`.** Add `--kit ../Spectacle` and any new work folder. Then only `xd`, `sword`, `scarlet` and `za` are read again.

Both can be installed side by side. The launcher plays the one whose path is entered as Game source.

## Trainers of Pokémon Masters EX

All trainers of Colosseum and XD are in the simulator anyway. Whoever has models of the Pokémon Masters EX trainers as **PMX files** can add them. We do not provide any. Put a folder for each trainer into one common folder and enter that one as `masters`. The [guide of Spectacle 11n](https://github.com/CharmiUwU/orre-spectacle/blob/main/docs/INSTALL.md#trainers-of-pokémon-masters-ex) tells the names of the folders and how to choose other trainers than the 38 that are taken without a list.

## Updates

1. Extract the new ZIP beside the old one.
2. Move the folder `Battle-Simulator` away or delete it. Your teams, settings and progress are not in it, they are in `~/.orre-battle-simulator`.
3. Build again with the same command and the same work folder.
4. Choose **Update game** in the launcher.

For online battles both players need the same version: 1.0 and 1.0.1 do not meet in a room.

### New in 1.0.1

Your teams, settings and progress from 1.0 go on.

- **Supercell Slam** hits Ghost types. If the target is immune to it, or an ability like Volt Absorb or Motor Drive takes it, its user crashes.
- **Axe Kick and Supercell Slam** say that the target is not affected before their user crashes.
- **Synchronize** passes bad poison on as bad poison.
- **Hyperspace Fury** fails for every Pokémon but Hoopa Unbound.
- **Stoked Sparksurfer** does not paralyze any more through Safeguard, Misty Terrain, Shield Dust or a Covert Cloak.
- **Snap Trap, Thunder Cage and Infestation** have their own message when they bind a target.
- **Perish Song:** the computer opponent sees when its Pokémon is going to faint at the end of the turn.
- **Menu:** the tabs of the trainers have the right names, and the name in the settings changes with the trainer. If you do not have one of the optional trainers, Michael or Wes is seen in their place before and after an online battle as well.

## Back to the normal XD

Open **Game source** again, choose **Use this release's**, then **Update game**. Your normal saves are never touched by the simulator. To remove it, delete the folder `Battle-Simulator`, the work folder and `~/.orre-battle-simulator`.

## When something is wrong

| What you see | What to do |
|---|---|
| `Before the simulator can be built:` | The lines below it name what is missing. Compare the games with the [table above](#3-name-your-games). |
| A tool or module is missing | Use `../orre-python/bin/python` for all commands and the tools of step 2. |
| `… is there already` | Finished folders are never overwritten. Move the old one away or choose another name. |
| The Mac gets slow or runs out of memory | Stop with Control-C and add `--jobs 2`. |
| A checksum is wrong | Something changed a finished file, or the disk is full. Delete the folder that is named and build again. |
| The launcher does not accept the source | Use the full path, the branch `battle-simulator` and empty Decomp fields. |
| The game does not start any more after the folder was moved or renamed | Move it back. Or enter the new path, click **Use this source**, then **Rebuild game**. |
| Compiling stops with `Orre Battle Simulator: …` | The sentence says what does not fit. Mostly the simulator was built again: choose **Update game**. |
| The normal XD starts | The launcher still uses its own source. Check step 5 and wait for **Ready to play**. |
