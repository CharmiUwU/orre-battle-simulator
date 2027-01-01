/* Messages from game to game through the launcher's room (part of xd/sim_net.inc).
 *
 * The room carries a game's `act`, `irekae` and `pick` lines to the other game and to the spectators, unchanged, each once
 * and in order. A message goes as lines of `pick` whose first number is 0, which no choice of a battle has:
 *
 *   pick 0 MESSAGE PARTS PART TEXT
 *
 * MESSAGE counts up from 1, PART from 1 to PARTS. TEXT is made of letters, digits, - and _ (tunnel_text and tunnel_bytes
 * alone know how). A line stays below the game's limit of 512 characters, and no more than ten go out in a second, unless
 * something waits that has to come after them (tunnel_flush). A message with a part missing is dropped: whoever needs it
 * has to ask for it again, as the lobby does (ui/js/logic/lobby.js).
 *
 * It knows nothing of the game: tests/online/tunnel.c of the simulator's repository tries it alone. */

enum { TUNNEL_BYTES = 342 /* in a line, a multiple of 3 */, TUNNEL_LINE = 496, TUNNEL_PARTS = 64, TUNNEL_PACE = 10 };

typedef struct TunnelLine { struct TunnelLine* next; char text[TUNNEL_LINE]; } TunnelLine;
static struct {
    void (*put)(const char* line);                                 /* a line to the launcher */
    void (*message)(int side, const char* text, size_t n);         /* a whole message from a player's game */
    TunnelLine *first, *last;                                      /* the lines that wait to go out */
    unsigned sent;                                                 /* messages so far */
    unsigned long long when[TUNNEL_PACE];                          /* when the last ten lines went, in ms */
    int at;
    struct { unsigned message; int parts, have; size_t n; char* text; } in[2];
} tunnel;

static const char TUNNEL_LETTERS[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ" "abcdefghijklmnopqrstuvwxyz" "0123456789-_";

/* bytes as letters that every part of the way passes on (6 bits each), and back: how many, or -1 */
static int tunnel_text(const unsigned char* bytes, int n, char* text)
{
    int out = 0;
    for (int i = 0; i < n; i += 3) {
        const unsigned v = (unsigned)bytes[i] << 16 | (i + 1 < n ? (unsigned)bytes[i + 1] << 8 : 0) | (i + 2 < n ? bytes[i + 2] : 0);
        for (int k = 0; k < 4 && i * 8 + k * 6 < n * 8; k++) text[out++] = TUNNEL_LETTERS[v >> (18 - 6 * k) & 63];
    }
    text[out] = 0;
    return out;
}
static int tunnel_bytes(const char* text, unsigned char* bytes, int room)
{
    unsigned v = 0; int bits = 0, out = 0;
    for (; *text; text++) {
        const char* letter = strchr(TUNNEL_LETTERS, *text);
        if (!letter) return -1;
        v = v << 6 | (unsigned)(letter - TUNNEL_LETTERS); bits += 6;
        if (bits < 8) continue;
        bits -= 8;
        if (out >= room) return -1;
        bytes[out++] = (unsigned char)(v >> bits & 0xFF);
    }
    return out;
}

/* one more message for the other games; 0: it is too long */
static int tunnel_send(const char* text, size_t n)
{
    const int parts = (int)((n + TUNNEL_BYTES - 1) / TUNNEL_BYTES);
    if (!n || n > (size_t)TUNNEL_BYTES * TUNNEL_PARTS) return 0;
    tunnel.sent++;
    for (int part = 1; part <= parts; part++) {
        TunnelLine* line = calloc(1, sizeof *line);
        if (!line) return 0;
        const size_t at = (size_t)(part - 1) * TUNNEL_BYTES;
        const int head = snprintf(line->text, sizeof line->text, "pick 0 %u %d %d ", tunnel.sent, parts, part);
        tunnel_text((const unsigned char*)text + at, (int)(n - at < TUNNEL_BYTES ? n - at : TUNNEL_BYTES), line->text + head);
        if (tunnel.last) tunnel.last->next = line; else tunnel.first = line;
        tunnel.last = line;
    }
    return 1;
}

static void tunnel_next(void)
{
    TunnelLine* line = tunnel.first;
    tunnel.first = line->next;
    if (!tunnel.first) tunnel.last = NULL;
    tunnel.put(line->text);
    free(line);
}
/* call it often, with the time in ms: what may go out goes */
static void tunnel_run(unsigned long long now)
{
    while (tunnel.first && (!tunnel.when[tunnel.at] || now - tunnel.when[tunnel.at] >= 1000)) {
        tunnel.when[tunnel.at] = now ? now : 1;
        tunnel.at = (tunnel.at + 1) % TUNNEL_PACE;
        tunnel_next();
    }
}
static void tunnel_flush(void) { while (tunnel.first) tunnel_next(); }

/* a line from the game of player `side`: 1 if it was the tunnel's */
static int tunnel_take(int side, const char* line)
{
    unsigned message; int parts, part, used = 0;
    if (strncmp(line, "pick 0 ", 7)) return 0;
    if (side < 0 || side > 1 || sscanf(line, "pick 0 %u %d %d %n", &message, &parts, &part, &used) != 3 || !used
        || parts < 1 || parts > TUNNEL_PARTS || part < 1 || part > parts) return 1;
    if (message < tunnel.in[side].message || (message == tunnel.in[side].message && part <= tunnel.in[side].have)) return 1;   /* it was here before */
    if (part == 1) {
        free(tunnel.in[side].text);
        tunnel.in[side].text = malloc((size_t)parts * TUNNEL_BYTES + 1);
        tunnel.in[side].message = message; tunnel.in[side].parts = parts; tunnel.in[side].have = 0; tunnel.in[side].n = 0;
    }
    char* text = tunnel.in[side].text;
    if (!text || message != tunnel.in[side].message || parts != tunnel.in[side].parts || part != tunnel.in[side].have + 1) return 1;   /* one is missing */
    const int n = tunnel_bytes(line + used, (unsigned char*)text + tunnel.in[side].n, TUNNEL_BYTES);
    if (n < 0) return 1;
    tunnel.in[side].n += (size_t)n;
    tunnel.in[side].have = part;
    if (part < parts) return 1;
    text[tunnel.in[side].n] = 0;
    tunnel.in[side].text = NULL;
    tunnel.message(side, text, tunnel.in[side].n);
    free(text);
    return 1;
}
