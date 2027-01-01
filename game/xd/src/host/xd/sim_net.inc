/* The simulator's online side: a room of the launcher, and battles in step. Included by host/xd/online.c after
 * host/xd/sim.inc. Without COLO_ONLINE nothing of this does anything.
 *
 * The launcher starts the game for a room and passes its lines on (host/xd/online.c). What comes before and between the
 * battles is the lobby's, in the page (ui/js/logic/lobby.js of the simulator): its messages go from game to game through
 * the tunnel, and it gives both games the same battle (`go`). From then on that battle is an online one of host/xd/online.c:
 * this player chooses in the game's menus, the other one's choices come as act and irekae lines, and the games compare at
 * every choice where their battles stand.
 *
 * A room sees many battles. So a game says which one its next choices belong to ("begin N"), when its player is asked for
 * the Nth of them ("asks N"), and when a battle has come to nothing ("over N"). These go through the tunnel, as the lobby's
 * messages do, which begin with a brace. The launcher hears one thing only, when the player leaves: who has won (`end`).
 * Its own words for a battle that parted or stopped would close the room for both. */
#include "sim_tunnel.inc"

enum { N_WAITS_MS = 2000 /* a host without a challenger by then waits for one */, N_CLOSE_MS = 1000 /* for the page to save */,
       N_SHOWS_SECONDS = 300 /* the longest turn: a game that has not asked its player by then has stopped */ };
static struct {
    int on;                    /* started for a room */
    int told;                  /* the page is there and hears of the room */
    int side;                  /* this player's, or WATCHING */
    int level, size;           /* the room as its host made it in the launcher */
    Rules rules;
    u32 seed;
    char names[2][16];
    int heroes[2];
    int waiting, left;         /* nobody has come yet; the other player has gone */
    int battle;                /* the number of the room's battle that loads or runs, 0 for none */
    int begun[2], over[2];     /* the newest battle that each player's game has begun, and has given up */
    int asks[2], took[2];      /* in this battle: which choice each player was last asked for in their game, and how many of theirs have come in here */
    int gives_in;              /* this player gives in with their next choice */
    unsigned long long from, closes;   /* when the launcher told of the room; when this game ends */
} net = { .begun = {1, 1} };

static unsigned long long n_now(void) { return colo_time_ticks() / (TICKS_PER_SECOND / 1000); }
static int n_on(void) { return net.on; }
static int n_battle(void) { return net.battle; }
static int n_gives_in(void) { return net.gives_in; }

/* ---- what the page is told ---- */

/* one of a launcher party's Pokemon as a battle's description has them, in the game's own numbers. A room without the
 * players' own Pokemon has only their species: those are as the game makes them at the room's level. */
static void n_member(HBuf* b, int side, int j)
{
    const Member* m = &o.members[side][j];
    const u32 species = colo_xd_species(o.party[side][j]);
    const int own = m->set && m->species == o.party[side][j];
    const gptr data = pokemonDataBiosGetPtr(species);
    const u32 ratio = data ? pokemonDataBiosGetSexRatio(data) & 0xFF : 0xFF;
    const u32 mark = (m->trainer >> 16) ^ (m->trainer & 0xFFFF) ^ (m->rnd >> 16) ^ (m->rnd & 0xFFFF);
    if (!own) { memset(G(o.pokemon), 0, POKEMON_SIZE); pokemonCreate(o.pokemon, species, (u32)net.level, gamedataGetStatus(0, 1)); }
    hb_printf(b, "{\"species\":%u,\"form\":%d,\"level\":%d,\"item\":%u,\"ability\":%u,\"nature\":\"%s\",\"gender\":\"%s\",\"shiny\":%s,\"friendship\":%u,\"moves\":[",
              species, own && m->look ? m->look - 1 : 0, net.level, own && m->item ? colo_xd_item(m->item) : 0, own ? m->ability : 0, NATURES[own ? m->rnd % 25 : 0],
              ratio == 0xFF ? "" : ratio == 0xFE || (ratio && own && (m->rnd & 0xFF) < ratio) ? "F" : "M", own && mark < 8 ? "true" : "false",
              own && m->friendship <= 255 ? m->friendship : 255);
    for (int k = 0, n = 0; k < 4; k++) {
        const u32 move = own ? (m->moves[k] ? colo_xd_move(m->moves[k]) : 0) : pokemonGetStatus(o.pokemon, 0, 0x7F, (u32)k) & 0xFFFF;
        if (move) hb_printf(b, "%s%u", n++ ? "," : "", move);
    }
    for (int what = 0; what < 2; what++) {
        hb_printf(b, what ? "},\"evs\":{" : "],\"ivs\":{");
        for (int k = 0; k < 6; k++) hb_printf(b, "%s\"%s\":%u", k ? "," : "", STATS[k], what ? (own ? m->evs[k] : 0) : own ? m->ivs[k] : 31);
    }
    hb_add(b, "}}", 2);
}
static void n_party(HBuf* b, int side, int most)
{
    hb_add(b, "[", 1);
    for (int j = 0, n = 0; j < TEAM && n < most; j++) if (o.party[side][j]) { if (n++) hb_add(b, ",", 1); n_member(b, side, j); }
    hb_add(b, "]", 1);
}
static void n_both_names(HBuf* b) { hb_add(b, "[", 1); hb_str(b, net.names[0]); hb_add(b, ",", 1); hb_str(b, net.names[1]); hb_add(b, "]", 1); }
static void n_both_heroes(HBuf* b)
{
    char id[2][32];
    for (int side = 0; side < 2; side++) s_id(HEROES[net.heroes[side]], id[side], sizeof id[side]);
    hb_printf(b, "[\"hero:%s\",\"hero:%s\"]", id[0], id[1]);
}

/* how the room is: waiting (nobody has come yet), lobby (both are here), lost and back (their connection), left, closed */
static void n_tell(const char* state)
{
    HBuf b = {0};
    hb_printf(&b, "{\"ev\":\"net_state\",\"state\":\"%s\",\"side\":%d,\"code\":", state, net.side); hb_str(&b, o.room);
    if (!strcmp(state, "waiting") || !strcmp(state, "lobby")) {
        const Rules* r = &net.rules;
        hb_printf(&b, ",\"rules\":{\"level\":%d,\"size\":%d,\"double\":%s,\"turn\":%d,\"battle\":%d,\"sleep\":%d,\"freeze\":%d,\"selfko\":%d,\"lastmon\":%d,\"hp\":%d}",
                  net.level, net.size, r->doubles ? "true" : "false", r->turn, r->battle, r->sleep, r->freeze, r->selfko, r->lastmon, r->hp);
    }
    if (!strcmp(state, "lobby")) {
        hb_printf(&b, ",\"seed\":%u,\"names\":", net.seed); n_both_names(&b);
        hb_add(&b, ",\"trainers\":", 12); n_both_heroes(&b);
        hb_add(&b, ",\"members\":[", 12); n_party(&b, 0, TEAM); hb_add(&b, ",", 1); n_party(&b, 1, TEAM); hb_add(&b, "]", 1);
    }
    if (net.closes) hb_add(&b, ",\"ends\":true", 12);   /* the launcher waits for this game to end */
    hb_add(&b, "}", 1);
    sim_event(&b);
}
static void n_hello(void) { if (net.on) net.told = 1; }

/* a battle of the room that did not come about here */
static void n_failed(int n)
{
    HBuf b = {0};
    hb_printf(&b, "{\"ev\":\"battle_over\",\"tag\":\"online\",\"n\":%d,\"winner\":null,\"reason\":\"failed\",\"turns\":0,\"left\":[0,0]}", n);
    sim_event(&b);
}

/* ---- from game to game ---- */

static void n_put(const char* line) { put("%s", line); }
static void n_say(const char* what, int number)
{
    char text[32];
    if (net.side != WATCHING) tunnel_send(text, (size_t)snprintf(text, sizeof text, "%s %d", what, number));
}
/* the battles are not the same any more, or the other game doesn't answer: this one is over, in both */
static void n_parted(void) { n_say("over", net.battle); tunnel_flush(); }

/* the choices that wait here for a battle before `battle`, of one player or of both (-1): none will ask for them */
static void n_forget(int side, int battle)
{
    for (int k = 0; k < o.queue_len;) {
        const int lane = o.queue_side[(o.queue_head + k) % MAX_QUEUE];
        char line[LINE];
        if (lane / 2 < battle && lane / 2 != net.battle && (side < 0 || lane % 2 == side)) unqueue(k, line); else k++;
    }
}

static void n_message(int side, const char* text, size_t n)
{
    int number;
    if (text[0] == '{') {
        HBuf b = {0};
        hb_printf(&b, "{\"ev\":\"net\",\"from\":%d,\"data\":", side); hb_str(&b, text); hb_add(&b, "}", 1);
        sim_event(&b);
    } else if (sscanf(text, "begin %d", &number) == 1) {
        net.begun[side] = number;
        net.asks[side] = -1;
        n_forget(side, number);
    } else if (sscanf(text, "asks %d", &number) == 1) {
        net.asks[side] = number;
    } else if (sscanf(text, "over %d", &number) == 1) {
        net.over[side] = number;
        if (number == net.battle) { o.gone = 1; o.why = WHY_PARTED; }
    }
}

/* this player is asked for a choice */
static void n_asks(void) { if (net.battle) n_say("asks", (int)o.out_seq); }
static void n_took(int side) { net.took[side]++; }
/* the other player has not been asked for the choice this game waits for since `from`: theirs still shows the turn before */
static int n_shows(int side, u64 from)
{
    return net.battle && net.asks[side] < net.took[side] && colo_time_ticks() - from < (u64)N_SHOWS_SECONDS * TICKS_PER_SECOND;
}

/* the room is closed: by the launcher, which waits for this game to end, or because the launcher itself is gone */
static void n_closed(int ends)
{
    o.gone = 1;
    if (ends) net.closes = n_now() + N_CLOSE_MS;
    n_tell("closed");
}

/* a line from the launcher: 1 when nothing else is to be done with it */
static int n_line(const char* line)
{
    int from = 1 - net.side, used = 0;
    if (!strncmp(line, "member ", 7) || !strncmp(line, "look ", 5)) return 0;
    if (!strncmp(line, "rules", 5)) { take_rules(line); net.rules = o.rules; o.rules = (Rules){1}; }
    else if (!strncmp(line, "config ", 7)) {
        int stage;
        if (sscanf(line, "config %d %d %d %d %15s", &net.side, &net.level, &net.size, &stage, o.room) < 4) return 1;
        if (net.side < 0 || net.side > WATCHING) net.side = 0;
        if (net.level < 1 || net.level > 100) net.level = 50;
        if (net.size < 1 || net.size > TEAM) net.size = TEAM;
        net.from = n_now();
    } else if (!strncmp(line, "start ", 6)) {
        take_start(line);
        if (!o.ready) return 1;
        net.seed = o.seed;
        for (int side = 0; side < 2; side++) {
            snprintf(net.names[side], sizeof net.names[side], "%s", o.names[side]);
            for (char* c = net.names[side]; *c; c++) if (*c == '_') *c = ' ';
            net.heroes[side] = o.look[side].given ? o.look[side].hero : side ? 0 : LOOK_MICHAEL;
        }
        n_tell("lobby");
    } else if (!strcmp(line, "close")) n_closed(1);
    else if (!strcmp(line, "left")) { net.left = 1; o.gone = 1; o.why = WHY_LEFT; n_tell("left"); }
    else if (!strcmp(line, "lost") || !strcmp(line, "back")) { o.lost = line[0] == 'l'; n_tell(line); }
    else {
        if (!strncmp(line, "from ", 5)) {
            if (net.side != WATCHING || sscanf(line, "from %d %n", &from, &used) != 1 || !used || from < 0 || from > 1) return 1;
            line += used;
        } else if (net.side == WATCHING) return 1;
        if (!tunnel_take(from, line) && (!strncmp(line, "act ", 4) || !strncmp(line, "irekae ", 7))) queue_line(line, from + 2 * net.begun[from]);
    }
    return 1;
}

/* the title: the launcher is told that the game is there. Its lines are read once the page can hear of them. */
static void n_init(void)
{
    const char* port = getenv("COLO_ONLINE");
    if (!port) return;
    net.on = 1;
    tunnel.put = n_put;
    tunnel.message = n_message;
    open_link(port);
}

/* ---- the battles ---- */

/* `go` without a battle: the other game never said a word, so both play the launcher's own one, with the players' parties of
 * the launcher under the room's rules. Both games know all of it. */
static void n_plain(HBuf* b, int n)
{
    const int doubles = net.rules.doubles && net.size > 1;
    hb_printf(b, "{\"tag\":\"online\",\"n\":%d,\"format\":\"%s\",\"seed\":%u,\"arena\":%u,\"names\":", n, doubles ? "doubles" : "singles", net.seed,
              ARENA_ROWS[net.seed % (sizeof ARENA_ROWS / sizeof ARENA_ROWS[0])]);
    n_both_names(b);
    hb_add(b, ",\"trainers\":", 12); n_both_heroes(b);
    hb_printf(b, ",\"sides\":[\"%s\",\"%s\"],\"rules\":{\"turnSeconds\":%d},\"teams\":[", net.side == 0 ? "human" : "remote", net.side == 1 ? "human" : "remote", net.rules.turn);
    n_party(b, 0, net.size); hb_add(b, ",", 1); n_party(b, 1, net.size);
    hb_add(b, "]}", 2);
}
static void n_go(const J* battle)
{
    const int n = (int)j_num(battle, "n", 0);
    if (n < 1) { h_error("go", "a battle of the room needs its number"); return; }
    HBuf plain = {0};
    if (j_flag(battle, "plain")) { n_plain(&plain, n); battle = j_parse(plain.p); }
    const int begins = sim_start(battle);
    hb_free(&plain);
    if (begins) return;
    n_say("over", n);
    n_failed(n);
}

/* sim_start: a battle of the room is on its way */
static void n_begin(const J* battle)
{
    if (!net.on) return;
    const int turn = o.rules.turn;
    net.battle = (int)j_num(battle, "n", 1);
    n_forget(-1, net.battle);
    o.side = net.side; o.watching = net.side == WATCHING;
    o.rules = net.rules; o.rules.turn = turn; o.rules.pick = o.rules.crossplay = 0;
    o.gone = net.left || net.over[0] >= net.battle || net.over[1] >= net.battle;
    o.why = net.left ? WHY_LEFT : WHY_PARTED;
    o.out_seq = 0; o.nrecords = o.recording = o.quiet = o.choosing = 0; o.choice_left = -1;
    o.local_done = o.turn_digest_made = o.watch_acted = o.watch_text = 0; o.caught_up = 1;
    net.gives_in = net.took[0] = net.took[1] = 0;
    for (int side = 0; side < 2; side++) if (net.begun[side] < net.battle) net.asks[side] = -1;
    n_say("begin", net.battle);
}

/* it has ended: how, when the other player or one of the games was the reason, and the game is as without a room again */
static void n_over(int winner, const char* reason)
{
    (void)winner; (void)reason;
    if (o.aborted) {
        sb.reason = o.why == WHY_PARTED ? "parted" : "left";
        sb.winner = o.watching || o.why == WHY_PARTED ? -1 : o.side;
    }
    net.battle = net.gives_in = 0;
    o.side = o.watching = o.gone = o.quiet = o.recording = o.choosing = 0;
    o.rules = (Rules){1};
}

/* 1: this player chooses in the game's menus. In a battle of the room a test hears that they open. */
static int n_menus(const char* kind)
{
    if (!net.battle) return 1;
    if (!s_human(o.side)) return 0;
    HBuf b = {0};
    hb_printf(&b, "{\"ev\":\"menu\",\"side\":%d,\"kind\":\"%s\"}", o.side, kind);
    sim_event(&b);
    return 1;
}
/* this player's choices where the computer or a test makes them (its side is "cpu" or "port"): the driver's requests, as
 * h_action has them. 0: a person chooses, in the menus. */
static int n_answers(gptr trainer)
{
    if (n_menus("move")) return 0;
    HReq* made[2];
    int n = 0;
    for (u32 j = 0; j < (hs.doubles ? 2u : 1u); j++) {
        gptr fop = h_out(trainer, j);
        if (!fop || !(fightOutPokemonCheckFightActionSelect(fop, 1) & 0xFF)) continue;   /* (held to its move, which this makes) */
        HReq* r = h_open(H_KIND_MOVE, trainer, o.side, (int)j, fop);
        if (r) made[n++] = r;
    }
    h_state();
    for (int i = 0; i < n; i++) h_post(made[i]);
    s_ask();
    h_wait(o.side, H_KIND_MOVE);
    for (int i = 0; i < n; i++) h_apply(made[i]);
    h_drop_answered();
    return 1;
}
static int n_replaces(gptr trainer, s32* entry)
{
    if (n_menus("switch")) return 0;
    *entry = h_irekae(trainer);
    return 1;
}

/* the page's `forfeit` in a battle of the room: with this player's next choice (at once while they choose, as the menu
 * closes), so that both games have it at the same point. A spectator only stops watching. */
static int n_forfeit(void)
{
    if (!net.battle) return 0;
    if (o.watching) { o.gone = 1; o.why = WHY_WATCHED_LEFT; abort_battle(); }
    else net.gives_in = 1;
    return 1;
}
/* the choice that was just made becomes that */
static void n_give_in(gptr trainer)
{
    gptr fop = net.gives_in ? h_out(trainer, 0) : 0;
    if (net.gives_in && !fop) fop = h_out(trainer, 1);
    if (!fop) return;
    net.gives_in = 0;
    o.nrecords = 0;
    h_give_in(trainer, o.side, fop);
}

/* ---- each retrace ---- */

static void n_pump(void)
{
    if (!net.on || !net.told) return;
    pump();
    tunnel_run(n_now());
    if (net.from && !o.ready && !net.waiting && n_now() - net.from >= N_WAITS_MS) { net.waiting = 1; put("waiting"); n_tell("waiting"); }
    /* The other player has gone, or the battles have parted. Everything that has come from them is still played; it ends where
     * something more is needed: here, when this player is choosing, or in take, when it is the other one's turn. */
    if (net.battle && o.fighting && o.gone && !o.aborted && !o.over_at && (o.choosing || o.why == WHY_PARTED)) {
        abort_battle();
        for (int i = 0; i < hs.nreq; i++) if (!hs.req[i].answered && !hs.req[i].applied) h_auto_answer(&hs.req[i]);
    }
    if (net.closes && n_now() >= net.closes) s_quit();
}

static void n_goodbye(void) { tunnel_flush(); s_quit(); }   /* (who has won in the room is not said) */

/* the page's commands for a room: net {data} (a lobby message, as text), go {battle}, leave {played, winner} */
static int n_command(const char* cmd, const J* c)
{
    if (!net.on) return 0;
    if (!strcmp(cmd, "net")) {
        const char* text = j_str(c, "data");
        if (!text || text[0] != '{' || !tunnel_send(text, strlen(text))) h_error("net", "this is no message, or it is too long");
    } else if (!strcmp(cmd, "go")) n_go(j_get(c, "battle"));
    else if (!strcmp(cmd, "leave")) {
        const J* winner = j_get(c, "winner");
        tunnel_flush();
        if (j_flag(c, "played") && net.side != WATCHING) put("end %d", winner && winner->t == JNUM ? (int)winner->n : -1);
        s_quit();
    } else return 0;
    return 1;
}
