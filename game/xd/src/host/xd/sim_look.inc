/* Who stands on a side of a simulator battle (included by sim.inc).
 *
 * The ids are those of own/cast.json in the folder `simulator`: hero:NAME, xd:NAME and co:NAME, the trainers of XD and of Colosseum. XD's
 * disc has the battle models of both games, each in an archive of its own (pkx_MODEL.fsys), so nothing is copied or converted: the game loads
 * one as it loads those of its own story, by the numbers of the archive and of the model in it, which are read from the archive's head here
 * (online.c, colo_trainer_model). masters:NAME is a folder with a battle.pkx in COLO_MASTERS_DIR, for a player who has that pack; the list
 * has names for those it knows. All of them take part in the Z-Move dances and the Dynamax throw (host/xd_bodies.inc, host/xd_masters.inc). */
#include <dirent.h>

typedef struct { char id[40], name[32], group[16], body[24]; u32 archive, resource; } SimTrainer;
static struct { SimTrainer* list; int n; } sim_cast;

/* the numbers of the archive of a model and of the model in it; 0: the disc has none of this name */
static int sim_archive(SimTrainer* t)
{
    char path[48];
    u8 head[0x100];
    u32 off, n;
    snprintf(path, sizeof path, "/pkx_%s.fsys", t->body);
    if (colo_fst_find(path, &off, &n) < 0 || n < sizeof head || colo_disc_read(head, off, sizeof head) != (s64)sizeof head || memcmp(head, "FSYS", 4)) return 0;
    u32 at = 0x18;      /* (its list of lists, the list of its members, the first one's row: that begins with the number) */
    for (int k = 0; k < 3; k++) { at = be32p_(head + at); if (at > sizeof head - 4) return 0; }
    t->archive = be32p_(head + 8);
    t->resource = be32p_(head + at);
    return t->archive && t->resource;
}
static SimTrainer* sim_add(const char* id, const char* name, const char* group, const char* body)
{
    SimTrainer* list = realloc(sim_cast.list, (size_t)(sim_cast.n + 1) * sizeof *list);
    if (!list) return NULL;
    sim_cast.list = list;
    SimTrainer* t = &list[sim_cast.n];
    memset(t, 0, sizeof *t);
    snprintf(t->id, sizeof t->id, "%s", id);
    snprintf(t->name, sizeof t->name, "%s", name);
    snprintf(t->group, sizeof t->group, "%s", group);
    snprintf(t->body, sizeof t->body, "%s", body);
    sim_cast.n++;
    return t;
}
static const SimTrainer* sim_find(const char* id)
{
    for (int i = 0; i < sim_cast.n; i++) if (!strcmp(sim_cast.list[i].id, id)) return &sim_cast.list[i];
    return NULL;
}

/* the battle file of masters:NAME; 0: this is no such id, or the pack is not there */
static int sim_master_file(const char* id, char* path, size_t size)
{
    const char *root = getenv("COLO_MASTERS_DIR"), *folder = strncmp(id, "masters:", 8) ? "" : id + 8;
    return root && *folder && *folder != '.' && !strchr(folder, '/') && snprintf(path, size, "%s/%s/battle.pkx", root, folder) < (int)size && !access(path, R_OK);
}
/* a folder the list does not know, called after itself: "264_ash_ketchum" is Ash Ketchum */
static void sim_master(const char* folder)
{
    char path[sizeof o.look[0].file], id[40], name[32];
    size_t n = 0;
    if (snprintf(id, sizeof id, "masters:%s", folder) >= (int)sizeof id || sim_find(id) || !sim_master_file(id, path, sizeof path)) return;
    const char* c = folder;
    while ((*c >= '0' && *c <= '9') || *c == '_') c++;
    for (int first = 1; *c && n < sizeof name - 1; c++) { name[n++] = *c == '_' ? ' ' : first ? (char)toupper((unsigned char)*c) : *c; first = *c == '_'; }
    name[n] = 0;
    sim_add(id, name, "masters", "");
}
static int sim_by_name(const void* a, const void* b) { return strcmp(((const SimTrainer*)a)->name, ((const SimTrainer*)b)->name); }

/* the cast, once, before the first command is read: of the list whoever is there, then the other folders of the Masters pack */
static void sim_cast_read(void)
{
    static char text[J_TEXT];
    char path[1100];
    snprintf(path, sizeof path, "%s/own/cast.json", orre_folder());
    FILE* f = fopen(path, "rb");
    if (!f) { colo_log("sim: no %s, only the heroes can stand in a battle\n", path); return; }
    text[fread(text, 1, sizeof text - 1, f)] = 0;
    fclose(f);
    const J* list = j_get(j_parse(text), "trainers");
    for (int i = 0; list && list->t == JARR && i < j_len(list); i++) {
        const J* one = j_at(list, i);
        const char *id = j_str(one, "id"), *name = j_str(one, "name"), *group = j_str(one, "group"), *model = j_str(one, "model");
        SimTrainer* t = id && name && group ? sim_add(id, name, group, model ? model : "") : NULL;
        if (!t || (model ? sim_archive(t) : sim_master_file(id, path, sizeof path))) continue;
        if (model) colo_log("sim: no model %s for %s on this disc\n", model, id);
        sim_cast.n--;
    }
    const int listed = sim_cast.n;
    const char* folder = getenv("COLO_MASTERS_DIR");
    DIR* d = folder ? opendir(folder) : NULL;
    for (const struct dirent* e; d && (e = readdir(d));) sim_master(e->d_name);
    if (d) closedir(d);
    qsort(sim_cast.list + listed, (size_t)(sim_cast.n - listed), sizeof *sim_cast.list, sim_by_name);
    colo_log("sim: %d trainers can stand in a battle, %d of them not in the list\n", sim_cast.n, sim_cast.n - listed);
}

/* all of them for the menu, as the members of a list: {"id","name","group"} */
static void sim_looks(HBuf* b)
{
    for (int i = 0; i < sim_cast.n; i++) {
        const SimTrainer* t = &sim_cast.list[i];
        hb_printf(b, "%s{\"id\":", i ? "," : ""); hb_str(b, t->id);
        hb_printf(b, ",\"name\":"); hb_str(b, t->name);
        hb_printf(b, ",\"group\":"); hb_str(b, t->group);
        hb_add(b, "}", 1);
    }
}

/* This one stands on this side in the battle that is set up now. Somebody who is not here (the other player of a room may have a pack that is not)
 * is Michael on the first side and Wes on the second. */
static void sim_look(int side, const char* id)
{
    const SimTrainer* t = sim_find(id);
    const int hero = s_hero(id);
    char file[sizeof o.look[0].file] = "";
    if (t && !t->archive && !sim_master_file(id, file, sizeof file)) t = NULL;
    hs.trainers[side] = hero >= 0 ? hero : side ? 0 : LOOK_MICHAEL;
    o.look[side].given = 1;
    o.look[side].hero = hs.trainers[side];
    o.look[side].group = t ? t->archive : 0;
    o.look[side].resource = t ? t->resource : 0;
    snprintf(o.look[side].body, sizeof o.look[side].body, "%s", t ? t->body : "");
    memcpy(o.look[side].file, file, sizeof file);
    if (t || hero >= 0) colo_log("sim: side %d is %s\n", side, id);
    else colo_log("sim: side %d: nobody is known as %s, %s stands there\n", side, id, HEROES[hs.trainers[side]]);
}
