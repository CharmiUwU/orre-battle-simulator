/* A file's bytes, only to be read: on a Mac the file itself, mapped, so that only the parts that are looked at take memory. (The
 * Pokemon's models are gigabytes, and a battle needs a few of them.) They stay for the game's run. NULL: it can't be read.
 *
 * The game's own memory has fixed addresses, and a file can be opened before they are taken (main.c: MEM1, its views and their
 * mirrors, all from FIXED_FROM to FIXED_TO). So a file asks for a place far above them, and where the system gives it another one
 * that touches them, it is read instead. */
#pragma once
#include "colo.h"
#include <stdio.h>
#include <stdlib.h>
#ifdef __APPLE__
#include <sys/mman.h>
#include <unistd.h>
#endif

static inline u8* file_view(FILE* f, size_t n)
{
#ifdef __APPLE__
    const u64 FIXED_FROM = COLO_BASE ? COLO_BASE - 0x80000000ull : 0, FIXED_TO = COLO_BASE + 0x110000000ull, WISH = 2ull << 40;
    void* p = mmap((void*)(uintptr_t)WISH, n, PROT_READ | PROT_WRITE, MAP_PRIVATE, fileno(f), 0);   /* (written to by mistake: a copy) */
    if (p != MAP_FAILED) {
        const u64 from = (u64)(uintptr_t)p, to = from + n;
        const int apart = from >= FIXED_TO || to <= FIXED_FROM;
        colo_log("file of %llu MiB: %llx to %llx, the game's memory %llx to %llx%s\n", (unsigned long long)n >> 20, (unsigned long long)from,
                 (unsigned long long)to, (unsigned long long)FIXED_FROM, (unsigned long long)FIXED_TO, apart ? "" : ": read instead");
        if (apart) return p;
        munmap(p, n);
    }
#endif
    u8* d = malloc(n);
    if (d && fread(d, 1, n, f) != n) { free(d); d = NULL; }
    return d;
}

/* These bytes of it are needed next: the system fetches them in one piece. (Otherwise it does so page by page as they are looked at,
 * which takes fifty times as long where the file is not in memory yet: a model's 5 MB, 385 ms instead of 8 on a busy Mac.) */
static inline void file_soon(const u8* p, size_t n)
{
#ifdef __APPLE__
    const uintptr_t from = (uintptr_t)p & ~((uintptr_t)getpagesize() - 1);
    madvise((void*)from, (uintptr_t)p + n - from, MADV_WILLNEED);
#endif
}
