#pragma once
#include <stddef.h>
#ifdef __cplusplus
extern "C" {
#endif
int linares_arasan_analyze(const char *network, const char *fen, const char *moves,
    const char *candidates, int time_ms, int multipv, int (*cancelled)(void *),
    void *context, char *output, size_t capacity);
#ifdef __cplusplus
}
#endif
