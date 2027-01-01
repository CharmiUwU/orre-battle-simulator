/* The simulator's menu: the page ui/index.html of the folder `simulator`, drawn by the system's web view over the game's
 * picture in the game's own window.
 *
 * The page's files come from that folder only, as orre://sim/PATH. It can open nothing else: another address is refused, and
 * nothing is loaded from a network. It speaks to the game through the message handler `orre` (commands) and is spoken to
 * through OrreCore.receive (events).
 *
 * While the page is up it has the keys and the mouse, and the game's window library sees no key but the one for full screen;
 * in a battle the page is hidden and the game has them. The port's own tools behind function keys (the overlay, the warp and
 * cheat lists, the frame trace) lead into the story or change a battle's rules, so their keys go nowhere at all.
 *
 * AppKit and WebKit belong to the main thread, and they look at that thread's own stack. The game runs on the main thread but
 * on stacks of its own (host/macos.c), so everything here that can enter them goes over to the thread's stack first
 * (colo_run_on_own_stack), and so does the window library's look for events, which runs the thread's run loop.
 *
 * Without a window (a test, SDL_VIDEODRIVER=offscreen or SMS_HEADLESS=1) the page lives in a window that is never put on the
 * screen, and the test port's commands ui_eval, ui_shot, ui_size and ui_key reach it. */
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#include <SDL.h>
#include <SDL_syswm.h>
#include <dlfcn.h>
#include <pthread.h>
#include "sim.h"

extern void* colo_run_on_own_stack(void* (*fn)(void*), void* arg);   /* host/macos.c */
extern void GXPC_CaptureNext(const char* path);

enum { PASTE_MOST = 64 << 10, PRESSED_SECONDS = 2 };
enum { ASKED_EVERY = 5, SILENT_FOR = 30, AGAIN_EVERY = 60 };   /* seconds: whether the page still answers */

@interface OrreFiles : NSObject <WKURLSchemeHandler> { @public NSString* root; NSMutableSet* open; dispatch_queue_t reader; } @end
@interface OrreBridge : NSObject <WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate> @end
@interface OrrePage : WKWebView @end

static struct {
    NSWindow* window;
    OrrePage* page;
    BOOL ready;             /* the page has said that it listens */
    BOOL tested;            /* no real window */
    volatile int shown;     /* what the game wants, and what the view does */
    int showing;
    double pressed_at;      /* the player's last key, click or button */
    const char* lost;       /* what has become of the page, when it has to be made again */
} w = {.shown = 1, .showing = -1};
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static NSMutableString* waiting;       /* events that the page has not been given yet */
static NSMutableArray* asked;          /* commands of the page's side: carried out in orre_page_frame */

/* ---- the files ---- */

@implementation OrreFiles
static NSString* type_of(NSString* name)
{
    static NSDictionary* types;
    if (!types) types = @{@"html": @"text/html; charset=utf-8", @"js": @"text/javascript; charset=utf-8", @"css": @"text/css; charset=utf-8",
        @"json": @"application/json; charset=utf-8", @"txt": @"text/plain; charset=utf-8", @"svg": @"image/svg+xml", @"png": @"image/png",
        @"jpg": @"image/jpeg", @"webp": @"image/webp", @"ttf": @"font/ttf", @"otf": @"font/otf", @"woff2": @"font/woff2"};
    return types[name.pathExtension.lowercaseString] ?: @"application/octet-stream";
}
- (void)webView:(WKWebView*)view startURLSchemeTask:(id<WKURLSchemeTask>)task
{
    NSURL* url = task.request.URL;
    NSString* path = url.path ?: @"";
    NSString* file = [[root stringByAppendingPathComponent:path] stringByStandardizingPath];
    BOOL ours = [url.host isEqualToString:@"sim"] && [path rangeOfString:@".."].location == NSNotFound && [file hasPrefix:[root stringByAppendingString:@"/"]];
    [open addObject:task];
    /* (read beside the game: a list of pictures must not hold a frame up) */
    dispatch_async(reader, ^{
        NSData* data = ours ? [NSData dataWithContentsOfFile:file] : nil;
        dispatch_async(dispatch_get_main_queue(), ^{
            if (![self->open containsObject:task]) return;
            [self->open removeObject:task];
            if (!data) fprintf(stderr, "sim: the menu asks for %s, which is not there\n", path.UTF8String);
            NSDictionary* head = @{@"Content-Type": type_of(file), @"Content-Length": [NSString stringWithFormat:@"%lu", (unsigned long)data.length],
                                   @"Access-Control-Allow-Origin": @"*", @"Cache-Control": @"no-cache",
                                   @"Content-Security-Policy": @"default-src orre: data: blob: 'unsafe-inline'"};
            [task didReceiveResponse:[[NSHTTPURLResponse alloc] initWithURL:url statusCode:data ? 200 : 404 HTTPVersion:@"HTTP/1.1" headerFields:head]];
            if (data) [task didReceiveData:data];
            [task didFinish];
        });
    });
}
- (void)webView:(WKWebView*)view stopURLSchemeTask:(id<WKURLSchemeTask>)task { [open removeObject:task]; }
@end

/* ---- the page ---- */

static NSString* text_of(id value)
{
    NSData* d = [NSJSONSerialization dataWithJSONObject:value options:NSJSONWritingFragmentsAllowed error:nil];
    return d ? [[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding] : @"null";
}

static void tell(NSDictionary* event)
{
    NSData* d = [NSJSONSerialization dataWithJSONObject:event options:0 error:nil];
    orre_page_event(d.bytes, d.length);
    orre_port_say(d.bytes, d.length);
}

/* (a test has a clipboard of its own, so that it never sees or changes the player's) */
static NSPasteboard* clipboard(void) { return orre_test_port() ? [NSPasteboard pasteboardWithName:@"orre-simulator-test"] : NSPasteboard.generalPasteboard; }

static void copy(NSString* text) { [clipboard() clearContents]; [clipboard() setString:text forType:NSPasteboardTypeString]; }

static NSString* copied(void)
{
    NSString* text = [clipboard() stringForType:NSPasteboardTypeString] ?: @"";
    while ([text lengthOfBytesUsingEncoding:NSUTF8StringEncoding] > PASTE_MOST) {
        NSUInteger most = MIN(text.length - 1, (NSUInteger)PASTE_MOST);
        text = [text substringToIndex:[text rangeOfComposedCharacterSequenceAtIndex:most].location];
    }
    return text;
}

static void paste(void)
{
    if (!orre_test_port() && CACurrentMediaTime() - w.pressed_at > PRESSED_SECONDS) return;   /* (only what the player has just asked for) */
    tell(@{@"ev": @"paste", @"text": copied()});
}

/* Command with C, X, V, A or Z: the window has no Edit menu that would do it. In a text field they do what they do everywhere; without
 * one, Command-V is the page's event `paste`. */
static void edit(NSString* key)
{
    NSString* text = [key isEqualToString:@"v"] ? copied() : @"";
    NSString* js = [NSString stringWithFormat:@"((key, text) => { const a = document.activeElement, field = !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !a.disabled;"
        "if (key === 'v') return field && !a.readOnly ? (document.execCommand('insertText', false, text), null) : 'paste';"
        "if (key === 'a') { if (field) a.select(); return null; }"
        "if (key === 'z') { if (field) document.execCommand('undo'); return null; }"
        "const marked = field ? a.value.slice(a.selectionStart, a.selectionEnd) : String(getSelection());"
        "if (key === 'x' && field && marked) document.execCommand('delete');"
        "return marked ? [marked] : null; })(%@, %@)", text_of(key), text_of(text)];
    [w.page evaluateJavaScript:js completionHandler:^(id found, NSError* error) {
        if ([found isEqual:@"paste"]) paste();
        else if ([found isKindOfClass:NSArray.class]) copy([found firstObject]);
    }];
}

@implementation OrreBridge
- (void)userContentController:(WKUserContentController*)c didReceiveScriptMessage:(WKScriptMessage*)m
{
    if (![NSJSONSerialization isValidJSONObject:m.body] || ![m.body isKindOfClass:NSDictionary.class]) {
        if ([m.name isEqualToString:@"console"]) fprintf(stderr, "sim: page: %s\n", [m.body description].UTF8String);
        return;
    }
    if ([m.body[@"cmd"] isEqual:@"ready"]) w.ready = YES;
    NSData* text = [NSJSONSerialization dataWithJSONObject:m.body options:0 error:nil];
    orre_command(text.bytes, text.length);
}
- (void)webView:(WKWebView*)view decidePolicyForNavigationAction:(WKNavigationAction*)action decisionHandler:(void (^)(WKNavigationActionPolicy))decide
{
    NSURL* to = action.request.URL;
    decide([to.scheme isEqualToString:@"orre"] && [to.host isEqualToString:@"sim"] && action.targetFrame ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView*)view didFailProvisionalNavigation:(WKNavigation*)n withError:(NSError*)e { fprintf(stderr, "sim: the menu cannot be opened: %s\n", e.localizedDescription.UTF8String); }
- (void)webViewWebContentProcessDidTerminate:(WKWebView*)view { if (view == w.page) w.lost = "has ended"; }
@end

@implementation OrrePage
- (BOOL)acceptsFirstMouse:(NSEvent*)event { return YES; }
- (NSMenu*)menuForEvent:(NSEvent*)event { return nil; }
- (void)willOpenMenu:(NSMenu*)menu withEvent:(NSEvent*)event { [menu removeAllItems]; }
- (BOOL)performKeyEquivalent:(NSEvent*)event
{
    NSString* key = event.charactersIgnoringModifiers.lowercaseString;
    const NSEventModifierFlags with = event.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagOption | NSEventModifierFlagControl | NSEventModifierFlagShift);
    if (w.shown && with == NSEventModifierFlagCommand && [@[@"c", @"x", @"v", @"a", @"z"] containsObject:key]) {
        w.pressed_at = CACurrentMediaTime();
        edit(key);
        return YES;
    }
    return [super performKeyEquivalent:event];
}
@end

static void make_page(void)
{
    static OrreFiles* files;
    static OrreBridge* bridge;
    files = [OrreFiles new];
    files->root = [@(orre_folder()) stringByStandardizingPath];
    files->open = [NSMutableSet new];
    files->reader = dispatch_queue_create("orre.sim.files", DISPATCH_QUEUE_CONCURRENT);
    bridge = [OrreBridge new];
    WKWebViewConfiguration* c = [WKWebViewConfiguration new];
    c.websiteDataStore = [WKWebsiteDataStore nonPersistentDataStore];
    c.mediaTypesRequiringUserActionForPlayback = WKAudiovisualMediaTypeNone;
    c.allowsAirPlayForMediaPlayback = NO;
    [c setURLSchemeHandler:files forURLScheme:@"orre"];
    [c.userContentController addScriptMessageHandler:bridge name:@"orre"];
    [c.userContentController addScriptMessageHandler:bridge name:@"console"];
    [c.userContentController addUserScript:[[WKUserScript alloc] initWithSource:
        @"for (const k of ['warn', 'error']) { const f = console[k]; console[k] = (...a) => { f.apply(console, a); webkit.messageHandlers.console.postMessage(k + ': ' + a.map(x => typeof x === 'string' ? x : x && x.stack || JSON.stringify(x)).join(' ')); }; }"
         "addEventListener('error', e => webkit.messageHandlers.console.postMessage('error: ' + e.message + ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')'));"
         "addEventListener('unhandledrejection', e => webkit.messageHandlers.console.postMessage('error: ' + (e.reason && e.reason.stack || e.reason)));"
        injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
    NSView* over = w.window.contentView;
    w.page = [[OrrePage alloc] initWithFrame:over.bounds configuration:c];
    w.page.navigationDelegate = bridge;
    w.page.UIDelegate = bridge;
    w.page.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    w.page.allowsMagnification = NO;
    w.page.allowsBackForwardNavigationGestures = NO;
    [w.page setValue:@NO forKey:@"drawsBackground"];   /* (what the page leaves clear shows the game) */
    [over addSubview:w.page positioned:NSWindowAbove relativeTo:nil];
    static BOOL watched;
    if (!w.tested && !watched)
        [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskKeyDown | NSEventMaskLeftMouseDown handler:^(NSEvent* event) {
            w.pressed_at = CACurrentMediaTime();
            return event;
        }];
    watched = YES;
    [w.page loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"orre://sim/ui/index.html"]]];
}

/* A new page in the place of the lost one: it starts with everything that is saved. What else has to be done the game knows (xd/sim.inc). */
static void make_again(void)
{
    fprintf(stderr, "sim: the menu %s and is made again\n", w.lost);
    w.lost = NULL;
    [w.page removeFromSuperview];
    pthread_mutex_lock(&lock);
    w.ready = NO;
    waiting = nil;
    pthread_mutex_unlock(&lock);
    make_page();
    w.showing = -1;
    orre_command("{\"cmd\":\"page_lost\"}", 19);
}

/* The system can end the page's process when memory is short, and a page can stop for good. So it is asked now and then whether it is
 * there. Its silence counts only in time in which the game runs and the page is shown, not while the Mac sleeps. */
static void watch_page(void)
{
    static double last, silent, since_question, since_again = AGAIN_EVERY;
    const double now = CACurrentMediaTime(), passed = MIN(now - last, 0.1);
    last = now;
    since_again += passed;
    if (w.showing) { silent += passed; since_question += passed; }
    if (since_question > ASKED_EVERY) {
        since_question = 0;
        [w.page evaluateJavaScript:@"0" completionHandler:^(id value, NSError* error) { silent = 0; }];
    }
    if (!w.lost && silent > SILENT_FOR && since_again > AGAIN_EVERY) w.lost = "does not answer";
    if (!w.lost || since_again < ASKED_EVERY) return;
    silent = since_again = 0;
    make_again();
}

/* the game's window, once it is there; in a test, one that is never shown */
static int find_window(void)
{
    if (w.window) return 1;
    const char* driver = SDL_GetCurrentVideoDriver();
    if (driver && !strcmp(driver, "cocoa")) {
        for (Uint32 id = 1; id < 16; id++) {
            SDL_Window* window = SDL_GetWindowFromID(id);
            SDL_SysWMinfo info;
            SDL_VERSION(&info.version);
            if (window && SDL_GetWindowWMInfo(window, &info) && info.subsystem == SDL_SYSWM_COCOA) { w.window = info.info.cocoa.window; return 1; }
        }
        return 0;
    }
    if (!orre_test_port()) return 0;
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
    int wide = 1280, high = 720;
    const char* size = getenv("SMS_WINDOW_SIZE");
    if (size) sscanf(size, "%dx%d", &wide, &high);
    w.tested = YES;
    w.window = [[NSWindow alloc] initWithContentRect:NSMakeRect(-20000, -20000, wide, high) styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
    w.window.releasedWhenClosed = NO;
    return 1;
}

/* ---- what a test asks for ---- */

static void write_picture(NSImage* image, NSSize size, NSString* file)
{
    NSBitmapImageRep* rep = [[NSBitmapImageRep alloc] initWithBitmapDataPlanes:NULL pixelsWide:(NSInteger)size.width pixelsHigh:(NSInteger)size.height
        bitsPerSample:8 samplesPerPixel:4 hasAlpha:YES isPlanar:NO colorSpaceName:NSCalibratedRGBColorSpace bytesPerRow:0 bitsPerPixel:0];
    [NSGraphicsContext saveGraphicsState];
    NSGraphicsContext.currentContext = [NSGraphicsContext graphicsContextWithBitmapImageRep:rep];
    [image drawInRect:NSMakeRect(0, 0, size.width, size.height) fromRect:NSZeroRect operation:NSCompositingOperationCopy fraction:1];
    [NSGraphicsContext restoreGraphicsState];
    [[rep representationUsingType:NSBitmapImageFileTypePNG properties:@{}] writeToFile:file atomically:YES];
}

static void test_command(NSString* cmd, NSDictionary* c)
{
    if ([cmd isEqualToString:@"ui_eval"]) {
        [w.page evaluateJavaScript:[NSString stringWithFormat:@"%@", c[@"js"]] completionHandler:^(id value, NSError* error) {
            NSMutableDictionary* answer = [@{@"ev": @"ui_eval"} mutableCopy];
            if (c[@"id"]) answer[@"id"] = c[@"id"];
            if (error) answer[@"error"] = [error.userInfo[@"WKJavaScriptExceptionMessage"] description] ?: error.localizedDescription;
            else answer[@"value"] = value && [NSJSONSerialization isValidJSONObject:@[value]] ? value : value ? [value description] : NSNull.null;
            NSData* d = [NSJSONSerialization dataWithJSONObject:answer options:0 error:nil];
            orre_port_say(d.bytes, d.length);
        }];
    } else if ([cmd isEqualToString:@"ui_shot"]) {
        NSString* file = [c[@"file"] description];
        WKSnapshotConfiguration* s = [WKSnapshotConfiguration new];
        NSSize size = w.page.bounds.size;
        s.rect = w.page.bounds;
        s.afterScreenUpdates = YES;
        [w.page takeSnapshotWithConfiguration:s completionHandler:^(NSImage* image, NSError* error) {
            if (image) write_picture(image, size, file);
            NSString* line = [NSString stringWithFormat:@"{\"ev\":\"ui_shot\",\"file\":%@,\"done\":%s}", text_of(file), image ? "true" : "false"];
            orre_port_say(line.UTF8String, strlen(line.UTF8String));
        }];
    } else if ([cmd isEqualToString:@"ui_size"]) {
        if (w.tested) [w.window setContentSize:NSMakeSize([c[@"width"] doubleValue], [c[@"height"] doubleValue])];
    } else if ([cmd isEqualToString:@"ui_key"]) {
        /* a key as the window gets it: {"key": "v", "command": true} */
        NSString* key = [c[@"key"] description];
        const NSEventModifierFlags with = [c[@"command"] boolValue] ? NSEventModifierFlagCommand : 0;
        for (NSNumber* type in @[@(NSEventTypeKeyDown), @(NSEventTypeKeyUp)]) {
            NSEvent* e = [NSEvent keyEventWithType:type.unsignedIntegerValue location:NSZeroPoint modifierFlags:with timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:w.window.windowNumber
                context:nil characters:key charactersIgnoringModifiers:key isARepeat:NO keyCode:(unsigned short)[c[@"code"] intValue]];
            if (!(with && e.type == NSEventTypeKeyDown && [w.window performKeyEquivalent:e])) [w.window sendEvent:e];
        }
    }
}

int orre_page_command(NSString* cmd, NSDictionary* c)
{
    int test = orre_test_port() && [@[@"ui_eval", @"ui_shot", @"ui_size", @"ui_key"] containsObject:cmd];
    if (!test && ![cmd isEqualToString:@"copy"] && ![cmd isEqualToString:@"paste"]) return 0;
    pthread_mutex_lock(&lock);
    if (!asked) asked = [NSMutableArray new];
    [asked addObject:c];
    pthread_mutex_unlock(&lock);
    return 1;
}

/* ---- from the game ---- */

void orre_page_event(const char* json, size_t n)
{
    @autoreleasepool {
        NSString* text = [[NSString alloc] initWithBytes:json length:n encoding:NSUTF8StringEncoding];
        if (!text) return;
        if (strnstr(json, "\"ev\":\"pad\"", n)) w.pressed_at = CACurrentMediaTime();
        pthread_mutex_lock(&lock);
        if (w.ready) {
            if (!waiting) waiting = [NSMutableString new];
            [waiting appendFormat:n && json[0] == '{' ? @"OrreCore.receive(%@);\n" : @"%@\n", text];
        }
        pthread_mutex_unlock(&lock);
    }
}

void orre_page_show(int on) { w.shown = on != 0; }
int orre_page_shown(void) { return w.shown; }

static int real_cursor(int toggle);
static int cursor_wanted = SDL_ENABLE;

static void* frame(void* unused)
{
    @autoreleasepool {
        if (!find_window()) return NULL;
        if (!w.page) make_page();
        watch_page();
        if (w.showing != w.shown) {
            w.showing = w.shown;
            w.page.hidden = !w.showing;
            [w.window makeFirstResponder:w.showing ? w.page : w.window.contentView];
            if (!w.tested) real_cursor(w.showing ? SDL_ENABLE : cursor_wanted);
        }
        /* (the window library takes the keys for a text field of its own when the window comes to the front) */
        else if (w.showing && w.window.firstResponder != w.page) [w.window makeFirstResponder:w.page];
        pthread_mutex_lock(&lock);
        NSArray* commands = asked;
        NSString* events = w.ready && waiting.length ? waiting : nil;
        asked = nil;
        if (events) waiting = nil;
        pthread_mutex_unlock(&lock);
        if (events) [w.page evaluateJavaScript:events completionHandler:nil];
        for (NSDictionary* c in commands) {
            NSString* cmd = c[@"cmd"];
            if ([cmd isEqualToString:@"copy"]) {
                if ([c[@"text"] isKindOfClass:NSString.class]) copy(c[@"text"]);
            } else if ([cmd isEqualToString:@"paste"]) paste();
            else test_command(cmd, c);
        }
        /* the page's own work, never more than a small part of a frame */
        const double until = CACurrentMediaTime() + 0.004;
        while (CFRunLoopRunInMode(kCFRunLoopDefaultMode, 0, true) == kCFRunLoopRunHandledSource && CACurrentMediaTime() < until) {}
    }
    return NULL;
}
void orre_page_frame(void) { if (pthread_main_np()) colo_run_on_own_stack(frame, NULL); }

/* ---- the window library's functions, on the thread's own stack ---- */

#define REAL(name) static __typeof__(&name) real; if (!real) real = (__typeof__(&name))dlsym(RTLD_NEXT, #name)

static void* pump_events(void* unused) { REAL(SDL_PumpEvents); @autoreleasepool { real(); } return NULL; }
void SDL_PumpEvents(void) { if (pthread_main_np()) colo_run_on_own_stack(pump_events, NULL); else pump_events(NULL); }

/* (the renderer lets the Mac's run loop work while it waits for its drawing thread, in the middle of a picture) */
typedef struct { CFRunLoopMode mode; CFTimeInterval seconds; Boolean once; CFRunLoopRunResult result; } Loop;
static void* run_loop(void* p) { REAL(CFRunLoopRunInMode); Loop* l = p; @autoreleasepool { l->result = real(l->mode, l->seconds, l->once); } return NULL; }
CFRunLoopRunResult CFRunLoopRunInMode(CFRunLoopMode mode, CFTimeInterval seconds, Boolean once)
{
    Loop l = {mode, seconds, once, kCFRunLoopRunFinished};
    if (pthread_main_np()) colo_run_on_own_stack(run_loop, &l); else run_loop(&l);
    return l.result;
}

typedef struct { SDL_Window* window; Uint32 flags; int result; } Full;
static void* set_full(void* p) { REAL(SDL_SetWindowFullscreen); Full* f = p; @autoreleasepool { f->result = real(f->window, f->flags); } return NULL; }
int SDL_SetWindowFullscreen(SDL_Window* window, Uint32 flags)
{
    Full f = {window, flags, 0};
    colo_run_on_own_stack(set_full, &f);
    return f.result;
}

static int real_cursor(int toggle) { REAL(SDL_ShowCursor); return real(toggle); }
int SDL_ShowCursor(int toggle)
{
    if (toggle >= 0) cursor_wanted = toggle;
    return real_cursor(toggle >= 0 && w.shown ? SDL_ENABLE : toggle);
}

/* 1: this key is not for the game's window code (nor for the game) */
static int kept_from_game(const SDL_Event* e)
{
    if (e->type != SDL_KEYDOWN && e->type != SDL_KEYUP) return 0;
    switch (e->key.keysym.scancode) {
    case SDL_SCANCODE_GRAVE: case SDL_SCANCODE_F8: case SDL_SCANCODE_F9: case SDL_SCANCODE_F10: case SDL_SCANCODE_F12: return 1;
    case SDL_SCANCODE_ESCAPE:
        if (e->type == SDL_KEYDOWN && !e->key.repeat && !w.shown && orre_in_battle) orre_command("{\"cmd\":\"pause\"}", 15);
        return 1;
    case SDL_SCANCODE_F11: return 0;
    case SDL_SCANCODE_RETURN: case SDL_SCANCODE_KP_ENTER: if (e->key.keysym.mod & KMOD_ALT) return 0;
    default: return w.shown;
    }
}
int SDL_PeepEvents(SDL_Event* events, int n, SDL_eventaction action, Uint32 least, Uint32 most)
{
    REAL(SDL_PeepEvents);
    for (;;) {
        int got = real(events, n, action, least, most);
        if (action != SDL_GETEVENT || got != 1 || !kept_from_game(events)) return got;
    }
}
