/* Measuring, for the tests of the rules only (part of host/gen4.c): what moves would do from one Pokemon on the field to the other, worked
 * out by the battle's own code without playing them, so that thousands can be compared in one battle. A file of lines comes in and one of
 * numbers goes out, one for each `hit`, `rate`, `speed` and `row`. Everything is by this game's numbers:
 *
 *   set SIDE ability N | item N | types A B | stage STAT N | hp N     (stats 1 Atk 2 Def 3 Spe 4 SpA 5 SpD; stages -6 to 6)
 *   weather N (0 none, 1 sun, 2 rain, 3 sandstorm, 4 hail, 5 snow)  |  terrain N
 *   hit SIDE MOVE CRITICAL     its damage with the highest roll, by SIDE (0, 1) to the other
 *   rate SIDE MOVE             how often it hits, of 100
 *   speed SIDE
 *   row MOVE                   what the game's table says of it: effect, target, its added effect's chance, contact, Protect, Magic Coat,
 *                              Snatch, Mirror Move */
extern void fightFloor_SetAttackPokemonPtr(gptr floor, gptr out);
extern void fightFloor_SetDefensePokemonPtr(gptr floor, gptr out);
extern void fightOutPokemon_SetUseWazaDataId(gptr out, u32 move);
extern void fightOutPokemonDoItemSoubi(gptr pokemon, u32 item, u32 a, u32 b);

static u32 measured_type(gptr attacker, gptr defender, u32 move)   /* (and the move is the one in use) */
{
    fightFloor_SetAttackPokemonPtr(0, attacker);
    fightFloor_SetDefensePokemonPtr(0, defender);
    fightOutPokemon_SetUseWazaDataId(attacker, move);
    g4.mover = attacker;
    g6.ate_boost = 0;
    return g6_type_used(attacker, move, used_type(attacker, move));
}
static u32 measured(gptr attacker, gptr defender, u32 move, int critical_hit)
{
    const u32 type = measured_type(attacker, defender, move);
    g4.move_power = 0; g4.move_type = 0xFFFF; g4.flung = 0; g4.max_roll = 1; g4.spread_hits = 0;
    g6.gem_used = 0;
    g7_ignoring_abilities = (u8)g7_ignores_abilities(move);
    const u32 power = colo_gen4_move_power(attacker, defender, move, wazaGetStatus(0, move, 7, 0) & 0xFFFF);
    const int reckless = fightOutPokemonGetTokuseiDataId(attacker) == AB_RECKLESS && (move_flags(move) & FLAG_RECOIL);
    const u32 damage = calc(attacker, defender, fightTargetGetPtrAsNowFightType(2, defender), move, power, type, critical_hit ? 2 : 1, reckless ? 12 : 10);
    g7_ignoring_abilities = 0; g4.max_roll = 0; g4.hit_counted = 0; g6.gem_used = 0;
    return damage;
}
void colo_rules_measure(const char* requests, const char* answers)
{
    extern gptr wazaDataBiosGetPtr(u32 id);
    static const u16 stage_field[6] = { 0, 0xE6, 0xE7, 0xEA, 0xE8, 0xE9 };
    gptr on[2] = { 0, 0 };
    FILE* in = fopen(requests, "r");
    FILE* to = in ? fopen(answers, "w") : 0;
    char line[160], what[16];
    for (int i = 0; i < SLOTS; i++) { gptr out = g4.b[i].out; const int side = out && r9_out(out) ? side_of_out(out) : -1; if (side == 0 || side == 1) on[side] = out; }
    while (to && on[0] && on[1] && fgets(line, sizeof line, in)) {
        int side = 0, x = 0, y = 0;
        if (sscanf(line, "set %d %15s %d %d", &side, what, &x, &y) >= 3) {
            gptr out = on[side & 1];
            if (!strcmp(what, "ability")) fightOutPokemonSetTokuseiDataId(out, (u32)x);
            else if (!strcmp(what, "types")) { fightOutPokemonSetZokuseiDataId(out, 0, (u16)x); fightOutPokemonSetZokuseiDataId(out, 1, (u16)y); }
            else if (!strcmp(what, "stage") && x > 0 && x < 6) pokemonSetStatus(out, 0, stage_field[x], 0, (u32)(y + 6));
            else if (!strcmp(what, "hp")) pokemonSetStatus(fightOutPokemonGetPokemonPtr(out), 0, 0x83, 0, (u32)x);
            else if (!strcmp(what, "item")) {
                if (fightOutPokemonGetSoubiItemDataId(out) & 0xFFFF) item_removed(out);
                if (x) fightOutPokemonDoItemSoubi(out, (u32)x, 1, 0);
            }
        } else if (sscanf(line, "weather %d", &x) == 1) {
            if (x) g9_weather(on[0], x < 4 ? (u32)x : 0);
            else for (u32 w = 0x4F; w <= J_HAIL_MOVE + 3; w++) fightFloorInitJoutaiDataId(0, w);
            r9.snow = x == 5;
        } else if (sscanf(line, "terrain %d", &x) == 1) g6.terrain = (u8)x;
        else if (sscanf(line, "hit %d %d %d", &side, &x, &y) == 3) fprintf(to, "%u\n", measured(on[side & 1], on[!(side & 1)], (u32)x, y));
        else if (sscanf(line, "rate %d %d", &side, &x) == 2) {
            gptr a = on[side & 1], d = on[!(side & 1)];
            fprintf(to, "%u\n", colo_gen4_accuracy(a, d, (u32)x, measured_type(a, d, (u32)x)));
        } else if (sscanf(line, "row %d", &x) == 1) {
            const gptr row = wazaDataBiosGetPtr((u32)x);
            fprintf(to, "%u", wazaGetStatus(0, (u32)x, 9, 0) & 0xFFFF);
            for (u32 k = 3; k <= 0xA; k++) if (k != 4) fprintf(to, " %u", row ? rd8(row + k) : 0);
            fprintf(to, "\n");
        } else if (sscanf(line, "speed %d", &side) == 1) { Battler b; read_battler(on[side & 1], &b); fprintf(to, "%u\n", speed_of(on[side & 1], &b)); }
    }
    if (in) fclose(in);
    if (to) fclose(to);
}
