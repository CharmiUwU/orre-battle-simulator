/* What the battle's code asks of the newest games' rules before their file comes (host/rules_abilities.inc): part of host/gen4.c.
 *
 * The abilities themselves are always there. What the newest games changed about older ones (Inner Focus against Intimidate, a
 * Quick Claw in Trick Room, an ability that starts as it is swapped in, a Charge that lasts until it is used) goes with
 * generation 7's abilities, and COLO_NEW_RULES=0 leaves it out. */

/* their script sub-operations (0xFF, X7_FIRST, one of these, its operands) */
enum { R9_FIRST = 0xD0, R9_SUN_USER = R9_FIRST, R9_SUNLIGHT, R9_WEATHER_BALL, R9_FAILED, R9_LAST };

static int r9_on(void);
static void r9_battle_start(void);
static void r9_build_scripts(void);
static int r9_command(u32 pc);
/* the weather a Pokemon's own moves are used in (Mega Sol) */
static u32 r9a_weather(gptr user);
static gptr r9a_old_effect(u32 effect);
/* Neutralizing Gas, and abilities that start again or only now */
static int r9a_gassed(gptr out, u32 ability);
static void r9a_gas_enters(gptr* order, int n);
static void r9a_pass_starts(gptr* order, int n);
static void r9a_changed_abilities(void);
static void r9a_switch_out(gptr out);
static void r9a_comes_out(gptr out);
/* as it comes out */
static void r9a_starts(gptr out, u32 ability);
static void r9a_appear_late(gptr* order, int n);
/* a stat that is not lowered, or lowered by Intimidate */
static void r9a_intimidates(int now);
static int r9a_stat_kept(gptr target, int delta, u32 stat, int own, int broken);
static void r9a_stat_fell(gptr target);
/* a hit */
static gptr r9a_absorb(const Battler* a, const Battler* d, u32 type, int pp_used);
static int r9a_hit_taken(gptr attacker, gptr defender, u32 ability, u32 move);
static int r9a_touched(gptr attacker, gptr defender);
static int r9a_keen_eyed(u32 ability);
static void r9a_status_put(gptr out, u32 joutai);
/* a move, a turn */
static int r9_failed(void);   /* (this move said that it failed) */
static void r9a_move_starts(gptr attacker);
static void r9a_move_ends(gptr attacker);
static void r9a_turn_end(gptr out);
static void r9a_field(void);
static void r9a_tailwind(int side);
static void r9a_berry_eaten(gptr out, u32 item);
static int r9a_order(const Battler* b, u32 move, int quick, int lag);
static void r9a_keeps_order(gptr out, int first);
/* Commander: in its partner's mouth; one of the two, which cannot go back */
static int r9a_commanding(gptr out);
static int r9a_commander_pair(gptr out);
static int r9a_drag_kept(gptr out);   /* (not dragged out, and said: Guard Dog, one of that pair) */
/* snow, the newest games' hail: the hail to the game and to everything that asks for the weather */
static int r9_snow_lies(void);      /* (on the field) */
static int r9_snowing(void);        /* (and felt: no Cloud Nine about) */
static void r9_snow_starts(gptr out, u32 key);
static void r9_weather_starts(void);   /* (another weather, or hail itself: no snow any more) */
static gptr r9_snow_script(int goes_on);   /* (0: it does not snow) */
/* the moves of generations 8 and 9 (host/rules_moves.inc) */
static void g6a_change(gptr out, u32 stat, int by, int own);   /* (host/gen6_abilities.inc; own 0: a foe lowers it) */
static int r9m_on(void);
static const G6Move* r9m_data(u32 n);
static u32 r9m_marks(u32 n);
static gptr r9m_effect_script(u32 effect);
static int r9m_effect_thaws(u32 effect);
static int r9m_charging(gptr attacker, u32 effect);
static void r9m_build_scripts(void);
static int r9m_command(u32 pc);
static int r9m_has_count(u32 move);
static u32 r9m_hits(gptr attacker, u32 move);
static int r9m_foretold(u32 n);
static u32 r9m_power(gptr attacker, gptr defender, u32 n, u32 power);
static u32 r9m_power_mul(const Battler* a, const Battler* d, u32 move, u32 type);
static void r9m_stats(const Battler* a, u32 move, u32* attack, int* astage);
static u32 r9m_type(gptr attacker, u32 n, u32 type);
static u32 r9m_category(u32 n, u32 category);
static void r9m_taken(gptr attacker, u32 move);   /* (an ability of its target has taken it) */
static u32 r9m_bind_message(u32 move);   /* (0: none of its own) */
static int late_dusted(gptr attacker, gptr defender);   /* (its added effect stays away from the target) */
static u32 r9m_effectiveness(gptr target, u32 type, u32 e);
static u32 r9m_accuracy(gptr attacker, u32 n);
static int r9m_priority(gptr out, u32 move);
static int r9m_steams(const Battler* a, u32 move);
static int r9m_tracks(u32 move);
static int r9m_twice(gptr out, u32 move);
static int r9m_guard(u32 n);
static int r9m_guard_lets_status(u32 kind);
static void r9m_guard_answers(gptr attacker, gptr holder, u32 kind);
enum { N_HOWL = 336, N_DEFOG = 432 };   /* (since generation 8 the partner howls too, and the terrain goes with the fog) */
static void r9m_costs(u32 n);
static void r9m_spun(gptr attacker);
static void r9m_busted(gptr out);
static void r9m_move_starts(gptr attacker, u32 move);
static void r9m_move_ends(gptr attacker);
static void r9m_stat_moved(gptr out, int by);
static void r9m_hit_taken(gptr attacker, gptr defender);
static void r9m_turn_end(gptr out);
static void r9m_gone(gptr out);
/* what these take from files that come later */
static int g6a_poison_takes(gptr target);         /* (whether poison that no move brings takes: host/gen6_abilities.inc) */
static int g9_status_move(u32 move);              /* (host/gen9_abilities.inc) */
static void g8d_stat(gptr who, u32 stat, int by);   /* (a stat changed, a status given by a script: host/gen8_dynamax.inc) */
static int g8d_added_takes(gptr who, u32 effect);
static void g8d_added(gptr who, u32 effect);
static int g8d_cures(gptr out);
static void g8d_loses_pp(gptr out, u32 n);
static void g8d_say(gptr out, u32 key);
static void r9m_let_go(gptr out);
