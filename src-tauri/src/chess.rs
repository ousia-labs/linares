use crate::store::Result;
use cozy_chess::{Board, Color, Piece, Square, util};
use serde_json::{Value, json};

#[cfg(test)]
pub const START: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

pub fn position(fen: &str, moves: &[String]) -> Result<Board> {
    if fen.len() > 150 || fen.contains(['\n', '\r']) {
        return Err("Invalid FEN.".into());
    }
    if moves.len() > 128 {
        return Err("At most 128 moves can be inspected at once.".into());
    }
    let mut board =
        Board::from_fen(fen, false).map_err(|e| format!("Invalid chess position: {e}"))?;
    for text in moves {
        let mv = util::parse_uci_move(&board, text)
            .or_else(|_| util::parse_san_move(&board, text))
            .map_err(|_| format!("Unrecognized move: {text}"))?;
        if !board.is_legal(mv) {
            return Err(format!("Illegal move: {text}"));
        }
        board.play(mv);
    }
    Ok(board)
}

pub fn inspect(fen: &str, moves: &[String], square: Option<&str>) -> Result<Value> {
    let board = position(fen, moves)?;
    let mut legal = Vec::new();
    board.generate_moves(|moves| {for mv in moves {legal.push(json!({"uci":util::display_uci_move(&board,mv).to_string(),"san":util::display_san_move(&board,mv).to_string()}));}false});
    let pieces:Vec<_>=board.occupied().into_iter().map(|sq|json!({"square":sq.to_string(),"piece":board.piece_on(sq).unwrap().to_string(),"color":color(board.color_on(sq).unwrap())})).collect();
    let mut result = json!({"fen":board.to_string(),"turn":color(board.side_to_move()),"pieces":pieces,"legalMoves":legal,
        "inCheck":!board.checkers().is_empty(),"status":format!("{:?}",board.status()),
        "historyNote":"FEN does not encode repetition history; this inspection does not establish threefold repetition."});
    if let Some(sq) = square {
        let target: Square = sq.parse().map_err(|_| "Invalid square.")?;
        let attackers:Vec<_>=board.occupied().into_iter().filter(|&source| {
            let side=board.color_on(source).unwrap();
            let attacks=match board.piece_on(source).unwrap() {
                Piece::Pawn=>cozy_chess::get_pawn_attacks(source,side),
                Piece::Knight=>cozy_chess::get_knight_moves(source),
                Piece::Bishop=>cozy_chess::get_bishop_moves(source,board.occupied()),
                Piece::Rook=>cozy_chess::get_rook_moves(source,board.occupied()),
                Piece::Queen=>cozy_chess::get_bishop_moves(source,board.occupied())|cozy_chess::get_rook_moves(source,board.occupied()),
                Piece::King=>cozy_chess::get_king_moves(source),
            };
            attacks.has(target)
        }).map(|s|json!({"square":s.to_string(),"color":color(board.color_on(s).unwrap()),"piece":board.piece_on(s).unwrap().to_string()})).collect();
        result["square"] = json!({"name":sq,"attackers":attackers,"note":"Geometric attacks including pinned pieces, not a proof that a capture is legal or good."});
    }
    Ok(result)
}

pub fn color(c: Color) -> &'static str {
    if c == Color::White { "white" } else { "black" }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn checks_moves_and_describes_position() {
        assert!(position(START, &["e2e5".into()]).is_err());
        assert!(position("8/8/8/8/8/8/8/8 w - - 0 1", &[]).is_err());
        assert!(position("4k3/8/8/8/3?4/8/8/4K3 w - - 0 1", &[]).is_err());
        let result = inspect(START, &["e4".into(), "e7e5".into()], Some("e5")).unwrap();
        assert_eq!(result["turn"], "white");
        assert_eq!(result["pieces"].as_array().unwrap().len(), 32);
        assert_eq!(
            inspect(START, &[], None).unwrap()["legalMoves"]
                .as_array()
                .unwrap()
                .len(),
            20
        );
    }
    #[test]
    fn checks_knight_attacks_in_the_proposed_continuation() {
        let fen = "4k3/8/2n5/8/8/3Q4/8/4K3 b - - 0 1";
        let a5 = inspect(fen, &["Na5".into()], Some("d3")).unwrap();
        let b4 = inspect(fen, &["Nb4".into()], Some("d3")).unwrap();
        assert!(a5["square"]["attackers"].as_array().unwrap().is_empty());
        assert_eq!(
            b4["square"]["attackers"],
            json!([{"square":"b4","color":"black","piece":"n"}])
        );
    }
    #[test]
    fn supports_standard_uci_castling_and_promotion() {
        let board = position("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", &["e1g1".into()]).unwrap();
        assert_eq!(board.king(Color::White), Square::G1);
        let board = position("7k/P7/8/8/8/8/8/K7 w - - 0 1", &["a7a8n".into()]).unwrap();
        assert_eq!(board.piece_on(Square::A8), Some(Piece::Knight));
    }
}
