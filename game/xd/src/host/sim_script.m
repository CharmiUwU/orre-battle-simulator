/* The computer opponent of the simulator (host/sim.h): its scripts, ui/js/logic/ai.js and what that needs, run on a thread of
 * their own, so that the picture never waits for them. A question is one side's turn as host/xd/sim.inc writes it; an answer is
 * what the scripts choose. What they have seen of the other side is kept here, for each side, until the next battle. */
#import <Foundation/Foundation.h>
#import <JavaScriptCore/JavaScriptCore.h>
#include <pthread.h>
#include "sim.h"

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t asked = PTHREAD_COND_INITIALIZER;
static NSMutableArray<NSString*>*questions, *answers;

/* Takes the data's files and gives the function that takes a question's text and says the answer's: {id, side, choices, trouble},
 * and before it, with quick: true, what the scripts choose without thinking ahead. The scripts are modules that ask for each
 * other with require(), as in other places where they run. */
static NSString* const ANSWER =
    @"(files => {\n"
     "  const modules = {}, memory = {};\n"
     "  const require = name => {\n"
     "    if (!modules[name]) { const module = modules[name] = { exports: {} }; script(name)(module, module.exports, require); }\n"
     "    return modules[name].exports;\n"
     "  };\n"
     "  const CPU = require('./ai.js');\n"
     "  require('./data.js').use(files);\n"
     "  return text => {\n"
     "    const q = JSON.parse(text);\n"
     "    if (q.fresh || !memory[q.side]) memory[q.side] = {};\n"
     "    q.memory = memory[q.side];\n"
     "    const answer = (choose, quick) => {\n"
     "      let choices = [], trouble = null;\n"
     "      try { choices = choose(q); trouble = CPU.trouble; } catch (error) { trouble = error; }\n"
     "      say(JSON.stringify({ id: q.id, side: q.side, quick, choices, trouble: trouble && `${trouble} ${(trouble.stack || '').split('\\n').slice(0, 3).join(' < ')}` }));\n"
     "    };\n"
     "    answer(CPU.quick, true);\n"
     "    answer(CPU.choose, false);\n"
     "  };\n"
     "})";

static NSString* text_of(NSString* path)
{
    NSString* text = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:nil];
    if (!text) fprintf(stderr, ORRE_SIM_NAME ": the computer opponent has no %s\n", path.lastPathComponent.UTF8String);
    return text;
}

/* the scripts with their data, ready to answer; nil when one is missing or has an error */
static JSValue* load(JSContext* js)
{
    NSString* folder = @(orre_folder());
    js[@"script"] = ^JSValue*(NSString* name) {
        NSString* text = text_of([folder stringByAppendingFormat:@"/ui/js/logic/%@", name.lastPathComponent]);
        return !text ? nil : [JSContext.currentContext evaluateScript:[NSString stringWithFormat:@"(function (module, exports, require) {%@\n})", text]
                                                        withSourceURL:[NSURL URLWithString:name.lastPathComponent]];
    };
    js[@"say"] = ^(NSString* text) {
        pthread_mutex_lock(&lock);
        [answers addObject:text];
        pthread_mutex_unlock(&lock);
    };
    JSValue* files = [JSValue valueWithNewObjectInContext:js];
    for (NSString* path in @[@"data/species", @"data/moves", @"data/items", @"data/abilities", @"data/learnsets", @"own/sets"]) {
        NSString* text = text_of([folder stringByAppendingFormat:@"/%@.json", path]);
        if (!text && [path hasPrefix:@"data/"]) return nil;   /* (without the common sets it only guesses worse) */
        if (text) files[path.lastPathComponent] = [js[@"JSON"] invokeMethod:@"parse" withArguments:@[text]];
        if (js.exception) return nil;
    }
    JSValue* answer = [[js evaluateScript:ANSWER] callWithArguments:@[files]];
    return js.exception ? nil : answer;
}

static void* think(void* unused)
{
    pthread_setname_np("computer opponent");
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INITIATED, 0);
    JSContext* js;
    JSValue* answer;
    @autoreleasepool {
        js = [JSContext new];
        js.exceptionHandler = ^(JSContext* context, JSValue* error) {
            fprintf(stderr, ORRE_SIM_NAME ": the computer opponent's script: %s (%s, line %s)\n", [error toString].UTF8String,
                    [error[@"sourceURL"] toString].UTF8String, [error[@"line"] toString].UTF8String);
            context.exception = error;
        };
        answer = load(js);
        if (answer) fprintf(stderr, ORRE_SIM_NAME ": the computer opponent is ready\n");
    }
    for (;;) @autoreleasepool {
        pthread_mutex_lock(&lock);
        while (!questions.count) pthread_cond_wait(&asked, &lock);
        NSString* question = questions.firstObject;
        [questions removeObjectAtIndex:0];
        pthread_mutex_unlock(&lock);
        js.exception = nil;
        [answer callWithArguments:@[question]];
    }
    return unused;
}

void orre_think_begin(void)
{
    questions = [NSMutableArray new];
    answers = [NSMutableArray new];
    pthread_attr_t with;
    pthread_t thread;
    pthread_attr_init(&with);
    pthread_attr_setstacksize(&with, 8 << 20);
    pthread_attr_setdetachstate(&with, PTHREAD_CREATE_DETACHED);
    if (pthread_create(&thread, &with, think, NULL)) fprintf(stderr, ORRE_SIM_NAME ": the computer opponent could not start\n");
    pthread_attr_destroy(&with);
}

void orre_think(const char* question, size_t n)
{
    NSString* text = [[NSString alloc] initWithBytes:question length:n encoding:NSUTF8StringEncoding];
    if (!text) return;
    pthread_mutex_lock(&lock);
    [questions addObject:text];
    pthread_cond_signal(&asked);
    pthread_mutex_unlock(&lock);
}

char* orre_thought(void)
{
    char* text = NULL;
    pthread_mutex_lock(&lock);
    if (answers.count) { text = strdup(answers.firstObject.UTF8String); [answers removeObjectAtIndex:0]; }
    pthread_mutex_unlock(&lock);
    return text;
}
