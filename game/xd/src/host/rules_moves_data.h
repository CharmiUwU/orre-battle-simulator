/* The moves of generations 8 and 9 (744 to 919 by their own numbers) that have no row in host/gen6_moves_data.h, as Pokemon Showdown's
 * newest generation has them: part of host/gen4.c, used by host/rules_moves.inc.
 *
 * A row says what g6_build can make a script of and the damage asks for: critical hits, hits, drain, recoil, added effects, stat changes
 * and the flags of a move. Power, accuracy, PP, type and targets are the move table's (host/rules_tables.inc). A row with an added effect
 * of 100 and nothing in it has one that only its script knows (Salt Cure); Sheer Force and Shield Dust count it all the same.
 * XD has rows of its own for the 26 numbers missing here. */
enum { LATE_FIRST = 744, LATE_LAST = 919 };
enum { WITH_SLEEP = 1, WITH_POISON, WITH_BURN, WITH_FREEZE, WITH_PARALYSIS, WITH_TOXIC };   /* (G6Secondary's status) */
enum { WITH_FLINCH = 1, WITH_CONFUSION };                                                   /* (G6Secondary's vol) */

static const G6Move late_moves[LATE_LAST - LATE_FIRST + 1] = {
    [744 - LATE_FIRST] = { .num = 744 },   /* Dynamax Cannon */
    [745 - LATE_FIRST] = { .num = 745, .crit = 1 },   /* Snipe Shot */
    [746 - LATE_FIRST] = { .num = 746, .flags = G6F_BITE | G6F_CONTACT },   /* Jaw Lock */
    [749 - LATE_FIRST] = { .num = 749, .boosts = { 0, 0, -1, 0, 0, 0, 0 } },   /* Tar Shot */
    [751 - LATE_FIRST] = { .num = 751, .hits_min = 2, .hits_max = 2 },   /* Dragon Darts */
    [754 - LATE_FIRST] = { .num = 754, .flags = G6F_CONTACT },   /* Bolt Beak */
    [755 - LATE_FIRST] = { .num = 755, .flags = G6F_BITE | G6F_CONTACT },   /* Fishious Rend */
    [776 - LATE_FIRST] = { .num = 776, .flags = G6F_CONTACT },   /* Body Press */
    [778 - LATE_FIRST] = { .num = 778, .sec[0] = { .chance = 100, .boosts = { 0, 0, -1, 0, 0, 0, 0 } } },   /* Drum Beating */
    [779 - LATE_FIRST] = { .num = 779, .flags = G6F_CONTACT },   /* Snap Trap */
    [780 - LATE_FIRST] = { .num = 780, .flags = G6F_BULLET | G6F_DEFROST, .sec[0] = { .chance = 10, .status = WITH_BURN } },   /* Pyro Ball */
    [781 - LATE_FIRST] = { .num = 781, .flags = G6F_CONTACT },   /* Behemoth Blade */
    [782 - LATE_FIRST] = { .num = 782, .flags = G6F_CONTACT },   /* Behemoth Bash */
    [783 - LATE_FIRST] = { .num = 783, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 0, 1, 0, 0, 0, 0 } } },   /* Aura Wheel */
    [784 - LATE_FIRST] = { .num = 784, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .boosts = { -1, 0, 0, 0, 0, 0, 0 } } },   /* Breaking Swipe */
    [785 - LATE_FIRST] = { .num = 785, .flags = G6F_CONTACT },   /* Branch Poke */
    [786 - LATE_FIRST] = { .num = 786, .flags = G6F_SOUND },   /* Overdrive */
    [787 - LATE_FIRST] = { .num = 787, .sec[0] = { .chance = 100, .boosts = { 0, 0, 0, 0, -1, 0, 0 } } },   /* Apple Acid */
    [788 - LATE_FIRST] = { .num = 788, .sec[0] = { .chance = 100, .boosts = { 0, -1, 0, 0, 0, 0, 0 } } },   /* Grav Apple */
    [789 - LATE_FIRST] = { .num = 789, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .boosts = { 0, 0, 0, -1, 0, 0, 0 } } },   /* Spirit Break */
    [790 - LATE_FIRST] = { .num = 790, .sec[0] = { .chance = 20, .vol = WITH_CONFUSION } },   /* Strange Steam */
    [791 - LATE_FIRST] = { .num = 791, .flags = G6F_HEAL },   /* Life Dew */
    [792 - LATE_FIRST] = { .num = 792 },   /* Obstruct */
    [793 - LATE_FIRST] = { .num = 793, .flags = G6F_CONTACT },   /* False Surrender */
    [794 - LATE_FIRST] = { .num = 794 },   /* Meteor Assault */
    [795 - LATE_FIRST] = { .num = 795 },   /* Eternabeam */
    [796 - LATE_FIRST] = { .num = 796 },   /* Steel Beam */
    [797 - LATE_FIRST] = { .num = 797 },   /* Expanding Force */
    [798 - LATE_FIRST] = { .num = 798, .flags = G6F_CONTACT },   /* Steel Roller */
    [799 - LATE_FIRST] = { .num = 799, .hits_min = 2, .hits_max = 5, .boosts = { 0, -1, 1, 0, 0, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Scale Shot */
    [800 - LATE_FIRST] = { .num = 800, .flags = G6F_CHARGE },   /* Meteor Beam */
    [801 - LATE_FIRST] = { .num = 801, .sec[0] = { .chance = 20, .status = WITH_POISON } },   /* Shell Side Arm */
    [802 - LATE_FIRST] = { .num = 802 },   /* Misty Explosion */
    [803 - LATE_FIRST] = { .num = 803, .flags = G6F_CONTACT },   /* Grassy Glide */
    [804 - LATE_FIRST] = { .num = 804 },   /* Rising Voltage */
    [805 - LATE_FIRST] = { .num = 805, .flags = G6F_PULSE },   /* Terrain Pulse */
    [806 - LATE_FIRST] = { .num = 806, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .boosts = { 0, 0, 0, -1, 0, 0, 0 } } },   /* Skitter Smack */
    [807 - LATE_FIRST] = { .num = 807, .sec[0] = { .chance = 100 } },   /* Burning Jealousy */
    [808 - LATE_FIRST] = { .num = 808, .flags = G6F_CONTACT },   /* Lash Out */
    [809 - LATE_FIRST] = { .num = 809 },   /* Poltergeist */
    [812 - LATE_FIRST] = { .num = 812, .flags = G6F_SELF_SWITCH | G6F_CONTACT },   /* Flip Turn */
    [813 - LATE_FIRST] = { .num = 813, .flags = G6F_CONTACT, .hits_min = 3, .hits_max = 3 },   /* Triple Axel */
    [814 - LATE_FIRST] = { .num = 814, .flags = G6F_CONTACT, .hits_min = 2, .hits_max = 2 },   /* Dual Wingbeat */
    [815 - LATE_FIRST] = { .num = 815, .flags = G6F_THAWS | G6F_DEFROST, .sec[0] = { .chance = 30, .status = WITH_BURN } },   /* Scorching Sands */
    [816 - LATE_FIRST] = { .num = 816, .flags = G6F_HEAL },   /* Jungle Healing */
    [817 - LATE_FIRST] = { .num = 817, .flags = G6F_WILL_CRIT | G6F_PUNCH | G6F_CONTACT },   /* Wicked Blow */
    [818 - LATE_FIRST] = { .num = 818, .flags = G6F_WILL_CRIT | G6F_PUNCH | G6F_CONTACT, .hits_min = 3, .hits_max = 3 },   /* Surging Strikes */
    [819 - LATE_FIRST] = { .num = 819 },   /* Thunder Cage */
    [820 - LATE_FIRST] = { .num = 820 },   /* Dragon Energy */
    [821 - LATE_FIRST] = { .num = 821, .sec[0] = { .chance = 10, .status = WITH_FREEZE } },   /* Freezing Glare */
    [822 - LATE_FIRST] = { .num = 822, .sec[0] = { .chance = 20, .vol = WITH_FLINCH } },   /* Fiery Wrath */
    [823 - LATE_FIRST] = { .num = 823, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .boosts = { 0, -1, 0, 0, 0, 0, 0 } } },   /* Thunderous Kick */
    [824 - LATE_FIRST] = { .num = 824 },   /* Glacial Lance */
    [825 - LATE_FIRST] = { .num = 825 },   /* Astral Barrage */
    [826 - LATE_FIRST] = { .num = 826, .flags = G6F_SOUND, .sec[0] = { .chance = 100 } },   /* Eerie Spell */
    [827 - LATE_FIRST] = { .num = 827, .flags = G6F_CONTACT, .sec[0] = { .chance = 50 } },   /* Dire Claw */
    [828 - LATE_FIRST] = { .num = 828, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 1, 0, 0, 0, 0, 0 } } },   /* Psyshield Bash */
    [830 - LATE_FIRST] = { .num = 830, .flags = G6F_CONTACT, .sec[0] = { .chance = 100 } },   /* Stone Axe */
    [831 - LATE_FIRST] = { .num = 831, .sec[0] = { .chance = 30, .boosts = { -1, 0, 0, 0, 0, 0, 0 } } },   /* Springtide Storm */
    [832 - LATE_FIRST] = { .num = 832, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 0, 0, 1, 0, 0, 0 } } },   /* Mystical Power */
    [833 - LATE_FIRST] = { .num = 833 },   /* Raging Fury */
    [834 - LATE_FIRST] = { .num = 834, .flags = G6F_CONTACT, .recoil_n = 1, .recoil_d = 3 },   /* Wave Crash */
    [835 - LATE_FIRST] = { .num = 835 },   /* Chloroblast */
    [836 - LATE_FIRST] = { .num = 836, .sec[0] = { .chance = 30, .vol = WITH_FLINCH } },   /* Mountain Gale */
    [837 - LATE_FIRST] = { .num = 837, .flags = G6F_DANCE, .boosts = { 1, 1, 1, 0, 0, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Victory Dance */
    [838 - LATE_FIRST] = { .num = 838, .flags = G6F_PUNCH | G6F_CONTACT, .boosts = { 0, -1, 0, 0, -1, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Headlong Rush */
    [839 - LATE_FIRST] = { .num = 839, .sec[0] = { .chance = 50, .status = WITH_POISON } },   /* Barb Barrage */
    [840 - LATE_FIRST] = { .num = 840, .crit = 1, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 0, 1, 0, 0, 0, 0 } } },   /* Esper Wing */
    [841 - LATE_FIRST] = { .num = 841, .sec[0] = { .chance = 100, .boosts = { -1, 0, 0, 0, 0, 0, 0 } } },   /* Bitter Malice */
    [842 - LATE_FIRST] = { .num = 842, .boosts = { 0, 2, 0, 0, 0, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Shelter */
    [843 - LATE_FIRST] = { .num = 843, .crit = 1, .sec[0] = { .chance = 50, .boosts = { 0, -1, 0, 0, 0, 0, 0 } }, .sec[1] = { .chance = 30, .vol = WITH_FLINCH } },   /* Triple Arrows */
    [844 - LATE_FIRST] = { .num = 844, .sec[0] = { .chance = 30, .status = WITH_BURN } },   /* Infernal Parade */
    [845 - LATE_FIRST] = { .num = 845, .flags = G6F_CONTACT, .sec[0] = { .chance = 100 } },   /* Ceaseless Edge */
    [846 - LATE_FIRST] = { .num = 846, .sec[0] = { .chance = 30, .boosts = { 0, 0, -1, 0, 0, 0, 0 } } },   /* Bleakwind Storm */
    [847 - LATE_FIRST] = { .num = 847, .sec[0] = { .chance = 20, .status = WITH_PARALYSIS } },   /* Wildbolt Storm */
    [848 - LATE_FIRST] = { .num = 848, .sec[0] = { .chance = 20, .status = WITH_BURN } },   /* Sandsear Storm */
    [849 - LATE_FIRST] = { .num = 849, .flags = G6F_HEAL },   /* Lunar Blessing */
    [850 - LATE_FIRST] = { .num = 850, .boosts = { 0, 0, 0, 1, 1, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Take Heart */
    [851 - LATE_FIRST] = { .num = 851 },   /* Tera Blast */
    [852 - LATE_FIRST] = { .num = 852 },   /* Silk Trap */
    [853 - LATE_FIRST] = { .num = 853, .flags = G6F_CONTACT, .sec[0] = { .chance = 30, .vol = WITH_CONFUSION } },   /* Axe Kick */
    [854 - LATE_FIRST] = { .num = 854 },   /* Last Respects */
    [855 - LATE_FIRST] = { .num = 855, .sec[0] = { .chance = 100, .boosts = { 0, 0, 0, 0, -2, 0, 0 } } },   /* Lumina Crash */
    [856 - LATE_FIRST] = { .num = 856 },   /* Order Up */
    [857 - LATE_FIRST] = { .num = 857, .flags = G6F_PUNCH | G6F_CONTACT },   /* Jet Punch */
    [859 - LATE_FIRST] = { .num = 859, .flags = G6F_CONTACT, .boosts = { 0, 0, -2, 0, 0, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Spin Out */
    [860 - LATE_FIRST] = { .num = 860, .flags = G6F_CONTACT, .hits_min = 10, .hits_max = 10 },   /* Population Bomb */
    [861 - LATE_FIRST] = { .num = 861, .flags = G6F_CONTACT },   /* Ice Spinner */
    [864 - LATE_FIRST] = { .num = 864, .sec[0] = { .chance = 100 } },   /* Salt Cure */
    [865 - LATE_FIRST] = { .num = 865, .flags = G6F_CONTACT, .hits_min = 3, .hits_max = 3 },   /* Triple Dive */
    [866 - LATE_FIRST] = { .num = 866, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .status = WITH_POISON } },   /* Mortal Spin */
    [869 - LATE_FIRST] = { .num = 869, .flags = G6F_CONTACT },   /* Kowtow Cleave */
    [870 - LATE_FIRST] = { .num = 870, .flags = G6F_WILL_CRIT },   /* Flower Trick */
    [871 - LATE_FIRST] = { .num = 871, .flags = G6F_SOUND, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 0, 0, 1, 0, 0, 0 } } },   /* Torch Song */
    [872 - LATE_FIRST] = { .num = 872, .flags = G6F_CONTACT | G6F_DANCE, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 0, 1, 0, 0, 0, 0 } } },   /* Aqua Step */
    [873 - LATE_FIRST] = { .num = 873, .flags = G6F_CONTACT },   /* Raging Bull */
    [874 - LATE_FIRST] = { .num = 874 },   /* Make It Rain */
    [875 - LATE_FIRST] = { .num = 875, .flags = G6F_CONTACT },   /* Psyblade */
    [876 - LATE_FIRST] = { .num = 876, .flags = G6F_THAWS | G6F_DEFROST },   /* Hydro Steam */
    [877 - LATE_FIRST] = { .num = 877 },   /* Ruination */
    [878 - LATE_FIRST] = { .num = 878, .flags = G6F_CONTACT },   /* Collision Course */
    [879 - LATE_FIRST] = { .num = 879, .flags = G6F_CONTACT },   /* Electro Drift */
    [881 - LATE_FIRST] = { .num = 881, .flags = G6F_SELF_SWITCH },   /* Chilly Reception */
    [883 - LATE_FIRST] = { .num = 883 },   /* Snowscape */
    [884 - LATE_FIRST] = { .num = 884, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .boosts = { 0, 0, -1, 0, 0, 0, 0 } } },   /* Pounce */
    [885 - LATE_FIRST] = { .num = 885, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .self = 1, .boosts = { 0, 0, 1, 0, 0, 0, 0 } } },   /* Trailblaze */
    [886 - LATE_FIRST] = { .num = 886, .sec[0] = { .chance = 100, .boosts = { -1, 0, 0, 0, 0, 0, 0 } } },   /* Chilling Water */
    [887 - LATE_FIRST] = { .num = 887, .flags = G6F_CONTACT },   /* Hyper Drill */
    [888 - LATE_FIRST] = { .num = 888, .hits_min = 2, .hits_max = 2 },   /* Twin Beam */
    [889 - LATE_FIRST] = { .num = 889, .flags = G6F_PUNCH | G6F_CONTACT },   /* Rage Fist */
    [890 - LATE_FIRST] = { .num = 890, .boosts = { 0, -1, 0, 0, -1, 0, 0 }, .boosts_self = 1, .self_chance = 100 },   /* Armor Cannon */
    [891 - LATE_FIRST] = { .num = 891, .flags = G6F_CONTACT | G6F_HEAL, .drain_n = 1, .drain_d = 2 },   /* Bitter Blade */
    [892 - LATE_FIRST] = { .num = 892, .flags = G6F_CONTACT },   /* Double Shock */
    [893 - LATE_FIRST] = { .num = 893 },   /* Gigaton Hammer */
    [894 - LATE_FIRST] = { .num = 894, .flags = G6F_CONTACT },   /* Comeuppance */
    [895 - LATE_FIRST] = { .num = 895, .crit = 1 },   /* Aqua Cutter */
    [901 - LATE_FIRST] = { .num = 901 },   /* Blood Moon */
    [902 - LATE_FIRST] = { .num = 902, .flags = G6F_THAWS | G6F_DEFROST | G6F_HEAL, .drain_n = 1, .drain_d = 2, .sec[0] = { .chance = 20, .status = WITH_BURN } },   /* Matcha Gotcha */
    [903 - LATE_FIRST] = { .num = 903, .flags = G6F_BULLET, .sec[0] = { .chance = 100 } },   /* Syrup Bomb */
    [904 - LATE_FIRST] = { .num = 904, .crit = 1 },   /* Ivy Cudgel */
    [905 - LATE_FIRST] = { .num = 905, .flags = G6F_CHARGE },   /* Electro Shot */
    [906 - LATE_FIRST] = { .num = 906 },   /* Tera Starstorm */
    [907 - LATE_FIRST] = { .num = 907 },   /* Fickle Beam */
    [908 - LATE_FIRST] = { .num = 908 },   /* Burning Bulwark */
    [909 - LATE_FIRST] = { .num = 909 },   /* Thunderclap */
    [910 - LATE_FIRST] = { .num = 910, .flags = G6F_CONTACT },   /* Mighty Cleave */
    [911 - LATE_FIRST] = { .num = 911, .hits_min = 2, .hits_max = 2 },   /* Tachyon Cutter */
    [914 - LATE_FIRST] = { .num = 914, .flags = G6F_SOUND, .sec[0] = { .chance = 100 } },   /* Alluring Voice */
    [915 - LATE_FIRST] = { .num = 915, .flags = G6F_CONTACT },   /* Temper Flare */
    [916 - LATE_FIRST] = { .num = 916, .flags = G6F_CONTACT },   /* Supercell Slam */
    [917 - LATE_FIRST] = { .num = 917, .flags = G6F_SOUND, .sec[0] = { .chance = 100 } },   /* Psychic Noise */
    [918 - LATE_FIRST] = { .num = 918, .flags = G6F_CONTACT, .sec[0] = { .chance = 100, .vol = WITH_FLINCH } },   /* Upper Hand */
    [919 - LATE_FIRST] = { .num = 919, .sec[0] = { .chance = 50, .status = WITH_TOXIC } },   /* Malignant Chain */
};

/* The marks (G6O_) that the rows do not say: those every one of these moves has but the ones listed, and those only the listed ones have. */
static const struct { u32 mark; u8 but; u16 moves[56]; } late_marks[] = {
    { G6O_PROTECT, 1, { 791, 792, 816, 837, 842, 849, 850, 852, 881, 883, 887, 908, 910 } },
    { G6O_MIRROR, 1, { 744, 791, 792, 816, 837, 842, 849, 850, 852, 856, 881, 883, 908 } },
    { G6O_METRONOME, 1, { 744, 776, 778, 779, 780, 781, 782, 783, 784, 785, 786, 787, 788, 789, 790, 791, 792, 793, 794, 795, 796, 816, 817, 818, 819, 820, 821, 822,
        823, 824, 825, 831, 833, 852, 856, 857, 860, 864, 873, 874, 877, 878, 879, 881, 883, 884, 885, 886, 887, 888, 889, 890, 892, 894, 906 } },
    { G6O_BYPASSSUB, 0, { 786, 791, 816, 826, 871, 914, 917 } },
    { G6O_REFLECTABLE, 0, { 749 } },
    { G6O_SNATCH, 0, { 791, 837, 842, 849, 850 } },
    { G6O_NO_COPYCAT, 0, { 744, 781, 782, 906, 908 } },
    { G6O_NO_MIMIC, 0, { 744, 781, 782, 906 } },
    { G6O_NO_ASSIST, 0, { 906, 908 } },
    { G6O_NO_ME_FIRST, 0, { 894 } },
    { G6O_NO_SLEEP_TALK | G6O_NO_ENCORE, 0, { 744 } },
};

/* those that host/rules_moves.inc names */
enum {
    N_SNIPE_SHOT = 745, N_JAW_LOCK = 746, N_TAR_SHOT = 749, N_DRAGON_DARTS = 751, N_BOLT_BEAK = 754, N_FISHIOUS_REND = 755,
    N_BODY_PRESS = 776, N_SNAP_TRAP = 779, N_GRAV_APPLE = 788, N_LIFE_DEW = 791, N_OBSTRUCT = 792, N_STEEL_BEAM = 796,
    N_EXPANDING_FORCE = 797, N_STEEL_ROLLER = 798, N_SCALE_SHOT = 799, N_METEOR_BEAM = 800, N_SHELL_SIDE_ARM = 801, N_MISTY_EXPLOSION = 802,
    N_GRASSY_GLIDE = 803, N_RISING_VOLTAGE = 804, N_TERRAIN_PULSE = 805, N_BURNING_JEALOUSY = 807, N_LASH_OUT = 808, N_POLTERGEIST = 809,
    N_TRIPLE_AXEL = 813, N_JUNGLE_HEALING = 816, N_SURGING_STRIKES = 818, N_THUNDER_CAGE = 819, N_EERIE_SPELL = 826, N_DIRE_CLAW = 827,
    N_STONE_AXE = 830, N_CHLOROBLAST = 835, N_BARB_BARRAGE = 839, N_TRIPLE_ARROWS = 843, N_INFERNAL_PARADE = 844, N_CEASELESS_EDGE = 845,
    N_BLEAKWIND_STORM = 846, N_WILDBOLT_STORM = 847, N_SANDSEAR_STORM = 848, N_LUNAR_BLESSING = 849, N_TAKE_HEART = 850, N_SILK_TRAP = 852,
    N_AXE_KICK = 853, N_LAST_RESPECTS = 854, N_ORDER_UP = 856, N_POPULATION_BOMB = 860, N_ICE_SPINNER = 861, N_SALT_CURE = 864,
    N_TRIPLE_DIVE = 865, N_MORTAL_SPIN = 866, N_RAGING_BULL = 873, N_MAKE_IT_RAIN = 874, N_PSYBLADE = 875, N_HYDRO_STEAM = 876,
    N_COLLISION_COURSE = 878, N_ELECTRO_DRIFT = 879, N_CHILLY_RECEPTION = 881, N_SNOWSCAPE = 883, N_RAGE_FIST = 889, N_DOUBLE_SHOCK = 892,
    N_GIGATON_HAMMER = 893, N_BLOOD_MOON = 901, N_MATCHA_GOTCHA = 902, N_SYRUP_BOMB = 903, N_IVY_CUDGEL = 904, N_ELECTRO_SHOT = 905,
    N_FICKLE_BEAM = 907, N_BURNING_BULWARK = 908, N_ALLURING_VOICE = 914, N_TEMPER_FLARE = 915, N_SUPERCELL_SLAM = 916, N_PSYCHIC_NOISE = 917,
    N_UPPER_HAND = 918
};
