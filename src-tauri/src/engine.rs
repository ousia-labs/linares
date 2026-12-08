use crate::{chess, store::Result};
use cozy_chess::{Color, util};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, time::Duration};
#[cfg(any(test, not(target_os = "ios")))]
use std::path::Path;
#[cfg(not(target_os = "ios"))]
use std::process::Stdio;
#[cfg(not(target_os = "ios"))]
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::Command,
};
use tokio_util::sync::CancellationToken;

pub const MAX_TIME_MS: u64 = 30_000;
#[cfg(target_os = "ios")]
#[path = "embedded_engine.rs"]
mod embedded;

#[cfg(any(test, not(any(target_os = "ios", target_os = "android"))))]
pub fn default_engine_path(configured: Option<&str>, project: &Path) -> Option<std::path::PathBuf> {
    let relative = Path::new(".local/arasan/arasanx-64-neon");
    let local = project.join(relative);
    let use_local = configured.is_none_or(|path| !Path::new(path).is_file() || Path::new(path).ends_with(relative));
    (local.is_file() && use_local).then_some(local)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AnalysisRequest {
    pub fen: String,
    #[serde(default)]
    pub moves: Vec<String>,
    #[serde(default)]
    pub search_moves: Vec<String>,
    pub time_ms: u64,
    pub multi_pv: usize,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    pub rank: usize,
    pub depth: u32,
    pub score_type: String,
    pub score: i32,
    pub bound: Option<String>,
    pub pv: Vec<String>,
    pub san: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Analysis {
    pub engine: String,
    pub fen: String,
    pub score_perspective: &'static str,
    pub best_move: String,
    pub lines: Vec<Line>,
    pub time_ms: u64,
}

fn parse_info(text: &str, black: bool) -> Option<Line> {
    let words: Vec<_> = text.split_whitespace().collect();
    if words.first() != Some(&"info") || words.get(1) == Some(&"string") {
        return None;
    }
    let field = |key: &str| {
        words
            .iter()
            .position(|w| *w == key)
            .and_then(|i| words.get(i + 1).copied())
    };
    let index = words.iter().position(|w| *w == "score")?;
    let score_type = words.get(index + 1)?.to_string();
    if score_type != "cp" && score_type != "mate" {
        return None;
    }
    let score = words
        .get(index + 2)?
        .parse::<i32>()
        .ok()?
        .checked_mul(if black { -1 } else { 1 })?;
    let pv_index = words.iter().position(|w| *w == "pv")?;
    let bound = if words.contains(&"lowerbound") {
        Some(if black { "upper" } else { "lower" }.into())
    } else if words.contains(&"upperbound") {
        Some(if black { "lower" } else { "upper" }.into())
    } else {
        None
    };
    Some(Line {
        rank: field("multipv").unwrap_or("1").parse().ok()?,
        depth: field("depth")?.parse().ok()?,
        score_type,
        score,
        bound,
        pv: words[pv_index + 1..]
            .iter()
            .take(24)
            .map(|s| s.to_string())
            .collect(),
        san: vec![],
    })
}

pub async fn analyze(
    _path: &str,
    request: AnalysisRequest,
    cancel: &CancellationToken,
    network: Option<&str>,
) -> Result<Analysis> {
    if !(100..=MAX_TIME_MS).contains(&request.time_ms)
        || !(1..=5).contains(&request.multi_pv)
        || request.search_moves.len() > 32
    {
        return Err(format!(
            "Analysis requires 100-{MAX_TIME_MS} ms, 1-5 lines and at most 32 candidate moves."
        ));
    }
    let board = chess::position(&request.fen, &request.moves)?;
    let mut candidates = Vec::new();
    for text in &request.search_moves {
        let mv = util::parse_uci_move(&board, text)
            .or_else(|_| util::parse_san_move(&board, text))
            .map_err(|_| format!("Invalid candidate move: {text}"))?;
        if !board.is_legal(mv) {
            return Err(format!("Illegal candidate move: {text}"));
        }
        candidates.push(util::display_uci_move(&board, mv).to_string());
    }
    #[cfg(target_os = "ios")]
    return embedded::analyze(request, board, candidates, cancel.clone(), network).await;
    #[cfg(not(target_os = "ios"))]
    {
    let path = Path::new(_path);
    if !path.is_absolute() || !path.is_file() {
        return Err("Choose the Arasan executable in Settings first.".into());
    }
    let network_option = match network {
        Some(file) => {
            if file.contains(['\r', '\n']) || !Path::new(file).is_absolute() || !Path::new(file).is_file() {
                return Err("Invalid engine network path.".into());
            }
            format!("setoption name NNUE file value {file}\n")
        }
        None => String::new(),
    };
    let mut child = Command::new(path)
        .current_dir(path.parent().ok_or("Invalid engine path")?)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| format!("Could not start Arasan: {e}"))?;
    let mut stdin = child.stdin.take().ok_or("Engine input unavailable")?;
    let mut stdout =
        BufReader::new(child.stdout.take().ok_or("Engine output unavailable")?).lines();
    let work = async {
        stdin.write_all(b"uci\n").await.map_err(|e| e.to_string())?;
        let mut name = String::new();
        loop {
            let line = stdout
                .next_line()
                .await
                .map_err(|e| e.to_string())?
                .ok_or("Arasan closed during initialization.")?;
            if let Some(id) = line.strip_prefix("id name ") {
                name = id.to_string();
            }
            if line == "uciok" {
                break;
            }
        }
        if !name.to_lowercase().contains("arasan") {
            return Err("The configured executable is not Arasan.".into());
        }
        let settings = format!(
            "{network_option}setoption name Threads value 1\nsetoption name Hash value 64\nsetoption name OwnBook value false\nsetoption name Contempt value 0\nsetoption name MultiPV value {}\nisready\n",
            request.multi_pv
        );
        stdin
            .write_all(settings.as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        loop {
            let line=stdout.next_line().await.map_err(|e|e.to_string())?.ok_or("Arasan closed while loading its network. Keep the NNUE file beside the executable.")?;
            if line == "readyok" {
                break;
            }
        }
        let search_moves = if candidates.is_empty() {
            String::new()
        } else {
            format!(" searchmoves {}", candidates.join(" "))
        };
        // Preserve the supplied continuation so the engine can account for repetitions in it.
        let mut base = chess::position(&request.fen, &[])?;
        let mut history = Vec::new();
        for text in &request.moves {
            let mv = util::parse_uci_move(&base, text)
                .or_else(|_| util::parse_san_move(&base, text))
                .map_err(|_| "Invalid move")?;
            history.push(util::display_uci_move(&base, mv).to_string());
            base.play(mv);
        }
        let moves = if history.is_empty() {
            String::new()
        } else {
            format!(" moves {}", history.join(" "))
        };
        let command = format!(
            "position fen {}{moves}\ngo movetime {}{search_moves}\n",
            request.fen, request.time_ms
        );
        stdin
            .write_all(command.as_bytes())
            .await
            .map_err(|e| e.to_string())?;
        let mut lines = BTreeMap::new();
        let best_move;
        loop {
            let line = stdout
                .next_line()
                .await
                .map_err(|e| e.to_string())?
                .ok_or("Arasan ended before returning an analysis.")?;
            if let Some(mv) = line.strip_prefix("bestmove ") {
                best_move = mv.split_whitespace().next().unwrap_or("(none)").to_string();
                break;
            }
            record_line(&line, &board, &mut lines);
        }
        Ok::<Analysis, String>(Analysis {
            engine: name,
            fen: board.to_string(),
            score_perspective: "white",
            best_move,
            lines: lines.into_values().collect(),
            time_ms: request.time_ms,
        })
    };
    let result = tokio::select! {
        _=cancel.cancelled()=>Err("Analysis cancelled.".into()),
        result=tokio::time::timeout(Duration::from_millis(request.time_ms+15000),work)=>result.map_err(|_|"Arasan timed out. Check its network file and executable.".to_string()).and_then(|r|r),
    };
    let _ = child.kill().await;
    let _ = child.wait().await;
    result
    }
}

fn record_line(text: &str, board: &cozy_chess::Board, lines: &mut BTreeMap<usize, Line>) {
    if let Some(mut info) = parse_info(text, board.side_to_move() == Color::Black) {
        let mut position = board.clone();
        for text in &info.pv {
            let Ok(mv) = util::parse_uci_move(&position, text) else { break; };
            if !position.is_legal(mv) { break; }
            info.san.push(util::display_san_move(&position, mv).to_string());
            position.play(mv);
        }
        if !info.san.is_empty() {
            info.pv.truncate(info.san.len());
            lines.insert(info.rank, info);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn default_engine_follows_a_moved_checkout_without_overriding_custom_engines() {
        let root = std::env::temp_dir().join(format!("lucena-engine-{}", uuid::Uuid::new_v4()));
        let old = root.join("old/.local/arasan/arasanx-64-neon");
        let local = root.join("new/.local/arasan/arasanx-64-neon");
        let custom = root.join("custom-engine");
        for path in [&old, &local, &custom] {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, b"test executable").unwrap();
        }
        let project = root.join("new");
        for configured in [None, Some("/missing/engine"), old.to_str()] {
            assert_eq!(default_engine_path(configured, &project), Some(local.clone()));
        }
        assert_eq!(default_engine_path(custom.to_str(), &project), None);
        std::fs::remove_file(local).unwrap();
        assert_eq!(default_engine_path(old.to_str(), &project), None);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn rejects_invalid_network_paths_before_launch() {
        let exe = std::env::current_exe().unwrap();
        for network in ["relative.nnue", "/missing/network.nnue", "/tmp/net\nquit"] {
            let result = analyze(exe.to_str().unwrap(), AnalysisRequest {
                fen: chess::START.into(), moves: vec![], search_moves: vec![], time_ms: 100, multi_pv: 1,
            }, &CancellationToken::new(), Some(network)).await;
            assert_eq!(result.err().as_deref(), Some("Invalid engine network path."));
        }
    }
    #[tokio::test]
    async fn validates_search_time_boundaries_before_starting_engine() {
        for (time_ms, valid) in [
            (99, false),
            (100, true),
            (5001, true),
            (30_000, true),
            (30_001, false),
            (u64::MAX, false),
        ] {
            let error = analyze(
                "",
                AnalysisRequest {
                    fen: chess::START.into(),
                    moves: vec![],
                    search_moves: vec![],
                    time_ms,
                    multi_pv: 1,
                },
                &CancellationToken::new(),
                None,
            )
            .await
            .err()
            .unwrap();
            if valid {
                assert_eq!(error, "Choose the Arasan executable in Settings first.");
            } else {
                assert!(error.starts_with("Analysis requires 100-30000 ms"));
            }
        }
    }

    #[test]
    fn parses_score_perspective_bounds_and_mate() {
        let line = parse_info(
            "info multipv 2 depth 14 score cp -35 lowerbound nodes 500 pv e7e5 g1f3",
            true,
        )
        .unwrap();
        assert_eq!(line.score, 35);
        assert_eq!(line.bound.as_deref(), Some("upper"));
        assert_eq!(line.rank, 2);
        assert_eq!(
            parse_info("info depth 10 score mate 3 pv e1e8", false)
                .unwrap()
                .score_type,
            "mate"
        );
        assert!(parse_info("info string something", false).is_none());
    }
    #[tokio::test]
    #[ignore = "requires ARASAN_PATH pointing to a local Arasan installation"]
    async fn real_arasan_returns_legal_lines() {
        let path = std::env::var("ARASAN_PATH").unwrap();
        let result = analyze(
            &path,
            AnalysisRequest {
                fen: chess::START.into(),
                moves: vec![],
                search_moves: vec!["e2e4".into()],
                time_ms: 300,
                multi_pv: 1,
            },
            &CancellationToken::new(),
            None,
        )
        .await
        .unwrap();
        assert_eq!(result.best_move, "e2e4");
        assert!(!result.lines.is_empty());
        assert_eq!(result.lines[0].pv[0], "e2e4");
    }

    #[tokio::test]
    #[ignore = "requires ARASAN_PATH pointing to a local Arasan installation"]
    async fn real_arasan_move_hints_and_cancellation() {
        let path = std::env::var("ARASAN_PATH").unwrap();
        let request = |time_ms| AnalysisRequest {
            fen: chess::START.into(),
            moves: vec![],
            search_moves: vec![],
            time_ms,
            multi_pv: 1,
        };
        let result = analyze(&path, request(700), &CancellationToken::new(), None)
            .await
            .unwrap();
        assert!(chess::position(chess::START, &[result.best_move]).is_ok());
        assert!(!result.lines.is_empty());

        let cancel = CancellationToken::new();
        let work = analyze(&path, request(MAX_TIME_MS), &cancel, None);
        let stop = async {
            tokio::time::sleep(Duration::from_millis(100)).await;
            cancel.cancel();
        };
        let result = tokio::time::timeout(Duration::from_secs(2), async {
            tokio::join!(work, stop).0
        }).await.expect("Cancellation must not wait for the full search");
        assert_eq!(result.err().as_deref(), Some("Analysis cancelled."));
    }

    #[tokio::test]
    #[ignore = "requires ARASAN_PATH and runs a maximum-length local search"]
    async fn real_arasan_accepts_maximum_search_time() {
        let result = analyze(
            &std::env::var("ARASAN_PATH").unwrap(),
            AnalysisRequest {
                fen: chess::START.into(),
                moves: vec![],
                search_moves: vec![],
                time_ms: MAX_TIME_MS,
                multi_pv: 1,
            },
            &CancellationToken::new(),
            None,
        )
        .await
        .unwrap();
        assert_eq!(result.time_ms, MAX_TIME_MS);
        assert!(!result.lines.is_empty());
        assert!(chess::position(chess::START, &[result.best_move]).is_ok());
        assert!(chess::position(chess::START, &result.lines[0].pv).is_ok());
    }
}
