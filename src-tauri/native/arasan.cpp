#include "arasan.h"
#include "bitutil.h"
#include "boardio.h"
#include "globals.h"
#include "legal.h"
#include "notation.h"
#include "search.h"
#include <cstring>
#include <map>
#include <mutex>
#include <sstream>
#include <stdexcept>

extern "C" int linares_arasan_analyze(const char *network, const char *fen, const char *moves,
    const char *candidates, int time_ms, int multipv, int (*cancelled)(void *),
    void *context, char *output, size_t capacity) {
    static std::mutex gate;
    std::lock_guard<std::mutex> lock(gate);
    auto write = [&](const std::string &text, int status) {
        if (text.size() >= capacity) return -1;
        std::memcpy(output, text.c_str(), text.size()+1);
        return status;
    };
    try {
        if (time_ms < 100 || time_ms > 30000 || multipv < 1 || multipv > 5)
            throw std::runtime_error("Invalid embedded engine limits.");
        if (cancelled(context)) throw std::runtime_error("Analysis cancelled.");
        static bool initialized = false;
        if (!initialized) {
            BitUtils::init(); Board::init(); Attacks::init(); Search::init();
            globals::options.search.ncpus = 1;
            globals::options.search.hash_table_size = 64*1024*1024;
            globals::options.book.book_enabled = globals::options.book.eco_enabled = false;
            initialized = true;
        }
        // Avoid the executable's delayedInit(), which exits the app on a missing network.
        if (!globals::nnueInitDone) {
            if (!globals::loadNetwork(network, false)) throw std::runtime_error("Could not load the bundled engine network.");
            globals::nnueInitDone = true;
        }
        Board board;
        if (!BoardIO::readFEN(board, fen)) throw std::runtime_error("Invalid engine position.");
        auto parse = [&](const std::string &text) {
            Move move = Notation::value(board, board.sideToMove(), Notation::InputFormat::UCI, text);
            if (IsNull(move) || !legalMove(board, move)) throw std::runtime_error("Illegal engine continuation.");
            return move;
        };
        std::istringstream continuation(moves), roots(candidates);
        std::string text;
        while (continuation >> text) board.doMove(parse(text));
        MoveSet include, exclude;
        while (roots >> text) include.insert(parse(text));
        globals::options.search.multipv = multipv;
        SearchController search;
        search.setContempt(0);
        search.registerMonitorFunction([&](SearchController *, const Statistics &) { return cancelled(context) != 0; });
        std::map<unsigned, std::string> lines;
        auto capture = [&](const Statistics &stats) {
            auto line = [&](unsigned rank, unsigned depth, score_t score, const std::string &pv) {
                if (score == Constants::INVALID_SCORE || pv.empty()) return;
                std::ostringstream out;
                out << "info multipv " << rank << " depth " << depth << " score ";
                Scoring::printScoreUCI(score, out);
                if (stats.failHigh) out << " lowerbound";
                if (stats.failLow) out << " upperbound";
                out << " pv " << pv << '\n';
                lines[rank] = out.str();
            };
            if (multipv == 1) line(1, stats.depth, stats.display_value, stats.best_line_image);
            else if (stats.multipv_count == stats.multipv_limit) {
                for (unsigned i = 0; i < stats.multipv_limit; ++i) {
                    const auto &pv = stats.multi_pvs[i];
                    line(i+1, pv.depth, pv.display_value, pv.best_line_image);
                }
            }
        };
        search.registerPostFunction(capture);
        Statistics stats;
        Move best = search.findBestMove(board, FixedTime, time_ms, 0, Constants::MaxPly,
            false, true, stats, TalkLevel::Silent, exclude, include);
        if (cancelled(context)) throw std::runtime_error("Analysis cancelled.");
        capture(stats);
        std::ostringstream result;
        for (const auto &line : lines) result << line.second;
        result << "bestmove ";
        if (IsNull(best)) result << "(none)";
        else Notation::image(board, best, Notation::OutputFormat::UCI, result);
        result << '\n';
        return write(result.str(), 0);
    } catch (const std::exception &error) { return write(error.what(), -1); }
      catch (...) { return write("Embedded engine failed.", -1); }
}
