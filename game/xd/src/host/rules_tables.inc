/* Numbers the newest games have for moves and Pokemon, where the packs bring an older one or none (part of mechanics.c). They go
 * into the game's own tables each sync, after the rules' rows, so everything that reads a table has them: the battle, its menus,
 * the computer opponent, and what a tool reads out. COLO_NEW_NUMBERS=0 leaves the packs' numbers.
 *
 * A pack's rows come from the game that brought a move, or from the last one that sold it: Recover has 5 PP since Scarlet and
 * Violet, and eleven moves hit both foes that their rows give one target. */

enum { ROW_PRIORITY = 0, ROW_PP = 1, ROW_TARGET = 3, ROW_ACCURACY = 4, ROW_ADDED = 5, ROW_POWER = COLO_XD ? 0x18 : 0x16 };
enum { AT_ONE = 0, AT_WHO_THE_MOVE_SAYS = 1, AT_RANDOM_FOE = 3, AT_BOTH_FOES = 4, AT_OWN_SIDE = 5, AT_ALL_OTHERS = 6 };   /* (a row's target) */
typedef struct { u16 move; u8 at; s8 value; } RowChange;                                      /* (moves by National number) */
static const RowChange row_changes[] = {
    { 100, ROW_PRIORITY, -6 },                                                 /* Teleport */
    { 105, ROW_PP, 5 }, { 135, ROW_PP, 5 }, { 156, ROW_PP, 5 },                /* Recover, Soft-Boiled, Rest */
    { 208, ROW_PP, 5 }, { 303, ROW_PP, 5 }, { 355, ROW_PP, 5 }, { 659, ROW_PP, 5 },   /* Milk Drink, Slack Off, Roost, Shore Up */
    { 229, ROW_POWER, 50 },                                                    /* Rapid Spin */
    { 295, ROW_POWER, 95 }, { 296, ROW_POWER, 95 },                            /* Luster Purge, Mist Ball */
    { 718, ROW_POWER, 120 },                                                   /* Multi-Attack */
    { 611, ROW_ADDED, 100 },                                                   /* Infestation binds, as Wrap does, always */
    /* the partner's moves of Let's Go: Zippy Zap, Bouncy Bubble, Buzzy Buzz, Sizzly Slide, Glitzy Glow, Baddy Bad, Sappy Seed,
     * Freezy Frost, Sparkly Swirl */
    { 729, ROW_POWER, 80 }, { 729, ROW_PP, 10 },
    { 733, ROW_POWER, 60 }, { 733, ROW_PP, 20 }, { 734, ROW_POWER, 60 }, { 734, ROW_PP, 20 }, { 735, ROW_POWER, 60 }, { 735, ROW_PP, 20 },
    { 736, ROW_POWER, 80 }, { 736, ROW_ACCURACY, 95 }, { 737, ROW_POWER, 80 }, { 737, ROW_ACCURACY, 95 },
    { 738, ROW_POWER, 100 }, { 738, ROW_ACCURACY, 90 }, { 738, ROW_PP, 10 },
    { 739, ROW_POWER, 100 }, { 739, ROW_ACCURACY, 90 }, { 739, ROW_PP, 10 },
    { 740, ROW_POWER, 120 }, { 740, ROW_ACCURACY, 85 }, { 740, ROW_PP, 5 },
    /* Breaking Swipe, Overdrive, Fiery Wrath, Glacial Lance, Astral Barrage, Springtide, Wildbolt and Sandsear Storm, Mortal Spin,
     * Make It Rain, Matcha Gotcha */
    { 784, ROW_TARGET, AT_BOTH_FOES }, { 786, ROW_TARGET, AT_BOTH_FOES }, { 822, ROW_TARGET, AT_BOTH_FOES }, { 824, ROW_TARGET, AT_BOTH_FOES },
    { 825, ROW_TARGET, AT_BOTH_FOES }, { 831, ROW_TARGET, AT_BOTH_FOES }, { 847, ROW_TARGET, AT_BOTH_FOES }, { 848, ROW_TARGET, AT_BOTH_FOES },
    { 866, ROW_TARGET, AT_BOTH_FOES }, { 874, ROW_TARGET, AT_BOTH_FOES }, { 902, ROW_TARGET, AT_BOTH_FOES },
    { 802, ROW_TARGET, AT_ALL_OTHERS },                                        /* Misty Explosion */
    { 816, ROW_TARGET, AT_OWN_SIDE }, { 849, ROW_TARGET, AT_OWN_SIDE },        /* Jungle Healing, Lunar Blessing */
    { 749, ROW_TARGET, AT_ONE }, { 914, ROW_TARGET, AT_ONE },                  /* Tar Shot, Alluring Voice */
    { 833, ROW_TARGET, AT_RANDOM_FOE },                                        /* Raging Fury */
    { 894, ROW_TARGET, AT_WHO_THE_MOVE_SAYS },                                 /* Comeuppance (the last foe that hit the user, as Metal Burst) */
};

/* base stats (HP, Attack, Defense, Sp. Atk, Sp. Def, Speed), by the rules' species number */
static const struct { u16 species; u8 stats[6]; } stat_changes[] = {
    { 514, { 120, 70, 110, 75, 120, 85 } },   /* Cresselia */
    { 707, { 60, 50, 140, 50, 140, 60 } },    /* Aegislash (its Blade Forme: host/gen6_abilities.inc) */
};

/* abilities (first, second, hidden; 0 none), by the rules' species number: those that a later game gave a Pokemon, and those whose
 * place a stand-in had */
static const struct { u16 species, ability[3]; } ability_changes[] = {
    { 109, { 26, 257, 1 } },        /* Koffing: Levitate, Neutralizing Gas, Stench */
    { 110, { 26, 257, 1 } },        /* Weezing: Levitate, Neutralizing Gas, Stench */
    { 300, { 34, 275, 125 } },      /* Shiftry: Chlorophyll, Wind Rider, Pickpocket */
    { 419, { 67, 0, 173 } },        /* Piplup: Torrent, -, Competitive */
    { 420, { 67, 0, 173 } },        /* Prinplup: Torrent, -, Competitive */
    { 421, { 67, 0, 173 } },        /* Empoleon: Torrent, -, Competitive */
    { 501, { 80, 293, 155 } },      /* Gallade: Steadfast, Sharpness, Justified */
    { 550, { 5, 134, 160 } },       /* Roggenrola: Sturdy, Weak Armor, Sand Force */
    { 551, { 5, 134, 160 } },       /* Boldore: Sturdy, Weak Armor, Sand Force */
    { 552, { 5, 45, 160 } },        /* Gigalith: Sturdy, Sand Stream, Sand Force */
    { 608, { 115, 81, 134 } },      /* Vanillite: Ice Body, Snow Cloak, Weak Armor */
    { 609, { 115, 81, 134 } },      /* Vanillish: Ice Body, Snow Cloak, Weak Armor */
    { 610, { 115, 117, 134 } },     /* Vanilluxe: Ice Body, Snow Warning, Weak Armor */
    { 639, { 81, 203, 156 } },      /* Cubchoo: Snow Cloak, Slush Rush, Rattled */
    { 640, { 81, 203, 33 } },       /* Beartic: Snow Cloak, Slush Rush, Swift Swim */
    { 767, { 53, 119, 15 } },       /* Pumpkaboo-Small: Pickup, Frisk, Insomnia */
    { 768, { 53, 119, 15 } },       /* Pumpkaboo-Large: Pickup, Frisk, Insomnia */
    { 770, { 53, 119, 15 } },       /* Gourgeist-Small: Pickup, Frisk, Insomnia */
    { 771, { 53, 119, 15 } },       /* Gourgeist-Large: Pickup, Frisk, Insomnia */
    { 855, { 227, 0, 141 } },       /* Tapu Koko: Electric Surge, -, Telepathy */
    { 856, { 228, 0, 141 } },       /* Tapu Lele: Psychic Surge, -, Telepathy */
    { 857, { 230, 0, 141 } },       /* Tapu Bulu: Grassy Surge, -, Telepathy */
    { 858, { 229, 0, 141 } },       /* Tapu Fini: Misty Surge, -, Telepathy */
    { 915, { 238, 0, 156 } },       /* Yamper: Ball Fetch, -, Rattled */
    { 920, { 248, 82, 172 } },      /* Applin: Ripen, Gluttony, Bulletproof */
    { 921, { 248, 82, 55 } },       /* Flapple: Ripen, Gluttony, Hustle */
    { 922, { 248, 82, 47 } },       /* Appletun: Ripen, Gluttony, Thick Fat */
    { 926, { 33, 0, 240 } },        /* Arrokuda: Swift Swim, -, Propeller Tail */
    { 927, { 33, 0, 240 } },        /* Barraskewda: Swift Swim, -, Propeller Tail */
    { 943, { 4, 182, 253 } },       /* Perrserker: Battle Armor, Tough Claws, Steely Spirit */
    { 944, { 134, 0, 254 } },       /* Cursola: Weak Armor, -, Perish Body */
    { 946, { 124, 252, 115 } },     /* Mr. Rime: Tangled Feet, Screen Cleaner, Ice Body */
    { 947, { 255, 0, 0 } },         /* Runerigus: Wandering Spirit, -, - */
    { 954, { 250, 0, 0 } },         /* Stonjourner: Power Spot, -, - */
    { 974, { 263, 0, 0 } },         /* Regieleki: Transistor, -, - */
    { 975, { 264, 0, 0 } },         /* Regidrago: Dragon's Maw, -, - */
    { 976, { 265, 0, 0 } },         /* Glastrier: Chilling Neigh, -, - */
    { 977, { 266, 0, 0 } },         /* Spectrier: Grim Neigh, -, - */
    { 996, { 269, 82, 47 } },       /* Oinkologne: Lingering Aroma, Gluttony, Thick Fat */
    { 1007, { 274, 0, 166 } },      /* Dachsbun: Well-Baked Body, -, Aroma Veil */
    { 1019, { 281, 9, 6 } },        /* Bellibolt: Electromorphosis, Static, Damp */
    { 1020, { 278, 10, 173 } },     /* Wattrel: Wind Power, Volt Absorb, Competitive */
    { 1021, { 278, 10, 173 } },     /* Kilowattrel: Wind Power, Volt Absorb, Competitive */
    { 1023, { 22, 276, 199 } },     /* Mabosstiff: Intimidate, Guard Dog, Stakeout */
    { 1028, { 299, 0, 0 } },        /* Toedscool: Mycelium Might, -, - */
    { 1029, { 299, 0, 0 } },        /* Toedscruel: Mycelium Might, -, - */
    { 1030, { 272, 75, 145 } },     /* Klawf: Anger Shell, Shell Armor, Regenerator */
    { 1042, { 146, 51, 277 } },     /* Bombirdier: Big Pecks, Keen Eye, Rocky Payload */
    { 1048, { 298, 0, 8 } },        /* Orthworm: Earth Eater, -, Sand Veil */
    { 1053, { 113, 124, 295 } },    /* Flamigo: Scrappy, Tangled Feet, Costar */
    { 1058, { 280, 0, 114 } },      /* Tatsugiri: Commander, -, Storm Drain */
    { 1061, { 292, 297, 158 } },    /* Farigiraf: Cud Chew, Armor Tail, Sap Sipper */
    { 1091, { 307, 82, 60 } },      /* Dipplin: Supersweet Syrup, Gluttony, Sticky Hold */
    { 1092, { 300, 0, 85 } },       /* Poltchageist: Hospitality, -, Heatproof */
    { 1093, { 300, 0, 85 } },       /* Sinistcha: Hospitality, -, Heatproof */
    { 1094, { 306, 0, 276 } },      /* Okidogi: Toxic Chain, -, Guard Dog */
    { 1095, { 306, 0, 119 } },      /* Munkidori: Toxic Chain, -, Frisk */
    { 1096, { 306, 0, 101 } },      /* Fezandipiti: Toxic Chain, -, Technician */
    { 1099, { 307, 145, 60 } },     /* Hydrapple: Supersweet Syrup, Regenerator, Sticky Hold */
    { 1105, { 311, 0, 0 } },        /* Pecharunt: Poison Puppeteer, -, - */
    { 1109, { 50, 258, 107 } },     /* Ponyta-Galar: Run Away, Pastel Veil, Anticipation */
    { 1110, { 50, 258, 107 } },     /* Rapidash-Galar: Run Away, Pastel Veil, Anticipation */
    { 1116, { 26, 257, 229 } },     /* Weezing-Galar: Levitate, Neutralizing Gas, Misty Surge */
    { 1117, { 72, 252, 115 } },     /* Mr. Mime-Galar: Vital Spirit, Screen Cleaner, Ice Body */
    { 1118, { 22, 83, 292 } },      /* Tauros-Paldea-Aqua: Intimidate, Anger Point, Cud Chew */
    { 1119, { 22, 83, 292 } },      /* Tauros-Paldea-Blaze: Intimidate, Anger Point, Cud Chew */
    { 1120, { 22, 83, 292 } },      /* Tauros-Paldea-Combat: Intimidate, Anger Point, Cud Chew */
    { 1126, { 262, 20, 145 } },     /* Slowking-Galar: Curious Medicine, Own Tempo, Regenerator */
    { 1139, { 255, 0, 0 } },        /* Yamask-Galar: Wandering Spirit, -, - */
    { 1142, { 251, 0, 0 } },        /* Stunfisk-Galar: Mimicry, -, - */
    { 1151, { 267, 0, 0 } },        /* Calyrex-Ice: As One (Glastrier), -, - */
    { 1152, { 268, 0, 0 } },        /* Calyrex-Shadow: As One (Spectrier), -, - */
    { 1153, { 301, 0, 0 } },        /* Ursaluna-Bloodmoon: Mind's Eye, -, - */
    { 1164, { 280, 0, 114 } },      /* Tatsugiri-Droopy: Commander, -, Storm Drain */
    { 1165, { 280, 0, 114 } },      /* Tatsugiri-Stretchy: Commander, -, Storm Drain */
};

static int new_numbers_on(void)
{
    static int on = -1;
    if (on < 0) { const char* e = getenv("COLO_NEW_NUMBERS"); on = !e || strcmp(e, "0"); }
    return on;
}
static u32 changed_move(const RowChange* c) { return colo_xd_move(c->move > 354 ? c->move + 3u : c->move); }
/* the changes of a row that the sync is about to write (`move` in this game's numbers) */
static void new_numbers_row(u32 move, u8* row)
{
    for (u32 i = 0; new_numbers_on() && i < sizeof row_changes / sizeof row_changes[0]; i++) {
        const RowChange* c = &row_changes[i];
        if (changed_move(c) != move) continue;
        if (c->at == ROW_POWER) row[ROW_POWER] = 0;   /* (two bytes, the high one first) */
        row[c->at == ROW_POWER ? ROW_POWER + 1 : c->at] = (u8)c->value;
    }
}
/* a species' place in the two lists + 1, by this game's number: the packs ask for each row they make, each frame */
enum { CHANGED_SPECIES = 1200 };   /* (host/species.c's MAX_SPECIES) */
static u16 stats_at[CHANGED_SPECIES], abilities_at[CHANGED_SPECIES];
static void find_changed_species(void)
{
    static int found;
    if (found) return;
    found = 1;
    for (u32 i = 0; i < sizeof stat_changes / sizeof stat_changes[0]; i++) {
        const u32 id = colo_xd_species(stat_changes[i].species);
        if (id < CHANGED_SPECIES) stats_at[id] = (u16)(i + 1);
    }
    for (u32 i = 0; i < sizeof ability_changes / sizeof ability_changes[0]; i++) {
        const u32 id = colo_xd_species(ability_changes[i].species);
        if (id < CHANGED_SPECIES) abilities_at[id] = (u16)(i + 1);
    }
}
/* the changes of a Pokemon's row (`species` in this game's numbers). The packs write their Pokemon's rows whole each frame, after this
 * sync, so they put these into what they write (host/xd/packs.c, host/pokemonpacks.c) */
void colo_new_numbers_species(u32 species, u8* row)
{
    if (!new_numbers_on() || species >= CHANGED_SPECIES) return;
    find_changed_species();
    if (stats_at[species]) {
        const u8* stats = stat_changes[stats_at[species] - 1].stats;
        for (u32 k = 0; k < 6; k++) { row[SP_STATS + k * 2] = 0; row[SP_STATS + k * 2 + 1] = stats[k]; }
    }
    if (abilities_at[species]) {
        /* a row has a byte for each: one past it is the wide ability's (host/species.c), and the row says only that there is one,
         * without which no Pokemon gets its second */
        const u16* ability = ability_changes[abilities_at[species] - 1].ability;
        for (u32 k = 0; k < 2; k++) row[SP_ABILITIES + k] = ability[k] < 256 ? (u8)ability[k] : 1;
    }
}
/* the moves of generations 8 and 9 that the port plays itself (host/rules_moves.inc): their effect and what goes with it */
extern int colo_late_move_row(u32 national, u8* row);
enum { LATE_MOVES_FIRST = 744, LATE_MOVES_LAST = 919 };
static void new_numbers_sync(gptr moves, u32 move_count, gptr species, u32 species_count)
{
    extern void colo_species_abilities(u32 species, const u16 ability[3]);
    for (u32 n = LATE_MOVES_FIRST; n <= LATE_MOVES_LAST; n++) {
        const u32 move = colo_xd_move(n + 3);
        if (move < move_count && !row_lent(move)) colo_late_move_row(n, G(moves + move * MOVE_ROW));
    }
    if (!new_numbers_on()) return;
    for (u32 i = 0; i < sizeof row_changes / sizeof row_changes[0]; i++) {
        const u32 move = changed_move(&row_changes[i]);
        if (move < move_count && !row_lent(move)) new_numbers_row(move, G(moves + move * MOVE_ROW));
    }
    find_changed_species();
    for (u32 id = 1; id < CHANGED_SPECIES && id < species_count; id++) {
        if (stats_at[id] || abilities_at[id]) colo_new_numbers_species(id, G(species + id * SPECIES_ROW));
        if (abilities_at[id]) colo_species_abilities(id, ability_changes[abilities_at[id] - 1].ability);
    }
}
/* Whether the tables still have the changes: looked at each tenth time before the sync writes anything, so as the game had them since
 * the last one. A row that something writes later without them is counted here, and the log says so */
static void new_numbers_check(gptr moves, u32 move_count, gptr species, u32 species_count)
{
    static u32 times, last = ~0u;
    u32 rows = 0, wrong = 0;
    if (!new_numbers_on() || ++times % 10) return;
    for (u32 n = LATE_MOVES_FIRST; n <= LATE_MOVES_LAST; n++) {
        const u32 move = colo_xd_move(n + 3);
        u8 row[MOVE_ROW];
        if (move >= move_count || row_lent(move)) continue;
        memcpy(row, G(moves + move * MOVE_ROW), MOVE_ROW);
        if (!colo_late_move_row(n, row)) continue;
        rows++;
        if (memcmp(row, G(moves + move * MOVE_ROW), MOVE_ROW)) { wrong++; if (wrong < 9) colo_log("new numbers: move %u's row was written over\n", move); }
    }
    for (u32 i = 0; i < sizeof row_changes / sizeof row_changes[0]; i++) {
        const u32 move = changed_move(&row_changes[i]);
        u8 row[MOVE_ROW];
        if (move >= move_count || row_lent(move)) continue;
        memcpy(row, G(moves + move * MOVE_ROW), MOVE_ROW);
        new_numbers_row(move, row);
        rows++;
        if (memcmp(row, G(moves + move * MOVE_ROW), MOVE_ROW)) { wrong++; if (wrong < 9) colo_log("new numbers: move %u's row was written over\n", move); }
    }
    for (u32 id = 1; id < CHANGED_SPECIES && id < species_count; id++) {
        u8 row[SPECIES_ROW];
        if (!stats_at[id] && !abilities_at[id]) continue;
        memcpy(row, G(species + id * SPECIES_ROW), SPECIES_ROW);
        colo_new_numbers_species(id, row);
        rows++;
        if (memcmp(row, G(species + id * SPECIES_ROW), SPECIES_ROW)) { wrong++; if (wrong < 9) colo_log("new numbers: Pokemon %u's row was written over\n", id); }
    }
    if (wrong != last) colo_log("new numbers: %u of %u changes are in the tables\n", rows - wrong, rows);
    last = wrong;
}
