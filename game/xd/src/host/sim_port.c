/* The simulator's test port. With ORRE_SIM_PORT=N the game listens on 127.0.0.1:N, for programs on this Mac only. A line sent
 * to it is a command as the page sends them; a line that comes from it is an event as the page gets them, or what the battle
 * driver says while a battle runs (state, request, message, turn_end, battle_end). Without the setting nothing listens. */
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <poll.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
#include "sim.h"

enum { TESTS = 4, MOST = 64 << 20 };   /* (a test that never reads is dropped once this much waits for it) */
typedef struct { char* p; size_t n, cap; } Text;
typedef struct { int fd, over; Text in, out; } Test;   /* (in is the serving thread's alone; only that thread ends a test) */
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static Test tests[TESTS];
static int listener = -1, wake[2];

static int add(Text* t, const char* s, size_t n)
{
    if (t->n + n > t->cap) {
        size_t cap = t->cap ? t->cap : 4096;
        while (cap < t->n + n) cap *= 2;
        char* p = cap <= MOST ? realloc(t->p, cap) : NULL;
        if (!p) return 0;
        t->p = p; t->cap = cap;
    }
    memcpy(t->p + t->n, s, n);
    t->n += n;
    return 1;
}

static void drop(Test* t)
{
    pthread_mutex_lock(&lock);
    close(t->fd);
    free(t->in.p); free(t->out.p);
    *t = (Test){.fd = -1};
    pthread_mutex_unlock(&lock);
}

void orre_port_say(const char* line, size_t n)
{
    if (listener < 0) return;
    pthread_mutex_lock(&lock);
    int any = 0;
    for (int i = 0; i < TESTS; i++) {
        if (tests[i].fd < 0 || tests[i].over) continue;
        tests[i].over = !add(&tests[i].out, line, n) || !add(&tests[i].out, "\n", 1);
        any = 1;
    }
    pthread_mutex_unlock(&lock);
    if (any) (void)!write(wake[1], "", 1);
}

/* what a test sent: every whole line is a command. 0: it has gone */
static int hear(Test* t)
{
    char data[16384];
    int here = 1;
    while (here) {
        ssize_t got = recv(t->fd, data, sizeof data, 0);
        if (got < 0 && (errno == EAGAIN || errno == EINTR)) break;
        here = got > 0 && add(&t->in, data, (size_t)got);
    }
    size_t from = 0;
    for (char* end; from < t->in.n && (end = memchr(t->in.p + from, '\n', t->in.n - from));) {
        size_t n = (size_t)(end - (t->in.p + from));
        if (n) orre_command(t->in.p + from, n);
        from += n + 1;
    }
    if (from) memmove(t->in.p, t->in.p + from, t->in.n - from);
    t->in.n -= from;
    return here;
}

static int say(Test* t)
{
    pthread_mutex_lock(&lock);
    ssize_t sent = t->out.n ? send(t->fd, t->out.p, t->out.n, 0) : 0;
    int here = !t->over && (sent >= 0 || errno == EAGAIN || errno == EINTR);
    if (sent > 0) { memmove(t->out.p, t->out.p + sent, t->out.n - (size_t)sent); t->out.n -= (size_t)sent; }
    pthread_mutex_unlock(&lock);
    return here;
}

static void* serve(void* unused)
{
    (void)unused;
    for (;;) {
        struct pollfd p[2 + TESTS] = {{wake[0], POLLIN, 0}, {listener, POLLIN, 0}};
        pthread_mutex_lock(&lock);
        for (int i = 0; i < TESTS; i++) p[2 + i] = (struct pollfd){tests[i].fd, (short)(POLLIN | (tests[i].out.n ? POLLOUT : 0)), 0};
        pthread_mutex_unlock(&lock);
        if (poll(p, 2 + TESTS, -1) < 0) continue;
        if (p[0].revents) { char all[256]; (void)!read(wake[0], all, sizeof all); }
        for (int i = 0; i < TESTS; i++) {
            if (tests[i].fd < 0) continue;
            int here = !(p[2 + i].revents & (POLLIN | POLLHUP | POLLERR)) || hear(&tests[i]);
            if (!here || !say(&tests[i])) drop(&tests[i]);
        }
        if (p[1].revents) {
            int fd = accept(listener, NULL, NULL), one = 1;
            if (fd < 0) continue;
            fcntl(fd, F_SETFL, O_NONBLOCK);
            setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof one);
            pthread_mutex_lock(&lock);
            int i = 0;
            while (i < TESTS && tests[i].fd >= 0) i++;
            if (i < TESTS) tests[i].fd = fd; else close(fd);
            pthread_mutex_unlock(&lock);
        }
    }
    return NULL;
}

void orre_port_open(void)
{
    struct sockaddr_in at = {.sin_family = AF_INET, .sin_port = htons((uint16_t)orre_test_port()), .sin_addr.s_addr = htonl(INADDR_LOOPBACK)};
    int one = 1, fd = socket(AF_INET, SOCK_STREAM, 0);
    pthread_t thread;
    for (int i = 0; i < TESTS; i++) tests[i].fd = -1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    if (fd < 0 || bind(fd, (struct sockaddr*)&at, sizeof at) || listen(fd, TESTS) || pipe(wake)) {
        fprintf(stderr, "sim: the test port %d cannot be opened\n", orre_test_port());
        if (fd >= 0) close(fd);
        return;
    }
    fcntl(wake[0], F_SETFL, O_NONBLOCK);
    fcntl(wake[1], F_SETFL, O_NONBLOCK);
    listener = fd;
    if (pthread_create(&thread, NULL, serve, NULL)) { listener = -1; close(fd); return; }
    pthread_detach(thread);
}
