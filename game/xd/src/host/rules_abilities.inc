/* The newest games' abilities that are more than a factor (part of host/gen4.c, after host/gen9_abilities.inc, which has the
 * factors and calls these), and what those games changed about older ones: as Showdown's generation 9 has them. */

static int r9_on(void)
{
    static int on = -1;
    if (on < 0) { const char* e = getenv("COLO_NEW_RULES"); on = !e || strcmp(e, "0"); }
    return on && g7a_on();
}
static struct {
    gptr leaving;      /* the one with Neutralizing Gas that goes back now: its gas holds nobody any more */
    gptr mover;        /* the one whose move runs */
    u8 gas;            /* the gas is in the air, and has been said */
    u8 intimidating;   /* the drop being made is Intimidate's */
    u8 tailwind[2];    /* a Tailwind began on this side in this move */
    u8 snow;           /* the hail that is on is snow */
    u8 failed;         /* this move failed, and that was said */
} r9;
static void r9_battle_start(void) { memset(&r9, 0, sizeof r9); }

enum { J_PERISH_ = 0x1E, AB_INNER_FOCUS_ = 39, AB_OWN_TEMPO_9 = 20, AB_OBLIVIOUS_9 = 12, AB_ILLUMINATE_ = 35, MOVE_CHARGE_ = 268,
       EFFECT_WEATHER_BALL = 203, EFFECT_MORNING_SUN = 132, EFFECT_MOONLIGHT = 134, N_DONDOZO = 977, N_TATSUGIRI = 978 };
static gptr s9r_baked[2], s9r_snow_stops, s9r_weather_ball, s9r_sunlight, s9r_cured, s9r_matcha;
static const u8 r9_stages[7] = { 0xE6, 0xE7, 0xE8, 0xE9, 0xEA, 0xEB, 0xEC };
static int r9_out(gptr out) { return out && alive(out) && fightOutPokemonCheckFightOut(out) == 1; }
static gptr r9_partner(gptr out) { return g6_is_doubles() ? g6_partner(out) : 0; }
static void r9_name(u32 ability) { msgctrlSetValue(0x1C, GSmsgGetGSchar(pokemonTokuseiDataBiosGetName(pokemonTokuseiDataBiosGetPtr(ability)))); }

/* ---- Mega Sol: its user's moves are used as if the sun were strong, whatever the weather is ---- */
static u32 r9a_weather(gptr user) { return user && g6_ability_of(user) == AB9_MEGA_SOL ? WEATHER_SUN : weather_now(); }
/* the game's own effects that look at the weather: Weather Ball for one with Mega Sol; Morning Sun, Synthesis and Moonlight
 * (two thirds of the HP in the sun, half without weather, a quarter in any other, rounded as the newest games do; a Utility
 * Umbrella keeps sun and rain off) */
static gptr r9a_old_effect(u32 effect)
{
    gptr attacker = fightTargetGetPtrAsNowFightType(0x11, 0);
    int sun = attacker && g6_ability_of(attacker) == AB9_MEGA_SOL;
    if (effect == EFFECT_WEATHER_BALL && sun) return s9r_weather_ball;
    if (effect >= EFFECT_MORNING_SUN && effect <= EFFECT_MOONLIGHT && (sun || r9_on())) return s9r_sunlight;
    return 0;
}
static void r9_cmd_sunlight(gptr attacker, u32 pc)
{
    Battler a; read_battler(attacker, &a);
    if (a.hp >= a.max_hp || g7_heal_blocked(attacker)) { x7_outcome(pc, 1); return; }
    u32 weather = r9a_weather(attacker);
    if (g9i_umbrella(attacker) && (weather == WEATHER_SUN || weather == WEATHER_RAIN)) weather = 0;
    u32 heal = (a.max_hp * (weather == WEATHER_SUN ? 2732 : weather ? 1024 : 2048) + 2047) / 4096;
    g7_set_heal(attacker, heal > a.max_hp - a.hp ? a.max_hp - a.hp : heal);
    x7_outcome(pc, 0);
}
static int r9_command(u32 pc)
{
    gptr attacker = fightTargetGetPtrAsNowFightType(0x11, 0);
    switch (rd8(pc + 2)) {
    case R9_SUN_USER: x7_branch(pc, r9a_weather(attacker) == WEATHER_SUN); return 1;   /* (to the label in the user's sun) */
    case R9_SUNLIGHT: r9_cmd_sunlight(attacker, pc); return 1;
    case R9_FAILED: r9.failed = 1; pc_set(pc + 3); return 1;
    case R9_WEATHER_BALL: {   /* (as the game's command has it in the sun: Fire, twice the power) */
        gptr waza = pokemonGetStatus(attacker, 0, 0xD9, 0);
        wazaSetStatus(waza, 0, 0x30, 0, TYPE_FIRE);
        wazaSetStatus(waza, 0, 0x2C, 0, 2);
        pc_set(pc + 3);
        return 1;
    }
    }
    return r9m_command(pc);
}
static void r9_build_scripts(void)
{
    { gptr start = ws_begin(); build_say(MSG(M9A_SNOW_STOPS)); s9r_snow_stops = ws_end(start); }
    for (int k = 0; k < 2; k++) { gptr start = ws_begin(); build_motor_drive(k, MSG(M9A_BAKED)); s9r_baked[k] = ws_end(start); }
    { gptr start = ws_begin(); ws_x7(R9_WEATHER_BALL); ws_jump(S_HIT); s9r_weather_ball = ws_end(start); }
    { gptr start = ws_begin(); ws_g7_heal_user(R9_SUNLIGHT, M6_HP_RESTORED); s9r_sunlight = ws_end(start); }
    { gptr start = ws_begin(); ws_refresh_status_icon(B_NAMED); build_say(MSG(M9A_PASTEL_VEIL)); s9r_cured = ws_end(start); }
    { gptr start = ws_begin(); build_end_heal(MSG(M9A_HOSPITALITY)); s9r_matcha = ws_end(start); }
}

/* ---- snow, the newest games' hail. To the game and to everything that asks for the weather it is the hail (its look, Blizzard, Slush
 * Rush, Ice Body, Aurora Veil), but for three things: it hurts nobody, raises an Ice type's Defense by half, and has its own words ---- */
static int r9_snow_lies(void) { return r9.snow && fightFloorCheckWriteJoutaiDataId(0, J_HAIL_MOVE) != 2; }
static int r9_snowing(void) { return r9.snow && weather_now() == WEATHER_HAIL; }
int colo_snowing(void) { return r9_snowing(); }   /* (the game's weather number is hail's: who tells it to others asks this too) */
static void r9_snow_starts(gptr out, u32 key)   /* (`key`: what says so) */
{
    g9_weather(out, 0);
    r9.snow = 1;
    Battler x; read_battler(out, &x);
    r9_name(x.ability);
    g9a_say(out, key);
}
static void r9_weather_starts(void) { r9.snow = 0; }
static gptr r9_snow_script(int goes_on)   /* (the turn's end) */
{
    if (!r9.snow) return 0;
    if (goes_on) return s_weather[3];
    r9.snow = 0;
    return s9r_snow_stops;
}

/* ---- Neutralizing Gas: while one that has it is out, the others' abilities are none, but for those nothing suppresses, an
 * Ability Shield's holder's and a Tatsugiri's in its partner's mouth (colo_gen4_ability, so by the Pokemon's own ability) ---- */
static int r9a_gas_from(gptr out)
{
    if (!out || out == r9.leaving || raw_ability(out) != AB9_NEUTRALIZING_GAS || !r9_out(out) || fightOutPokemonIsUseHensinBuff(out) == 1) return 0;
    Volatile* v = vol(out);
    return !(v && v->gastro_acid);
}
static int r9a_gassed(gptr out, u32 ability)
{
    if (!ability || ability == AB9_NEUTRALIZING_GAS) return 0;
    int gas = 0;
    for (int i = 0; i < SLOTS && !gas; i++) gas = g4.b[i].out != out && r9a_gas_from(g4.b[i].out);
    return gas && !g6_ability_flag(ability, G6AF_NO_SUPPRESS) && !g9i_shielded(out) && !r9a_commanding(out);
}
/* the abilities of these slots start as on coming out (a bit each): what they said and did is forgotten, the move's attacker and
 * target stay who they are. Imposter transforms only as it comes out */
static void r9a_start_again(u32 slots)
{
    for (int i = 0; i < SLOTS; i++) {
        gptr out = g4.b[i].out;
        G6Volatile* v6 = slots & 1u << i ? g6vol(out) : 0;
        if (!v6) continue;
        Volatile* v = &g4.b[i];
        v->announced &= raw_ability(out) == AB6_IMPOSTER ? ANN_ITEM | ANN6_SAID : ANN_ITEM;
        if (raw_ability(out) == AB_SLOW_START) { v->slow_start_turn = g4.total_turns + 1; v->slow_start_over = 0; }
        v6->gas_said = 0;
        if (logging()) colo_log("gen9: %08x's ability %u starts\n", out, raw_ability(out));
    }
    extern void fightFloor_SetAttackPokemonPtr(gptr floor, gptr pokemon);
    extern void fightFloor_SetDefensePokemonPtr(gptr floor, gptr pokemon);
    gptr attacker = fightTargetGetPtrAsNowFightType(0x11, 0), defender = fightTargetGetPtrAsNowFightType(0x12, 0), named = fightFloorGetStatus(0, 0, 0x4B, 0);
    colo_gen4_switch_in(0);
    fightFloor_SetAttackPokemonPtr(0, attacker);
    fightFloor_SetDefensePokemonPtr(0, defender);
    fightFloorSetStatus(0, 0, 0x4B, 0, named);
}
/* the last gas has gone (its holder went back, fainted or lost it): said, and what it held starts again */
static void r9a_gas_check(void)
{
    if (!r9.gas) return;
    gptr any = 0;
    u32 held = 0;
    for (int i = 0; i < SLOTS; i++) {
        gptr out = g4.b[i].out;
        if (r9a_gas_from(out)) return;
        if (out == r9.leaving || !r9_out(out)) continue;
        any = out;
        if (!g6_ability_flag(raw_ability(out), G6AF_NO_SUPPRESS) && !g9i_shielded(out)) held |= 1u << i;
    }
    r9.gas = 0;
    if (any) g9a_say(any, M9A_GAS_ENDS);
    if (held) r9a_start_again(held);
}
/* before anything else a switch-in pass does: the gas said, an Illusion over, an extreme weather it stops */
static void r9a_gas_enters(gptr* order, int n)
{
    int fills = 0;
    r9a_gas_check();
    for (int i = 0; i < n; i++) {
        G6Volatile* v = g6vol(order[i]);
        if (!v || v->gas_said || !r9a_gas_from(order[i])) continue;
        v->gas_said = 1;
        r9.gas = 1;
        fills = 1;
        g9a_say(order[i], M9A_GAS);
    }
    if (!fills) return;
    for (int i = 0; i < n; i++)
        if (g6_illusion(order[i]) && g6_ability_of(order[i]) != AB6_ILLUSION) { g6_illusion_seen(order[i]); g6_illusion_shown(order[i]); }
    g6m_extreme_check();
}
static void r9a_switch_out(gptr out) { if (r9a_gas_from(out)) { r9.leaving = out; r9a_gas_check(); } }
static void r9a_comes_out(gptr out) { if (r9.leaving == out) r9.leaving = 0; }

/* ---- an ability that became another in the battle starts at the end of the move, or of the pass, that changed it (Skill Swap,
 * Entrainment, Receiver, Wandering Spirit, Transform: Showdown's setAbility runs its Start) ---- */
static void r9a_pass_starts(gptr* order, int n)
{
    for (int i = 0; i < n; i++) { G6Volatile* v = g6vol(order[i]); if (v) v->ability_seen = (u16)(raw_ability(order[i]) + 1); }
}
static void r9a_changed_abilities(void)
{
    static int deep;
    u32 changed = 0;
    if (!r9_on() || deep > 2) return;
    for (int i = 0; i < SLOTS; i++) {
        gptr out = g4.b[i].out;
        G6Volatile* v = r9_out(out) ? g6vol(out) : 0;
        if (v && v->ability_seen && v->ability_seen != raw_ability(out) + 1) changed |= 1u << i;
    }
    if (!changed) return;
    deep++;
    r9a_start_again(changed);
    deep--;
}

/* ---- what an ability does as it comes out ---- */
static void r9a_screen_cleaner(gptr out)
{
    static const u8 screens[2] = { J_REFLECT, J_LIGHT_SCREEN };
    int gone = 0;
    for (int side = 0; side < 2; side++) {
        gptr s = side_ptr(side);
        for (int k = 0; s && k < 2; k++) if (fightSideIsJoutaiDataId(s, screens[k]) == 1) { fightSideInitJoutaiDataId(s, screens[k]); gone = 1; }
        if (g7.aurora_veil[side]) { g7.aurora_veil[side] = 0; gone = 1; }
    }
    if (gone) g9a_say(out, M9A_SCREENS);
}
static void r9a_syrup(gptr out)   /* (once a battle; not at one behind a substitute) */
{
    G6Mon* mon = g6mon(out);
    if (!mon || mon->syrup) return;
    mon->syrup = 1;
    g9a_say(out, M9A_SYRUP);
    gptr foes[2];
    int n = enemies_of(out, foes);
    g6_stat_source(out);
    for (int i = 0; i < n && i < 2; i++) {
        if (i && foes[1] == foes[0]) break;
        if (r9_out(foes[i]) && !substitute(foes[i])) g8d_stat(foes[i], 7, -1);
    }
    g6_stat_source(0);
}
static void r9a_starts(gptr out, u32 ability)
{
    G6Volatile* v = g6vol(out);
    gptr beside = r9_partner(out);
    int side = side_of_out(out);
    switch (ability) {
    case AB9_AS_ONE_ICE: case AB9_AS_ONE_SHADOW: g9a_say(out, M9A_AS_ONE); g9a_say(out, M9A_AS_ONE_NERVES); break;
    case AB9_SCREEN_CLEANER: r9a_screen_cleaner(out); break;
    case AB9_SUPERSWEET_SYRUP: r9a_syrup(out); break;
    case AB9_WIND_RIDER: if (side >= 0 && side < 2 && g4.tailwind[side]) g6a_boost(out, 1, 1); break;
    case AB9_CURIOUS_MEDICINE:
        if (!beside) break;
        for (int k = 0; k < 7; k++) pokemonSetStatus(beside, 0, r9_stages[k], 0, 6);
        g9a_say(beside, M9A_MEDICINE);
        break;
    case AB9_COSTAR: case AB9_HOSPITALITY: if (v) v->starts_late = 1; break;
    }
}
/* Pastel Veil: no poison on its side, and what its Pokemon have goes, one that comes in beside it too */
static void r9a_pastel_veil(gptr* order, int n)
{
    for (int i = 0; i < n; i++) {
        gptr out = order[i];
        if (!r9_out(out) || !(has_joutai(out, 3) || has_joutai(out, 4)) || !g6_side_has(out, AB9_PASTEL_VEIL)) continue;
        end_joutai(out, 3); end_joutai(out, 4);
        gptr was = fightFloorGetStatus(0, 0, 0x4B, 0);
        fightFloorSetStatus(0, 0, 0x4B, 0, out);
        r9_name(AB9_PASTEL_VEIL);
        run(s9r_cured);
        fightFloorSetStatus(0, 0, 0x4B, 0, was);
    }
}
/* Costar: the partner's stat changes, its Focus Energy with them */
static void r9a_costar(gptr out, gptr beside)
{
    int any = sp11_ally_focus_stages(beside) != 0;
    for (int k = 0; k < 7; k++) {
        u32 stage = pokemonGetStatus(beside, 0, r9_stages[k], 0) & 0xFF;
        any |= stage != 6;
        pokemonSetStatus(out, 0, r9_stages[k], 0, stage);
    }
    sp11_ally_set_focus(out, sp11_ally_focus_stages(beside));
    if (any) g9a_say(out, M9A_COSTAR);
}
/* Hospitality: a quarter of the partner's HP back */
static void r9a_hospitality(gptr beside)
{
    Battler b; read_battler(beside, &b);
    if (!b.hp || b.hp >= b.max_hp || g7_heal_blocked(beside)) return;
    gptr was = fightFloorGetStatus(0, 0, 0x36, 0);
    fightFloorSetStatus(0, 0, 0x36, 0, beside);
    run_hp_script(beside, s9r_matcha, -divided((s32)b.base_hp, 4));
    fightFloorSetStatus(0, 0, 0x36, 0, was);
}

/* ---- Commander: Tatsugiri beside Dondozo goes into its mouth. Dondozo's five stats rise two each; neither can go back, no move
 * reaches Tatsugiri and it does nothing itself, until Dondozo faints ---- */
static int r9a_commanding(gptr out) { G6Volatile* v = g6vol(out); return v && v->commanding; }
static int r9a_commander_pair(gptr out) { G6Volatile* v = g6vol(out); return v && (v->commanding || v->commanded); }
static void r9a_commander(void)
{
    if (!g6_is_doubles()) return;
    for (int i = 0; i < SLOTS; i++) {
        gptr out = g4.b[i].out;
        if (!r9_out(out)) continue;
        gptr fish = g6_partner(out);
        G6Volatile *v = g6vol(out), *vf = fish ? g6vol(fish) : 0;
        if (v && v->commanding && !fish) {
            v->commanding = 0;
            fightOutPokemonSetVisibility(out, 1);
            g9a_say(out, M9A_COMMANDER_ENDS);
        }
        if (!v || !vf || v->commanding || vf->commanded || !g9_has(out, AB9_COMMANDER) || fightOutPokemonIsUseHensinBuff(out) == 1 ||
            g6m_national(out) != N_TATSUGIRI || g6m_national(fish) != N_DONDOZO) continue;
        v->commanding = vf->commanded = 1;
        g9a_say(out, M9A_COMMANDER);
        fightOutPokemonSetVisibility(out, 0);
        static const u8 stats[5] = { 1, 2, 4, 5, 3 };
        for (int k = 0; k < 5; k++) g6a_boost(fish, stats[k], 2);
    }
}

static int r9a_drag_kept(gptr out)
{
    if (g9_has(out, AB9_GUARD_DOG) && !breaks_mold(g6_ability_of(fightTargetGetPtrAsNowFightType(0x11, 0)))) { g9a_say(out, M9A_GUARD_DOG); return 1; }
    return r9a_commander_pair(out);
}

/* ---- Mimicry: its types are the terrain's, its own again without one (told as it comes out and as the terrain changes) ---- */
static void r9a_mimicry(gptr out)
{
    static const u8 types[5] = { TYPE_NONE, TYPE_ELECTRIC, TYPE_GRASS, TYPE_FAIRY, TYPE_PSYCHIC };
    G6Volatile* v = g6vol(out);
    if (!v || !g9_has(out, AB9_MIMICRY) || v->terrain_worn == g6.terrain + 1 || g6.terrain >= sizeof types) return;
    Battler b; read_battler(out, &b);
    if (!v->terrain_worn) { v->own_types[0] = (u8)b.types[0]; v->own_types[1] = (u8)b.types[1]; }
    v->terrain_worn = (u8)(g6.terrain + 1);
    u32 first = g6.terrain ? types[g6.terrain] : v->own_types[0], second = g6.terrain ? types[g6.terrain] : v->own_types[1];
    if (b.types[0] == first && b.types[1] == second) return;
    fightOutPokemonSetZokuseiDataId(out, 0, (u16)first);
    fightOutPokemonSetZokuseiDataId(out, 1, (u16)second);
    v->third_type = 0;
    g9a_say(out, g6.terrain ? M9A_MIMICRY : M9A_MIMICRY_ENDS);
}
static void r9a_field(void) { for (int i = 0; i < SLOTS; i++) if (r9_out(g4.b[i].out)) r9a_mimicry(g4.b[i].out); }

/* once all the others have started */
static void r9a_appear_late(gptr* order, int n)
{
    r9a_pastel_veil(order, n);
    r9a_field();
    for (int i = 0; i < n; i++) {
        gptr out = order[i], beside = r9_partner(out);
        G6Volatile* v = g6vol(out);
        if (!v || !v->starts_late) continue;
        v->starts_late = 0;
        if (!beside) continue;
        if (g9_has(out, AB9_COSTAR)) r9a_costar(out, beside);
        if (g9_has(out, AB9_HOSPITALITY)) r9a_hospitality(beside);
    }
    r9a_commander();
}

/* ---- stats ---- */
static void r9a_intimidates(int now) { r9.intimidating = (u8)now; }
/* a drop another makes that does not happen: Intimidate's at Guard Dog, whose Attack rises instead, and by the newest rules at Inner
 * Focus, Own Tempo, Oblivious and Scrappy; accuracy with Mind's Eye and, by those rules, Illuminate */
static int r9a_stat_kept(gptr target, int delta, u32 stat, int own, int broken)
{
    if (delta >= 0 || own) return 0;
    u32 ab = g6_ability_of(target);
    int kept = 0;
    if (r9.intimidating && stat == 1) {
        if (ab == AB9_GUARD_DOG) { g9_later(target, 0, 1, 1); kept = 1; }
        if (r9_on() && (ab == AB_INNER_FOCUS_ || ab == AB_OWN_TEMPO_9 || ab == AB_OBLIVIOUS_9 || ab == AB_SCRAPPY)) kept = 1;
    }
    if (stat == 6 && !broken && (ab == AB9_MINDS_EYE || (r9_on() && ab == AB_ILLUMINATE_))) kept = 1;
    if (kept) r9_name(ab);
    return kept;
}
/* lowered by Intimidate: Rattled's Speed up one, by the newest rules */
static void r9a_stat_fell(gptr target) { if (r9.intimidating && r9_on() && g6_ability_of(target) == AB6_RATTLED) g9_later(target, 0, 3, 1); }
/* the target's evasion does not count, up or down */
static int r9a_keen_eyed(u32 ability) { return ability == AB9_MINDS_EYE || (r9_on() && (ability == AB_KEEN_EYE_ || ability == AB_ILLUMINATE_)); }

/* ---- a hit ---- */
/* charged, as by Charge (colo_gen4_joutai_written: until an Electric move is used) */
static void r9a_charge(gptr out, u32 key) { start_joutai(out, J_CHARGE, 0); g9a_say(out, key); }
/* Well-Baked Body: a Fire move does nothing but raise its Defense two */
static gptr r9a_absorb(const Battler* a, const Battler* d, u32 type, int pp_used)
{
    if (a->out == d->out || type != TYPE_FIRE || !ignorable(a, d, AB9_WELL_BAKED_BODY)) return 0;
    u32 stage = pokemonGetStatus(d->out, 0, 0xE7, 0) & 0xFF;
    if (stage >= 12) return pp_used ? S_ABSORB_USELESS_PP : S_ABSORB_USELESS;
    pokemonSetStatus(d->out, 0, 0xE7, 0, stage > 10 ? 12 : stage + 2);
    wr8(wsa(A_STAT_CHANGE), 0x22);
    build_scripts();
    return s9r_baked[pp_used];
}
/* a move's damage taken and survived: Electromorphosis, Wind Power; the attacker's Toxic Chain (three in ten) */
static int r9a_hit_taken(gptr attacker, gptr defender, u32 ability, u32 move)
{
    int ran = 0;
    if (ability == AB9_ELECTROMORPHOSIS) { r9a_charge(defender, M9A_CHARGED); ran = 1; }
    if (ability == AB9_WIND_POWER && g9_wind_move(move)) { r9a_charge(defender, M9A_WIND_CHARGED); ran = 1; }
    if (g6_ability_of(attacker) == AB9_TOXIC_CHAIN && !g9i_cloaked(attacker) && GSrand() % 10 < 3 && g6a_poison_takes(defender)) {
        start_joutai(defender, J_TOXIC, 0);
        g9a_say(defender, M9A_TOXIC_CHAIN);
        ran = 1;
    }
    return ran;
}
/* touched by a move that did damage, the holder fainting or not: Perish Body, Lingering Aroma, Wandering Spirit */
static int r9a_touched(gptr attacker, gptr defender)
{
    Battler d; read_battler(defender, &d);
    u32 theirs = raw_ability(attacker);
    if (d.ability == AB9_PERISH_BODY) {
        int mine = d.hp && !has_joutai(defender, J_PERISH_), other = !has_joutai(attacker, J_PERISH_);
        if (!mine && !other) return 0;
        if (mine) start_joutai(defender, J_PERISH_, 0);
        if (other) start_joutai(attacker, J_PERISH_, 0);
        g9a_say(defender, M9A_PERISH_BODY);
        return 1;
    }
    if (d.ability == AB9_LINGERING_AROMA && theirs != AB9_LINGERING_AROMA && !g6_ability_flag(theirs, G6AF_NO_SUPPRESS) && !g9i_shielded(attacker)) {
        pokemonSetStatus(attacker, 0, 0x100, 0, AB9_LINGERING_AROMA);
        g9a_say(attacker, M9A_AROMA);
        return 1;
    }
    if (d.ability == AB9_WANDERING_SPIRIT && theirs != AB9_WANDERING_SPIRIT && !g6_ability_flag(theirs, G6AF_NO_SKILL_SWAP) &&
        !g9i_shielded(attacker) && !g9i_shielded(defender) && !g8d_active(defender)) {
        g9a_say(defender, M9A_SWAPPED);
        pokemonSetStatus(attacker, 0, 0x100, 0, AB9_WANDERING_SPIRIT);
        if (d.hp) pokemonSetStatus(defender, 0, 0x100, 0, theirs);
        return 1;
    }
    return 0;
}
/* Poison Puppeteer: one its holder's move poisons is confused too, once the move is over */
static void r9a_status_put(gptr out, u32 joutai)
{
    if ((joutai != 3 && joutai != 4) || !r9.mover || r9.mover == out || g6_ability_of(r9.mover) != AB9_POISON_PUPPETEER) return;
    G6Volatile* v = g6vol(out);
    if (v) v->puppet = 1;
}

/* ---- the move's order: 1 first in its priority (Quick Claw, Custap Berry, Quick Draw), -1 last (Lagging Tail, Full Incense, Stall,
 * Mycelium Might's status moves). By the newest rules Trick Room turns only the speeds around ---- */
static int r9a_order(const Battler* b, u32 move, int quick, int lag)
{
    if (b->ability == AB9_MYCELIUM_MIGHT && move && g9_status_move(move)) return -1;
    return lag ? -1 : quick ? 1 : b->ability == AB_STALL ? -1 : 0;
}

static void r9a_keeps_order(gptr out, int first) { G6Volatile* v = g6vol(out); if (v) v->first = (s8)first; }
/* Since generation 8 a change of Speed counts at once: after each move, those still to come this turn are put in order again. What an
 * item or an ability put first or last stays so, and After You's and Quash's targets keep their places; so do equals */
static void r9a_order_again(gptr moved)
{
    gptr order[8], who[8];
    s32 priority[8];
    u32 speed[8];
    int at[8], n = 0, from = 8, changed = 0;
    if (!r9_on() || !moved || !g6_is_doubles()) return;
    g6_order_read(order);
    for (int i = 0; i < 8; i++) if (order[i] == moved) from = i + 1;
    for (int i = from; i < 8; i++) {
        const G6Volatile* v = order[i] ? g6vol(order[i]) : 0;
        if (!v || v->after_you || v->quashed || has_moved(order[i]) || !r9_out(order[i])) continue;
        Battler b; read_battler(order[i], &b);
        at[n] = i; who[n] = order[i]; priority[n] = chosen_priority(order[i]) * 4 + v->first; speed[n] = speed_of(order[i], &b);
        for (int k = n++; k > 0; k--) {
            const int sooner = priority[k] != priority[k - 1] ? priority[k] > priority[k - 1] : g4.trick_room ? speed[k] < speed[k - 1] : speed[k] > speed[k - 1];
            if (!sooner) break;
            const gptr w = who[k]; const s32 p = priority[k]; const u32 s = speed[k];
            who[k] = who[k - 1]; priority[k] = priority[k - 1]; speed[k] = speed[k - 1];
            who[k - 1] = w; priority[k - 1] = p; speed[k - 1] = s;
            changed = 1;
        }
    }
    if (!changed) return;
    for (int i = 0; i < n; i++) order[at[i]] = who[i];
    g6_order_write(order);
}

/* ---- a move starts, a move is over ---- */
static void r9a_tailwind(int side) { if (side >= 0 && side < 2) r9.tailwind[side] = 1; }
static void r9a_move_starts(gptr attacker) { r9.mover = attacker; r9.failed = 0; }
static int r9_failed(void) { return r9.failed; }
static void r9a_move_ends(gptr attacker)
{
    r9.mover = 0;
    r9m_move_ends(attacker);
    for (int i = 0; i < SLOTS; i++) {
        gptr out = g4.b[i].out;
        G6Volatile* v = out ? g6vol(out) : 0;
        if (!v || !v->puppet) continue;
        v->puppet = 0;
        g8d_added(out, 7);   /* (confusion, not with Own Tempo) */
    }
    for (int i = 0; i < SLOTS; i++) {   /* a Tailwind has begun: Wind Power is charged, Wind Rider's Attack rises */
        gptr out = g4.b[i].out;
        int side = r9_out(out) ? side_of_out(out) : -1;
        if (side < 0 || side > 1 || !r9.tailwind[side]) continue;
        if (g9_has(out, AB9_WIND_POWER)) r9a_charge(out, M9A_WIND_CHARGED);
        if (g9_has(out, AB9_WIND_RIDER)) g6a_boost(out, 1, 1);
    }
    r9.tailwind[0] = r9.tailwind[1] = 0;
    /* a Charge is used up by any Electric move but itself, by the newest rules */
    u32 move = fightOutPokemonGetUseWazaDataId(attacker) & 0xFFFF;
    if (r9_on() && has_joutai(attacker, J_CHARGE) && move != MOVE_CHARGE_ && g6_type_used(attacker, move, used_type(attacker, move)) == TYPE_ELECTRIC)
        end_joutai(attacker, J_CHARGE);
    r9a_gas_check();
    r9a_changed_abilities();
    r9a_commander();
    r9a_order_again(attacker);
}

/* ---- Cud Chew: a Berry it ate is eaten once more at the end of the next turn ---- */
static void r9a_berry_eaten(gptr out, u32 item)
{
    G6Volatile* v = g6_ability_of(out) == AB9_CUD_CHEW ? g6vol(out) : 0;
    if (v) { v->cud_berry = (u16)item; v->cud_turns = 2; }
}
static void r9a_turn_end(gptr out)
{
    r9m_turn_end(out);
    r9a_gas_check();
    r9a_changed_abilities();
    r9a_commander();
    G6Volatile* v = g6vol(out);
    if (!v || !v->cud_berry || --v->cud_turns) return;
    u32 berry = v->cud_berry;
    const G4Item* it = g4_item(berry);
    v->cud_berry = 0;
    if (!it || !g9_has(out, AB9_CUD_CHEW)) return;
    g9a_say(out, M9A_CUD_CHEW);
    eat(out, berry, it->pluck);
}
