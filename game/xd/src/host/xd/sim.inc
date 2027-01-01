/* The simulator's battles (host/sim.h): what the menu's page and the test port command, done with the battle driver
 * (harness.inc). Included by it, before the game's moments.
 *
 * A side of a battle is a person at this Mac, who chooses in the game's own battle menus; the computer, which gets the
 * driver's requests and answers them; or the other player of a room (sim_net.inc). The page is up while no battle is shown:
 * it goes when one begins and comes back when it has ended or is paused.
 *
 * A battle of the computer's can also run behind the page (the command demo): a picture alone, without the game's windows and
 * without a sound, which leaves at once when a real one is to begin. */

#include "../settings.h"

enum { S_CPU, S_HUMAN, S_REMOTE, S_PORT };   /* (S_PORT: a test answers the requests itself, with choose) */
enum { S_MEGA, S_ZMOVE, S_DYNAMAX, S_SPECIALS };
enum { S_VOLUME_STEP = 5 };         /* percent, a step of host/settings.c's volumes */
#define S_SOUNDS 0x804E8A20u        /* snd_data_number */

extern u32 soundGetBGMID(void);
extern s32 GSsndGetStatus(u32 id);
extern u8 GSsndSetOriginalVolume(u32 id, s32 ms, s32 volume), GSsndClose(u32 id);
extern int colo_battle_speed_setting(void);
extern void colo_battle_speed_set(int tenths);
extern void colo_battle_pace(int to);   /* 0 as it is set, 1 the game's own, 2 to its end unseen */
extern s32 GSfloorGetCurrent(void);

static struct {
    int there;                      /* the game stands in VS MODE: battles can start */
    char tag[16];                   /* what the battle is for the page, given back with battle_over */
    int sides[2], level[2];
    u8 may[2][S_SPECIALS];          /* which members of each team may Mega Evolve, use a Z-Move, Dynamax: a bit each */
    char special[2][128];           /* its `special` of each side as it was given, or "null", for the computer opponent */
    char trainers[2][96];           /* who stands there, "hero:michael" */
    char species[2][H_TEAM][48];    /* each member's species as it was given, as JSON */
    int rules[S_SPECIALS];
    const char* asked;              /* the command that starts it, for what is refused */
    int behind;                     /* it runs behind the page */
    int leaves;                     /* and to its end, unseen: something waits for its place */
    char* next;                     /* what waits: a command's text */
    int paused, pauser;             /* and which controller's Start it was */
    char* battle;                   /* the command that started the player's battle, */
    int lost;                       /* and the page that sent it is gone (s_page_lost) */
    HBuf opening;                   /* the battle's first event, as long as it waits (s_opens) */
    s32 menu_floor;
    double opens_at;
    int pads;                       /* the controllers that the page knows of */
    int winner, turns, left[2];     /* the battle that has ended */
    const char* reason;
    HBuf party;                     /* and both teams as it left them */
    u32 music;                      /* the menu's song, 0: the game's own for VS MODE */
    int own_music;                  /* it is being started (colo_online_keeps_music) */
    u8 sounds[8];                   /* the menu's sounds that wait for the next frame */
    int nsounds;
} sb;

/* the online side (sim_net.inc) */
static void n_init(void);
static int n_on(void);
static void n_hello(void);
static void n_goodbye(void);
static void n_pump(void);
static int n_command(const char* cmd, const J* c);
static void n_begin(const J* battle);
static int n_battle(void);
static int n_forfeit(void);
static void n_over(int winner, const char* reason);

/* an event for the page and for tests */
static void sim_event(HBuf* b)
{
    orre_page_event(b->p, b->n);
    orre_port_say(b->p, b->n);
    hb_free(b);
}
static void s_say(const char* ev) { HBuf b = {0}; hb_printf(&b, "{\"ev\":\"%s\"}", ev); sim_event(&b); }
static void s_say_battle(const char* ev) { HBuf b = {0}; hb_printf(&b, "{\"ev\":\"%s\",\"tag\":", ev); hb_str(&b, sb.tag); hb_add(&b, "}", 1); sim_event(&b); }

/* What the driver says as a battle goes, its state, the requests, the messages, the turns: a test gets it, and the computer
 * opponent what it needs of it (below). */
static void s_note(const HBuf* b);
static void s_driver_says(const HBuf* b) { orre_port_say(b->p, b->n); s_note(b); }

static int s_human(int side) { return sb.sides[side] == S_HUMAN; }
static const char* s_tag(void) { return sb.tag; }
static const char* s_asked_by(void) { return sb.asked ? sb.asked : "start"; }
int orre_two_people(void) { return hs.in_battle && s_human(0) && s_human(1); }
int orre_second_chooses(void) { return hs.menu_side == 1; }
static const char* s_trainer(int side) { return sb.trainers[side]; }

/* What a battle allows, by its rules and by its `special` (some challenges let only certain members of a team do it): asked for
 * every request, for every answer, and by the player's own menus. In any other battle everything is allowed. */
int orre_battle_may(gptr fop, int what)
{
    gptr trainer = fop ? fightFloorGetFightOutPokemonPtrToFightTrainerPtr(0, fop) : 0;
    const int pos = trainer ? h_pos_of(trainer, fop) : -1;
    if (!hs.on || !hs.in_battle || pos < 0) return 1;
    return sb.may[side_of(trainer)][what] >> h_entry(trainer, h_party(trainer, (u32)pos)) & 1;
}
static int s_menu_may(gptr fop, int kind) { return orre_battle_may(fop, kind - CONTROLS_MEGA); }   /* (host/battle_controls.h) */

/* ---- the computer opponent (sim_script.m) ---- */

/* It is asked as soon as a turn's requests are open, and thinks while the person chooses, of whom it sees nothing. It gets the
 * driver's state, its own requests and the texts since it was last asked. It may say at once what it would do without thinking
 * (`quick`) and then again when it has thought. The battle waits S_THINKS seconds for that, not counting the time in which a
 * person's menu is open anyway, and then takes the quick answer; without one, or where the game does not take what it says, its
 * Pokemon use their strongest attack. */
enum { S_THINKS = 3 };
static struct {
    HBuf state, texts, requests[2]; /* the last state; the battle's texts, as a list's items; requests not asked yet */
    HBuf quick[2];                  /* each side's quick answer to its last question */
    size_t heard[2];                /* how much of the texts each side has had */
    int asked[2];                   /* questions in this battle */
    double since[2];                /* when the last one was asked */
} sc;

static double s_clock(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return (double)t.tv_sec + (double)t.tv_nsec / 1e9; }

static void s_think_anew(void)
{
    hb_cut(&sc.texts, 0);
    for (int side = 0; side < 2; side++) { hb_cut(&sc.requests[side], 0); sc.heard[side] = 0; sc.asked[side] = 0; }
}

static void s_note(const HBuf* b)
{
    static const char state[] = "{\"ev\":\"state\"", message[] = "{\"ev\":\"message\"";
    const char* text;
    if (!strncmp(b->p, state, sizeof state - 1)) { hb_cut(&sc.state, 0); hb_add(&sc.state, b->p, b->n); }
    else if (!strncmp(b->p, message, sizeof message - 1) && (text = strstr(b->p, "\"text\":"))) {
        text += 7;
        if (sc.texts.n) hb_add(&sc.texts, ",", 1);
        hb_add(&sc.texts, text, b->n - (size_t)(text - b->p) - 1);
    }
}

/* a request has been opened */
static void s_asked(HReq* r)
{
    if (sb.sides[r->side] != S_CPU) return;
    HBuf text = h_request_text(r), *all = &sc.requests[r->side];
    if (all->n) hb_add(all, ",", 1);
    hb_add(all, text.p, text.n);
    hb_free(&text);
    r->asked = 1;   /* (last: a retrace between the request's opening and here must not take it for one without an answer) */
}

/* all of a side's requests are open: they are one question */
static void s_ask(void)
{
    for (int side = 0; side < 2; side++) {
        if (!sc.requests[side].n) continue;
        const char* texts = sc.texts.n > sc.heard[side] ? sc.texts.p + sc.heard[side] + (sc.heard[side] != 0) : "";
        HBuf b = {0};
        sc.asked[side]++;
        hb_printf(&b, "{\"id\":%d,\"side\":%d,\"fresh\":%s,\"level\":%d,\"seed\":%u,\"format\":\"%s\",\"special\":%s", sc.asked[side], side,
                  sc.asked[side] == 1 ? "true" : "false", sb.level[side], hs.seed * 31u + (u32)sc.asked[side] * 2u + (u32)side, hs.format, sb.special[side]);
        hb_printf(&b, ",\"rules\":{\"mega\":%s,\"zmove\":%s,\"dynamax\":%s}", sb.rules[S_MEGA] ? "true" : "false", sb.rules[S_ZMOVE] ? "true" : "false", sb.rules[S_DYNAMAX] ? "true" : "false");
        hb_add(&b, ",\"messages\":[", 13); hb_add(&b, texts, strlen(texts));
        hb_add(&b, "],\"requests\":[", 14); hb_add(&b, sc.requests[side].p, sc.requests[side].n);
        hb_add(&b, "],\"state\":", 10); hb_add(&b, sc.state.p, sc.state.n);
        hb_add(&b, "}", 1);
        orre_think(b.p, b.n);
        hb_free(&b);
        sc.heard[side] = sc.texts.n;
        sc.since[side] = s_clock();
        hb_cut(&sc.quick[side], 0);
        hb_cut(&sc.requests[side], 0);
    }
}

/* how much an attack of this member would do to the other side's Pokemon there, roughly: power, type, same type */
extern u32 zokuseiGetWazaJoutai(u32 attack, u32 defense);
extern s16 wazaDataBiosGetIryoku(gptr row);
extern u8 wazaDataBiosGetZokuseiDataId(gptr row);
static double s_worth(gptr attacker, u32 slot, gptr foe)
{
    enum { NO_EFFECT = 0x43, HALF = 0x42, TWICE = 0x41 };
    const u32 move = pokemon_GetPokemonWazaDataId(attacker, slot) & 0xFFFF;
    if (!move || !(pokemon_GetPokemonWazaPp(attacker, slot) & 0xFF)) return -1;
    gptr row = wazaDataBiosGetPtr(move), own = pokemonDataBiosGetPtr(pokemon_GetPokemonDataId(attacker) & 0xFFFF);
    const u32 type = wazaDataBiosGetZokuseiDataId(row);
    double worth = wazaDataBiosGetIryoku(row);
    for (u32 k = 0; k < 2; k++) if ((pokemonDataBiosGetZokuseiDataId(own, k) & 0xFF) == type) { worth *= 1.5; break; }
    const u32 first = foe ? fightOutPokemonGetZokuseiDataId(foe, 0) & 0xFF : 0, second = foe ? fightOutPokemonGetZokuseiDataId(foe, 1) & 0xFF : 0;
    for (u32 k = 0; foe && k < (second == first ? 1u : 2u); k++) {
        const u32 does = zokuseiGetWazaJoutai(type, k ? second : first) & 0xFFFF;
        worth *= does == NO_EFFECT ? 0 : does == HALF ? 0.5 : does == TWICE ? 2 : 1;
    }
    return worth;
}

static void s_plain_answer(HReq* r)
{
    gptr foes[2] = {h_out(trainer_of(1 - r->side), 0), h_out(trainer_of(1 - r->side), 1)};
    double best = -1;
    r->mega = r->zmove = r->dynamax = 0;
    if (r->kind == H_KIND_SWITCH) {
        r->act = H_ACT_SWITCH;
        for (u32 pos = 0; pos < TEAM; pos++) {
            if (!h_can_come_in(r->trainer, pos, 0)) continue;
            if (r->pos < 0) r->pos = (int)pos;
            for (u32 slot = 0; slot < 4; slot++) for (int foe = 0; foe < 2; foe++) {
                const double worth = foes[foe] ? s_worth(fightPokemonGetPokemonPtr(h_party(r->trainer, pos)), slot, foes[foe]) : -1;
                if (worth > best) { best = worth; r->pos = (int)pos; }
            }
        }
    } else {
        r->act = H_ACT_MOVE;
        for (u32 slot = 0; slot < 4 && !h_struggles(r->fop); slot++) {
            if (fightOutPokemonCheckCanOutOkWazaBanme(r->fop, slot, 0, 0) & 0xFF) continue;
            for (int foe = 0; foe < 2; foe++) {
                const double worth = foes[foe] ? s_worth(fightOutPokemonGetPokemonPtr(r->fop), slot, foes[foe]) : -1;
                if (worth > best) { best = worth; r->move_slot = (int)slot; r->target = foe ? H_T_FOE1 : H_T_FOE0; }
            }
        }
    }
    r->answered = 1;
}

static int s_open(const HReq* r, int side) { return r->side == side && r->asked && !r->answered && !r->applied; }

static void s_take(const J* answer, int side)
{
    for (const J* v = j_get(answer, "choices") ? j_get(answer, "choices")->first : NULL; v; v = v->next) {
        const HReq* r = h_req((int)j_num(v, "id", -1));
        if (r && s_open(r, side)) h_choose(v);
    }
}

static int s_unanswered(int side)
{
    for (int i = 0; i < hs.nreq; i++) if (s_open(&hs.req[i], side)) return 1;
    return 0;
}

/* the answers that have come, and those that have not come in time */
static void s_thoughts(void)
{
    for (char* text; (text = orre_thought()); free(text)) {
        const J* answer = j_parse(text);
        const int side = answer ? (int)j_num(answer, "side", 0) & 1 : 0;
        if (!answer || (int)j_num(answer, "id", 0) != sc.asked[side]) continue;   /* (too late, or of the battle before) */
        if (j_str(answer, "trouble")) colo_log("sim: the computer opponent: %s\n", j_str(answer, "trouble"));
        hb_cut(&sc.quick[side], 0);
        if (j_flag(answer, "quick")) { hb_add(&sc.quick[side], text, strlen(text)); continue; }
        s_take(answer, side);
        if (sc.since[side] && s_clock() - sc.since[side] > S_THINKS) colo_log("sim: the computer opponent thought for %.1f seconds\n", s_clock() - sc.since[side]);
        sc.since[side] = 0;   /* (what is still open now was not answered) */
        if (sc.since[1 - side]) sc.since[1 - side] = s_clock();   /* (the other side's question comes after it) */
    }
    if (hs.menu_side >= 0) return;
    for (int side = 0; side < 2; side++) {
        if (!s_unanswered(side) || sc.requests[side].n || s_clock() - sc.since[side] < S_THINKS) continue;
        if (sc.quick[side].n) { colo_log("sim: the computer opponent still thinks: its quick answer\n"); s_take(j_parse(sc.quick[side].p), side); }
        for (int i = 0; i < hs.nreq; i++) {
            HReq* r = &hs.req[i];
            if (!s_open(r, side)) continue;
            colo_log("sim: the computer opponent has no answer to request %d: its strongest attack\n", r->id);
            s_plain_answer(r);
        }
    }
}

/* ---- a battle's description ---- */

/* a name as an id: small letters and digits */
static void s_id(const char* name, char* out, size_t room)
{
    h_norm(name, out, room);
    for (; *out; out++) if (*out >= 'A' && *out <= 'Z') *out += 'a' - 'A';
}

static int s_hero(const char* id)
{
    char have[32];
    if (strncmp(id, "hero:", 5)) return -1;
    for (int i = 0; i < LOOK_HEROES; i++) { s_id(HEROES[i], have, sizeof have); if (!strcmp(id + 5, have)) return i; }
    return -1;
}

static void s_specials(const J* battle)
{
    static const char* const names[S_SPECIALS] = {"mega", "zmove", "dynamax"};
    const J* rules = j_get(battle, "rules");
    for (int k = 0; k < S_SPECIALS; k++) { const J* rule = j_get(rules, names[k]); sb.rules[k] = !rule || rule->n != 0; }
    for (int side = 0; side < 2; side++) {
        const J* only = j_at(j_get(battle, "special"), side);
        const int named = only && only->t == JOBJ;
        HBuf b = {0};
        for (int k = 0; k < S_SPECIALS; k++) {
            const J* list = named ? j_get(only, names[k]) : NULL;
            u32 bits = named ? 0 : (1u << H_TEAM) - 1;
            for (const J* v = list && list->t == JARR ? list->first : NULL; v; v = v->next) if (v->t == JNUM && v->n >= 0 && v->n < H_TEAM) bits |= 1u << (int)v->n;
            sb.may[side][k] = sb.rules[k] ? (u8)bits : 0;
            hb_printf(&b, "%s\"%s\":[", k ? "," : "{", names[k]);
            for (int i = 0, n = 0; i < H_TEAM; i++) if (bits >> i & 1) hb_printf(&b, "%s%d", n++ ? "," : "", i);
            hb_add(&b, "]", 1);
        }
        hb_add(&b, "}", 1);
        snprintf(sb.special[side], sizeof sb.special[side], "%s", named ? b.p : "null");
        hb_free(&b);
    }
    controls_allow(sb.rules[S_MEGA], sb.rules[S_ZMOVE], sb.rules[S_DYNAMAX]);
    controls_may = s_menu_may;
}

#include "sim_look.inc"

/* what the page or the room calls a start: 1 when the battle is on its way, 0 when it was refused (the error is said) */
static int s_start(const J* battle, int behind)
{
    static const char* const kinds[] = {[S_CPU] = "cpu", [S_HUMAN] = "human", [S_REMOTE] = "remote", [S_PORT] = "port"};
    sb.asked = behind ? "demo" : "start";
    if (!battle || battle->t != JOBJ) { h_error("start", "a battle is needed"); return 0; }
    int sides[2] = {S_HUMAN, S_CPU};
    for (int side = 0; side < 2; side++) {
        const J* v = j_at(j_get(battle, "sides"), side);
        for (int k = 0; v && v->t == JSTR && k < (orre_test_port() ? 4 : 3); k++) if (!strcmp(v->s, kinds[k])) sides[side] = k;
    }
    h_start(battle);
    if (!hs.want_start) return 0;
    sb.behind = behind;
    sb.leaves = 0;
    snprintf(sb.tag, sizeof sb.tag, "%s", behind ? "demo" : j_str(battle, "tag") ? j_str(battle, "tag") : "free");
    for (int side = 0; side < 2; side++) {
        const J *who = j_at(j_get(battle, "trainers"), side), *level = j_at(j_get(battle, "level"), side), *team = j_at(j_get(battle, "teams"), side);
        sb.sides[side] = behind ? S_CPU : sides[side];
        sb.level[side] = level && level->t == JNUM ? (int)level->n : 1;
        snprintf(sb.trainers[side], sizeof sb.trainers[side], "%s", who && who->t == JSTR && who->s[0] ? who->s : side ? "hero:wes" : "hero:michael");
        for (int k = 0; k < hs.team_n[side]; k++) {
            const J* species = j_get(j_at(team, k), "species");
            HBuf b = {0};
            if (species && species->t == JSTR) hb_str(&b, species->s); else hb_printf(&b, "%d", species ? (int)species->n : 0);
            snprintf(sb.species[side][k], sizeof sb.species[side][k], "%s", b.n < sizeof sb.species[side][k] ? b.p : "null");
            hb_free(&b);
        }
    }
    s_specials(battle);
    s_think_anew();
    o.rules.turn = (int)j_num(j_get(battle, "rules"), "turnSeconds", 0);
    sb.reason = "won";
    colo_volume_hush(behind);
    colo_battle_pace(behind);
    if (!strcmp(sb.tag, "online")) n_begin(battle);
    s_say_battle("battle_loading");
    return 1;
}
static int sim_start(const J* battle) { return s_start(battle, 0); }

/* ---- a battle behind the page ---- */

static int s_battle(void) { return hs.in_battle || hs.want_start || hs.setting_up; }   /* one loads, runs or ends */
static int s_behind(void) { return hs.in_battle && sb.behind; }
/* what the game's code asks of it (patches/series-xd/971) */
int colo_online_windowless(void) { return s_behind(); }
int colo_online_keeps_music(void) { return s_behind() && !sb.own_music; }

/* The battle is left: a draw, and what is still to come up to its own end goes by unseen. */
static void s_leave(void)
{
    if (!s_battle() || sb.leaves) return;
    sb.leaves = 1;
    sb.reason = "left";
    colo_battle_pace(2);
}
/* each retrace while it does */
static void s_leaving(void)
{
    if (!sb.leaves || !o.fighting || hs.ended) return;
    if (!fightGetFightResultId()) fightSetFightResultId(RESULT_DRAW);
    for (int i = 0; i < hs.nreq; i++) if (!hs.req[i].answered && !hs.req[i].applied) h_auto_answer(&hs.req[i]);
}
/* 1: a command that starts a battle has to wait until the one behind the page has gone */
static int s_waits(const char* line)
{
    if (!s_battle() || !sb.behind) return 0;
    free(sb.next);
    sb.next = strdup(line);
    s_leave();
    return 1;
}

/* ---- what the page is told ---- */

/* The menu's page was lost, and a new one comes up (sim_window.m) that knows nothing of what went on. A battle goes on without a
 * pause until the new page has taken it over: it is given the battle as if it had asked for it, with a command of its own. What two
 * players have agreed on in a room is gone with the page, so the room is left, after a battle that still runs. */
static void s_pause(int on, int controller);
static void s_page_lost(void)
{
    s_pause(0, 0);
    sb.lost = 1;
    if (n_on() && !s_battle()) n_goodbye();
}
static void s_hand_over(void)
{
    if (n_on()) return;
    if (!s_battle() || sb.behind || !sb.battle) { sb.lost = 0; return; }
    HBuf b = {0};
    hb_printf(&b, "Core.once('page_ready', () => UI.fight((");
    hb_add(&b, sb.battle, strlen(sb.battle));
    hb_printf(&b, ").battle, { cmd: 'again' }));");
    orre_page_event(b.p, b.n);
    hb_free(&b);
}
static void s_again(void)
{
    sb.lost = 0;
    if (s_battle() && !sb.behind) s_say_battle("battle_start");
    else h_error("start", "the battle is over");
}

static void s_hello(void)
{
    HBuf b = {0};
    h_arenas();
    hb_printf(&b, "{\"ev\":\"hello\",\"version\":\"%s\",\"online\":%s,\"arenas\":[", ORRE_SIM_VERSION, n_on() && !sb.lost ? "true" : "false");
    for (int i = 0; i < hs.narenas; i++) { if (i) hb_add(&b, ",", 1); h_arena_json(&b, hs.arenas[i]); }
    hb_add(&b, "],\"trainers\":[", 14);
    sim_looks(&b);
    char* saved = orre_saved();
    hb_add(&b, "],\"save\":", 9); hb_add(&b, saved, strlen(saved));
    free(saved);
    hb_printf(&b, ",\"settings\":{\"musicVolume\":%d,\"soundVolume\":%d,\"battleSpeed\":%g,\"fullscreen\":%s},\"pads\":%d}", colo_settings_value("volumeMusic") * S_VOLUME_STEP,
              colo_settings_value("volumeEffects") * S_VOLUME_STEP, colo_battle_speed_setting() / 10.0, colo_settings_value("fullscreen") > 0 ? "true" : "false", colo_pads_connected());
    sim_event(&b);
    sb.pads = colo_pads_connected();
    if (!sb.lost) n_hello();
    s_say(s_battle() && !sb.behind ? "loading" : "idle");
    if (sb.lost) s_hand_over();
}

/* a controller has been plugged in or taken out */
static void s_pads(void)
{
    const int now = colo_pads_connected();
    if (now == sb.pads) return;
    sb.pads = now;
    HBuf b = {0};
    hb_printf(&b, "{\"ev\":\"pads\",\"pads\":%d}", now);
    sim_event(&b);
}

/* The name over a person's battle menu (menuFight.cpp): with two people at this Mac also whose Pokemon it is. */
gptr colo_online_whose(gptr name)
{
    enum { OWNER = 10, MOST = OWNER + 3 + 32 };
    static gptr text;
    static int side;
    if (!name || !orre_two_people()) return name;
    if (hs.menu_side >= 0) side = hs.menu_side;
    if (!text) text = colo_low_alloc(2 * (MOST + 1));
    u32 n = 0;
    for (const char* c = o.names[side]; *c && n < OWNER; c++) wr16(text + 2 * n++, (u8)*c);
    for (const char* c = "'s "; *c; c++) wr16(text + 2 * n++, (u8)*c);
    for (u32 i = 0; n < MOST && rd16(name + 2 * i); i++) wr16(text + 2 * n++, rd16(name + 2 * i));
    wr16(text + 2 * n, 0);
    return text;
}

/* ---- the battle's course ---- */

/* A battle begins while VS MODE's own floor is still there, and its first pictures would show it: the page stays, and is not told
 * yet, until that floor has gone, which is under the game's own way into a battle. now: it is over already. */
enum { S_LONGEST_WAY = 2 };   /* seconds */
static void s_begins(HBuf* event)
{
    hb_free(&sb.opening);
    sb.opening = *event;
    sb.menu_floor = GSfloorGetCurrent();
    sb.opens_at = s_clock() + S_LONGEST_WAY;
}
static void s_opens(int now)
{
    if (!sb.opening.n || (!now && GSfloorGetCurrent() == sb.menu_floor && s_clock() < sb.opens_at)) return;
    sim_event(&sb.opening);
    if (now || sb.behind) return;
    orre_in_battle = 1;
    orre_page_show(0);
}

/* both teams as they are, each in the order it was given */
static void s_party(HBuf* b)
{
    hb_add(b, "[", 1);
    for (int side = 0; side < 2; side++) {
        const gptr trainer = trainer_of(side);
        int n = 0;
        hb_add(b, side ? ",[" : "[", side ? 2 : 1);
        for (int entry = 0; entry < hs.team_n[side]; entry++) for (u32 pos = 0; pos < TEAM; pos++) {
            const gptr fp = h_party(trainer, pos), own = fp && h_entry(trainer, fp) == entry ? fightPokemonGetPokemonPtr(fp) : 0;
            if (!own) continue;
            const gptr fop = h_out_of(trainer, fp), live = fop ? fightOutPokemonGetPokemonPtr(fop) : 0, p = live && (pokemonCheckValid(live) & 0xFF) ? live : own;
            const char* status = h_status(pokemonGetJoutaiDataId(p));
            u32 hp = pokemon_GetHp(p) & 0xFFFF, most = pokemon_GetMaxHp(p) & 0xFFFF, turns, base = 0;
            int gmax;
            if (fop && most && colo_bridge_dynamax_on() && colo_bridge_dynamax_state(fop, &turns, &gmax, &base) && base) { hp = (hp * base + most - 1) / most; most = base; }
            hb_printf(b, "%s{\"entry\":%d,\"species\":%s,\"hp\":%u,\"max\":%u,\"status\":", n++ ? "," : "", entry, sb.species[side][entry], hp, most);
            if (strcmp(status, "none")) hb_str(b, status); else hb_add(b, "null", 4);
            hb_add(b, "}", 1);
        }
        hb_add(b, "]", 1);
    }
    hb_add(b, "]", 1);
}

/* it is decided (the driver's look at each retrace) */
static void s_ended(int winner, int forfeit, const int left[2])
{
    sb.turns = hs.turn_seen;
    sb.left[0] = left[0]; sb.left[1] = left[1];
    sb.winner = sb.leaves ? -1 : winner;
    if (!sb.leaves) sb.reason = forfeit >= 0 ? "forfeit" : o.time_up ? "time" : winner < 0 ? "draw" : "won";
    hb_cut(&sb.party, 0);
    s_party(&sb.party);
    orre_in_battle = 0;
}

/* it has ended, and the game's own ending has been shown */
static void s_over(void)
{
    if (!hs.in_battle) return;
    hs.in_battle = 0;
    orre_in_battle = 0;
    sb.paused = 0;
    colo_battle_pace(0);
    colo_volume_hush(0);
    if (n_battle()) n_over(sb.winner, sb.reason);
    HBuf b = {0};
    hb_add(&b, "{\"ev\":\"battle_over\",\"tag\":", 26); hb_str(&b, sb.tag);
    if (sb.winner < 0) hb_add(&b, ",\"winner\":null", 14); else hb_printf(&b, ",\"winner\":%d", sb.winner);
    hb_printf(&b, ",\"reason\":\"%s\",\"turns\":%d,\"left\":[%d,%d],\"party\":%s}", sb.reason, sb.turns, sb.left[0], sb.left[1], sb.party.n ? sb.party.p : "[[],[]]");
    sim_event(&b);
    sb.behind = sb.leaves = 0;
    orre_page_show(1);
    if (sb.lost && n_on()) n_goodbye();
}

/* ---- the menu's music and sounds ---- */

/* While no real battle runs. From the loops that wait for something: a song's start waits for the one before it. */
static u32 s_song(void)
{
    if (sb.music >= rd32(rd32(S_SOUNDS))) sb.music = 0;
    return sb.music ? sb.music : SOUND_VS_MENU;
}
static void s_play(u32 song) { sb.own_music = 1; soundOpenPlay(song, 1000, 0xFF); sb.own_music = 0; }

/* where the game stands in the menu and waits for a battle */
static void s_music(void) { if (soundGetBGMID() != s_song()) s_play(s_song()); }

/* Once a frame, beside a battle that plays behind the menu. Before another song soundOpenPlay lets the old one fade out and waits for
 * that, which a frame cannot: so the old one is faded out and closed here first. */
static void s_music_behind(void)
{
    enum { FADE_MS = 50 };
    static double ends;
    const u32 old = soundGetBGMID();
    if (!s_behind() || old == s_song()) { ends = 0; return; }
    const s32 status = old && old != ~0u ? GSsndGetStatus(old) : 0;
    if (status > 0 && status < 4) {   /* (it plays) */
        if (!ends) { GSsndSetOriginalVolume(old, FADE_MS, 0); ends = s_clock() + 2 * FADE_MS / 1e3; }
        if (s_clock() < ends) return;
        GSsndClose(old);
    }
    ends = 0;
    s_play(s_song());
}

static void s_sound(const char* name)
{
    static const struct { const char* name; u8 id; } sounds[] = {{"move", 0x10}, {"ok", 0x11}, {"back", 0x12}, {"error", 0x13}, {"start", 0x14}};
    for (unsigned i = 0; name && i < sizeof sounds / sizeof sounds[0]; i++)
        if (!strcmp(name, sounds[i].name) && sb.nsounds < (int)sizeof sb.sounds) { sb.sounds[sb.nsounds++] = sounds[i].id; return; }
}

/* Once a frame, in the game's main loop, where its own menus make their sounds too (host/xd/presence.c). A paused battle stands
 * still here, its last picture on the screen, while the page and the sound go on. */
void orre_frame(void)
{
    extern void GSsndPlayNow(u16 id);
    extern void colo_snd_loud(u32 id), colo_clock_hold(int on), colo_poll(void), orre_pads(void);
    for (;;) {
        for (int i = 0; i < sb.nsounds; i++) { GSsndPlayNow(sb.sounds[i]); colo_snd_loud(sb.sounds[i]); }
        sb.nsounds = 0;
        s_music_behind();
        const int stands = sb.paused && !n_battle();
        colo_clock_hold(stands);
        if (!stands) return;
        for (int i = 0; i < 4; i++) { usleep(3000); colo_poll(); }
        orre_pads();
        h_pump();
    }
}

/* ---- the commands ---- */

static void s_quit(void)
{
    extern void GXPC_Shutdown(void);
    colo_log("sim: closed from the menu\n");
    fflush(NULL);
    GXPC_Shutdown();
    _exit(0);
}

static void s_pause(int on, int controller)
{
    if (sb.paused == on || (on && (!orre_in_battle || sb.lost))) return;
    sb.paused = on;
    sb.pauser = controller;
    orre_in_battle = !on;
    orre_page_show(on);
    if (!n_battle()) colo_volume_hush(on);
    if (on) s_say("pause");
}

/* Given up in the pause screen: the person's side does it, of two people here the one who paused, or whose menu is open. A battle
 * that is only watched is left. */
static void s_give_up(void)
{
    if (!hs.in_battle || hs.ended || sb.behind) return;
    const int pauser = sb.pauser;
    s_pause(0, 0);
    if (n_forfeit()) return;
    if (!s_human(0) && !s_human(1)) { orre_page_show(1); s_leave(); }
    else h_forfeit(!s_human(0) ? 1 : !s_human(1) ? 0 : orre_second_pad() ? pauser : hs.menu_side > 0);
}

static void s_setting(const char* key, const J* value)
{
    if (!key || !value) return;
    const double v = value->n;
    if (!strcmp(key, "musicVolume")) colo_settings_change("volumeMusic", (int)(v / S_VOLUME_STEP + 0.5));
    else if (!strcmp(key, "soundVolume")) colo_settings_change("volumeEffects", (int)(v / S_VOLUME_STEP + 0.5));
    else if (!strcmp(key, "battleSpeed")) colo_battle_speed_set(value->t == JSTR && !strcmp(value->s, "skip") ? -1 : (int)(v * 10 + 0.5));
    else if (!strcmp(key, "fullscreen")) colo_settings_change("fullscreen", v != 0);
    else h_error("setting", "this setting is not known");
}

/* a test's own commands (the page has no use for them) */
static int s_test_command(const char* cmd, const J* c)
{
    if (!orre_test_port()) return 0;
    if (!strcmp(cmd, "press")) {
        if (!orre_press((int)j_num(c, "port", 0), j_str(c, "button") ? j_str(c, "button") : "", (int)j_num(c, "reads", 0))) h_error("press", "no such button, or too many at once");
    } else if (!strcmp(cmd, "screen")) { if (j_str(c, "file")) GXPC_CaptureNext(j_str(c, "file")); }
    else if (!strcmp(cmd, "choose")) h_choose(c);
    else if (!strcmp(cmd, "state")) h_resend();
    else if (!strcmp(cmd, "table")) h_table(j_str(c, "what") ? j_str(c, "what") : "");
    else return 0;
    return 1;
}

static void s_command(const J* c, const char* line)
{
    const char* cmd = j_str(c, "cmd");
    if (!cmd) return;
    if (!strcmp(cmd, "ready")) s_hello();
    else if (!strcmp(cmd, "start")) { if (!s_waits(line) && sim_start(j_get(c, "battle"))) { free(sb.battle); sb.battle = strdup(line); sb.lost = 0; } }
    else if (!strcmp(cmd, "page_lost")) s_page_lost();
    else if (!strcmp(cmd, "again")) s_again();
    else if (!strcmp(cmd, "demo")) {
        const J* battle = j_get(c, "battle");
        if (battle && battle->t == JOBJ) { if (!s_waits(line)) s_start(battle, 1); }
        else { free(sb.next); sb.next = NULL; if (sb.behind) s_leave(); }
    }
    else if (!strcmp(cmd, "pause")) s_pause(1, (int)j_num(c, "port", 0));
    else if (!strcmp(cmd, "resume")) s_pause(0, 0);
    else if (!strcmp(cmd, "forfeit")) s_give_up();
    else if (!strcmp(cmd, "sound")) s_sound(j_str(c, "name"));
    else if (!strcmp(cmd, "music")) sb.music = (u32)j_num(c, "id", 0);
    else if (!strcmp(cmd, "setting")) s_setting(j_str(c, "key"), j_get(c, "value"));
    else if (!strcmp(cmd, "quit")) s_quit();
    else if (!strcmp(cmd, "go") && s_waits(line)) return;
    else if (!n_command(cmd, c) && !s_test_command(cmd, c)) h_error(cmd, "this command is not known");
}

static void s_line(char* line)
{
    const J* c = j_parse(line);
    if (c) s_command(c, line);
    free(line);
}

/* Each retrace, and in every loop that waits: the commands that have come. (A retrace can fall into any of the game's calls,
 * also into one that a command makes: only the outermost takes commands.) */
static void h_pump(void)
{
    static int busy;
    if (busy || !sb.there) return;
    busy = 1;
    n_pump();
    s_pads();
    s_opens(0);
    s_thoughts();
    if (sb.next && !s_battle()) { char* line = sb.next; sb.next = NULL; s_line(line); }
    for (char* line; (line = orre_next_command()); ) s_line(line);
    s_leaving();
    busy = 0;
}
