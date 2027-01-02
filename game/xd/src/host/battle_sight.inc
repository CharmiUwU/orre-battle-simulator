/* What everybody sees of a battle besides the Pokemon themselves: how long the field's and the sides' conditions last, and what
 * holds a Pokemon or troubles it. The battle's description says it (host/xd/harness.inc, `state`), and the computer opponent
 * chooses by it as a person does. Each is a name and a number; what is not there is left out. What a person can only guess, how long
 * a confusion or a binding move goes on, is the usual number of turns.
 * Included by gen4.c, whose state it reads. */
typedef void (*SightSay)(void* to, const char* name, int value);

extern s8 fightFloorGetKaisuuJoutaiDataId(gptr floor, u16 joutai);
extern s32 fightSideGetKaisuuJoutaiDataId(gptr side, u16 joutai);
extern u16 fightOutPokemonGetIdBuffJoutaiDataId(gptr out, u32 joutai);
extern u16 pokemon_GetPokemonWazaDataId(gptr pokemon, u32 slot);
extern gptr fightOutPokemon_GetKeepFightWazaPtr(gptr out);
extern s8 fightWaza_GetWazaBanme(gptr waza);

enum { SJ_ATTRACTED = 0xA, SJ_UPROAR = 0xB, SJ_BIDE = 0xC, SJ_THRASH = 0xD, SJ_BOUND = 0xE, SJ_RECHARGE = 0x12, SJ_HELD = 0x16, SJ_NIGHTMARE = 0x17, SJ_CURSE = 0x18,
       SJ_TORMENT = 0x1B, SJ_SEEDED = 0x1C, SJ_PERISH = 0x1E, SJ_FLYING = 0x1F, SJ_KEPT_MOVE = 0x22, SJ_MINIMIZED = 0x23, SJ_YAWN = 0x26, SJ_DISABLE = 0x29,
       SJ_ENCORE = 0x2A, SJ_ROLLOUT = 0x2F, SJ_TAUNT = 0x30 };

/* a condition's turns still to come: the game counts up to its number of turns (which is 0 when it has no end) */
static int sight_left(s32 turns, s32 now, int extra) { return (turns > now ? turns - now : 1) + extra; }
static int sight_joutai(gptr out, u32 joutai) { return has_joutai(out, joutai) ? sight_left(joutai_turns(out, joutai), joutai_now(out, joutai), 0) : 0; }
static void sight_say(SightSay say, void* to, const char* name, int value) { if (value > 0) say(to, name, value); }

void colo_sight_field(SightSay say, void* to)
{
    for (u32 weather = 0x4F; weather <= J_HAIL_MOVE + 3; weather++) {
        const s32 turns = fightFloorCheckWriteJoutaiDataId(0, weather) != 2 && weather_now() ? fightFloorGetKaisuuJoutaiDataId(0, weather) : 0;
        if (turns > 0) sight_say(say, to, "weather_turns", sight_left(turns, fightFloorGetNowKaisuuJoutaiDataId(0, weather), g4.weather_extra));   /* (else it stays) */
    }
    sight_say(say, to, "trick_room", g4.trick_room);
    sight_say(say, to, "gravity", g4.gravity);
    sight_say(say, to, "wonder_room", g6.wonder_room);
    sight_say(say, to, "magic_room", g6.magic_room);
}

void colo_sight_side(int side, SightSay say, void* to)
{
    static const struct { const char* name; u32 joutai; } kinds[] = {{"reflect", J_REFLECT_}, {"lightscreen", J_LIGHT_SCREEN_}, {"safeguard", J_SAFEGUARD}, {"mist", J_MIST}};
    gptr s = side_ptr(side);
    if (!s) return;
    for (u32 i = 0; i < sizeof kinds / sizeof kinds[0]; i++)
        if (fightSideIsJoutaiDataId(s, kinds[i].joutai) == 1)
            sight_say(say, to, kinds[i].name, sight_left(fightSideGetKaisuuJoutaiDataId(s, kinds[i].joutai), fightSideGetNowKaisuuJoutaiDataId(s, kinds[i].joutai),
                                                         i < 2 ? g4.screen_extra[side][i] : 0));
    if (fightSideIsJoutaiDataId(s, J_SPIKES) == 1) sight_say(say, to, "spikes", (int)fightSideGetCountAsJoutaiDataId(s, J_SPIKES));
    sight_say(say, to, "auroraveil", g7.aurora_veil[side]);
    sight_say(say, to, "tailwind", g4.tailwind[side]);
    sight_say(say, to, "toxicspikes", g4.toxic_spikes[side]);
    sight_say(say, to, "stealthrock", g4.stealth_rock[side]);
    sight_say(say, to, "stickyweb", g6.sticky_web[side]);
}

/* a Pokemon that is out */
void colo_sight_pokemon(gptr out, SightSay say, void* to)
{
    static const struct { const char* name; u32 joutai; } kinds[] = {{"attract", SJ_ATTRACTED}, {"focus", J_FOCUS_ENERGY}, {"recharge", SJ_RECHARGE}, {"nightmare", SJ_NIGHTMARE},
        {"curse", SJ_CURSE}, {"torment", SJ_TORMENT}, {"seeded", SJ_SEEDED}, {"minimized", SJ_MINIMIZED}, {"charged", J_CHARGE}, {"flash_fire", J_FLASH_FIRE}};
    const Volatile* v = vol(out);
    const G6Volatile* v6 = g6vol(out);
    for (u32 i = 0; i < sizeof kinds / sizeof kinds[0]; i++) sight_say(say, to, kinds[i].name, has_joutai(out, kinds[i].joutai));
    if (has_joutai(out, J_CONFUSION)) { const int usual = 3 - joutai_now(out, J_CONFUSION); say(to, "confusion", usual > 2 ? usual : 2); }
    if (has_joutai(out, SJ_BOUND)) { const int usual = 5 - joutai_now(out, SJ_BOUND); say(to, "bound", usual > 1 ? usual : 1); }
    sight_say(say, to, "yawn", sight_joutai(out, SJ_YAWN));
    sight_say(say, to, "taunt", sight_joutai(out, SJ_TAUNT));
    if (has_joutai(out, SJ_PERISH)) say(to, "perish", joutai_turns(out, SJ_PERISH) - joutai_now(out, SJ_PERISH) + 1);   /* (the turn it falls in too: 1 is the last) */
    if (has_joutai(out, SJ_ENCORE)) { say(to, "encore", sight_joutai(out, SJ_ENCORE)); say(to, "encore_slot", (int)fightOutPokemonGetBuffJoutaiDataId(out, SJ_ENCORE)); }
    if (has_joutai(out, SJ_DISABLE)) {
        const u32 move = fightOutPokemonGetIdBuffJoutaiDataId(out, SJ_DISABLE);
        gptr pokemon = fightOutPokemonGetPokemonPtr(out);
        say(to, "disable", sight_joutai(out, SJ_DISABLE));
        for (u32 slot = 0; slot < 4; slot++) if (move && pokemon_GetPokemonWazaDataId(pokemon, slot) == move) say(to, "disable_slot", (int)slot);
    }
    if (has_joutai(out, SJ_KEPT_MOVE)) {   /* it goes on with a move: one of several turns, or the second turn of one */
        const int slot = fightWaza_GetWazaBanme(fightOutPokemon_GetKeepFightWazaPtr(out));
        const int several = has_joutai(out, SJ_UPROAR) || has_joutai(out, SJ_BIDE) || has_joutai(out, SJ_THRASH) || has_joutai(out, SJ_ROLLOUT);
        if (slot >= 0 && slot < 4) say(to, several ? "locked_slot" : "charging_slot", slot);
        sight_say(say, to, "hidden", has_joutai(out, SJ_FLYING) || has_joutai(out, J_UNDERGROUND) || has_joutai(out, J_UNDERWATER) || (v && v->shadow_force));
    }
    if (has_joutai(out, J_TOXIC)) say(to, "toxic_turns", joutai_now(out, J_TOXIC));
    sight_say(say, to, "stockpile", has_joutai(out, J_STOCKPILE) ? joutai_count(out, J_STOCKPILE) : 0);
    sight_say(say, to, "ring", has_joutai(out, J_INGRAIN) ? 2 : v && v->aqua_ring);   /* (2: it can't leave) */
    sight_say(say, to, "trapped", has_joutai(out, SJ_HELD) || g6_trapped(out) || (v && v->sp11_cost_no_retreat));
    if (v) {
        sight_say(say, to, "float", v->magnet_rise);
        sight_say(say, to, "heal_block", v->heal_block);
        sight_say(say, to, "embargo", v->embargo);
        sight_say(say, to, "no_ability", v->gastro_acid != 0);
    }
    if (v6) {
        sight_say(say, to, "grounded", v6->smacked_down != 0);
        say(to, "turns_out", v6->turns_out);
    }
}
