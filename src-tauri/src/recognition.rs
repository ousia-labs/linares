use crate::store::Result;
use base64::{Engine, engine::general_purpose::STANDARD};
use image::{DynamicImage, ImageDecoder, ImageReader, imageops::FilterType};
use ort::{session::Session, value::{Tensor, TensorElementType}};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{io::Cursor, time::Instant};

const MODEL: &[u8] = include_bytes!("../../.local/recognition/model.onnx");
const MODEL_HASH: &str = "b5469a816bbc0c0574c4c02da6aff95286b1e3c90cb233e4e3d8750e1eed6e51";
const SIZE: u32 = 644;
pub(crate) const MAX_BYTES: usize = 20 * 1024 * 1024;
const MAX_PIXELS: u64 = 24_000_000;
const MAX_SIDE: u32 = 12000;
const SYMBOLS: &[u8] = b".PNBRQKpnbrqk";
const UNKNOWN: usize = 13;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recognition {
    pub squares: Vec<String>,
    pub scores: Vec<f32>,
    pub placement: Option<String>,
    pub time_ms: u128,
    pub preprocess_ms: u128,
    pub inference_ms: u128,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preview_image: Option<String>,
}

pub struct Recognizer(Session);

pub struct DecodedPhoto {
    pub image: DynamicImage,
    pub preview_image: Option<String>,
}

pub fn decode_photo(encoded: &str) -> Result<DecodedPhoto> {
    if encoded.len() > MAX_BYTES.div_ceil(3) * 4 {
        return Err("Choose an image smaller than 20 MB.".into());
    }
    let bytes = STANDARD.decode(encoded).map_err(|_| "Could not read this photo.")?;
    if bytes.len() > MAX_BYTES { return Err("Choose an image smaller than 20 MB.".into()); }
    #[cfg(target_os = "ios")]
    let (bytes, preview_image) = if image::guess_format(&bytes).is_err() {
        let jpeg = crate::ios::heic_to_jpeg(&bytes, MAX_BYTES, MAX_PIXELS, MAX_SIDE)?;
        let preview = format!("data:image/jpeg;base64,{}", STANDARD.encode(&jpeg));
        (jpeg, Some(preview))
    } else { (bytes, None) };
    #[cfg(not(target_os = "ios"))]
    let preview_image = None;
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format().map_err(|_| "Could not read this photo.")?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(256 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|_| "Use a JPEG, PNG or WebP photo.")?;
    let (width, height) = decoder.dimensions();
    if width < 64 || height < 64 || u64::from(width) * u64::from(height) > MAX_PIXELS {
        return Err("Choose a photo between 64 pixels and 24 megapixels.".into());
    }
    let orientation = decoder.orientation().map_err(|_| "Could not read this photo.")?;
    let mut photo = DynamicImage::from_decoder(decoder).map_err(|_| "Could not read this photo.")?;
    // Normalize camera EXIF once, matching the upright image shown in the review screen.
    photo.apply_orientation(orientation);
    Ok(DecodedPhoto { image: photo, preview_image })
}

fn preprocess(photo: &DynamicImage) -> Vec<f32> {
    // Float pixels avoid the rounding introduced by resizing an 8-bit image first.
    let resized = image::imageops::resize(&photo.to_rgb32f(), SIZE, SIZE, FilterType::Triangle);
    let plane = (SIZE * SIZE) as usize;
    let mut tensor = vec![0.0; 3 * plane];
    for (index, pixel) in resized.pixels().enumerate() {
        for channel in 0..3 {
            tensor[channel * plane + index] = (pixel[channel] - [0.485, 0.456, 0.406][channel]) / [0.229, 0.224, 0.225][channel];
        }
    }
    tensor
}

fn best(scores: &[f64; 13], allowed: &[bool; 13]) -> usize {
    (0..13).filter(|&piece| allowed[piece]).fold(UNKNOWN, |winner, piece| {
        if winner == UNKNOWN || scores[piece] > scores[winner] { piece } else { winner }
    })
}

fn confident_choice(scores: &[f64; 13], allowed: &[bool; 13]) -> usize {
    let piece = best(scores, allowed);
    let total: f64 = (0..13).filter(|&label| allowed[label]).map(|label| scores[label]).sum();
    // shortcut: conservative score gates, calibrate on a held-out photo set before tuning.
    if piece == UNKNOWN || scores[piece] < 0.1 || scores[piece] < total * 0.6 { UNKNOWN } else { piece }
}

fn colour(piece: usize) -> Option<usize> {
    match piece { 1..=6 => Some(0), 7..=12 => Some(1), _ => None }
}

fn corrected_labels(scores: &[[f64; 13]]) -> [usize; 64] {
    let mut allowed = [[true; 13]; 64];
    for square in (0..8).chain(56..64) {
        allowed[square][1] = false;
        allowed[square][7] = false;
    }
    let raw: [usize; 64] = std::array::from_fn(|square| best(&scores[square], &allowed[square]));
    let mut kings: [Option<usize>; 2] = [None; 2];
    for (side, king) in [6, 12].into_iter().enumerate() {
        for square in 0..64 {
            if raw[square] == king && kings[side].is_none_or(|old| scores[square][king] > scores[old][king]) {
                kings[side] = Some(square);
            }
        }
    }
    // Recover a missing king only where the image gives it substantial support.
    for (side, king) in [6, 12].into_iter().enumerate() {
        if kings[side].is_some() { continue; }
        for square in 0..64 {
            if kings[1 - side] == Some(square) || scores[square][king] < 0.25 { continue; }
            if kings[side].is_none_or(|old| scores[square][king] > scores[old][king]) {
                kings[side] = Some(square);
            }
        }
    }
    let mut uncertain_king = None;
    if let [Some(white), Some(black)] = kings {
        if (white / 8).abs_diff(black / 8) <= 1 && (white % 8).abs_diff(black % 8) <= 1 {
            let side = usize::from(scores[black][12] <= scores[white][6]);
            uncertain_king = kings[side];
            kings[side] = None;
        }
    }
    for (square, choices) in allowed.iter_mut().enumerate() {
        for (side, king) in [6, 12].into_iter().enumerate() {
            choices[king] = kings[side] == Some(square);
        }
        for (side, king) in [6, 12].into_iter().enumerate() {
            if kings[side] == Some(square) {
                *choices = [false; 13];
                choices[king] = true;
            }
        }
    }
    let mut labels = std::array::from_fn(|square| confident_choice(&scores[square], &allowed[square]));
    for (side, king) in [6, 12].into_iter().enumerate() {
        if let Some(square) = kings[side] {
            if scores[square][king] < 0.25 { labels[square] = UNKNOWN; }
        }
    }
    if let Some(square) = uncertain_king { labels[square] = UNKNOWN; }
    loop {
        let excess = (0..2).find_map(|side| {
            let pawn = 1 + side * 6;
            if labels.iter().filter(|&&piece| piece == pawn).count() > 8 { Some((side, true)) }
            else if labels.iter().filter(|&&piece| colour(piece) == Some(side)).count() > 16 { Some((side, false)) }
            else { None }
        });
        let Some((side, pawns_only)) = excess else { break; };
        let mut replacement = None;
        for square in 0..64 {
            let piece = labels[square];
            if colour(piece) != Some(side) || piece == 6 + side * 6 || (pawns_only && piece != 1 + side * 6) { continue; }
            let mut choices = allowed[square];
            for label in 1..13 {
                if (pawns_only && label == piece) || (!pawns_only && colour(label) == Some(side)) { choices[label] = false; }
            }
            let next = confident_choice(&scores[square], &choices);
            let loss = scores[square][piece] - if next == UNKNOWN { 0.0 } else { scores[square][next] };
            if replacement.as_ref().is_none_or(|&(_, _, _, old_loss)| loss < old_loss) {
                replacement = Some((square, next, choices, loss));
            }
        }
        let Some((square, next, choices, _)) = replacement else { break; };
        allowed[square] = choices;
        labels[square] = next;
    }
    labels
}

fn decode(logits: &[f32]) -> Result<Recognition> {
    if logits.len() != 64 * 13 || logits.iter().any(|value| !value.is_finite()) {
        return Err("Recognition returned an invalid position.".into());
    }
    let probabilities: Vec<[f64; 13]> = logits.chunks_exact(13).map(|values| {
        let max = values.iter().copied().fold(f32::NEG_INFINITY, f32::max) as f64;
        let weights: [f64; 13] = std::array::from_fn(|label| (values[label] as f64 - max).exp());
        let total: f64 = weights.iter().sum();
        weights.map(|weight| weight / total)
    }).collect();
    let labels = corrected_labels(&probabilities);
    let squares: Vec<String> = labels.iter().map(|&label| if label == UNKNOWN { "?".into() } else { (SYMBOLS[label] as char).to_string() }).collect();
    // Scores belong to the selected class, not the rejected winner; '?' has no class score.
    let scores = labels.iter().enumerate().map(|(square, &label)| if label == UNKNOWN { 0.0 } else { probabilities[square][label] as f32 }).collect();
    let mut ranks = Vec::with_capacity(8);
    for rank in squares.chunks_exact(8) {
        let mut text = String::new();
        let mut empty = 0;
        for square in rank {
            if square == "." { empty += 1; }
            else {
                if empty > 0 { text.push(char::from(b'0' + empty)); empty = 0; }
                text.push_str(square);
            }
        }
        if empty > 0 { text.push(char::from(b'0' + empty)); }
        ranks.push(text);
    }
    let placement = (!labels.contains(&UNKNOWN)).then(|| ranks.join("/"));
    Ok(Recognition { squares, scores, placement, time_ms: 0, preprocess_ms: 0, inference_ms: 0, preview_image: None })
}

impl Recognizer {
    pub fn new() -> Result<Self> {
        if MODEL.len() != 35905331 || format!("{:x}", Sha256::digest(MODEL)) != MODEL_HASH {
            return Err("Bundled recognition model failed verification.".into());
        }
        #[cfg(target_os = "android")]
        let builder = ort::init_from("libonnxruntime.so").map_err(|_| "Photo recognition is unavailable.")?;
        #[cfg(not(target_os = "android"))]
        let builder = ort::init();
        let environment = builder.with_name("Linares recognition").with_telemetry(false).build().map_err(|_| "Photo recognition is unavailable.")?;
        let session = (|| -> ort::Result<Session> {
            Session::builder(&environment)?
                .with_intra_threads(2)?
                .with_inter_threads(1)?
                .with_parallel_execution(false)?
                .with_intra_op_spinning(false)?
                .commit_from_memory(MODEL)
        })().map_err(|_| "Could not load the recognition model.")?;
        let input = session.inputs();
        if input.len() != 1 || input[0].name() != "image"
            || input[0].dtype().tensor_type() != Some(TensorElementType::Float32)
            || input[0].dtype().tensor_shape().map(|shape| shape.as_ref()) != Some(&[1, 3, 644, 644][..]) {
            return Err("Unexpected recognition model input.".into());
        }
        Ok(Self(session))
    }

    pub fn predict(&mut self, photo: &DynamicImage) -> Result<Recognition> {
        let started = Instant::now();
        let input = Tensor::from_array(([1usize, 3, SIZE as usize, SIZE as usize], preprocess(photo)))
            .map_err(|_| "Could not prepare this photo.")?;
        let preprocess_ms = started.elapsed().as_millis();
        let inference = Instant::now();
        let outputs = self.0.run(ort::inputs!["image" => input]).map_err(|_| "Photo recognition failed. Try another photo.")?;
        let inference_ms = inference.elapsed().as_millis();
        let (shape, logits) = outputs.get("logits").ok_or("Unexpected recognition model output.")?
            .try_extract_tensor::<f32>().map_err(|_| "Unexpected recognition model output.")?;
        if shape.as_ref() != [1, 64, 13] { return Err("Unexpected recognition model output.".into()); }
        let mut result = decode(logits)?;
        result.time_ms = started.elapsed().as_millis();
        result.preprocess_ms = preprocess_ms;
        result.inference_ms = inference_ms;
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn options(logits: &mut [f32], square: usize, choices: &[(u8, f32)]) {
        logits[square * 13..(square + 1) * 13].fill(-30.0);
        for &(piece, score) in choices {
            logits[square * 13 + SYMBOLS.iter().position(|&s| s == piece).unwrap()] = score.ln();
        }
    }

    fn board(pieces: &[(usize, u8)]) -> Vec<f32> {
        let mut logits = vec![-30.0; 64 * 13];
        for square in 0..64 { options(&mut logits, square, &[(b'.', 1.0)]); }
        for &(square, piece) in pieces { options(&mut logits, square, &[(piece, 1.0)]); }
        logits
    }

    #[test]
    fn rejects_invalid_model_output() {
        assert!(decode(&[f32::NAN; 832]).is_err());
        assert!(decode(&[0.0; 13]).is_err());
        assert!(decode(&[f32::INFINITY; 832]).is_err());
    }

    #[test]
    fn duplicate_kings_use_supported_alternatives_and_their_actual_scores() {
        let mut logits = board(&[(4, b'k')]);
        options(&mut logits, 60, &[(b'K', 0.9), (b'Q', 0.09), (b'.', 0.01)]);
        options(&mut logits, 59, &[(b'K', 0.7), (b'Q', 0.25), (b'.', 0.05)]);
        let result = decode(&logits).unwrap();
        assert_eq!(result.placement.as_deref(), Some("4k3/8/8/8/8/8/8/3QK3"));
        assert!((result.scores[59] - 0.25).abs() < 0.00001);
        options(&mut logits, 59, &[(b'K', 0.85), (b'Q', 0.08), (b'.', 0.07)]);
        let result = decode(&logits).unwrap();
        assert_eq!(result.squares[59], "?");
        assert_eq!(result.scores[59], 0.0);
        assert!(result.placement.is_none());
    }

    #[test]
    fn missing_kings_need_image_evidence_and_adjacent_kings_need_review() {
        let mut logits = board(&[(4, b'k')]);
        options(&mut logits, 59, &[(b'Q', 0.55), (b'K', 0.4), (b'.', 0.05)]);
        assert_eq!(decode(&logits).unwrap().squares[59], "K");
        let mut logits = board(&[(60, b'K')]);
        options(&mut logits, 52, &[(b'k', 0.7), (b'q', 0.3)]);
        let result = decode(&logits).unwrap();
        assert_eq!(result.squares[60], "K");
        assert_eq!(result.squares[52], "?");
        assert!(result.placement.is_none());
        assert!(decode(&board(&[])).unwrap().squares.iter().all(|square| square == "."));
    }

    #[test]
    fn back_rank_pawns_can_use_a_third_guess_without_removing_promotions() {
        let mut logits = board(&[(4, b'k'), (60, b'K'), (59, b'Q'), (58, b'Q')]);
        options(&mut logits, 0, &[(b'P', 0.6), (b'K', 0.25), (b'R', 0.15)]);
        let result = decode(&logits).unwrap();
        assert_eq!(result.squares[0], "R");
        assert_eq!(result.squares.iter().filter(|s| *s == "Q").count(), 2);
        assert!((result.scores[0] - 0.15).abs() < 0.00001);
    }

    #[test]
    fn surplus_pawns_and_pieces_change_the_weakest_supported_guess() {
        for (pawn, knight, king, enemy) in [(b'P', b'N', b'K', b'k'), (b'p', b'n', b'k', b'K')] {
            let mut pieces = vec![(60, king), (4, enemy)];
            pieces.extend((48..56).map(|square| (square, pawn)));
            let mut logits = board(&pieces);
            options(&mut logits, 40, &[(pawn, 0.7), (knight, 0.25), (b'.', 0.05)]);
            let result = decode(&logits).unwrap();
            assert_eq!(result.squares[40], (knight as char).to_string());
            assert_eq!(result.squares.iter().filter(|s| s.as_bytes() == [pawn]).count(), 8);
            pieces.extend([56, 57, 58, 59, 61, 62, 63].map(|square| (square, knight)));
            let mut logits = board(&pieces);
            options(&mut logits, 40, &[(knight, 0.7), (b'.', 0.3)]);
            let result = decode(&logits).unwrap();
            assert_eq!(result.squares[40], ".");
            assert!(result.placement.is_some());
        }
    }

    #[test]
    fn ambiguity_is_explicit_and_never_encoded_as_a_fen() {
        let mut logits = board(&[(4, b'k'), (60, b'K')]);
        options(&mut logits, 27, &[(b'N', 0.5), (b'B', 0.48), (b'.', 0.02)]);
        let result = decode(&logits).unwrap();
        assert_eq!(result.squares[27], "?");
        assert!(result.placement.is_none());
        assert!(serde_json::to_value(&result).unwrap()["placement"].is_null());
        assert!(decode(&[0.0; 832]).unwrap().squares.iter().all(|square| square == "?"));
        let mut extreme = vec![-f32::MAX; 832];
        for square in 0..64 { extreme[square * 13] = f32::MAX; }
        let result = decode(&extreme).unwrap();
        assert_eq!(result.placement.as_deref(), Some("8/8/8/8/8/8/8/8"));
        assert!(result.scores.iter().all(|score| score.is_finite()));
    }

    #[test]
    fn normalizes_rgb_channels_without_quantizing() {
        let photo = DynamicImage::ImageRgb8(image::RgbImage::from_pixel(65, 73, image::Rgb([255, 0, 128])));
        let tensor = preprocess(&photo);
        let plane = (SIZE * SIZE) as usize;
        for (channel, expected) in [(0, (1.0 - 0.485) / 0.229), (1, -0.456 / 0.224), (2, (128.0 / 255.0 - 0.406) / 0.225)] {
            assert!(tensor[channel * plane..(channel + 1) * plane].iter().all(|value| (value - expected).abs() < 0.00001));
        }
    }

    #[test]
    fn matches_pytorch_antialiased_bilinear_reference() {
        // Generated with the experiment's torch 2.8 preprocessing on deterministic RGB patterns.
        let cases: serde_json::Value = serde_json::from_str(include_str!("fixtures/recognition-preprocess.json")).unwrap();
        for case in cases.as_array().unwrap() {
            let (width, height) = (case["width"].as_u64().unwrap() as u32, case["height"].as_u64().unwrap() as u32);
            let pixels = image::RgbImage::from_fn(width, height, |x, y| image::Rgb(std::array::from_fn(|channel| ((x * 17 + y * 29 + channel as u32 * 53) % 256) as u8)));
            let tensor = preprocess(&DynamicImage::ImageRgb8(pixels));
            for (index, expected) in case["indices"].as_array().unwrap().iter().zip(case["values"].as_array().unwrap()) {
                assert!((tensor[index.as_u64().unwrap() as usize] - expected.as_f64().unwrap() as f32).abs() < 0.00005, "{width}x{height}: {index}");
            }
        }
    }

    #[test]
    fn applies_camera_exif_orientation_before_preprocessing() {
        let photo = DynamicImage::ImageRgb8(image::RgbImage::from_fn(64, 80, |_, y| if y < 40 { image::Rgb([255, 0, 0]) } else { image::Rgb([0, 0, 255]) }));
        let mut jpeg = Cursor::new(Vec::new());
        photo.write_to(&mut jpeg, image::ImageFormat::Jpeg).unwrap();
        // APP1 EXIF, little-endian TIFF, orientation 6 (90 degrees clockwise).
        let exif = b"Exif\0\0II\x2a\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0";
        let mut bytes = vec![0xff, 0xd8, 0xff, 0xe1];
        bytes.extend_from_slice(&((exif.len() + 2) as u16).to_be_bytes());
        bytes.extend_from_slice(exif);
        bytes.extend_from_slice(&jpeg.into_inner()[2..]);
        let decoded = decode_photo(&STANDARD.encode(bytes)).unwrap().image.to_rgb8();
        assert_eq!(decoded.dimensions(), (80, 64));
        assert!(decoded.get_pixel(10, 10)[2] > 240);
        assert!(decoded.get_pixel(70, 10)[0] > 240);
    }

    #[test]
    fn rejects_invalid_and_oversized_input() {
        assert!(decode_photo("not base64!").is_err());
        assert!(decode_photo(&STANDARD.encode(b"not an image")).is_err());
        assert!(decode_photo(&"A".repeat(MAX_BYTES.div_ceil(3) * 4 + 1)).is_err());
        let mut png = Cursor::new(Vec::new());
        DynamicImage::new_rgb8(32, 32).write_to(&mut png, image::ImageFormat::Png).unwrap();
        assert!(decode_photo(&STANDARD.encode(png.into_inner())).is_err());
    }

    #[test]
    #[ignore = "Runs the real bundled model against the local development photo suite"]
    fn real_model_matches_photo_suite() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../.local/recognition-fixtures");
        assert!(root.join("pipeline_samples.json").is_file(), "Restore .local/recognition-fixtures to run the optional photo suite.");
        let mut model = Recognizer::new().unwrap();
        for name in ["pipeline_samples.json", "middlegame_samples.json"] {
            let suite: serde_json::Value = serde_json::from_slice(&std::fs::read(root.join(name)).unwrap()).unwrap();
            for sample in suite["samples"].as_array().unwrap() {
                let bytes = std::fs::read(root.join(sample["image"].as_str().unwrap())).unwrap();
                let photo = decode_photo(&STANDARD.encode(bytes)).unwrap();
                let result = model.predict(&photo.image).unwrap();
                assert_eq!(result.placement.as_deref(), sample["expected_piece_placement_fen"].as_str(), "{name}: {}", sample["image"]);
                println!("{}: {} ms (preprocess {}, inference {})", sample["image"], result.time_ms, result.preprocess_ms, result.inference_ms);
            }
        }
    }
}
