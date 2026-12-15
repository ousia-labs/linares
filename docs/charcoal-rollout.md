# Charcoal rollout

The visual reference is the Charcoal light and dark study in `video/app` at fc2d6c0. Keep native storage, chess rules, recognition, engine analysis, account and streaming chat in the production path. The preview remains usable for comparison.

1. **Artwork and layout.** Export both textured boards and twelve pieces from the study. Share the drawings across miniatures, playable boards, settings and pickers. Use the paper texture, knight illustration and serif titles in both appearances. Check narrow widths, safe areas and keyboard height.
2. **Positions and settings.** Persist optional titles without losing existing data. Keep editable colour tags, five recent custom filters and the expandable list. Use illustrated source and settings sheets. Check reopening, errors and localization.
3. **Creating a position.** Support separate play and placement histories, an unfinished draft, six-field FEN input, side selection only in placement, and naming and tagging before saving. Keep the captured image still under the animated logo, allow correction and walk through only the relevant review questions.
4. **Chat and Analysis.** Enlarge the chat board, keep monochrome messages and playable inline lines, and use the header to go back. Keep the engine, saved lines and creation from an explored position accessible. Use the drawn bulb, compact move list and bin.
5. **Verification.** Run frontend build, unit and storage tests. Exercise real screens with the native command test adapter, inspect light and dark screenshots at phone widths, and check native builds where available. Document any remaining limitations.

## Implementation

- The app uses illustrations from `src/art` and two paper and knight textures from `video/assets`. To regenerate the boards and pieces after changing the study, run `node scripts/render-charcoal.mjs` from the repository root with Chrome installed. The app loads the rendered images directly.
- Database version 9 adds optional position titles. A blank title displays the localized “Starting position” for a standard initial board and “Untitled position” otherwise. A long press or right-click opens the title and tag editor. Renaming leaves tag recency unchanged.
- The side at the bottom determines the saved orientation and initial colour tag. Removing the tag leaves that orientation intact. Filters show only used colours and the five most recent custom tags, with a plus to expand the list.
- Play moves tracks the turn. Place pieces keeps an unfinished draft while play continues. A full FEN loads with its own turn, castling rights and move counters. After manual edits, review skips known decisions and rules out castling with a king or rook that has since moved.
- The chat board now reaches 254 CSS pixels, up from 212, and shrinks for short screens and the keyboard. In Analysis, the header plus creates a separate position from the displayed board. Back restores the original conversation and its draft.

## Verification

- `npm run build` includes type checks for the app and browser tests. `npm test` passed 5 script checks and 43 frontend tests.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` passed 45 tests. Four optional local engine and photo integration tests were ignored.
- All 106 Playwright tests passed. Browser checks use the production UI with the native command adapter in `tests/mock-native.ts`. Coverage includes both colour schemes, both boards, all seven languages, 320-pixel widths and enlarged text.
- Six native tests passed on the iPhone 17 simulator. They covered launch, system appearance, local persistence, real engine analysis, saved lines and HEIC validation. Three tests require the optional photo set in `.local/recognition-fixtures`, which was unavailable. The browser tests exercise the review flow using supplied recognition results.
