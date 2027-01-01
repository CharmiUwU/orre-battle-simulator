/* The simulator's start, its saved files and its queue of commands (sim.h).
 *
 * The program keeps everything of the player in ~/.orre-battle-simulator: the saved files KEY.json that the menu writes, and
 * in `card` the folder the game believes to be the player's data folder, so that no other game's memory card is ever touched.
 * The packs and the folder `simulator` stand in host/orre11_paths.h, which the build writes for the Mac it runs on. */
#import <Foundation/Foundation.h>
#include <errno.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include "sim.h"
#include "orre11_paths.h"

static char home[512];
static char folder[1024];
static int test_port;

const char* orre_folder(void) { return folder; }
int orre_test_port(void) { return test_port; }

static int own_folder(const char* path)
{
    struct stat st;
    return (!mkdir(path, 0700) || errno == EEXIST) && !lstat(path, &st) && S_ISDIR(st.st_mode);
}

int orre_prepare(void)
{
    const char* user = getenv("HOME");
    char card[sizeof home + 8];
    if (!user || *user != '/' || snprintf(home, sizeof home, "%s/.orre-battle-simulator", user) >= (int)sizeof home) home[0] = 0;
    snprintf(card, sizeof card, "%s/card", home);
    if (!home[0] || !own_folder(home) || !own_folder(card) || setenv("XDG_DATA_HOME", card, 1)) {
        fprintf(stderr, ORRE_SIM_NAME " could not make its folder in your home folder.\n");
        return 0;
    }
    /* The launcher's settings for the original game that would change a battle's rules, who stands in it, a story or another
     * game's save have no place here. (Those of the picture, the controllers and the window are the player's and stay.) */
    static const char* const blocked[] = {
        "COLO_LINK", "COLO_LINK_FILE", "COLO_STORY_EDITS", "COLO_STORY_TEAMS", "COLO_STORY_TEAMS_KEY", "COLO_RANDOMIZER", "COLO_RANDOMIZER_LOG",
        "COLO_INPUT_ONLY", "COLO_TRAINER_LIST", "COLO_MULTIPLAYER", "COLO_COOP", "COLO_COOP_HERO", "COLO_COOP_PADS", "COLO_COOP_SPLIT",
        "COLO_PARTNER_PASS", "COLO_DIFFICULTY", "COLO_SHINY_ODDS", "COLO_EXP_ALL", "COLO_HEAL_AFTER_BATTLE", "COLO_SKIP_MOVE_PROMPT",
        "COLO_PLAYER", "COLO_HERO_MODEL", "COLO_HERO_SNAG", "COLO_HERO_FIELD", "COLO_HERO_VEHICLES", "COLO_CHOOSE_HERO", "COLO_CHOOSE_STARTERS",
        "COLO_SHADOW_AURA", "COLO_POKEMON_SIZES", "COLO_ECARD", "COLO_ECARD_NEXT"};
    for (size_t i = 0; i < sizeof blocked / sizeof blocked[0]; i++) unsetenv(blocked[i]);
    setenv("COLO_NOCARD", "1", 1);   /* (no memory card, so no question about a save) */
    /* a test has a port, and may then name another folder `simulator` than the installed one */
    const char* port = getenv("ORRE_SIM_PORT");
    test_port = port ? atoi(port) : 0;
    if (test_port < 1024 || test_port > 65535) test_port = 0;
    const char* named = test_port ? getenv("ORRE_SIM_DIR") : NULL;
    if (named) snprintf(folder, sizeof folder, "%s", named);
    for (size_t i = 0; i < sizeof orre11_settings / sizeof orre11_settings[0]; i++) {
        const char *key = orre11_settings[i][0], *value = orre11_settings[i][1];
        if (!strcmp(key, "ORRE_SIM_DIR")) { if (!named) snprintf(folder, sizeof folder, "%s", value); continue; }
        if (!strcmp(key, "COLO_TRAINER_LIST")) continue;   /* (every battle says who stands there) */
        if ((*value == '/' && access(value, R_OK)) || setenv(key, value, 1)) {
            fprintf(stderr, ORRE_SIM_NAME " cannot read the files for %s. Restore its folder and build again.\n", key);
            return 0;
        }
    }
    char page[sizeof folder + 16];
    snprintf(page, sizeof page, "%s/ui/index.html", folder);
    if (!folder[0] || access(page, R_OK)) {
        fprintf(stderr, ORRE_SIM_NAME " cannot find its menu. Restore the folder simulator and build again.\n");
        return 0;
    }
    if (test_port) orre_port_open();
    fprintf(stderr, ORRE_SIM_NAME " " ORRE_SIM_VERSION "\n");
    return 1;
}

/* ---- the saved files ---- */

static NSString* const kept[] = {@"settings", @"teams", @"hundred", @"records", @"last", @"room"};
enum { KEPT = sizeof kept / sizeof kept[0] };

static NSString* file_of(NSString* key) { return [NSString stringWithFormat:@"%s/%@.json", home, key]; }

static void save(NSDictionary* c)
{
    NSString* key = c[@"key"];
    int known = 0;
    for (int i = 0; i < KEPT; i++) known |= [kept[i] isEqual:key];
    id value = c[@"value"];
    if (!known || !value) return;
    NSData* text = [NSJSONSerialization dataWithJSONObject:value options:NSJSONWritingFragmentsAllowed error:nil];
    /* (atomically: a new file that takes the old one's name once it is complete) */
    if (!text || ![text writeToFile:file_of(key) atomically:YES]) fprintf(stderr, "sim: %s.json could not be saved\n", key.UTF8String);
}

char* orre_saved(void)
{
    @autoreleasepool {
        NSMutableDictionary* all = [NSMutableDictionary dictionary];
        for (int i = 0; i < KEPT; i++) {
            NSData* text = [NSData dataWithContentsOfFile:file_of(kept[i])];
            id value = text ? [NSJSONSerialization JSONObjectWithData:text options:NSJSONReadingFragmentsAllowed error:nil] : nil;
            if (value) all[kept[i]] = value;
            else if (text) {   /* damaged: put aside, never overwritten without a copy */
                fprintf(stderr, "sim: %s.json cannot be read and is kept as %s.json.damaged\n", kept[i].UTF8String, kept[i].UTF8String);
                rename(file_of(kept[i]).UTF8String, [file_of(kept[i]) stringByAppendingString:@".damaged"].UTF8String);
            }
        }
        NSData* text = [NSJSONSerialization dataWithJSONObject:all options:0 error:nil];
        return text ? strndup(text.bytes, text.length) : strdup("{}");
    }
}

/* ---- the queue ---- */

typedef struct Command { struct Command* next; char text[]; } Command;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static Command *first, *last;

void orre_command(const char* json, size_t n)
{
    @autoreleasepool {
        NSDictionary* c = [NSJSONSerialization JSONObjectWithData:[NSData dataWithBytes:json length:n] options:0 error:nil];
        NSString* cmd = [c isKindOfClass:NSDictionary.class] ? c[@"cmd"] : nil;
        if (![cmd isKindOfClass:NSString.class]) return;
        if ([cmd isEqualToString:@"save"]) {
            pthread_mutex_lock(&lock);
            save(c);
            pthread_mutex_unlock(&lock);
            return;
        }
        if (orre_page_command(cmd, c)) return;
        Command* q = malloc(sizeof *q + n + 1);
        if (!q) return;
        q->next = NULL;
        memcpy(q->text, json, n);
        q->text[n] = 0;
        pthread_mutex_lock(&lock);
        if (last) last->next = q; else first = q;
        last = q;
        pthread_mutex_unlock(&lock);
    }
}

char* orre_next_command(void)
{
    pthread_mutex_lock(&lock);
    Command* q = first;
    if (q) { first = q->next; if (!first) last = NULL; }
    pthread_mutex_unlock(&lock);
    char* text = q ? strdup(q->text) : NULL;
    free(q);
    return text;
}
