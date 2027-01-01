/* Any trainer of the disc in the Z-Move dances and the Dynamax throw (included by xd_throw.inc). Their files have poses for the skeletons
 * of Michael and Wes only. Wes's are laid on the trainer's own joints here: each part of the body turns in model space as the same part of
 * his turns from rest, hands and feet go where his are, and the arms and legs between are bent to reach them. Only the matrices of a draw
 * are changed and put back after it.
 * What this needs of a body is read from its battle file when it begins to dance: where its joints are at rest. Which of them are the hips,
 * the chest, the head and the limbs is the list below. Which model a side has, host/xd/sim_look.inc knows.
 * COLO_TRAINER_BODIES=0: only Michael, Wes and the converted trainers (xd_masters.inc) dance; the others keep the moves' older build-ups. */
enum { TR_JOINTS = 160, TR_ROLES = 15 };
enum { TR_HIPS, TR_CHEST, TR_HEAD, TR_LEFT, TR_RIGHT = 6, TR_LEGS = 9 };      /* a limb is three joints from its root to its end: left arm, right arm, left leg, right leg */
/* The names of models that are built alike | hips, chest, head | arms | legs. Zeroes: a base without legs. Left is the side of positive x. */
static const struct { const char *models; u8 at[TR_ROLES]; } TR_BODY[] = {
    {"agb_f_a1", {4, 6, 14, 8, 9, 10, 25, 26, 27, 33, 34, 36, 39, 40, 42}},
    {"agb_m_a1", {4, 6, 15, 9, 10, 11, 20, 21, 22, 28, 29, 31, 34, 35, 37}},
    {"agent1_f_0101", {10, 13, 27, 18, 19, 21, 38, 39, 41, 55, 56, 58, 49, 50, 52}},
    {"agent1_m_0101 hexa_0101 hexa_1101 hexa_2101 hexa_3101 hexa_4101 hexa_5101", {10, 13, 26, 18, 19, 21, 43, 44, 46, 60, 61, 63, 54, 55, 57}},
    {"agent2_m_0101", {10, 13, 26, 18, 19, 21, 37, 38, 40, 54, 55, 57, 48, 49, 51}},
    {"agent3_m_0101", {10, 13, 27, 18, 19, 21, 40, 41, 43, 58, 59, 61, 52, 53, 55}},
    {"agent_f_a1", {4, 6, 14, 8, 9, 10, 29, 30, 31, 36, 37, 39, 42, 43, 45}},
    {"agent_m_a1 agent_m_a2 agent_m_a3 agent_m_a4 agent_m_a5 agent_m_a6", {4, 6, 14, 8, 9, 10, 21, 22, 23, 29, 30, 32, 35, 36, 38}},
    {"akami_f_a1", {4, 6, 17, 11, 12, 13, 28, 29, 30, 37, 38, 40, 43, 44, 46}},
    {"akami_m_a1", {8, 10, 19, 13, 14, 15, 24, 25, 26, 31, 32, 34, 37, 38, 40}},
    {"ardos_0101", {10, 11, 27, 16, 17, 19, 44, 45, 47, 65, 66, 68, 58, 59, 61}},
    {"baba1_0101 ojisan1_0101 research2_0101 snatchdan_0101 snatchdan_1101", {10, 11, 24, 16, 17, 19, 28, 29, 31, 45, 46, 48, 39, 40, 42}},
    {"baba_a_a1", {18, 19, 20, 21, 22, 23, 24, 25, 26, 9, 10, 12, 14, 15, 17}},
    {"battleyama_a1", {4, 6, 14, 8, 9, 10, 22, 23, 24, 33, 34, 36, 39, 40, 42}},
    {"bigboss_0101", {15, 16, 39, 23, 26, 30, 61, 64, 68, 83, 84, 86, 77, 78, 80}},
    {"bigboss_1101", {7, 8, 21, 13, 14, 16, 41, 42, 44, 50, 51, 52, 53, 54, 55}},
    {"boss555_a1", {4, 6, 15, 8, 9, 10, 22, 23, 24, 29, 30, 32, 35, 36, 38}},
    {"boss777_a1", {6, 8, 18, 10, 11, 12, 29, 30, 31, 0, 0, 0, 0, 0, 0}},
    {"boss999_a1", {4, 6, 14, 8, 9, 10, 35, 36, 37, 42, 43, 45, 61, 62, 64}},
    {"boss_s_a1", {4, 6, 17, 11, 12, 13, 35, 36, 37, 42, 43, 45, 48, 49, 51}},
    {"caster_a_0101 gyma_m_1101 ippan_f_0101 thief_m_1101 trainer_m_0101", {10, 11, 24, 16, 17, 19, 36, 37, 39, 53, 54, 56, 47, 48, 50}},
    {"caster_a_a1", {8, 10, 18, 12, 13, 14, 22, 23, 24, 29, 30, 32, 35, 36, 38}},
    {"eldes_0101", {10, 11, 27, 16, 17, 19, 40, 41, 43, 61, 62, 64, 54, 55, 57}},
    {"gaderi_0101", {15, 17, 32, 24, 25, 27, 40, 41, 43, 57, 58, 60, 51, 52, 54}},
    {"gba_emr_f_0101 gba_rs_f_0101", {10, 12, 25, 17, 18, 20, 38, 39, 41, 55, 56, 58, 49, 50, 52}},
    {"gba_emr_m_0101 gba_fl_m_0101 gba_rs_m_0101", {10, 11, 25, 17, 18, 20, 32, 33, 35, 49, 50, 52, 43, 44, 46}},
    {"gba_fl_f_0101", {10, 11, 27, 19, 20, 22, 39, 40, 42, 56, 57, 59, 50, 51, 53}},
    {"geinin_a1", {4, 6, 15, 8, 9, 10, 22, 23, 24, 30, 31, 33, 36, 37, 39}},
    {"gonza_0101", {10, 12, 28, 20, 21, 23, 57, 58, 60, 74, 75, 77, 68, 69, 71}},
    {"grandpa_a1 grandpa_a2 grandpa_a3", {4, 6, 15, 8, 9, 10, 28, 29, 30, 43, 44, 46, 49, 50, 52}},
    {"gym_a_a1", {4, 6, 14, 8, 9, 10, 21, 22, 23, 33, 34, 36, 39, 40, 42}},
    {"gym_a_a2 gym_a_a3 gym_a_a4", {8, 10, 18, 12, 13, 14, 22, 23, 24, 34, 35, 37, 40, 41, 43}},
    {"gym_b_a1 gym_b_a2 gym_b_a3", {4, 6, 14, 8, 9, 10, 18, 19, 20, 29, 30, 32, 35, 36, 38}},
    {"gym_c_a1", {4, 6, 14, 8, 9, 10, 33, 34, 35, 48, 49, 51, 54, 55, 57}},
    {"gym_c_a2", {4, 6, 14, 8, 9, 10, 29, 30, 31, 44, 45, 47, 50, 51, 53}},
    {"gym_f_0101", {10, 11, 24, 16, 17, 19, 46, 47, 49, 63, 64, 66, 57, 58, 60}},
    {"gym_f_1101", {10, 11, 24, 16, 17, 19, 38, 39, 41, 55, 56, 58, 49, 50, 52}},
    {"gyma_m_2101 gyma_m_3101", {10, 11, 24, 16, 17, 19, 37, 38, 40, 54, 55, 57, 48, 49, 51}},
    {"hizuki_a1", {4, 6, 24, 18, 19, 20, 37, 38, 39, 43, 44, 46, 49, 50, 52}},
    {"hunter_f_a1 hunter_f_a2 hunter_f_a3", {8, 10, 18, 12, 13, 14, 26, 27, 28, 35, 36, 38, 41, 42, 44}},
    {"hunter_m_0101", {10, 13, 27, 19, 20, 22, 33, 34, 36, 50, 51, 53, 44, 45, 47}},
    {"hunter_m_a1 hunter_m_a2", {8, 10, 18, 12, 13, 14, 25, 26, 27, 33, 34, 36, 39, 40, 42}},
    {"hunter_m_a3", {8, 10, 18, 12, 13, 14, 20, 21, 22, 27, 28, 30, 33, 34, 36}},
    {"ippan_f_a1", {5, 7, 16, 9, 10, 11, 24, 25, 26, 32, 33, 35, 38, 39, 41}},
    {"ippan_m_0101", {10, 11, 24, 16, 17, 19, 40, 41, 43, 64, 65, 67, 58, 59, 61}},
    {"ippan_m_a1", {6, 8, 16, 10, 11, 12, 18, 19, 20, 25, 26, 28, 31, 32, 34}},
    {"jiji1_0101", {10, 11, 24, 16, 17, 19, 29, 30, 32, 46, 47, 49, 40, 41, 43}},
    {"jiji2_0101", {10, 11, 24, 16, 17, 19, 32, 33, 35, 49, 50, 52, 43, 44, 46}},
    {"jiji_a_a1", {16, 18, 27, 20, 21, 22, 29, 30, 31, 5, 6, 8, 11, 12, 14}},
    {"ken_a1", {23, 25, 34, 27, 28, 29, 40, 41, 42, 47, 48, 50, 53, 54, 56}},
    {"kenkyuin_a1", {4, 6, 14, 8, 9, 10, 16, 17, 18, 23, 24, 26, 31, 32, 34}},
    {"klein_2101", {11, 12, 45, 37, 38, 40, 62, 63, 65, 78, 79, 81, 72, 73, 75}},
    {"logan_0101", {10, 11, 25, 16, 17, 19, 40, 41, 43, 68, 69, 71, 62, 63, 65}},
    {"mage_0101", {10, 11, 24, 16, 17, 19, 51, 52, 54, 68, 69, 71, 62, 63, 65}},
    {"mania_a1", {4, 6, 14, 8, 9, 10, 16, 17, 18, 25, 26, 28, 31, 32, 34}},
    {"mcgroudon_1101", {80, 85, 87, 105, 106, 108, 114, 115, 117, 0, 0, 0, 0, 0, 0}},
    {"mirrabo_0101", {10, 11, 24, 16, 17, 19, 40, 41, 43, 59, 60, 62, 53, 54, 56}},
    {"niku_f_0101 trainer_f_0101", {10, 11, 24, 16, 17, 19, 34, 35, 37, 51, 52, 54, 45, 46, 48}},
    {"niku_f_a1 rider_f_a1", {4, 6, 14, 8, 9, 10, 24, 25, 26, 31, 32, 34, 37, 38, 40}},
    {"niku_m_0101 niku_m_1101 worker_0101", {10, 11, 24, 16, 17, 19, 30, 31, 33, 47, 48, 50, 41, 42, 44}},
    {"niku_m_a1 niku_m_a2 niku_m_a3 niku_m_a4", {4, 6, 14, 8, 9, 10, 21, 22, 23, 28, 29, 31, 34, 35, 37}},
    {"obo_a1 obo_a4", {16, 18, 26, 20, 21, 22, 30, 31, 32, 5, 6, 8, 11, 12, 14}},
    {"ojisan_a1", {4, 6, 14, 8, 9, 10, 17, 18, 19, 24, 25, 27, 30, 31, 33}},
    {"ojo_a1", {16, 18, 26, 20, 21, 22, 32, 33, 34, 5, 6, 8, 11, 12, 14}},
    {"ojo_a4", {16, 18, 26, 20, 21, 22, 33, 34, 35, 5, 6, 8, 11, 12, 14}},
    {"rider_m_0101 willy_0101", {10, 12, 25, 17, 18, 20, 36, 37, 39, 53, 54, 56, 47, 48, 50}},
    {"rider_m_a1 rider_m_a2", {4, 6, 14, 8, 9, 10, 16, 17, 18, 24, 25, 27, 30, 31, 33}},
    {"rinto_0101", {16, 20, 36, 27, 28, 30, 59, 60, 62, 76, 77, 79, 70, 71, 73}},
    {"rinto_1101 rinto_1102", {14, 18, 38, 25, 26, 28, 69, 70, 72, 86, 87, 89, 80, 81, 83}},
    {"rinto_2101 rinto_2102", {13, 17, 33, 24, 25, 27, 64, 65, 67, 81, 82, 84, 75, 76, 78}},
    {"sailor1_0101", {10, 11, 24, 16, 17, 19, 40, 41, 43, 57, 58, 60, 51, 52, 54}},
    {"sailor2_0101", {10, 11, 25, 17, 18, 20, 38, 39, 41, 55, 56, 58, 49, 50, 52}},
    {"sailor2_1101", {11, 12, 25, 17, 18, 20, 38, 39, 41, 55, 56, 58, 49, 50, 52}},
    {"seigi_0101", {10, 11, 24, 16, 17, 19, 43, 44, 46, 60, 61, 63, 54, 55, 57}},
    {"sensei_a1 sport_f_a1", {4, 6, 16, 8, 9, 10, 23, 24, 25, 32, 33, 35, 38, 39, 41}},
    {"sityo_a1", {9, 11, 13, 30, 31, 32, 41, 42, 43, 48, 49, 51, 54, 55, 57}},
    {"snach_zako_a1", {8, 10, 18, 12, 13, 14, 24, 25, 26, 31, 32, 34, 37, 38, 40}},
    {"snach_zako_a2 snach_zako_a3", {8, 10, 22, 16, 17, 18, 24, 25, 26, 31, 32, 34, 37, 38, 40}},
    {"sport_m_a1", {4, 6, 16, 8, 9, 10, 19, 20, 21, 29, 30, 32, 35, 36, 38}},
    {"syotyou_a1", {4, 6, 19, 13, 14, 15, 25, 26, 27, 43, 44, 46, 49, 50, 52}},
    {"tessla_0101", {10, 15, 29, 21, 22, 24, 45, 46, 48, 62, 63, 65, 56, 57, 59}},
    {"thief_f_0101 thief_f_1101", {10, 11, 24, 16, 17, 19, 44, 45, 47, 61, 62, 64, 55, 56, 58}},
    {"thief_f_a1 thief_f_a2", {4, 6, 14, 8, 9, 10, 39, 40, 41, 49, 50, 52, 55, 56, 58}},
    {"thief_m_0101", {10, 11, 29, 21, 22, 24, 41, 42, 44, 58, 59, 61, 52, 53, 55}},
    {"thief_m_a1 thief_m_a3", {8, 10, 18, 12, 13, 14, 36, 37, 38, 43, 44, 46, 49, 50, 52}},
    {"thief_m_a2", {8, 10, 18, 12, 13, 14, 32, 33, 34, 39, 40, 42, 45, 46, 48}},
    {"traner_f_a1", {4, 6, 14, 8, 9, 10, 22, 23, 24, 29, 30, 32, 35, 36, 38}},
    {"traner_m_a1 worker_m_a1", {4, 6, 14, 8, 9, 10, 16, 17, 18, 23, 24, 26, 29, 30, 32}},
    {"warugaki_a1", {6, 8, 17, 10, 11, 12, 19, 20, 21, 26, 27, 29, 32, 33, 35}},
    {"wazzle_0101", {10, 11, 29, 20, 21, 23, 41, 42, 44, 59, 60, 62, 53, 54, 56}},
};
/* What a model has beside its body: a stick or a cane that hangs on a joint of its own is put away, both hands are needed; and how much wider
 * the shots of the trainer are filmed, for a second body, a large head-dress or broad shoulders. */
static const struct { const char *model; u8 stowed; f32 lens; } TR_MORE[] = {
    {"jiji_a_a1", 39, 0}, {"baba_a_a1", 3, 0}, {"geinin_a1", 45, 0}, {"bigboss_0101", 9, 1.24f}, {"bigboss_1101", 0, 1.28f},
    {"klein_2101", 0, 1.24f}, {"mcgroudon_1101", 0, 1.10f}, {"sityo_a1", 0, 1.16f}, {"boss555_a1", 0, 1.24f}, {"mirrabo_0101", 0, 1.24f},
    {"sailor2_0101", 0, 1.15f}, {"sailor2_1101", 0, 1.15f}, {"battleyama_a1", 0, 1.15f}, {"boss999_a1", 0, 1.15f},
};
/* Skirts and coats go with the legs, a wide step would come through them otherwise. These robes have room for any step, they hang from the hips alone. */
static const char TR_WIDE[] = "grandpa_a1 grandpa_a2 grandpa_a3 wazzle_0101";
#define TR_LENS 1.065f
/* klein_2101 is two people in one tree: the second one's joints, and the joint both of his halves hang from */
static const u8 TR_HELD[TR_ROLES] = {93, 96, 109, 101, 102, 104, 120, 121, 123, 137, 138, 140, 131, 132, 134};
enum { TR_HELD_ROOT = 83 };
/* mcgroudon_1101 is a machine with its pilot: the machine (all joints before his) stands behind him, its claws let down */
enum { TR_PILOT = 77, TR_PILOT_SHOWN = 78, TR_CLAW_LEFT = 14, TR_CLAW_RIGHT = 23 };
/* bigboss_1101 sits in a chair that turns with him: its joint and that of its foot */
enum { TR_CHAIR = 2, TR_CHAIR_FOOT = 3 };

typedef struct { f32 x, y, z; } TrVec;
typedef struct { TrVec col[3]; } TrTurn;
typedef struct { TrTurn turn; TrVec at; } TrDrive;                      /* how a part of the body turns, and where its joint is */
typedef struct { int parent, driver, shown, bound; f32 cloth[4], rest[12]; } TrJoint;      /* driver: the part it goes with, -1: stands still; shown: 1 put away, -1 shown; cloth: how much it goes with the left and the right thigh, the left and the right shin instead */
typedef struct {
    int count, bodies, seated, dressed;      /* count 0: nobody; seated: in the chair; dressed: in a skirt or a coat that goes with the legs */
    f32 lens, scale[2];
    const u8 *body[2];
    TrJoint joint[TR_JOINTS];
    gptr node[TR_JOINTS];
} TrActor;
static TrActor tr_max, tr_z;      /* who throws, who dances */
static struct { int ready; const u8 *role; f32 back[TR_ROLES][12], hips, shoulders, head, ankles; } tr_wes;      /* back: from his joints at rest */

static TrVec tr_col(const f32 *m, int c) { return (TrVec){m[c], m[4 + c], m[8 + c]}; }
static TrVec tr_plus(TrVec a, TrVec b) { return (TrVec){a.x + b.x, a.y + b.y, a.z + b.z}; }
static TrVec tr_minus(TrVec a, TrVec b) { return (TrVec){a.x - b.x, a.y - b.y, a.z - b.z}; }
static TrVec tr_mul(TrVec a, f32 f) { return (TrVec){a.x * f, a.y * f, a.z * f}; }
static f32 tr_dot(TrVec a, TrVec b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static TrVec tr_cross(TrVec a, TrVec b) { return (TrVec){a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static f32 tr_norm(TrVec a) { return sqrtf(tr_dot(a, a)); }
static TrVec tr_turned(TrTurn m, TrVec p) { return tr_plus(tr_mul(m.col[0], p.x), tr_plus(tr_mul(m.col[1], p.y), tr_mul(m.col[2], p.z))); }

/* ---- the body at rest, from its file ---- */

static u32 tr_be32(const u8 *p) { return (u32)p[0] << 24 | (u32)p[1] << 16 | (u32)p[2] << 8 | p[3]; }
static f32 tr_bef(const u8 *p) { const u32 v = tr_be32(p); f32 f; memcpy(&f, &v, 4); return f; }
static void tr_concat(f32 *o, const f32 *a, const f32 *b)
{
    f32 t[12];
    for (int r = 0; r < 3; r++) for (int c = 0; c < 4; c++) t[4 * r + c] = a[4 * r] * b[c] + a[4 * r + 1] * b[4 + c] + a[4 * r + 2] * b[8 + c] + (c == 3 ? a[4 * r + 3] : 0.f);
    memcpy(o, t, sizeof t);
}
static int tr_invert(f32 *o, const f32 *m)
{
    const TrVec x = tr_col(m, 0), y = tr_col(m, 1), z = tr_col(m, 2), at = tr_col(m, 3);
    TrVec row[3] = {tr_cross(y, z), tr_cross(z, x), tr_cross(x, y)};
    const f32 det = tr_dot(x, row[0]);
    if (!(fabsf(det) > 1e-20f)) return 0;
    for (int r = 0; r < 3; r++) { row[r] = tr_mul(row[r], 1.f / det); o[4 * r] = row[r].x; o[4 * r + 1] = row[r].y; o[4 * r + 2] = row[r].z; o[4 * r + 3] = -tr_dot(row[r], at); }
    return 1;
}
/* scale, then the turns about x, y and z, then the place */
static void tr_local(f32 *m, const f32 *turn, const f32 *scale, const f32 *at)
{
    const f32 sx = sinf(turn[0]), cx = cosf(turn[0]), sy = sinf(turn[1]), cy = cosf(turn[1]), sz = sinf(turn[2]), cz = cosf(turn[2]);
    const f32 t[9] = {cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz, cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz, -sy, sx * cy, cx * cy};
    for (int r = 0; r < 3; r++) { for (int c = 0; c < 3; c++) m[4 * r + c] = t[3 * r + c] * scale[c]; m[4 * r + 3] = at[r]; }
}
/* A joint and what hangs from it, then its next: in the order of the live tree. `d`: the file's data, places in it count from its start.
 * An eyepiece or a bag on a holder of its own is stored at the origin: `held` leads from there to where its holder is. */
static int tr_rest(TrJoint *joint, const u8 *d, u32 size, u32 at, int parent, int n, const f32 *held)
{
    while (at) {
        if (n >= TR_JOINTS || at > size - 0x40) return -1;
        TrJoint *j = &joint[n];
        const int here = n++;
        const u32 bound = tr_be32(d + at + 0x38);
        const f32 *from = held;
        f32 v[12], skin[12], moved[12];
        *j = (TrJoint){.parent = parent, .bound = bound != 0};
        for (int k = 0; k < 9; k++) v[k] = tr_bef(d + at + 0x14 + 4 * k);
        tr_local(j->rest, v, v + 3, v + 6);
        if (parent >= 0) tr_concat(j->rest, joint[parent].rest, j->rest);
        if (bound) {      /* (as the skin knows it; one that no skin hangs on stays as its parent has it) */
            if (bound > size - 48) return -1;
            for (int k = 0; k < 12; k++) v[k] = tr_bef(d + bound + 4 * k);
            if (!tr_invert(skin, v)) return -1;
            if (!from && parent >= 0 && !joint[parent].bound && tr_norm(tr_minus(tr_col(skin, 3), tr_col(j->rest, 3))) > 5.f) { tr_concat(moved, j->rest, v); from = moved; }
            if (from) tr_concat(j->rest, from, skin);
            else memcpy(j->rest, skin, sizeof skin);
        }
        for (int k = 0; k < 12; k++) if (!isfinite(j->rest[k])) return -1;
        n = tr_rest(joint, d, size, tr_be32(d + at + 8), here, n, from);
        if (n < 0) return -1;
        at = tr_be32(d + at + 0xC);
    }
    return n;
}
/* the joints of a model at rest: how many, 0 for a file that is not as it should be */
static int tr_read(const char *model, TrJoint *joint)
{
    extern u8 *colo_xd_only_model(const char *archive, u32 *size);      /* host/xd/pokespot.c */
    char path[48];
    u32 size = 0;
    snprintf(path, sizeof path, "/pkx_%s.fsys", model);
    u8 *pkx = colo_xd_only_model(path, &size);
    int n = 0;
    if (pkx && size > 0x100 && tr_be32(pkx + 16) <= 64) {      /* the head, a block for each motion, then the scene */
        const u32 at = ((0x84 + tr_be32(pkx + 16) * 0xD0 + 31) & ~31u) + ((tr_be32(pkx + 8) + 31) & ~31u);
        const u8 *scene = pkx + at, *d = scene + 0x20;
        if (at < size - 0x40 && tr_be32(scene + 4) <= size - at - 0x20) {
            const u32 data = tr_be32(scene + 4), names = 0x20 + data + 4 * tr_be32(scene + 8), known = tr_be32(scene + 12);      /* (after the data: its pointers, then what it calls things) */
            u32 p = names <= size - at - 8 && known ? tr_be32(scene + names) : data;      /* the scene */
            for (int k = 0; k < 3 && p <= data - 4; k++) p = tr_be32(d + p);      /* its models, the first of them, that one's joints */
            n = p && p <= data - 0x40 ? tr_rest(joint, d, data, p, -1, 0, NULL) : 0;
        }
    }
    free(pkx);
    return n > 0 ? n : 0;
}

/* ---- the body measured ---- */

static int tr_named(const char *models, const char *model)
{
    const size_t n = strlen(model);
    for (const char *s = models; (s = strstr(s, model)); s += n) if ((s == models || s[-1] == ' ') && (!s[n] || s[n] == ' ')) return 1;
    return 0;
}
static const u8 *tr_roles(const char *model)
{
    for (size_t i = 0; i < sizeof TR_BODY / sizeof TR_BODY[0]; i++) if (tr_named(TR_BODY[i].models, model)) return TR_BODY[i].at;
    return NULL;
}
static TrVec tr_offset(const TrJoint *joint, int base, int end) { return tr_minus(tr_col(joint[end].rest, 3), tr_col(joint[base].rest, 3)); }
static int tr_wes_ready(void)
{
    static TrJoint joint[TR_JOINTS];
    if (tr_wes.ready) return tr_wes.ready > 0;
    tr_wes.ready = -1;
    const u8 *r = tr_wes.role = tr_roles("ken_a1");
    const int n = tr_read("ken_a1", joint);
    if (!n) return 0;
    for (int i = 0; i < TR_ROLES; i++) if (r[i] >= n || !tr_invert(tr_wes.back[i], joint[r[i]].rest)) return 0;
    tr_wes.hips = joint[r[TR_HIPS]].rest[7]; tr_wes.head = joint[r[TR_HEAD]].rest[7];
    tr_wes.shoulders = .5f * (joint[r[TR_LEFT]].rest[7] + joint[r[TR_RIGHT]].rest[7]);
    tr_wes.ankles = .5f * (joint[r[TR_LEGS + 2]].rest[7] + joint[r[TR_LEGS + 5]].rest[7]);
    tr_wes.ready = 1;
    return 1;
}
static void tr_claw(TrActor *a, int pivot, f32 side)
{
    static const f32 one[3] = {1, 1, 1}, none[3] = {0, 0, 0};
    const f32 *p = a->joint[pivot].rest, back[3] = {-p[3], -p[7], -p[11]}, at[3] = {p[3], p[7], p[11]}, turn[3] = {0, -.32f * side, -.99f * side};
    f32 off[12], on[12];
    tr_local(off, none, one, back);
    tr_local(on, turn, one, at);
    tr_concat(on, on, off);
    for (int i = pivot; i < a->count; i++) {
        int up = i;
        while (up > pivot) up = a->joint[up].parent;
        if (up == pivot) tr_concat(a->joint[i].rest, on, a->joint[i].rest);
    }
}
static f32 tr_part(f32 v) { return v < 0.f ? 0.f : v > 1.f ? 1.f : v; }
/* a skirt: from the waist, which stays with the hips, over the thighs to what hangs from the knees; each side with its own leg, the middle with both.
 * A joint without skin of its own that lies beside the hips or at the figure's origin only holds the meshes of the whole body. */
static void tr_dress(TrActor *a)
{
    const u8 *id = a->body[0];
    const TrVec hip = tr_col(a->joint[id[TR_LEGS]].rest, 3), knee = tr_col(a->joint[id[TR_LEGS + 1]].rest, 3);
    const f32 waist = a->joint[id[TR_HIPS]].rest[7], thigh = hip.y - knee.y;
    u8 below[TR_JOINTS] = {0};
    below[id[TR_HIPS]] = 1;
    for (int i = id[TR_HIPS] + 1; i < a->count; i++) {
        TrJoint *j = &a->joint[i];
        below[i] = j->parent >= 0 && below[j->parent];
        if (j->driver != TR_HIPS || (!j->bound && (!below[i] || tr_norm(tr_col(j->rest, 3)) < .01f))) continue;
        const f32 down = tr_part(.4f + (waist - j->rest[7]) / (.25f * thigh)), left = tr_part(.5f + .5f * j->rest[3] / hip.x), low = tr_part(1.f + (knee.y - j->rest[7]) / (.3f * thigh));
        for (int k = 0; k < 4; k++) j->cloth[k] = down * (k & 1 ? 1.f - left : left) * (k & 2 ? low : 1.f - low);
    }
}
static int tr_measure(TrActor *a, const char *model)
{
    const u8 *role = tr_roles(model);
    int drive[TR_JOINTS], stowed = -1;
    if (!role || !tr_wes_ready()) return 0;
    const int n = tr_read(model, a->joint), machine = !strcmp(model, "mcgroudon_1101");
    a->body[0] = role; a->body[1] = TR_HELD;
    a->bodies = 1 + !strcmp(model, "klein_2101");
    a->seated = !strcmp(model, "bigboss_1101");
    a->lens = TR_LENS;
    for (size_t i = 0; i < sizeof TR_MORE / sizeof TR_MORE[0]; i++) if (!strcmp(TR_MORE[i].model, model)) {
        if (TR_MORE[i].lens > 0.f) a->lens = TR_MORE[i].lens;
        if (TR_MORE[i].stowed) stowed = TR_MORE[i].stowed;
    }
    for (int i = 0; i < n; i++) drive[i] = -1;
    for (int b = 0; b < a->bodies; b++) {
        const u8 *id = a->body[b];
        for (int r = 0; r < TR_ROLES; r++) { if (id[r] >= n) return 0; if (id[r]) drive[id[r]] = TR_ROLES * b + r; }
        /* its proportions stay, its size is Wes's: by the shoulders more than by the head, which may have a hat */
        const f32 shoulders = .5f * (a->joint[id[TR_LEFT]].rest[7] + a->joint[id[TR_RIGHT]].rest[7]), head = a->joint[id[TR_HEAD]].rest[7];
        a->scale[b] = 1.f / (.68f * shoulders / tr_wes.shoulders + .32f * head / tr_wes.head);
        if (!(a->scale[b] > .1f && a->scale[b] < 10.f)) return 0;
        if (b) drive[TR_HELD_ROOT] = TR_ROLES;
        for (int r = TR_LEFT; r <= TR_RIGHT; r += 3)      /* (the socket of a shoulder lies on the arm's own joint) */
            for (int i = a->joint[id[r]].parent; i >= 0 && i != id[TR_CHEST]; i = a->joint[i].parent)
                if (tr_norm(tr_offset(a->joint, i, id[r])) * a->scale[b] < .25f) drive[i] = TR_ROLES * b + r;
        if (a->joint[id[TR_HEAD]].parent != id[TR_CHEST]) drive[a->joint[id[TR_HEAD]].parent] = TR_ROLES * b + TR_CHEST;
    }
    a->count = n;
    if (machine) { tr_claw(a, TR_CLAW_LEFT, -1.f); tr_claw(a, TR_CLAW_RIGHT, 1.f); }
    for (int i = 0; i < n; i++) {      /* hair, fingers, clothes: with the part they hang from */
        TrJoint *j = &a->joint[i];
        j->driver = drive[i] >= 0 ? drive[i] : j->parent >= 0 ? a->joint[j->parent].driver : 0;
        j->shown = i == stowed;
    }
    if (machine) { for (int i = 0; i < TR_PILOT; i++) a->joint[i].driver = -1; a->joint[TR_PILOT_SHOWN].shown = -1; }
    a->dressed = role[TR_LEGS] && !tr_named(TR_WIDE, model);
    if (a->dressed) tr_dress(a);
    return n;
}

/* ---- the live tree ---- */

static int tr_tree(TrActor *a, gptr j, int parent, int n)
{
    while (j) {
        if (n < a->count) {
            if (a->joint[n].parent != parent) return -1;
            a->node[n] = j;
        } else if (parent) return -1;      /* (the battle hangs one more joint on the root) */
        const int here = n++;
        n = tr_tree(a, rd32(j + 0x10), here, n);
        if (n < 0) return -1;
        j = rd32(j + 8);
    }
    return n;
}
/* the trainer of this tree, when it is a model of the disc */
static int tr_bind(TrActor *a, gptr root)
{
    extern const char *colo_xd_trainer_body(int side);      /* host/xd/online.c */
    static int on = -1;
    if (on < 0) { const char *e = getenv("COLO_TRAINER_BODIES"); on = !(e && *e == '0'); }
    const char *model = NULL;
    a->count = 0;
    for (int r = 0; on && r < 4 && !model; r++) {
        const gptr seq = rd32(0x80478170u + 16 * r), m = dxh_model_of_seq(seq);
        if (m && rd32(m + ((rd32(m) & 0x80u) ? 0x14 : 0xc)) == root) model = colo_xd_trainer_body((int)rd16(seq + 4) - 0x100);
    }
    if (!model) return 0;
    const int n = tr_measure(a, model), live = n ? tr_tree(a, root, -1, 0) : 0;
    if (live < n) a->count = 0;
    colo_log("[Trainer] %s, %d joints, %d live: %s\n", model, n, live, a->count ? "moves as Wes" : "not as expected, stays out");
    return a->count > 0;
}

/* ---- the pose ---- */

/* The shortest turn from a bone at rest to where it must point, so that a forearm keeps its twist. It is stretched a little to reach, a short arm above all. */
static void tr_swing(TrTurn *r, TrVec rest, TrVec aim)
{
    const f32 a = tr_norm(rest), b = tr_norm(aim);
    if (a < 1.e-5f || b < 1.e-5f) return;
    const TrVec u = tr_mul(tr_turned(*r, rest), 1.f / a), v = tr_mul(aim, 1.f / b);
    TrVec axis = tr_cross(u, v);
    const f32 d = 1.f + tr_dot(u, v), stretch = fminf(.24f, fmaxf(-.24f, b / a - 1.f));
    if (d < .0001f) {
        const TrVec side = tr_cross(u, fabsf(u.x) < .8f ? (TrVec){1, 0, 0} : (TrVec){0, 1, 0});
        axis = tr_mul(side, 1.f / tr_norm(side));
    }
    for (int c = 0; c < 3; c++) {
        const TrVec x = r->col[c], y = tr_cross(axis, x);
        const TrVec turned = d < .0001f ? tr_minus(tr_mul(axis, 2.f * tr_dot(axis, x)), x) : tr_plus(x, tr_plus(y, tr_mul(tr_cross(axis, y), 1.f / d)));
        r->col[c] = tr_plus(turned, tr_mul(v, stretch * tr_dot(u, x)));
    }
}
/* `keys`: Wes's joints at this tick */
static void tr_fit(const TrActor *a, int body, const f32 *keys, TrDrive *d)
{
    const u8 *id = a->body[body];
    const f32 k = a->scale[body];
    TrVec his[TR_ROLES];
    for (int r = 0; r < TR_ROLES; r++) {
        const f32 *m = keys + 12 * tr_wes.role[r];
        const TrTurn pose = {{tr_col(m, 0), tr_col(m, 1), tr_col(m, 2)}};
        his[r] = tr_col(m, 3);
        for (int c = 0; c < 3; c++) d[r].turn.col[c] = tr_turned(pose, tr_col(tr_wes.back[r], c));
    }
    /* the hips sway as his; the shoulders are as high, for the close shots */
    const f32 shoulders = .5f * (a->joint[id[TR_LEFT]].rest[7] + a->joint[id[TR_RIGHT]].rest[7]);
    d[TR_HIPS].at = his[TR_HIPS];
    d[TR_HIPS].at.y += tr_wes.shoulders - tr_wes.hips - k * (shoulders - a->joint[id[TR_HIPS]].rest[7]);
    for (int r = TR_CHEST; r <= TR_HEAD; r++) d[r].at = tr_plus(d[r - 1].at, tr_turned(d[r - 1].turn, tr_mul(tr_offset(a->joint, id[r - 1], id[r]), k)));
    for (int r = TR_LEFT; r < TR_ROLES; r += 3) {
        if (!id[r]) continue;
        const int leg = r >= TR_LEGS, base = leg ? TR_HIPS : TR_CHEST;
        const TrVec start = tr_plus(d[base].at, tr_turned(d[base].turn, tr_mul(tr_offset(a->joint, id[base], id[r]), k)));
        const TrVec upper = tr_mul(tr_offset(a->joint, id[r], id[r + 1]), k), lower = tr_mul(tr_offset(a->joint, id[r + 1], id[r + 2]), k);
        TrVec end = his[r + 2];
        if (leg) {      /* (as high as its own shoe lifts it) */
            end.y += k * a->joint[id[r + 2]].rest[7] - tr_wes.ankles;
            end.x += .4f * (start.x - his[r].x);
            end.z += .4f * (start.z - his[r].z);
        }
        /* elbow and knee: bent away from the line between both ends as his are, which stays steady even in a straight arm */
        const f32 mix = tr_norm(upper) / (tr_norm(upper) + tr_norm(lower));
        const TrVec mid = tr_plus(his[r + 1], tr_plus(tr_mul(tr_minus(start, his[r]), 1.f - mix), tr_mul(tr_minus(end, his[r + 2]), mix)));
        d[r].at = start; d[r + 1].at = mid; d[r + 2].at = end;
        tr_swing(&d[r].turn, upper, tr_minus(mid, start));
        tr_swing(&d[r + 1].turn, lower, tr_minus(end, mid));
    }
    for (int r = 0; body && r < TR_ROLES; r++) { d[r].at.x += 11.f; d[r].at.z -= 4.5f; }      /* (the second one beside the first, a step behind) */
}
/* where the head is, for what sits on it, in the form of a joint's matrix */
static const f32 *tr_head(const TrActor *a, const f32 *keys, f32 *out)
{
    TrDrive d[TR_ROLES];
    tr_fit(a, 0, keys, d);
    memset(out, 0, 48);
    out[3] = d[TR_HEAD].at.x; out[7] = d[TR_HEAD].at.y; out[11] = d[TR_HEAD].at.z;
    return out;
}
/* a column of a joint's matrix when it goes with the part `role` of its body, which is at `d` */
static TrVec tr_carried(const TrActor *a, const TrDrive *d, int role, int joint, int c)
{
    const int b = role / TR_ROLES;
    const TrVec v = tr_mul(tr_turned(d->turn, c == 3 ? tr_offset(a->joint, a->body[b][role % TR_ROLES], joint) : tr_col(a->joint[joint].rest, c)), a->scale[b]);
    return c == 3 ? tr_plus(v, d->at) : v;
}
static void tr_pose(const TrActor *a, const f32 *keys, f32 out[][12])
{
    static const u8 LEG[4] = {TR_LEGS, TR_LEGS + 3, TR_LEGS + 1, TR_LEGS + 4};
    TrDrive drive[2 * TR_ROLES], leg[4];
    for (int b = 0; b < a->bodies; b++) tr_fit(a, b, keys, drive + b * TR_ROLES);
    for (int k = 0; a->dressed && k < 4; k++) {      /* (without their twist, which a skirt does not follow) */
        const int r = LEG[k];
        leg[k] = (TrDrive){drive[TR_HIPS].turn, drive[r].at};
        tr_swing(&leg[k].turn, tr_mul(tr_offset(a->joint, a->body[0][r], a->body[0][r + 1]), a->scale[0]), tr_minus(drive[r + 1].at, drive[r].at));
    }
    for (int i = 0; i < a->count; i++) {
        const TrJoint *j = &a->joint[i];
        if (j->driver < 0) {      /* (the machine behind its pilot) */
            for (int c = 0; c < 12; c++) out[i][c] = j->rest[c] * .87f;
            out[i][3] -= 8.f; out[i][11] -= 18.f;
            continue;
        }
        for (int c = 0; c < 4; c++) {
            TrVec w = tr_mul(tr_carried(a, &drive[j->driver], j->driver, i, c), 1.f - j->cloth[0] - j->cloth[1] - j->cloth[2] - j->cloth[3]);
            for (int k = 0; k < 4; k++) if (j->cloth[k] > 0.f) w = tr_plus(w, tr_mul(tr_carried(a, &leg[k], LEG[k], i, c), j->cloth[k]));
            out[i][c] = w.x; out[i][4 + c] = w.y; out[i][8 + c] = w.z;
        }
    }
}
/* At these ticks of the throw the chair stands right before the camera: it is not drawn then */
static void tr_clear_view(TrActor *a, int tick)
{
    if (a->seated) a->joint[TR_CHAIR].shown = a->joint[TR_CHAIR_FOOT].shown = (tick >= 96 && tick <= 101) || (tick >= 261 && tick <= 326) || tick >= 369;
}
/* in the trainer's shots the view opens by this much more */
static f32 tr_lens(const TrActor *a, f32 fov) { return 114.591559f * atanf(a->lens * tanf(.008726646f * fov)); }

static int xdmax_relight(int on);
extern void __real_HSD_JObjDispAll(void *, void *, u32, u32);
/* `axes`: the trainer's own space in the battle's, `origin`: where he stands */
static void tr_draw(const TrActor *a, const f32 *keys, const f32 axes[3][3], const f32 *origin, f32 scale, void *obj, void *view, u32 flags, u32 mode)
{
    static f32 pose[TR_JOINTS][12];
    static u8 saved[TR_JOINTS][48];
    static u32 state[TR_JOINTS];
    tr_pose(a, keys, pose);
    for (int i = 0; i < a->count; i++) {
        const gptr j = a->node[i];
        const int shown = a->joint[i].shown;
        state[i] = rd32(j + 0x14);
        memcpy(saved[i], G(j + 0x44), 48);
        wr32(j + 0x14, shown > 0 ? (state[i] & ~0x40u) | 0x10u : shown < 0 ? state[i] & ~0x50u : state[i] & ~0x40u);
        for (int k = 0; k < 3; k++) for (int c = 0; c < 4; c++) {
            const f32 *x = axes[k], v = x[0] * pose[i][c] + x[1] * pose[i][4 + c] + x[2] * pose[i][8 + c];
            wrf32(j + 0x44 + 16 * k + 4 * c, scale * v + (c == 3 ? origin[k] : 0.f));
        }
    }
    const int lit = xdmax_relight(1);
    __real_HSD_JObjDispAll(obj, view, flags, mode);
    if (lit) xdmax_relight(0);
    for (int i = 0; i < a->count; i++) { memcpy(G(a->node[i] + 0x44), saved[i], 48); wr32(a->node[i] + 0x14, state[i]); }
}
