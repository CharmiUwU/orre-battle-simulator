/* Orre Battle Simulator: what its parts inside the game's program share.
 *
 *   sim_store.m    the start (the player's folder, the packs' settings), the saved files, the queue of commands
 *   sim_window.m   the menu: a page of the folder `simulator` over the game's picture, and the clipboard
 *   sim_script.m   the computer opponent: JavaScript on a thread of its own
 *   sim_pad.c      the controllers while the page is up, and the pause button
 *   sim_port.c     the test port
 *   xd/sim.inc     the battles (part of xd/online.c, behind xd/harness.inc)
 *
 * Commands and events are JSON texts. Commands come from the page and from the test port; they wait in one queue, and the
 * game's thread carries them out (xd/sim.inc). Events go to the page and to the test port. */
#ifndef COLO_SIM_H
#define COLO_SIM_H
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif

#define ORRE_SIM_NAME "Orre Battle Simulator"
#define ORRE_SIM_VERSION "1.0.1"

/* ---- sim_store.m ---- */
int orre_prepare(void);                             /* before anything else of the program; 0: it cannot run (stderr says why) */
const char* orre_folder(void);                      /* the folder `simulator`: ui/, own/, data/, pictures/, trainers/ */
int orre_test_port(void);                           /* ORRE_SIM_PORT, 0 in a normal game */
void orre_command(const char* json, size_t n);      /* a command from anywhere, on any thread */
char* orre_next_command(void);                      /* the next one for the game's thread, to be freed; NULL: none */
char* orre_saved(void);                             /* {"settings":...,"teams":...}: every saved file, to be freed */

/* ---- sim_window.m (all of it for the main thread, except orre_page_event) ---- */
void orre_page_event(const char* json, size_t n);   /* an event for the page, or a line of script, on any thread */
void orre_page_show(int on);                        /* the page over the picture, with the keys and the mouse, or away */
int orre_page_shown(void);
void orre_page_frame(void);                         /* once a frame: the page's own work */

/* ---- sim_pad.c ---- */
/* PADRead: one controller as it was read. 1: it is the page's, or a button is still down from there, and the game sees it
 * idle; 2: its Start button was the pause, which the game does not see; 0: it is the game's */
int orre_pad(int port, unsigned buttons, int stick_x, int stick_y);
extern int orre_in_battle;                          /* a battle is on the screen in which Start and Escape pause */
int orre_press(int port, const char* names, int reads);   /* a test presses buttons ("a", "l+r"), for so many reads; 0: no such button */
unsigned orre_pressed(int port);                    /* PADRead: what a test holds down there now */
int orre_second_pad(void);                          /* the second controller is a second person's */
int orre_pad_of(int port);                          /* the controller that the game gets there: while the second person chooses, the two change places */
int colo_pads_connected(void);                      /* (pad.cpp) */
int colo_pad_at(int port);                          /* (pad.cpp: a controller is connected there) */
void orre_pads(void);                               /* (pad.cpp: what PADRead does for the page, while the game stands still) */

/* ---- xd/sim.inc ---- */
int orre_two_people(void);                          /* both sides of the battle are people at this Mac */
int orre_second_chooses(void);                      /* and the second one's menu is open */
void orre_frame(void);                              /* once a frame of the game's main loop: the menu's sounds, and the pause */

/* ---- sim_script.m ---- */
void orre_think_begin(void);                        /* loads the scripts, on their own thread */
void orre_think(const char* question, size_t n);    /* one side's turn, {"id","side","state","requests",...} */
char* orre_thought(void);                           /* the next answer, {"id","side","choices","trouble"}, to be freed; NULL: none */

/* ---- sim_port.c ---- */
void orre_port_open(void);
void orre_port_say(const char* line, size_t n);     /* a line for every test that listens, on any thread */

#ifdef __cplusplus
}
#endif

#ifdef __OBJC__
#import <Foundation/Foundation.h>
int orre_page_command(NSString* cmd, NSDictionary* c);   /* sim_window.m: 1 if the page's side carries it out (copy, paste, a test's pictures) */
#endif
#endif
