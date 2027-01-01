/* The controllers in the simulator (sim.h). While the menu's page is up a controller's buttons go to the page as `pad`
 * events, a held direction again and again, and the game sees the controller idle. (The keys need nothing here: the page has
 * them itself.) In a battle Start is the pause button. In a battle of two people here the second controller is the second
 * one's, if there is one; otherwise both choose with the same. A test presses buttons with the command `press`. */
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "sim.h"

enum { PORTS = 4, BUTTONS = 12, DIRECTIONS = 4, START = 0x1000, STICK = 50, FIRST_MS = 380, NEXT_MS = 85 };
/* (the bits of a GameCube controller's report) */
static const struct { const char* name; unsigned bit; } button[BUTTONS] = {
    {"up", 0x0008}, {"down", 0x0004}, {"left", 0x0001}, {"right", 0x0002}, {"a", 0x0100}, {"b", 0x0200},
    {"x", 0x0400}, {"y", 0x0800}, {"l", 0x0040}, {"r", 0x0020}, {"z", 0x0010}, {"start", START},
};
int orre_in_battle;

static unsigned long long now_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (unsigned long long)t.tv_sec * 1000u + (unsigned long long)t.tv_nsec / 1000000u;
}

static void tell(int k, int down, int repeat)
{
    char line[96];
    int n = snprintf(line, sizeof line, "{\"ev\":\"pad\",\"button\":\"%s\",\"down\":%s,\"repeat\":%s}", button[k].name, down ? "true" : "false", repeat ? "true" : "false");
    orre_page_event(line, (size_t)n);
    orre_port_say(line, (size_t)n);
}

int orre_pad(int port, unsigned buttons, int stick_x, int stick_y)
{
    static unsigned held[PORTS], kept[PORTS];   /* what the page knows as down, and what the game is not told of */
    static unsigned long long again[PORTS][DIRECTIONS];
    static int page_was[PORTS], start_was[PORTS];
    unsigned now = 0;
    for (int k = 0; k < BUTTONS; k++) if (buttons & button[k].bit) now |= 1u << k;
    if (stick_y > STICK) now |= 1u; else if (stick_y < -STICK) now |= 2u;
    if (stick_x < -STICK) now |= 4u; else if (stick_x > STICK) now |= 8u;
    const int page = orre_page_shown();
    if (page != page_was[port]) {
        /* The press that opened the page is not the page's too, and the one that closed it is not the game's too: what is down
         * now counts again when it has been let go. */
        page_was[port] = page;
        if (page) { held[port] = now; for (int k = 0; k < DIRECTIONS; k++) again[port][k] = ~0ull; }
        else kept[port] = now;
    }
    if (!page) {
        for (int k = 0; k < BUTTONS; k++) if (held[port] >> k & 1) tell(k, 0, 0);
        held[port] = 0;
        const int start = (buttons & START) != 0, pressed = start && !start_was[port];
        start_was[port] = start;
        kept[port] &= now;
        if (kept[port]) return 1;
        if (pressed && orre_in_battle) {
            char line[40];
            orre_command(line, (size_t)snprintf(line, sizeof line, "{\"cmd\":\"pause\",\"port\":%d}", port));
        }
        return start && orre_in_battle ? 2 : 0;
    }
    start_was[port] = 1;
    const unsigned long long t = now_ms();
    for (int k = 0; k < BUTTONS; k++) {
        const int down = now >> k & 1, was = held[port] >> k & 1;
        if (down != was) { tell(k, down, 0); if (k < DIRECTIONS) again[port][k] = t + FIRST_MS; }
        else if (down && k < DIRECTIONS && t >= again[port][k]) { tell(k, 1, 1); again[port][k] = t + NEXT_MS; }
    }
    held[port] = now;
    return 1;
}

/* ---- a test's presses, one after another ---- */

/* The game looks at the controller once for a picture: a press, and the time after it, last two pictures at least, however few a
 * busy Mac draws. (None are counted while a battle is paused: then it ends after LONGEST reads.) */
enum { PRESSES = 64, DOWN_READS = 5, UP_READS = 7, PICTURES = 2, LONGEST = 60 };
static struct { int port, reads; unsigned bits; } press[PRESSES];
static unsigned press_from, press_to;
static int second;   /* a test has pressed something on the second one */

int orre_press(int port, const char* names, int reads)
{
    unsigned bits = 0;
    for (const char* at = names; *at;) {
        const size_t n = strcspn(at, "+");
        int k = 0;
        while (k < BUTTONS && (strlen(button[k].name) != n || strncmp(button[k].name, at, n))) k++;
        if (k == BUTTONS) return 0;
        bits |= button[k].bit;
        at += n + (at[n] == '+');
    }
    if (press_to - press_from >= PRESSES || port < 0 || port >= PORTS) return 0;
    press[press_to % PRESSES].port = port;
    if (port == 1) second = 1;
    press[press_to % PRESSES].bits = bits;
    press[press_to % PRESSES].reads = reads > 0 ? reads : DOWN_READS;
    press_to++;
    return 1;
}

unsigned orre_pressed(int port)
{
    extern unsigned GXPC_FrameCount(void);
    static int at, up;                 /* reads since it began, or since it was let go */
    static unsigned picture;
    if (press_from == press_to) return 0;
    const unsigned i = press_from % PRESSES;
    if (press[i].port != port) return 0;
    if (!at++) picture = GXPC_FrameCount();
    const unsigned bits = up ? 0 : press[i].bits;
    if (at >= (up ? UP_READS : press[i].reads) && (GXPC_FrameCount() - picture >= PICTURES || at >= LONGEST)) {
        at = 0;
        press_from += (unsigned)up;
        up = !up;
    }
    return bits;
}

int orre_second_pad(void) { return orre_two_people() && (second || colo_pad_at(1)); }

/* (the game's battle menus read the first controller only) */
int orre_pad_of(int port) { return port < 2 && orre_second_pad() && orre_second_chooses() ? !port : port; }
