/* Tries the tunnel for messages between two games alone (host/xd/sim_tunnel.inc, given as TUNNEL): tests/online/test_tunnel.py
 * builds and starts this. */
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include TUNNEL

static char lines[4096][TUNNEL_LINE], got[2][65536];
static int count, messages[2];
static void put(const char* line) { assert(count < 4096); snprintf(lines[count++], TUNNEL_LINE, "%s", line); }
static void message(int side, const char* text, size_t n) { assert(strlen(text) == n && n < sizeof got[0]); memcpy(got[side], text, n + 1); messages[side]++; }

static void fresh(void)
{
    tunnel_flush();
    count = messages[0] = messages[1] = 0;
    got[0][0] = got[1][0] = 0;
    for (int side = 0; side < 2; side++) free(tunnel.in[side].text);
    memset(&tunnel, 0, sizeof tunnel);
    tunnel.put = put; tunnel.message = message;
}

int main(void)
{
    tunnel.put = put; tunnel.message = message;
    static char text[TUNNEL_BYTES * TUNNEL_PARTS + 2];

    /* every length comes back as it was, in letters that pass everywhere, in lines below 480 characters */
    for (int n = 1; n <= 1100; n++) {
        fresh();
        for (int i = 0; i < n; i++) text[i] = (char)(1 + (i * 7 + n) % 255);
        text[n] = 0;
        assert(tunnel_send(text, (size_t)n));
        tunnel_flush();
        assert(count == (n + TUNNEL_BYTES - 1) / TUNNEL_BYTES);
        for (int i = 0; i < count; i++) {
            assert(strlen(lines[i]) < 480);
            assert(strspn(lines[i], "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_. ") == strlen(lines[i]));
            assert(tunnel_take(1, lines[i]));
        }
        assert(messages[1] == 1 && !messages[0] && !strcmp(got[1], text));
    }

    /* the longest, and one letter more */
    fresh();
    memset(text, 'x', sizeof text);
    text[TUNNEL_BYTES * TUNNEL_PARTS] = 0;
    assert(tunnel_send(text, strlen(text)) && !tunnel_send(text, strlen(text) + 1) && !tunnel_send("", 0));
    tunnel_flush();
    for (int i = 0; i < count; i++) tunnel_take(0, lines[i]);
    assert(messages[0] == 1 && !strcmp(got[0], text));

    /* no more than ten lines in any second, and all of them in the end; short ones go at once */
    fresh();
    for (int i = 0; i < 40; i++) tunnel_send("{\"q\":1}", 7);
    static int at[64];
    for (int now = 5; now < 10000; now += 16) { int before = count; tunnel_run((unsigned long long)now); for (int i = before; i < count; i++) at[i] = now; }
    assert(count == 40 && at[0] == 5 && at[9] == 5 && at[10] > 1000);
    for (int i = 10; i < 40; i++) assert(at[i] - at[i - 10] >= 1000);
    tunnel_send("a", 1); tunnel_send("b", 1);
    tunnel_flush();
    assert(count == 42);

    /* a part that is missing costs its message and no other; lines that come twice change nothing */
    fresh();
    memset(text, 'y', 1000); text[1000] = 0;
    tunnel_send(text, 1000); tunnel_send("short", 5); tunnel_send(text, 1000);
    tunnel_flush();
    assert(count == 7);
    for (int i = 0; i < count; i++) if (i != 1) { tunnel_take(0, lines[i]); tunnel_take(0, lines[i]); if (i == 3) assert(messages[0] == 1 && !strcmp(got[0], "short")); }
    assert(messages[0] == 2 && !strcmp(got[0], text));
    for (int i = 0; i < count; i++) tunnel_take(0, lines[i]);
    assert(messages[0] == 2);

    /* two players at once, and lines that are no messages */
    fresh();
    tunnel_send(text, 1000);
    tunnel_flush();
    for (int i = 0; i < count; i++) { tunnel_take(0, lines[i]); tunnel_take(1, lines[i]); }
    assert(messages[0] == 1 && messages[1] == 1);
    assert(!tunnel_take(0, "act 1 2 3") && !tunnel_take(0, "pick 1 2 3") && !tunnel_take(0, "pick"));
    assert(tunnel_take(0, "pick 0") == 0 && tunnel_take(0, "pick 0 ") && tunnel_take(0, "pick 0 9 1") && tunnel_take(0, "pick 0 9 1 1 a b"));
    assert(tunnel_take(0, "pick 0 9 99999 1 AAAA") && tunnel_take(0, "pick 0 9 1 2 AAAA") && tunnel_take(0, "pick 0 9 1 0 AAAA") && tunnel_take(7, "pick 0 9 1 1 AAAA"));
    assert(messages[0] == 1 && messages[1] == 1);
    fresh();
    puts("the tunnel works");
    return 0;
}
