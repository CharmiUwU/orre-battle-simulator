/* The moves of generations 8 and 9 (part of host/gen4.c, after host/rules_abilities.inc): what their rows (host/rules_moves_data.h) do
 * not say, as Pokemon Showdown's newest generation has them.
 *
 * Most have an effect of their own, LATE_EFFECT and on, which the move table gets as the game runs (colo_late_move_row, called by
 * host/rules_tables.inc), so that their script is found like any other's. It is made from the row, or by a builder here. Those scripts
 * ask three things, answered by the move in use: R9M_TRY before the move (whether it fails, and what it rolls or aims), R9M_USE what a
 * status move does, R9M_AFTER what a hit does more. What a move changes in the damage, its type, its order or its accuracy is asked by
 * the files that work those out. COLO_NEW_MOVES=0 leaves the moves as the packs have them: others that come near. */

#include "rules_moves_data.h"

enum { R9M_TRY = R9_LAST, R9M_USE, R9M_AFTER, R9M_CHANCE, R9M_HIT, R9M_FAINTED, R9M_NEXT_HIT, R9M_COUNT, R9M_RAIN };
enum { LATE_EFFECT = 1000, AB_SHIELD_DUST_ = 19, N_RAPID_SPIN = 229, N_TAUROS = 128, N_OGERPON = 1017, ROW_SECOND_TYPE = 0x31,
       SP_DROOPY = 1164 + (COLO_XD ? 2 : 0), SP_STRETCHY };   /* (Tatsugiri's forms, by this game's numbers) */

static struct {
    u16 used;           /* the move in use, once its user could move at all: what it costs comes when it is over */
    u8 hit;             /* which hit of a move of several this is, from 1 */
    u8 all_out;         /* Fickle Beam with twice its power */
    u8 side_arm;        /* Shell Side Arm this time: 1 physical, 2 special */
    u8 falls;           /* Make It Rain hit: its user's Sp. Atk falls when it is over */
    u8 crashes;         /* a kick that an ability took: its user crashes when it is over */
    gptr second;        /* Dragon Darts: who the second one flies at */
    u16 aimed_row; u8 aimed;   /* a row whose target is another while its move runs (Expanding Force), and its own target */
} r9m;
static gptr s9m_scripts[LATE_LAST - LATE_FIRST + 1], s9m_salt_hurts, s9m_heals;

static int r9m_on(void)
{
    static int on = -1;
    if (on < 0) { const char* e = getenv("COLO_NEW_MOVES"); on = !e || strcmp(e, "0"); }
    return on && colo_gen4_rules() && colo_mechanic(M_GEN7_MOVES);
}
/* the row of a later move, by its own number */
static const G6Move* r9m_data(u32 n)
{
    if (n < LATE_FIRST || n > LATE_LAST || !r9m_on()) return 0;
    const G6Move* m = &late_moves[n - LATE_FIRST];
    return m->num == n ? m : 0;
}
/* its marks, as g6_any_flags has the older moves' */
static u32 r9m_marks(u32 n)
{
    static u32 marks[LATE_LAST - LATE_FIRST + 1];
    static int made;
    if (!made) {
        static const u32 of_flag[][2] = { { G6F_CONTACT, G6O_CONTACT }, { G6F_PUNCH, G6O_PUNCH }, { G6F_BITE, G6O_BITE }, { G6F_PULSE, G6O_PULSE },
                                          { G6F_BULLET, G6O_BULLET }, { G6F_SOUND, G6O_SOUND }, { G6F_DANCE, G6O_DANCE }, { G6F_HEAL, G6O_HEAL },
                                          { G6F_DEFROST, G6O_DEFROST }, { G6F_CHARGE, G6O_CHARGE } };
        for (u32 i = 0; i <= LATE_LAST - LATE_FIRST; i++) {
            const G6Move* m = &late_moves[i];
            if (!m->num) continue;
            for (u32 k = 0; k < sizeof of_flag / sizeof of_flag[0]; k++) if (m->flags & of_flag[k][0]) marks[i] |= of_flag[k][1];
            if (m->sec[0].chance || m->num == N_ORDER_UP || m->num == N_ELECTRO_SHOT) marks[i] |= G6O_SECONDARY;   /* (those two: for Sheer Force) */
            for (u32 k = 0; k < sizeof late_marks / sizeof late_marks[0]; k++) {
                int listed = 0;
                for (u32 j = 0; j < sizeof late_marks[k].moves / sizeof late_marks[k].moves[0]; j++) listed |= late_marks[k].moves[j] == m->num;
                if (listed != late_marks[k].but) marks[i] |= late_marks[k].mark;
            }
        }
        made = 1;
    }
    if (!r9m_data(n)) return 0;
    return marks[n - LATE_FIRST] | (n == N_SHELL_SIDE_ARM && r9m.side_arm == 1 ? G6O_CONTACT : 0);
}
/* those that an effect of the game's or the port's fits as it is: the packs give it to them */
static int r9m_keeps_effect(u32 n)
{
    static const u16 kept[] = { N_SNAP_TRAP, 794 /* Meteor Assault */, 795 /* Eternabeam */, N_MISTY_EXPLOSION, 812 /* Flip Turn */, N_THUNDER_CAGE,
                                820 /* Dragon Energy */, 833 /* Raging Fury */, N_RAGING_BULL, 877 /* Ruination */, 894 /* Comeuppance */,
                                909 /* Thunderclap */ };
    for (u32 i = 0; i < sizeof kept / sizeof kept[0]; i++) if (kept[i] == n) return 1;
    return 0;
}
/* what a later move's row in the game's table gets (`n` by its own number): its effect, its added effect's chance, and the marks the game
 * reads there. 0: none of these */
int colo_late_move_row(u32 n, u8* row)
{
    enum { ROW_CHANCE = 5, ROW_CONTACT, ROW_PROTECT, ROW_REFLECTABLE, ROW_SNATCH, ROW_MIRROR, ROW_EFFECT = COLO_XD ? 0x1C : 0x1A };
    const G6Move* m = r9m_data(n);
    if (!m) return 0;
    const u32 marks = r9m_marks(n), effect = LATE_EFFECT + n - LATE_FIRST;
    row[ROW_CHANCE] = n == N_SNAP_TRAP || n == N_THUNDER_CAGE ? 100 : m->sec[0].chance;   /* (binding is an added effect of the game's, always) */
    row[ROW_CONTACT] = (m->flags & G6F_CONTACT) != 0;
    row[ROW_PROTECT] = (marks & G6O_PROTECT) != 0;
    row[ROW_REFLECTABLE] = (marks & G6O_REFLECTABLE) != 0;
    row[ROW_SNATCH] = (marks & G6O_SNATCH) != 0;
    row[ROW_MIRROR] = (marks & G6O_MIRROR) != 0;
    if (!r9m_keeps_effect(n)) { row[ROW_EFFECT] = (u8)(effect >> 8); row[ROW_EFFECT + 1] = (u8)effect; }
    return 1;
}
static gptr r9m_effect_script(u32 effect)
{
    return effect >= LATE_EFFECT && effect <= LATE_EFFECT + LATE_LAST - LATE_FIRST ? s9m_scripts[effect - LATE_EFFECT] : 0;
}
static int r9m_effect_thaws(u32 effect)
{
    return effect >= LATE_EFFECT && effect <= LATE_EFFECT + LATE_LAST - LATE_FIRST && (late_moves[effect - LATE_EFFECT].flags & G6F_DEFROST);
}

/* ---- pieces ---- */
/* what is said as a move binds its target: the game's list knows only its own, and would name Sand Tomb */
static u32 r9m_bind_message(u32 move)
{
    switch (g6_national(move)) {
    case N_INFESTATION: return MSG(M6_INFESTATION);
    case N_SNAP_TRAP: return MSG(M9A_SNAP_TRAP);
    case N_THUNDER_CAGE: return MSG(M9A_THUNDER_CAGE);
    }
    return 0;
}
static u32 late_now(gptr attacker) { return g6_national(fightOutPokemonGetUseWazaDataId(attacker) & 0xFFFF); }
static int late_grounded(gptr out) { return out && g6_is_grounded(out); }
/* a roll against an added effect's chance that the row has no room for (the second of two), with Serene Grace */
static int late_chance(gptr attacker, u32 percent)
{
    if (g6_ability_of(attacker) == AB_SERENE_GRACE) percent *= 2;
    return colo_gen4_chance(GSrand() % 100, percent);
}
/* whether the move's added effect stays away from the target: Sheer Force, Covert Cloak, Shield Dust */
static int late_dusted(gptr attacker, gptr defender)
{
    Battler a, d; read_battler(attacker, &a); read_battler(defender, &d);
    return g6_sheer_forced(attacker) || g9i_cloaked(attacker) || ignorable(&a, &d, AB_SHIELD_DUST_);
}
/* a Pokemon loses HP that no attack takes, `script` saying so. Its own move's state is put away for that, as the hazards' hurt does
 * (hurt_by): a move that missed would keep the game's HP command from taking any */
static void late_loses(gptr out, u32 damage, gptr script)
{
    extern gptr colo_low_alloc(u32 size);
    static gptr saved;
    gptr was = fightFloorGetStatus(0, 0, 0x36, 0), named = fightFloorGetStatus(0, 0, 0x4B, 0), waza = pokemonGetStatus(out, 0, 0xD9, 0);
    if (!saved) saved = colo_low_alloc(0xC0);
    fightWazaBiosCopy(saved, waza);
    fightWazaInitJoutai(waza);
    fightFloorSetStatus(0, 0, 0x36, 0, out);
    fightFloorSetStatus(0, 0, 0x4B, 0, out);
    run_hp_script(out, script, (s32)(damage ? damage : 1));
    fightWazaBiosCopy(waza, saved);
    fightFloorSetStatus(0, 0, 0x36, 0, was);
    fightFloorSetStatus(0, 0, 0x4B, 0, named);
}
/* rain on its user's moves (not under its Utility Umbrella) */
static int late_raining(gptr out) { return r9a_weather(out) == WEATHER_RAIN && !g9i_umbrella(out); }
/* a quarter of its HP back (`half_up`: how the move rounds it) and, for some, its status cured. 1: something changed */
static int late_heals(gptr out, int half_up, int cures, int now)
{
    Battler b; read_battler(out, &b);
    int heals = b.hp && b.hp < b.max_hp && !g7_heal_blocked(out), cured = cures && b.hp && b.status;
    if (!now || !b.hp) return heals || cured;
    gptr was = fightFloorGetStatus(0, 0, 0x36, 0);
    if (heals) {
        fightFloorSetStatus(0, 0, 0x36, 0, out);
        run_hp_script(out, s9m_heals, -(s32)((b.max_hp + (half_up ? 2 : 1)) / 4));
        fightFloorSetStatus(0, 0, 0x36, 0, was);
    }
    if (cured) g8d_cures(out);
    return heals || cured;
}
static void late_terrain_ends(void)
{
    if (!g6.terrain) return;
    g6.terrain = 0; g6.terrain_turns = 0;
    build_scripts();
    run(g6_say(M6_TERRAIN_ENDS));
}
static gptr late_other_foe(gptr attacker, gptr one)
{
    gptr foes[2]; int n = g6_is_doubles() ? enemies_of(attacker, foes) : 0;
    for (int i = 0; i < n && i < 2; i++) if (foes[i] && foes[i] != one && r9_out(foes[i])) return foes[i];
    return 0;
}

/* ---- R9M_TRY: 1 when the move fails ---- */
/* whether a Dragon Dart can hit: not through a protection, nor a Fairy, nor one out of reach */
static int late_dart_hits(gptr attacker, gptr target)
{
    Battler a, d; u32 e;
    if (!r9_out(target) || has_joutai(target, J_PROTECT_6) || r9a_commanding(target)) return 0;
    for (u32 j = 0x1F; j <= 0x21; j++) if (has_joutai(target, j)) return 0;
    read_battler(attacker, &a); read_battler(target, &d);
    const u32 move = fightOutPokemonGetUseWazaDataId(attacker) & 0xFFFF;
    type_chart(&a, &d, move, used_type(attacker, move), wazaGetStatus(0, move, 7, 0) & 0xFFFF, 0, &e);
    return e != 0;
}
static void late_aim_darts(gptr attacker, gptr defender)
{
    extern void fightFloor_SetDefensePokemonPtr(gptr floor, gptr pokemon);
    gptr other = side_of_out(defender) == side_of_out(attacker) ? 0 : late_other_foe(attacker, defender);
    if (!other || !late_dart_hits(attacker, other)) return;
    if (late_dart_hits(attacker, defender)) r9m.second = other;
    else fightFloor_SetDefensePokemonPtr(0, other);
}
/* Upper Hand: only against a move of raised priority that is still to come */
static int late_upper_hand(gptr defender)
{
    const u32 move = has_moved(defender) ? 0 : selected_move(defender);
    return move && !g8d_active(defender) && (wazaGetStatus(0, move, 7, 0) & 0xFFFF) && (s8)g6_priority(defender, move) + g6_priority_bonus(defender, move) > 0;
}
static int late_fails(gptr attacker, gptr defender, u32 n)
{
    Battler a; read_battler(attacker, &a);
    gptr partner = r9_partner(attacker);
    r9m.used = (u16)n;
    switch (n) {
    case N_STEEL_ROLLER: return !g6.terrain;
    case N_POLTERGEIST: {
        const u32 item = fightOutPokemonGetSoubiItemDataId(defender) & 0xFFFF;
        fightFloorSetStatus(0, 0, 0x56, 0, item);
        return !item;
    }
    case N_DOUBLE_SHOCK: return !has_type(&a, TYPE_ELECTRIC);
    case N_UPPER_HAND: return !late_upper_hand(defender);
    case N_FICKLE_BEAM: r9m.all_out = GSrand() % 10 < 3; return 0;
    case N_DRAGON_DARTS: late_aim_darts(attacker, defender); return 0;
    case N_LIFE_DEW: case N_JUNGLE_HEALING: case N_LUNAR_BLESSING: {
        const int cures = n != N_LIFE_DEW;
        return !late_heals(attacker, 0, cures, 0) && !(r9_out(partner) && late_heals(partner, 0, cures, 0));
    }
    case N_SNOWSCAPE: return r9_snow_lies() || g6m_weather_blocked(attacker, 0);
    }
    return 0;
}

/* ---- R9M_USE: what a status move does, past the stat changes of its row ---- */
static void late_use(gptr attacker, gptr defender, u32 n)
{
    gptr partner = r9_partner(attacker);
    switch (n) {
    case N_LIFE_DEW: case N_JUNGLE_HEALING: case N_LUNAR_BLESSING:
        late_heals(attacker, n == N_LIFE_DEW, n != N_LIFE_DEW, 1);
        if (r9_out(partner)) late_heals(partner, n == N_LIFE_DEW, n != N_LIFE_DEW, 1);
        break;
    case N_TAKE_HEART: g8d_cures(attacker); break;
    case N_TAR_SHOT: {
        G6Volatile* v = g6vol(defender);
        if (v && !v->tarred) { v->tarred = 1; g9a_say(defender, M9A_TARRED); }
        break;
    }
    case N_CHILLY_RECEPTION: case N_SNOWSCAPE:
        if (!r9_snow_lies() && !g6m_weather_blocked(attacker, 0)) r9_snow_starts(attacker, M9A_SNOW_STARTS);
        break;
    }
}

/* ---- R9M_AFTER: what a hit does more. 1: the script's own piece follows (Mortal Spin) ---- */
static int late_spikes(int side)   /* (a layer more of Spikes on that side; 0: it has all three) */
{
    extern void fightSideWriteJoutaiDataId(gptr side, u32 joutai, u32 value);
    gptr s = side_ptr(side);
    if (!s || (fightSideIsJoutaiDataId(s, J_SPIKES) == 1 && fightSideGetCountAsJoutaiDataId(s, J_SPIKES) >= 3)) return 0;
    fightSideWriteJoutaiDataId(s, J_SPIKES, 0);
    return 1;
}
static void late_order_up(gptr attacker)   /* (by the Tatsugiri in its mouth: curly Attack, droopy Defense, stretchy Speed) */
{
    G6Volatile* v = g6vol(attacker);
    gptr partner = r9_partner(attacker);
    if (!v || !v->commanded || !partner) return;
    const u32 species = figthOutPokemonGetPokemonDataId(partner) & 0xFFFF;
    g8d_stat(attacker, species == SP_DROOPY ? 2 : species == SP_STRETCHY ? 3 : 1, 1);
}
static int late_after_hit(gptr attacker, gptr defender, u32 n)
{
    const int hit = landed(), took = hit && (physical_taken(defender) || special_taken(defender));   /* (not through a substitute) */
    const int added = took && alive(defender) && !late_dusted(attacker, defender), forced = g6_sheer_forced(attacker);
    G6Volatile *v = g6vol(defender), *own = g6vol(attacker);
    const int foes_side = side_of_out(defender);
    if (!hit || !v || !own) return 0;
    switch (n) {
    case N_JAW_LOCK:
        if (!took || !alive(defender) || !alive(attacker)) break;
        if (!own->thousand_waves) { own->thousand_waves = 1; own->trapper = defender; }
        if (!v->thousand_waves) { v->thousand_waves = 1; v->trapper = attacker; }
        g9a_say(defender, M9A_JAW_LOCK);
        break;
    case N_STEEL_ROLLER: late_terrain_ends(); break;
    case N_ICE_SPINNER: if (alive(attacker)) late_terrain_ends(); break;
    case N_BURNING_JEALOUSY: if (added && v->rose) g8d_added(defender, 3); break;
    case N_ALLURING_VOICE: if (added && v->rose) g8d_added(defender, 7); break;
    case N_DIRE_CLAW: {
        static const u8 one_of[3] = { 2, 5, 1 };   /* (poison, paralysis, sleep) */
        if (added && late_chance(attacker, 50)) g8d_added(defender, one_of[GSrand() % 3]);
        break;
    }
    case N_EERIE_SPELL: if (added) g8d_loses_pp(defender, 3); break;
    case N_STONE_AXE:
        if (forced || !alive(attacker) || foes_side < 0 || foes_side > 1 || g4.stealth_rock[foes_side]) break;
        g4.stealth_rock[foes_side] = 1;
        g8d_say(attacker, M8D_ROCKS_FLOAT);
        break;
    case N_CEASELESS_EDGE:
        if (!forced && alive(attacker) && foes_side >= 0 && foes_side <= 1 && late_spikes(foes_side)) g9a_say(attacker, M9A_SPIKES);
        break;
    case N_ORDER_UP: if (!forced && alive(attacker)) late_order_up(attacker); break;
    case N_SALT_CURE: if (added && !v->salted) { v->salted = 1; g9a_say(defender, M9A_SALTED); } break;
    case N_SYRUP_BOMB: if (added && !v->syrup_turns) { v->syrup_turns = 3; v->syrup_by = attacker; g9a_say(defender, M9A_SYRUP_BOMB); } break;
    case N_PSYCHIC_NOISE: {
        Volatile* blocked = vol(defender);
        if (!added || !blocked || blocked->heal_block || g6_side_has(defender, AB6_AROMA_VEIL)) break;
        blocked->heal_block = 2;
        g9a_say(defender, M9A_NO_HEALING);
        break;
    }
    case N_DOUBLE_SHOCK: if (alive(attacker)) { g7_type_used_up(attacker, TYPE_ELECTRIC); g9a_say(attacker, M9A_DISCHARGED); } break;
    case N_MAKE_IT_RAIN: r9m.falls = 1; break;
    case N_MORTAL_SPIN: return !forced && alive(attacker);
    }
    return 0;
}

/* ---- the scripts ---- */
static void late_after(void)
{
    enum { NONE = 47 };
    const int spins = g6_writing->num == N_MORTAL_SPIN;
    g6_after_hit();
    ws_x7(R9M_AFTER); ws_to(L(NONE));
    if (spins) ws_clear_rapid_spin_conditions();
    ws_label(NONE);
}
static void late_build_hit(const G6Move* m)   /* (a hit that asks R9M_TRY first and R9M_AFTER then) */
{
    enum { FAIL = 46 };
    (void)m;
    ws_check_attack_allowed();
    ws_x7(R9M_TRY); ws_to(L(FAIL));
    ws_hit_body(late_after);
    ws_label(FAIL);
    ws_fail();
}
static void late_says_item(void) { ws_say(M9A_POLTERGEIST); }
static void late_says_all_out(void)
{
    enum { NOT = 48 };
    ws_x7(R9M_CHANCE); ws_to(L(NOT));
    ws_say(M9A_ALL_OUT);
    ws_label(NOT);
}
static void late_build_told(const G6Move* m)   /* (and says something before its animation) */
{
    ws_before_move_animation = m->num == N_POLTERGEIST ? late_says_item : late_says_all_out;
    late_build_hit(m);
    ws_before_move_animation = 0;
}
static void late_after_arrows(void)   /* (Triple Arrows: a drop by the row's chance, and a flinch by one of its own) */
{
    enum { NONE = 47 };
    ws_ext(X6_SHEER_FORCE); ws_to(L(NONE));
    ws_added(g6_boost_effect(2, -1));
    ws_x7(R9M_CHANCE); ws_to(L(NONE));
    ws_added(ME_FLINCH | ME_CERTAIN);
    ws_label(NONE);
}
static void late_build_arrows(const G6Move* m) { (void)m; ws_hit(late_after_arrows); }
static void late_after_drain(void) { g6_after_hit(); ws_drain_back(); }   /* (Matcha Gotcha: an added effect and half of the damage back) */
static void late_build_drain(const G6Move* m) { (void)m; ws_hit(late_after_drain); }

/* a status move: its row's stat changes, then R9M_USE; at a target (Tar Shot) past its substitute and accuracy */
static void late_build_status(const G6Move* m)
{
    const int at_target = !m->boosts_self && m->num == N_TAR_SHOT;
    u32 label = 2;
    ws_check_attack_allowed();
    ws_x7(R9M_TRY); ws_to(S_FAILED);
    if (at_target) { ws_sub_blocked(S_FAILED); ws_check_accuracy(S_HIT_MISS, 0); }
    ws_announce_move();
    ws_consume_pp();
    ws_play_move_animation();
    ws_wait_animation(5);
    for (u32 stat = 1; stat <= 7; stat++) {
        if (!m->boosts[stat - 1]) continue;
        ws_g6_stat(m->boosts_self, stat, m->boosts[stat - 1], L(label), L(label + 1));
        label += 2;
    }
    ws_x7(R9M_USE);
    if (m->flags & G6F_SELF_SWITCH) after_u_turn();
    ws_jump(S_MOVE_END);
}

/* a guard that lets status moves through and answers contact: which one is its protect_kind (g6_move_starts, r9m_guard_answers) */
enum { GUARD_OBSTRUCT = 4, GUARD_SILK_TRAP, GUARD_BULWARK };
static void late_build_guard(const G6Move* m)
{
    ws_ext(X6_PROTECT_KIND); ws_b(m->num == N_OBSTRUCT ? GUARD_OBSTRUCT : m->num == N_SILK_TRAP ? GUARD_SILK_TRAP : GUARD_BULWARK);
    ws_jump(rd32(A_EFFECT_TABLE + 111 * 4));
}
static int r9m_guard(u32 n) { return (n == N_OBSTRUCT || n == N_SILK_TRAP || n == N_BURNING_BULWARK) && r9m_on(); }
static int r9m_guard_lets_status(u32 kind) { return kind == 1 || (kind >= GUARD_OBSTRUCT && kind <= GUARD_BULWARK); }
/* a contact move was stopped by one of them */
static void r9m_guard_answers(gptr attacker, gptr holder, u32 kind)
{
    if (kind < GUARD_OBSTRUCT || !alive(attacker)) return;
    g6_stat_source(holder);   /* (the holder's drop: Defiant answers) */
    if (kind == GUARD_OBSTRUCT) g6a_change(attacker, 2, -2, 0);
    if (kind == GUARD_SILK_TRAP) g6a_change(attacker, 3, -1, 0);
    g6_stat_source(0);
    if (kind == GUARD_BULWARK && g8d_added_takes(attacker, 3)) {   /* (the game gives no added effect to a move that was stopped) */
        build_scripts();
        fightFloorSetStatus(0, 0, 0x4B, 0, attacker);
        start_joutai(attacker, J_BURN, 0);
        run(s7_burned);
    }
}

/* the two-turn moves that raise Sp. Atk as they charge (Meteor Beam, Electro Shot: that one strikes at once in the rain) */
static void late_charges(void)
{
    ws_g6_stat(1, 4, 1, L(30), L(31));
    if (g6_writing->num == N_ELECTRO_SHOT) { ws_x7(R9M_RAIN); ws_to(L(G6_STRIKE_NOW)); }
}
static void late_build_charge(const G6Move* m)
{
    g6_two_turn(m->num == N_ELECTRO_SHOT ? M9A_ELECTRO_SHOT : M9A_METEOR_BEAM, late_charges, g6_second_hit);
}
static int r9m_charging(gptr attacker, u32 effect)   /* (two_turn_charging: whether this one strikes only next turn) */
{
    return effect == LATE_EFFECT + N_METEOR_BEAM - LATE_FIRST || (effect == LATE_EFFECT + N_ELECTRO_SHOT - LATE_FIRST && !late_raining(attacker));
}

/* a kick that hurts its user when it does not hit (Axe Kick, Supercell Slam), as Hi Jump Kick's does */
static void late_build_crash(const G6Move* m)
{
    enum { MISS = 46, IMMUNE, CRASH };
    (void)m;
    ws_check_attack_allowed();
    ws_check_accuracy(L(MISS), 0);
    ws_announce_move();
    ws_consume_pp();
    ws_ext(X6_IMMUNE_CRASH); ws_to(L(IMMUNE));
    ws_hit_damage(g6_after_hit);
    ws_label(IMMUNE);
    ws_wait_frames(0x20);
    ws_print_message(GM_DOESNT_AFFECT);
    ws_jump(L(CRASH));
    ws_label(MISS);
    ws_announce_move();
    ws_consume_pp();
    ws_wait_frames(0x20);
    ws_print_result_message();
    ws_label(CRASH);
    ws_wait_message(0x40);
    ws_ext(X6_CRASH); ws_to(S_MOVE_END);
}

/* ---- moves of several hits ----
 * One critical hit, damage, effect and contact for each (the game's double hit protocol, as host/xd_move_bash.inc has it); how many is
 * colo_gen6_multi_hit's. R9M_NEXT_HIT, before each one after the first: the accuracy that Triple Axel and Population Bomb need anew, and
 * Dragon Darts' other target. What the row raises and lowers comes once, after the last */
static void late_build_hits(const G6Move* m)
{
    enum { TOP = 1, STRIKE, BETWEEN, AVOID, RESULT, FINISH, FAIL, HIT_COUNT = A_WKC - 1, GM_HITS = 0x4E3A, SLEEP_TALK = 214 };
    ws_check_attack_allowed();
    ws_x7(R9M_TRY); ws_to(L(FAIL));
    ws_check_accuracy(S_HIT_MISS, 0);
    ws_announce_move();
    ws_consume_pp();
    ws_choose_multi_hit_count(0);
    ws_reset_multi_hit_message();
    ws_label(TOP);
    ws_get_status_halfword(7, 0, 0, 0x38, 0, A_HALF);
    ws_jump_if_halfword(0, A_HALF, SLEEP_TALK, L(STRIKE));
    ws_jump_if_condition(B_ATTACKER, J_SLEEP, L(RESULT));
    ws_label(STRIKE);
    ws_x7(R9M_HIT);
    ws_reset_move_state();
    ws_set_byte(EFFECT_BYTE, 0);
    ws_calculate_critical();
    ws_calculate_damage();
    ws_calculate_type_effectiveness();
    ws_get_status_byte(7, 0, 0, 0x3D, 0, A_BYTE);
    ws_jump_if_byte(0, A_BYTE, 0, L(AVOID));
    ws_adjust_damage();
    ws_play_move_animation();
    ws_wait_animation(5);
    ws_compat_effectiveness_sound();
    ws_animate_damage(B_DEFENDER);
    ws_compat_wait_state();
    ws_apply_damage_and_update_hp(B_DEFENDER);
    ws_print_critical_message();
    ws_wait_message(0x40);
    ws_add_byte(HIT_COUNT, 1);
    ws_set_byte(A_BYTE + 1, 0x46);
    ws_get_status_byte(7, 0, 0, 0x3B, A_BYTE + 1, A_BYTE);
    ws_jump_if_byte(0, A_BYTE, 1, L(RESULT));
    ws_x7(R9M_FAINTED); ws_to(L(RESULT));
    ws_repeat_multi_hit(L(BETWEEN));
    ws_jump(L(RESULT));
    ws_label(BETWEEN);
    ws_wait_hp_animation(B_DEFENDER);
    ws_wait_animation(6);
    ws_set_byte(A_WKC, 0);
    ws_finish_move_effects(2, 0x10);
    if (m->num == N_DRAGON_DARTS) ws_handle_fainted_battler(B_DEFENDER, 0, 0);   /* (the second dart still flies at the other) */
    ws_jump_if_fainted(B_ATTACKER, L(AVOID));
    ws_x7(R9M_NEXT_HIT); ws_to(L(RESULT));
    ws_jump(L(TOP));
    ws_label(AVOID);
    ws_play_animation(B_DEFENDER, 0x17, 0);
    ws_label(RESULT);
    ws_print_result_message();
    ws_wait_message(0x50);
    ws_get_status_byte(7, 0, 0, 0x3D, 0, A_BYTE);
    ws_jump_if_byte(0, A_BYTE, 0, L(FINISH));
    ws_x7(R9M_COUNT); ws_to(L(FINISH));
    ws_set_status_byte(7, 0, 0, 0x5E, 0, HIT_COUNT);
    ws_print_message(GM_HITS);
    ws_wait_message(0x40);
    ws_label(FINISH);
    ws_wait_hp_animation(B_DEFENDER);
    ws_wait_animation(6);
    if (m->boosts_self)
        for (u32 stat = 1; stat <= 7; stat++)
            if (m->boosts[stat - 1]) ws_added(g6_boost_effect(stat, m->boosts[stat - 1]) | ME_USER | ME_CERTAIN);
    ws_set_byte(A_WKC, 0);
    ws_finish_move_effects(2, 0x10);
    ws_handle_fainted_battler(B_DEFENDER, 0, 0);
    ws_set_byte(A_WKC, 2);
    ws_finish_move_effects(1, 0);
    ws_set_byte(A_WKC, 4);
    ws_finish_move_effects(0, 0);
    ws_end_move();
    ws_label(FAIL);
    ws_fail();
}
/* a later move with a number of hits of its own, not two to five as the others; and how many they are this time */
static int r9m_has_count(u32 move) { const G6Move* m = r9m_data(g6_national(move)); return m && m->hits_max > 1 && m->hits_min == m->hits_max; }
static u32 r9m_hits(gptr attacker, u32 move)
{
    const u32 hits = r9m_data(g6_national(move))->hits_max;
    return hits == 10 && g9i_holds(attacker, G9_HOLD_LOADED_DICE) ? 4 + GSrand() % 7 : hits;
}
static int late_hits(gptr attacker, gptr defender)   /* (an accuracy check as the game makes it) */
{
    const u32 move = fightOutPokemonGetUseWazaDataId(attacker) & 0xFFFF;
    return colo_gen4_special_accuracy(attacker, defender, move) == 1 ||
           GSrand() % 100 + 1 <= colo_gen4_accuracy(attacker, defender, move, used_type(attacker, move));
}
static int late_next_hit_misses(gptr attacker, gptr defender, u32 n)
{
    extern void fightFloor_SetDefensePokemonPtr(gptr floor, gptr pokemon);
    if (r9m.second) {   /* (the one that it can't hit: both at the other) */
        if (r9_out(r9m.second) && late_hits(attacker, r9m.second)) fightFloor_SetDefensePokemonPtr(0, r9m.second);
        else r9m.second = 0;
        return !alive(fightTargetGetPtrAsNowFightType(0x12, 0));
    }
    if (n != N_TRIPLE_AXEL && n != N_POPULATION_BOMB) return 0;
    if (g6_ability_of(attacker) == AB_SKILL_LINK || g9i_holds(attacker, G9_HOLD_LOADED_DICE)) return 0;   /* (one check for all) */
    return !late_hits(attacker, defender);
}

static int r9m_command(u32 pc)
{
    gptr attacker = fightTargetGetPtrAsNowFightType(0x11, 0), defender = fightTargetGetPtrAsNowFightType(0x12, 0);
    const u32 n = late_now(attacker);
    switch (rd8(pc + 2)) {
    case R9M_TRY: x7_branch(pc, late_fails(attacker, defender, n)); return 1;
    case R9M_USE: pc_set(pc + 3); late_use(attacker, defender, n); return 1;
    case R9M_AFTER: {
        gptr goes_on = pc + 7, over = rd32(pc + 3);
        pc_set(over);
        if (late_after_hit(attacker, defender, n)) pc_set(goes_on);
        return 1;
    }
    case R9M_CHANCE: x7_branch(pc, n == N_FICKLE_BEAM ? !r9m.all_out : !late_chance(attacker, 30)); return 1;
    case R9M_HIT: r9m.hit++; pc_set(pc + 3); return 1;
    case R9M_FAINTED: x7_branch(pc, !alive(defender) && !r9_out(r9m.second)); return 1;
    case R9M_NEXT_HIT: x7_branch(pc, late_next_hit_misses(attacker, defender, n)); return 1;
    case R9M_COUNT: x7_branch(pc, r9m.second != 0); return 1;   /* (two darts at two targets are not "2 times") */
    case R9M_RAIN: x7_branch(pc, late_raining(attacker)); return 1;
    }
    return 0;
}

static void r9m_build_scripts(void)
{
    static const struct { u16 num; void (*build)(const G6Move*); } own[] = {
        { N_JAW_LOCK, late_build_hit }, { N_TAR_SHOT, late_build_status }, { N_DRAGON_DARTS, late_build_hits }, { N_LIFE_DEW, late_build_status },
        { N_OBSTRUCT, late_build_guard }, { N_STEEL_BEAM, late_build_hit }, { N_STEEL_ROLLER, late_build_hit }, { N_SCALE_SHOT, late_build_hits },
        { N_METEOR_BEAM, late_build_charge }, { N_BURNING_JEALOUSY, late_build_hit }, { N_POLTERGEIST, late_build_told },
        { N_TRIPLE_AXEL, late_build_hits }, { N_JUNGLE_HEALING, late_build_status }, { N_SURGING_STRIKES, late_build_hits },
        { N_EERIE_SPELL, late_build_hit }, { N_DIRE_CLAW, late_build_hit }, { N_STONE_AXE, late_build_hit }, { N_CHLOROBLAST, late_build_hit },
        { N_TRIPLE_ARROWS, late_build_arrows }, { N_CEASELESS_EDGE, late_build_hit }, { N_LUNAR_BLESSING, late_build_status },
        { N_TAKE_HEART, late_build_status }, { N_SILK_TRAP, late_build_guard }, { N_AXE_KICK, late_build_crash }, { N_ORDER_UP, late_build_hit },
        { N_POPULATION_BOMB, late_build_hits }, { N_ICE_SPINNER, late_build_hit }, { N_SALT_CURE, late_build_hit }, { N_TRIPLE_DIVE, late_build_hits },
        { N_MORTAL_SPIN, late_build_hit }, { N_MAKE_IT_RAIN, late_build_hit }, { N_CHILLY_RECEPTION, late_build_status },
        { N_SNOWSCAPE, late_build_status }, { N_DOUBLE_SHOCK, late_build_hit }, { N_MATCHA_GOTCHA, late_build_drain },
        { N_SYRUP_BOMB, late_build_hit }, { N_ELECTRO_SHOT, late_build_charge }, { N_FICKLE_BEAM, late_build_told },
        { N_BURNING_BULWARK, late_build_guard }, { N_ALLURING_VOICE, late_build_hit }, { N_SUPERCELL_SLAM, late_build_crash },
        { N_PSYCHIC_NOISE, late_build_hit }, { N_UPPER_HAND, late_build_hit },
    };
    for (u32 i = 0; i <= LATE_LAST - LATE_FIRST; i++) {
        const G6Move* m = &late_moves[i];
        if (!m->num || r9m_keeps_effect(m->num)) continue;
        void (*build)(const G6Move*) = g6_build_from_row;
        for (u32 k = 0; k < sizeof own / sizeof own[0]; k++) if (own[k].num == m->num) build = own[k].build;
        gptr start = ws_begin();
        g6_writing = m;
        build(m);
        s9m_scripts[i] = ws_end(start);
    }
    { gptr start = ws_begin(); build_weather_hurts(MSG(M9A_SALT_HURTS)); s9m_salt_hurts = ws_end(start); }
    { gptr start = ws_begin(); build_end_heal(MSG(M9A_HEALED)); s9m_heals = ws_end(start); }
}

/* ---- the numbers ---- */
/* the move's power where it is worked out anew (Showdown's basePowerCallback); 0: as it is */
static u32 r9m_power(gptr attacker, gptr defender, u32 n, u32 power)
{
    if (!r9m_data(n)) return 0;
    Battler d; read_battler(defender, &d);
    switch (n) {
    case N_BOLT_BEAK: case N_FISHIOUS_REND: {   /* (before the target has moved, or as it has just come in) */
        Volatile* v = vol(defender);
        return !has_moved(defender) || (v && v->entered_turn == g4.total_turns + 1) ? power * 2 : power;
    }
    case N_RISING_VOLTAGE: return g6.terrain == G6_TERRAIN_ELECTRIC && late_grounded(defender) ? power * 2 : power;
    case N_TERRAIN_PULSE: return g6.terrain && late_grounded(attacker) ? power * 2 : power;
    case N_TRIPLE_AXEL: return 20 * (r9m.hit ? r9m.hit : 1);
    case N_INFERNAL_PARADE: return d.status || d.ability == AB7_COMATOSE ? power * 2 : power;
    case N_LAST_RESPECTS: { const int side = side_of_out(attacker); return side < 0 || side > 1 ? power : 50 + 50 * (g9.fallen[side] > 100 ? 100 : g9.fallen[side]); }
    case N_RAGE_FIST: { const G6Mon* m = g6mon(attacker); const u32 hits = m ? m->hits_taken : 0; return 50 + 50 * (hits > 6 ? 6 : hits); }
    case N_TEMPER_FLARE: { const G6Volatile* v = g6vol(attacker); return v && v->last_failed ? power * 2 : power; }
    }
    return 0;
}
/* and its modifier, in 4096ths (onBasePower) */
static u32 r9m_power_mul(const Battler* a, const Battler* d, u32 move, u32 type)
{
    const u32 n = g6_national(move);
    const G6Volatile* own = g6vol(a->out);
    if (!r9m_data(n)) return 4096;
    switch (n) {
    case N_GRAV_APPLE: return g4.gravity ? 6144 : 4096;
    case N_EXPANDING_FORCE: return g6.terrain == G6_TERRAIN_PSYCHIC && late_grounded(a->out) ? 6144 : 4096;
    case N_MISTY_EXPLOSION: return g6.terrain == G6_TERRAIN_MISTY && late_grounded(a->out) ? 6144 : 4096;
    case N_LASH_OUT: return own && own->fell ? 8192 : 4096;
    case N_BARB_BARRAGE: return has_joutai(d->out, J_POISON) || has_joutai(d->out, J_TOXIC) ? 8192 : 4096;
    case N_PSYBLADE: return g6.terrain == G6_TERRAIN_ELECTRIC ? 6144 : 4096;
    case N_COLLISION_COURSE: case N_ELECTRO_DRIFT: {
        u32 e;
        type_chart(a, d, move, type, wazaGetStatus(0, move, 7, 0) & 0xFFFF, 0, &e);
        return e > 4 ? 5461 : 4096;
    }
    case N_FICKLE_BEAM: return r9m.all_out ? 8192 : 4096;
    }
    return 4096;
}
/* Body Press goes by its user's Defense, and by what raised that */
static void r9m_stats(const Battler* a, u32 move, u32* attack, int* astage)
{
    if (g6_national(move) == N_BODY_PRESS && r9m_on()) { *attack = a->def; *astage = a->stage_def; }
}
/* the second of a species' two types, by its row: an Ogerpon's mask, a Paldean Tauros's breed */
static u32 late_breed_type(u32 species) { return rd8(pokemonDataBiosGetPtr((u16)species) + ROW_SECOND_TYPE); }
static u32 r9m_type(gptr attacker, u32 n, u32 type)
{
    static const u8 of_terrain[5] = { TYPE_NORMAL, TYPE_ELECTRIC, TYPE_GRASS, TYPE_FAIRY, TYPE_PSYCHIC };   /* (by G6_TERRAIN_*) */
    if (!attacker || !r9m_data(n)) return type;
    if (n == N_TERRAIN_PULSE && g6.terrain && g6.terrain < 5 && late_grounded(attacker)) return of_terrain[g6.terrain];
    if (n == N_RAGING_BULL || n == N_IVY_CUDGEL) {
        Battler a; read_battler(attacker, &a);
        if (g6m_national_of(a.species) == (n == N_RAGING_BULL ? N_TAUROS : N_OGERPON)) return late_breed_type(a.species);
    }
    return type;
}
/* Shell Side Arm is physical, and touches, when that does more: worked out once, as it starts */
static void late_side_arm(gptr attacker, gptr defender)
{
    Battler a, d; read_battler(attacker, &a); read_battler(defender, &d);
    const u32 level = 2 * a.level / 5 + 2, atk = staged(a.stage_atk, a.atk), spa = staged(a.stage_spa, a.spa);
    const u32 def = staged(d.stage_def, d.def), spd = staged(d.stage_spd, d.spd);
    const u32 physical = level * 90 * atk / (def ? def : 1) / 50, special = level * 90 * spa / (spd ? spd : 1) / 50;
    r9m.side_arm = physical > special || (physical == special && GSrand() % 2) ? 1 : 2;
}
static u32 r9m_category(u32 n, u32 category) { return n == N_SHELL_SIDE_ARM && r9m.side_arm == 1 ? PHYSICAL : category; }
/* Tar Shot: a Fire move is twice as effective, whatever its target's types are */
static u32 r9m_effectiveness(gptr target, u32 type, u32 e)
{
    const G6Volatile* v = type == TYPE_FIRE ? g6vol(target) : 0;
    return v && v->tarred ? e * 2 : e;
}
static u32 r9m_accuracy(gptr attacker, u32 n)   /* (the storms never miss in the rain) */
{
    return (n == N_BLEAKWIND_STORM || n == N_WILDBOLT_STORM || n == N_SANDSEAR_STORM) && r9m_on() && r9a_weather(attacker) == WEATHER_RAIN ? 0xFF : 0;
}
static int r9m_priority(gptr out, u32 move)
{
    return g6_national(move) == N_GRASSY_GLIDE && r9m_on() && g6.terrain == G6_TERRAIN_GRASSY && late_grounded(out);
}
static int r9m_steams(const Battler* a, u32 move) { return g6_national(move) == N_HYDRO_STEAM && r9m_on() && !g9i_umbrella(a->out); }
static int r9m_tracks(u32 move) { return g6_national(move) == N_SNIPE_SHOT && r9m_on(); }   /* (nothing draws it away) */
/* a move that cannot be chosen twice in a row */
static int r9m_twice(gptr out, u32 move)
{
    const u32 n = g6_national(move);
    const G6Volatile* v = g6vol(out);
    return (n == N_GIGATON_HAMMER || n == N_BLOOD_MOON) && r9m_on() && v && v->last_move && g6_national(v->last_move) == n;
}

/* ---- the move's, the turn's and the Pokemon's moments ---- */
static void late_row_back(void)
{
    if (r9m.aimed_row) wazaSetStatus(0, r9m.aimed_row, 5, 0, r9m.aimed);
    r9m.aimed_row = 0;
}
static void r9m_costs(u32 n) { if (r9m_on()) r9m.used = (u16)n; }   /* (a move of which something comes as it ends) */
static int r9m_foretold(u32 n) { return n == N_CHILLY_RECEPTION && r9m_on(); }   /* (what its user says as the turn starts) */
static void r9m_move_starts(gptr attacker, u32 move)
{
    late_row_back();
    memset(&r9m, 0, sizeof r9m);
    if (!attacker || !move || !r9m_on()) return;
    const u32 n = g6_national(move);
    gptr defender = fightTargetGetPtrAsNowFightType(0x12, 0);
    if (n == N_SHELL_SIDE_ARM && defender) late_side_arm(attacker, defender);
    if (n == N_EXPANDING_FORCE && g6.terrain == G6_TERRAIN_PSYCHIC && late_grounded(attacker)) {   /* (at both foes, then) */
        enum { AT_BOTH = 4 };
        r9m.aimed_row = (u16)move;
        r9m.aimed = (u8)wazaGetStatus(0, move, 5, 0);
        wazaSetStatus(0, move, 5, 0, AT_BOTH);
    }
}
/* Volt Absorb, Motor Drive, Lightning Rod and the rest take a move with a script of their own, after which Supercell Slam (or an older kick
 * that Electrify made Electric) has still missed */
static void r9m_taken(gptr attacker, u32 move)
{
    enum { N_JUMP_KICK = 26, N_HI_JUMP_KICK = 136 };
    const u32 n = g6_national(move);
    if (!r9m_on() || g6z_active(attacker) || g8d_max_active(attacker)) return;   /* (the Z-Move or Max Move made from one does not crash) */
    if (n == N_SUPERCELL_SLAM || n == N_AXE_KICK || n == N_JUMP_KICK || n == N_HI_JUMP_KICK) r9m.crashes = 1;
}
static void r9m_move_ends(gptr attacker)
{
    const u32 n = r9m.used;
    const int falls = r9m.falls, crashes = r9m.crashes;
    late_row_back();
    memset(&r9m, 0, sizeof r9m);
    if ((!n && !crashes) || !attacker || !r9_out(attacker)) return;
    Battler a; read_battler(attacker, &a);
    if (falls) g8d_stat(attacker, 4, -1);
    if (n == N_HOWL && r9_out(r9_partner(attacker))) g8d_stat(r9_partner(attacker), 1, 1);
    if (n == N_DEFOG) late_terrain_ends();
    /* half of its user's HP, whether it hit or not (Steel Beam, Mind Blown), or as the recoil of a hit (Chloroblast) */
    build_scripts();
    if (crashes && a.ability != AB_MAGIC_GUARD) late_loses(attacker, a.max_hp / 2, s6_crash);
    if ((n == N_STEEL_BEAM || n == N_MIND_BLOWN) && a.ability != AB_MAGIC_GUARD) late_loses(attacker, (a.max_hp + 1) / 2, s_life_orb);
    if (n == N_CHLOROBLAST && g4.landed && g4.dealt && a.ability != AB_MAGIC_GUARD && a.ability != AB_ROCK_HEAD) late_loses(attacker, (a.max_hp + 1) / 2, s_struggle);
}
/* a broken Disguise costs an eighth of its HP since generation 8 */
static void r9m_busted(gptr out)
{
    Battler b; read_battler(out, &b);
    if (r9_on() && b.hp) { build_scripts(); late_loses(out, b.max_hp / 8, s_life_orb); }
}
/* Rapid Spin raises its user's Speed since generation 8 */
static void r9m_spun(gptr attacker)
{
    gptr defender = fightTargetGetPtrAsNowFightType(0x12, 0);
    if (r9m_on() && late_now(attacker) == N_RAPID_SPIN && !g6_sheer_forced(attacker) && (physical_taken(defender) || special_taken(defender))) g8d_stat(attacker, 3, 1);
}
/* a stat of its rose or fell: this turn's Burning Jealousy, Alluring Voice and Lash Out go by it */
static void r9m_stat_moved(gptr out, int by)
{
    G6Volatile* v = by ? g6vol(out) : 0;
    if (v && by > 0) v->rose = 1;
    if (v && by < 0) v->fell = 1;
}
static void r9m_hit_taken(gptr attacker, gptr defender)   /* (Rage Fist counts them for the whole battle) */
{
    G6Mon* m = attacker != defender ? g6mon(defender) : 0;
    if (m && m->hits_taken < 250) m->hits_taken++;
}
static void r9m_turn_end(gptr out)
{
    G6Volatile* v = g6vol(out);
    Battler b;
    if (!v || !r9_out(out)) return;
    read_battler(out, &b);
    if (v->salted && b.ability != AB_MAGIC_GUARD)
        late_loses(out, b.max_hp / (has_type(&b, TYPE_WATER) || has_type(&b, TYPE_STEEL) ? 4 : 8), s9m_salt_hurts);
    if (v->syrup_turns && !alive(v->syrup_by)) v->syrup_turns = 0;
    if (v->syrup_turns && alive(out)) { v->syrup_turns--; g6a_change(out, 3, -1, 0); }
}
/* whoever held this one has fainted: it is free */
static void r9m_let_go(gptr out)
{
    G6Volatile* v = g6vol(out);
    if (v && v->trapper && !alive(v->trapper)) { v->trapper = 0; v->thousand_waves = 0; }
}
/* one has gone: whom it held here is free, and its syrup comes off */
static void r9m_gone(gptr out)
{
    for (int i = 0; i < SLOTS; i++) {
        G6Volatile* v = &g6.b[i];
        if (v->trapper == out) { v->trapper = 0; v->thousand_waves = 0; }
        if (v->syrup_by == out) { v->syrup_by = 0; v->syrup_turns = 0; }
    }
}
