/* ---- Battle controls: Mega Evolution, Z-Moves and Dynamax for a person at the pad, in the games' own battle menus ----
 * Included by host/gen4.c, after the rules of all three; used by both games. What is on the screen is drawn by
 * host/movecategory.c (host/battle_sign.inc), the buttons are read by host/quickmoves.c; host/battle_controls.h is what
 * they and others call.
 *
 * - In the list of moves R steps through what the Pokemon can do this turn: Mega Evolution (or Ultra Burst, or
 *   Terapagos's Terastallization), a Z-Move, Dynamax (or Gigantamax), nothing. Only what the rules allow right now is in
 *   it, so nearly always R switches one thing on and off. What is on goes with the move that is chosen next.
 * - A trainer has each of the three once in a battle. What one of two Pokemon has been given this turn isn't offered to
 *   its partner. Back at the first one, its list shows what it was given, and there it can be taken from it again.
 * - Going back from the list switches it off, as in the later games; backing out of the question for the target leaves it
 *   on. When the time for a turn has run out, the move the game chooses uses none of the three.
 * - With a Z-Move on, the list shows the Z-Moves; a move that can't become one is dim and can't be chosen.
 * - With Dynamax on, and as long as it lasts, the list shows the Max Moves. A Choice item, Encore, Disable, Torment and
 *   Imprison don't hold a Dynamaxed Pokemon; it can't use a move without PP, nor Max Guard under Taunt or with an Assault
 *   Vest (Showdown's maxMoveDisabled; the battle driver, host/xd/harness.inc, has the same rule).
 * - The game asks for the target when the Z-Move or the Max Move has one: a damaging Z-Move is aimed at one Pokemon even
 *   if its move hits all, a Max Move at one foe, Max Guard at its user.
 * - A Pokemon under Encore has no list in the games, which use its move at once. It gets one when it has something to
 *   switch on; without Dynamax only its move can be chosen there, and the game aims it as it always does.
 *
 * The choice itself is the rules' own (colo_gen6_mega_armed, colo_gen6_z_armed, colo_gen8_dynamax_armed: taken when the
 * move's action is made), so it is noted, sent to the other game of an online battle and had like any other. */

extern u32 fightOutPokemonCheckCanOutOkWazaBanme(gptr fop, u32 banme, u32 init_keep, gptr out_item_waza);   /* why a move can't be chosen, 0: it can */
extern u32 colo_move_category_shown(u32 move);   /* host/mechanics.c */

static u8 ctl_forbidden[CONTROLS_KINDS];
int (*controls_may)(gptr out, int kind);
void controls_allow(int mega, int zmove, int dynamax)
{
    ctl_forbidden[CONTROLS_MEGA] = !mega;
    ctl_forbidden[CONTROLS_ZMOVE] = !zmove;
    ctl_forbidden[CONTROLS_DYNAMAX] = !dynamax;
}
/* (g6m_can, g6z_can, g8d_can) */
static int controls_barred(u32 kind) { return ctl_forbidden[kind]; }

/* the menus' steps for the Pokemon whose turn it is to be told what to do */
static gptr ctl_command;   /* its command menu has been opened */
static gptr ctl_fight;     /* FIGHT was chosen there: the game looks next whether its move is settled already */
static gptr ctl_list;      /* its list of moves is open, or the question for the target after it */
static int ctl_foes;       /* the target being asked for is a Max Move's */

/* ---- what is there to switch on ---- */
static int ctl_wanted(gptr out, u32 kind)
{
    return kind == CONTROLS_MEGA ? colo_gen6_mega_wanted(out) : kind == CONTROLS_ZMOVE ? colo_gen6_z_wanted(out) : colo_gen8_dynamax_wanted(out);
}
static u32 ctl_armed(gptr out)
{
    return colo_gen6_mega_armed(out, -1) ? CONTROLS_MEGA : colo_gen6_z_armed(out, -1) ? CONTROLS_ZMOVE :
           colo_gen8_dynamax_armed(out, -1) ? CONTROLS_DYNAMAX : CONTROLS_OFF;
}
static void ctl_arm(gptr out, u32 kind)
{
    colo_gen6_mega_armed(out, kind == CONTROLS_MEGA);
    colo_gen6_z_armed(out, kind == CONTROLS_ZMOVE);
    colo_gen8_dynamax_armed(out, kind == CONTROLS_DYNAMAX);
}
/* the kinds a Pokemon can have with its next move, a bit each */
static u32 ctl_options(gptr out)
{
    if (!out || g8d_active(out)) return 0;
    const int can[CONTROLS_KINDS] = { 0, g6m_can(out) != 0, g6z_can(out), g8d_can(out) };
    gptr trainer = g6m_trainer(out);
    u32 bits = 0;
    for (u32 kind = CONTROLS_MEGA; kind < CONTROLS_KINDS; kind++) {
        int free = can[kind] && (!controls_may || controls_may(out, (int)kind));
        for (u32 slot = 0; free && trainer && slot < 2; slot++) {
            gptr other = fightTrainerGetValidFightOutPokemonPtr(trainer, slot);
            if (other && other != out && ctl_wanted(other, kind)) free = 0;
        }
        if (free) bits |= 1u << kind;
    }
    return bits;
}
int controls_step(gptr out)
{
    const u32 options = ctl_options(out);
    if (!options) return -1;
    u32 kind = ctl_armed(out);
    do kind = (kind + 1) % CONTROLS_KINDS; while (kind && !(options >> kind & 1));
    ctl_arm(out, kind);
    if (logging()) colo_log("controls: %08x: %s\n", out, kind == CONTROLS_MEGA ? "Mega Evolution" : kind == CONTROLS_ZMOVE ? "Z-Move" : kind ? "Dynamax" : "off");
    return (int)kind;
}

int controls_sign(gptr out, ControlsSign* sign)
{
    u32 turns = 0, base = 0;
    int gmax = 0;
    memset(sign, 0, sizeof *sign);
    if (!out) return 0;
    if (colo_bridge_dynamax_state(out, &turns, &gmax, &base)) {
        sign->kind = CONTROLS_DYNAMAX; sign->on = 1; sign->turns = (u8)turns; sign->most = G8D_TURNS;
    } else {
        const u32 options = ctl_options(out), armed = ctl_armed(out);
        if (!options) return 0;
        sign->on = armed != CONTROLS_OFF;
        sign->kind = (u8)(armed ? armed : (u32)__builtin_ctz(options));
        sign->more = (u8)(options & ~(1u << sign->kind));
    }
    sign->gmax = sign->kind == CONTROLS_DYNAMAX && gmax;
    if (sign->kind == CONTROLS_MEGA) {
        const u32 form = g6m_can(out);
        sign->words = form && g6m_entry(form)->item == G6_ULTRA_ITEM ? MSG(MCT_ULTRA_BURST) : colo_gen6_mega_message_for(out, sign->on);
    } else {
        sign->words = sign->kind == CONTROLS_ZMOVE ? colo_gen6_z_message(sign->on) : MSG(sign->gmax ? MCT_GIGANTAMAX : M8D_PILL);
    }
    return 1;
}

/* ---- the moves as what is on, or running, makes them ---- */
/* Max Moves: Dynamax switched on or running */
static int ctl_max(gptr out) { return out && (g8d_active(out) || colo_gen8_dynamax_armed(out, -1)); }
static int controls_max_list(void) { return ctl_max(ctl_list); }   /* (the open list's) */
/* the slot Encore holds it to, -1 for none (a Dynamaxed Pokemon isn't held) */
#if COLO_XD
#define ctl_encore_slot(out) fightOutPokemonGetBuffJoutaiDataId(out, 0x2A)
#else
extern s32 statusGetJoutai08(gptr out, u32 joutai);
#define ctl_encore_slot(out) statusGetJoutai08(out, 0x2A)
#endif
static s32 ctl_encored(gptr out) { return has_joutai(out, 0x2A) && !ctl_max(out) ? ctl_encore_slot(out) : -1; }
/* "Z-" and the move's name, a status move's as a Z-Move */
static gptr ctl_z_status_name(u32 slot, u32 move)
{
    enum { MOST = 40, BYTES = 2 * MOST };
    static gptr made;
    if (!made && !(made = colo_low_alloc(4 * BYTES))) return 0;
    gptr text = made + slot * BYTES, from = GSmsgGetGSchar(wazaGetStatus(0, move, 1, 0));
    u32 n = 0;
    wr16(text + 2 * n++, 'Z');
    wr16(text + 2 * n++, '-');
    for (; from && rd16(from) && n < MOST - 1; from += 2) wr16(text + 2 * n++, rd16(from));
    wr16(text + 2 * n, 0);
    return text;
}
int controls_move(gptr out, u32 slot, ControlsMove* m)
{
    memset(m, 0, sizeof *m);
    gptr pokemon = out && slot < 4 ? fightOutPokemonGetPokemonPtr(out) : 0;
    const u32 move = pokemon ? pokemonGetStatus(pokemon, 0, 0x7F, slot) & 0xFFFF : 0;
    if (!move) return 0;
    const int max = ctl_max(out), z = colo_gen6_z_armed(out, -1);
    const s32 encored = ctl_encored(out);
    if (!max && !z && encored < 0) return 0;
    m->usable = !(fightOutPokemonCheckCanOutOkWazaBanme(out, slot, 0, 0) & 0xFF);
    m->category = (u8)colo_move_category_shown(move);
    m->type = (u8)(wazaGetStatus(0, move, 3, 0) & 0xFF);
    m->power = (u16)wazaGetStatus(0, move, 7, 0);
    if (max) {
        u32 power = 0; int guard = 0;
        m->name = colo_bridge_max_move(out, slot, 1, &power, &guard);
        if (!m->name) return 1;   /* (a Shadow move stays what it is) */
        m->kind = CONTROLS_DYNAMAX;
        m->power = (u16)power;
        m->type = (u8)(guard ? TYPE_NORMAL : g6_type_used(out, move, used_type(out, move)));
        return 1;
    }
    const int kind = z ? g6z_of(out, move) : 0;
    if (kind) {
        int status = 0;
        const G6ZCrystal* crystal = &g6_zcrystals[g6z_crystal(out) - 1];
        m->kind = CONTROLS_ZMOVE;
        m->name = colo_bridge_z_name(out, slot, &status);
        if (status) m->name = ctl_z_status_name(slot, move);
        else if (kind == 2) { m->power = crystal->power; m->type = crystal->ztype; }
        else m->power = g6z_power_of(move);
    }
    if ((z && !kind) || (encored >= 0 && encored != (s32)slot)) { m->usable = 0; m->refused = 1; }
    return 1;
}
/* the game's check of a move of the list (colo_gen4_move_unusable; `mask`: its reasons, a bit each): 1 when what is on
 * decides, *reason then 0 or the one that is said */
static int controls_unusable(gptr out, u32 move, u32 mask, u32* reason)
{
    enum { TAUNTED = 3, NO_PP = 6, ASSAULT_VEST = 9 };   /* (the game's numbers, and the port's) */
    if (!ctl_list || out != ctl_list || !ctl_max(out) || g8d_kept(move)) return 0;
    *reason = mask >> NO_PP & 1 ? NO_PP : !g8d_status_move(move) || !colo_bridge_max_guard_barred(out) ? 0 : has_joutai(out, 0x30) ? TAUNTED : ASSAULT_VEST;
    return 1;
}

/* ---- the menus' flow (each called by the games' fightMenu.cpp from another file: tools/link.py's wraps) ---- */
/* the command menu opens for `out`, the first time in a turn or once more: what it had been given is free again, and on
 * in its list; without that nothing is on */
void controls_command(gptr out)
{
    u32 given = CONTROLS_OFF;
    for (u32 kind = CONTROLS_MEGA; kind < CONTROLS_KINDS; kind++) if (ctl_wanted(out, kind)) given = kind;
    if (given) {
        G8DMon* m = g8d_mon(out);
        colo_gen6_mega_chosen(out, 0, 0);
        colo_gen6_z_chosen(out, 0, 0, 0);
        if (m) m->wanted = 0;
    }
    ctl_arm(out, given);
    ctl_command = out;
    ctl_fight = ctl_list = 0;
}
static s32 ctl_commanded(s32 chosen)   /* what was chosen in the command menu */
{
    enum { FIGHT = 0 };
    ctl_fight = chosen == FIGHT ? ctl_command : 0;
    return chosen;
}
#if COLO_XD
extern s32 __real_menuFightOpenTop(gptr trainer, gptr work, gptr cursor, s32 wait);
s32 __wrap_menuFightOpenTop(gptr trainer, gptr work, gptr cursor, s32 wait) { return ctl_commanded(__real_menuFightOpenTop(trainer, work, cursor, wait)); }
#else
extern s32 __real_fn_80011A1C(gptr work, gptr cursor, s32 wait);
s32 __wrap_fn_80011A1C(gptr work, gptr cursor, s32 wait) { return ctl_commanded(__real_fn_80011A1C(work, cursor, wait)); }
#endif
extern u32 __real_fightOutPokemonCheckFightActionWazaSelect(gptr out, u32 create);
u32 __wrap_fightOutPokemonCheckFightActionWazaSelect(gptr out, u32 create)
{
    enum { ENCORED = 2 };
    const int fight = out && out == ctl_fight && (create & 0xFF);
    if (fight) {
        ctl_fight = 0;
        if (ctl_options(out) && (__real_fightOutPokemonCheckFightActionWazaSelect(out, 0) & 0xFF) == ENCORED) return 0;   /* (its list opens) */
    }
    return __real_fightOutPokemonCheckFightActionWazaSelect(out, create);
}
enum { LIST_POKEMON = 0x40 };   /* (the list's own copy of the moves: whose they are) */
#if COLO_XD
extern s32 __real_menuFightOpenWaza(gptr trainer, gptr status, s32 cursor, s32 wait);
s32 __wrap_menuFightOpenWaza(gptr trainer, gptr status, s32 cursor, s32 wait)
{
    ctl_list = rd32(status + LIST_POKEMON);
    return __real_menuFightOpenWaza(trainer, status, cursor, wait);
}
#else
extern s32 __real_menuFightOpenWaza(gptr status, gptr cursors, s32 wait);
s32 __wrap_menuFightOpenWaza(gptr status, gptr cursors, s32 wait)
{
    ctl_list = rd32(status + LIST_POKEMON);
    return __real_menuFightOpenWaza(status, cursors, wait);
}
#endif
extern s32 __real_menuFightCloseWaza(s32 wait);
s32 __wrap_menuFightCloseWaza(s32 wait)
{
    ctl_list = 0;
    return __real_menuFightCloseWaza(wait);
}

/* the target: the game's own question, for the range the move has as what is on */
static s8 ctl_range(gptr out, u32 move)
{
    const u32 own = g6z_own_range(move);
    if (ctl_max(out) && !g8d_kept(move)) return g8d_status_move(move) ? (s8)g6z_own_range(N8_PROTECT) : 0;   /* (Max Guard: as Protect) */
    return g6z_spread(own) && colo_gen6_z_armed(out, -1) && g6z_of(out, move) && !g6z_status_move(move) ? 0 : (s8)own;
}
#if !COLO_XD
#define __real_fightSeqSelectDefensePokemonPtr __real_fightSeqSelectTarget
#define __wrap_fightSeqSelectDefensePokemonPtr __wrap_fightSeqSelectTarget
#endif
extern gptr __real_fightSeqSelectDefensePokemonPtr(gptr out, u16 move, u32 type, gptr select, u8 random, u8 special, s8 range);
gptr __wrap_fightSeqSelectDefensePokemonPtr(gptr out, u16 move, u32 type, gptr select, u8 random, u8 special, s8 range)
{
    if (!select || !ctl_list || out != ctl_list) return __real_fightSeqSelectDefensePokemonPtr(out, move, type, select, random, special, range);
    if (ctl_encored(out) >= 0) return __real_fightSeqSelectDefensePokemonPtr(out, move, type, 0, 1, 1, range);   /* (as the game aims an encored move) */
    ctl_foes = ctl_max(out) && !g8d_kept(move);
    gptr target = __real_fightSeqSelectDefensePokemonPtr(out, move, type, select, random, special, range < 0 ? ctl_range(out, move) : range);
    ctl_foes = 0;
    return target;
}
/* the question's four places (a foe, the other foe, the partner, none), each a status window's number at +4 or 0: a Max
 * Move isn't aimed at the partner, and with one foe left there is nothing to ask */
extern s32 __real_menuFightOpenTarget(gptr question, s32 cursor, s32 wait);
s32 __wrap_menuFightOpenTarget(gptr question, s32 cursor, s32 wait)
{
#if COLO_XD
    enum { PLACE = 12 };
#else
    enum { PLACE = 8 };
#endif
    enum { NUMBER = 4, PARTNER = 2 };
    if (ctl_foes) {
        wr32(question + PARTNER * PLACE + NUMBER, 0);
        const u32 first = rd32(question + NUMBER), second = rd32(question + PLACE + NUMBER);
        if (!first != !second) return second ? 1 : 0;
    }
    return __real_menuFightOpenTarget(question, cursor, wait);
}
/* the time has run out: nothing is spent on a move the player hasn't chosen */
extern void __real_fightTrainerTimeOutSelectFightAction(gptr trainer, gptr out, u32 type);
void __wrap_fightTrainerTimeOutSelectFightAction(gptr trainer, gptr out, u32 type)
{
    ctl_arm(out, CONTROLS_OFF);
    __real_fightTrainerTimeOutSelectFightAction(trainer, out, type);
}

/* ---- the move is carried out ---- */
/* As its move starts the game makes the action of a Pokemon under Encore once more, with the move it is held to. That is
 * no new choice: a Mega Evolution or a Z-Move switched on with that move stays (colo_gen6_mega_chosen, _z_chosen). With
 * Dynamax on it isn't held: its Encore is over here already, as when another Pokemon has moved first (g8d_dynamax) */
static gptr ctl_again;
static int controls_same_choice(gptr out) { return out && out == ctl_again; }
static void ctl_move_starts(u32 move)
{
    gptr out = fightTargetGetPtrAsNowFightType(0x11, 0);   /* (the attacker) */
    if (!has_joutai(out, 0x2A)) return;
    if (colo_gen8_dynamax_wanted(out) && g8d_can(out)) end_joutai(out, 0x2A);
    else if ((pokemonGetStatus(fightOutPokemonGetPokemonPtr(out), 0, 0x7F, (u32)ctl_encore_slot(out)) & 0xFFFF) == (move & 0xFFFF)) ctl_again = out;
}
#if COLO_XD
extern void __real_fightSeqWazaExec(gptr action, u16 move);
void __wrap_fightSeqWazaExec(gptr action, u16 move)
{
    ctl_move_starts(move);
    __real_fightSeqWazaExec(action, move);
    ctl_again = 0;
}
#else
extern void __real_fightSeqRunWaza(gptr action, u32 move);
void __wrap_fightSeqRunWaza(gptr action, u32 move)
{
    ctl_move_starts(move);
    __real_fightSeqRunWaza(action, move);
    ctl_again = 0;
}
#endif
