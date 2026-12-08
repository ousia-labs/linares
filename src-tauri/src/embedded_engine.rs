use super::*;
use std::ffi::{CString, c_char, c_int, c_void};
use std::time::Instant;

unsafe extern "C" {
    fn linares_arasan_analyze(network: *const c_char, fen: *const c_char,
        moves: *const c_char, candidates: *const c_char, time_ms: c_int, multipv: c_int,
        cancelled: extern "C" fn(*mut c_void) -> c_int, context: *mut c_void,
        output: *mut c_char, capacity: usize) -> c_int;
}

struct Cancellation { token: CancellationToken, deadline: Instant }
extern "C" fn cancelled(context: *mut c_void) -> c_int {
    let cancel = unsafe { &*context.cast::<Cancellation>() };
    (cancel.token.is_cancelled() || Instant::now() >= cancel.deadline) as c_int
}

pub async fn analyze(request: AnalysisRequest, board: cozy_chess::Board, candidates: Vec<String>,
    token: CancellationToken, network: Option<&str>) -> Result<Analysis> {
    let string = |text: &str| CString::new(text).map_err(|_| "Invalid engine input.".to_string());
    let network = string(network.ok_or("Bundled engine network is unavailable.")?)?;
    let fen = string(&request.fen)?;
    let mut base = chess::position(&request.fen, &[])?;
    let mut moves = Vec::new();
    for text in &request.moves {
        let mv = util::parse_uci_move(&base, text).or_else(|_| util::parse_san_move(&base, text))
            .map_err(|_| "Invalid move")?;
        moves.push(util::display_uci_move(&base, mv).to_string());
        base.play(mv);
    }
    let moves = string(&moves.join(" "))?;
    let candidates = string(&candidates.join(" "))?;
    let (sender, receiver) = tokio::sync::oneshot::channel();
    // Keep the search stack off the UI/runtime threads and retain the engine gate until it stops.
    std::thread::Builder::new().name("linares-engine".into()).stack_size(8*1024*1024).spawn(move || {
        let mut cancel = Cancellation {token, deadline: Instant::now() + Duration::from_millis(request.time_ms + 15000)};
        let mut bytes = vec![0u8; 65536];
        let status = unsafe { linares_arasan_analyze(network.as_ptr(), fen.as_ptr(), moves.as_ptr(),
            candidates.as_ptr(), request.time_ms as c_int, request.multi_pv as c_int, cancelled,
            (&mut cancel as *mut Cancellation).cast(), bytes.as_mut_ptr().cast(), bytes.len()) };
        let output = String::from_utf8_lossy(&bytes[..bytes.iter().position(|b| *b == 0).unwrap_or(bytes.len())]);
        let result = if status != 0 {
            Err(if output.is_empty() { "Embedded engine failed.".into() } else { output.to_string() })
        } else {
            let mut lines = BTreeMap::new();
            let mut best = None;
            for line in output.lines() {
                record_line(line, &board, &mut lines);
                if let Some(text) = line.strip_prefix("bestmove ") { best = Some(text.to_string()); }
            }
            match best {
                Some(best_move) if best_move == "(none)" && board.status() != cozy_chess::GameStatus::Ongoing
                    || util::parse_uci_move(&board, &best_move).is_ok_and(|mv| board.is_legal(mv)) =>
                    Ok(Analysis { engine: "Arasan 26.1".into(), fen: board.to_string(), score_perspective: "white",
                        best_move, lines: lines.into_values().collect(), time_ms: request.time_ms }),
                _ => Err("Embedded engine returned an invalid move.".into()),
            }
        };
        let _ = sender.send(result);
    }).map_err(|_| "Could not start the embedded engine.")?;
    receiver.await.map_err(|_| "Embedded engine worker stopped unexpectedly.")?
}
