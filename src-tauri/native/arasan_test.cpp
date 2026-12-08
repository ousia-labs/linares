#include "arasan.h"
#include <chrono>
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>

static int never(void *) { return 0; }
static int stop(void *p) {
    return std::chrono::steady_clock::now() >= *static_cast<std::chrono::steady_clock::time_point *>(p);
}
static void check(bool passed, const char *message) { if (!passed) throw std::runtime_error(message); }
int main(int argc, char **argv) {
    check(argc == 2, "Pass the network path.");
    constexpr auto start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    char out[65536] = {};
    check(linares_arasan_analyze("/missing/network", start, "", "", 100, 1, never, nullptr, out, sizeof out) == -1, "Missing network must fail without exiting.");
    check(linares_arasan_analyze(argv[1], start, "", "e2e4 d2d4", 500, 2, never, nullptr, out, sizeof out) == 0, out);
    std::string result(out);
    check(result.find("multipv 1") != result.npos && result.find("multipv 2") != result.npos, "MultiPV must return both candidates.");
    check(result.find("bestmove e2e4") != result.npos || result.find("bestmove d2d4") != result.npos, "Best move must be a requested candidate.");
    check(linares_arasan_analyze(argv[1], start, "e2e4 e7e5", "g1f3", 100, 1, never, nullptr, out, sizeof out) == 0, out);
    check(std::string(out).find("bestmove g1f3") != std::string::npos, "Continuation must reach the requested position.");
    check(linares_arasan_analyze(argv[1], "7k/8/5KQ1/8/8/8/8/8 w - - 0 1", "", "g6g7", 100, 1, never, nullptr, out, sizeof out) == 0, out);
    check(std::string(out).find("score mate 1") != std::string::npos, "Mate must use UCI scores.");
    auto began = std::chrono::steady_clock::now();
    auto deadline = began + std::chrono::milliseconds(100);
    check(linares_arasan_analyze(argv[1], start, "", "", 30000, 1, stop, &deadline, out, sizeof out) == -1, "Search must be cancellable.");
    check(std::chrono::steady_clock::now() - began < std::chrono::seconds(2), "Cancellation took too long.");
    check(linares_arasan_analyze(argv[1], start, "e2e5", "", 100, 1, never, nullptr, out, sizeof out) == -1, "Illegal continuations must fail.");
    check(linares_arasan_analyze(argv[1], start, "", "", 100, 1, never, nullptr, out, sizeof out) == 0, "Search must recover after cancellation and invalid input.");
    std::cout << "Embedded Arasan: network errors, MultiPV, candidates, continuations, mate, cancellation and recovery passed.\n";
}
