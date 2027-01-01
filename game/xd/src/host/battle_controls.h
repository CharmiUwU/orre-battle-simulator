/* Battle controls (host/battle_controls.inc): Mega Evolution, Z-Moves and Dynamax for a person at the pad, in the games'
 * own battle menus. What the rules' file tells the files that show it (host/movecategory.c with host/battle_sign.inc)
 * and read its buttons (host/quickmoves.c). */
#ifndef COLO_BATTLE_CONTROLS_H
#define COLO_BATTLE_CONTROLS_H
#include "colo.h"

enum { CONTROLS_OFF, CONTROLS_MEGA, CONTROLS_ZMOVE, CONTROLS_DYNAMAX, CONTROLS_KINDS };

/* Which of the three a battle knows, for both sides and everybody who chooses (all of them until this is called): one
 * that is forbidden isn't shown and can't be used. Ultra Burst goes with the Z-Moves, whose crystal it needs, and
 * Terapagos's Stellar Form with Mega Evolution; Primal Reversion happens by itself and is no choice. */
void controls_allow(int mega, int zmove, int dynamax);
/* Which Pokemon of the person at the pad may have it, where that isn't all of them: a challenge that lets one member of a
 * team do it, a story that hands it out later. Asked with one of the kinds above each time the menus look; 0: not offered.
 * NULL, as it is until somebody sets it: all may. */
extern int (*controls_may)(gptr out, int kind);

/* the sign beside the list of moves: what R steps to for a Pokemon, or the Dynamax it is in */
typedef struct {
    u8 kind;      /* CONTROLS_MEGA... */
    u8 on;        /* switched on, or running */
    u8 turns;     /* running: a Dynamax's turns left, else 0 */
    u8 most;      /* ... of how many */
    u8 gmax;      /* its Dynamax is a Gigantamax */
    u8 more;      /* the other kinds it could have instead, a bit each */
    u32 words;    /* its name, a message of the port's */
} ControlsSign;
int controls_sign(gptr out, ControlsSign* sign);   /* 0: nothing to show */
int controls_step(gptr out);                       /* R: the next one; what is on now, -1 with nothing to switch */

/* a move of the list as what is switched on, or running, makes it */
typedef struct {
    u8 kind;          /* CONTROLS_ZMOVE, CONTROLS_DYNAMAX; CONTROLS_OFF: the move itself */
    u8 usable;        /* it can be chosen (one that can't is dim) */
    u8 refused;       /* ... and the game has no words for why: its A does nothing */
    u8 category;      /* 1 physical, 2 special, 3 status */
    u16 power;        /* 0: none */
    u8 type;          /* the type, as the move table numbers them */
    gptr name;        /* its name's letters, 0: its own */
} ControlsMove;
int controls_move(gptr out, u32 slot, ControlsMove* move);   /* 0: as the game shows it */

void controls_command(gptr out);   /* the command menu opens for a Pokemon (host/coopbattle.c) */

/* the port's words for them (MSG, host/gen4.c's group); {07:03} is the font of the menus' tags */
enum { MCT_ULTRA_BURST = 0x5180, MCT_GIGANTAMAX };
#define BATTLE_CONTROLS_TEXTS \
    { MCT_ULTRA_BURST, "{07:03}ULTRA BURST" }, \
    { MCT_GIGANTAMAX, "{07:03}GIGANTAMAX" },

#endif
