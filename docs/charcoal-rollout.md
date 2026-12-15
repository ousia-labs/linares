# Charcoal rollout

The visual reference is the Charcoal light and dark study in `video/app` at fc2d6c0. Keep native storage, chess rules, recognition, engine analysis, account and streaming chat in the production path. The preview remains usable for comparison.

1. **Artwork and layout.** Export both textured boards and twelve pieces from the study. Share the drawings across miniatures, playable boards, settings and pickers. Use the paper texture, knight illustration and serif titles in both appearances. Check narrow widths, safe areas and keyboard height.
2. **Positions and settings.** Persist optional titles without losing existing data. Keep editable colour tags, five recent custom filters and the expandable list. Use illustrated source and settings sheets. Check reopening, errors and localization.
3. **Creating a position.** Support separate play and placement histories, an unfinished draft, six-field FEN input, side selection only in placement, and naming and tagging before saving. Keep the captured image still under the animated logo, allow correction and walk through only the relevant review questions.
4. **Chat and Analysis.** Enlarge the chat board, keep monochrome messages and playable inline lines, and use the header to go back. Keep the engine and saved lines accessible. Use the drawn bulb, compact move list and bin.
5. **Verification.** Run frontend build, unit and storage tests. Exercise real screens with the native command test adapter, inspect light and dark screenshots at phone widths, and check native builds where available. Document any remaining limitations.

## Implementation

- The app uses illustrations from `src/art` and the paper texture from `video/assets`. The [header knight](#header-knight) has extra space above its ears for the status bar. To regenerate the boards and pieces after changing the study, run `node scripts/render-charcoal.mjs` from the repository root with Chrome installed. The app loads the rendered images directly.
- Database version 9 adds optional position titles. A blank title stays empty in the editor, collection, chat and analysis. The pencil remains available in chat and analysis. A long press or right-click on a saved board opens the title and tag editor. Renaming leaves tag recency unchanged.
- The side at the bottom determines the saved orientation and initial colour tag. Removing the tag leaves that orientation intact. Filters show only used colours and the five most recent custom tags, with a plus to expand the list.
- Play moves tracks the turn. Place pieces keeps an unfinished draft while play continues. A full FEN loads with its own turn, castling rights and move counters. After manual edits, review skips known decisions and rules out castling with a king or rook that has since moved.
- The chat board now reaches 254 CSS pixels, up from 212, and shrinks for short screens and the keyboard. Tap the title or pencil in Chat or Analysis to edit the saved position’s title and tags. Back restores the conversation and its draft. Start a new position with the plus in Positions.

## Verification

- `npm run build` includes type checks for the app and browser tests. `npm test` passed 5 script checks and 43 frontend tests.
- `cargo test --manifest-path src-tauri/Cargo.toml --lib` passed 45 tests. Four optional local engine and photo integration tests were ignored.
- All 109 Playwright tests passed. Browser checks use the production UI with the native command adapter in `tests/mock-native.ts`. Coverage includes both colour schemes, both boards, all seven languages, 320-pixel widths and enlarged text.
- Seven native tests passed on the iPhone 17 simulator. They covered launch, system appearance, local persistence, real engine analysis, renaming while exploring a saved line, direct access to the photo picker and HEIC validation. Three tests require the optional photo set in `.local/recognition-fixtures`, which was unavailable. The browser tests exercise the review flow using supplied recognition results.

## Header knight

The built-in image generator extended `video/assets/labyrinth-01.png` for the app. The original film frame stays separate. The header uses [the extended illustration](../src/art/header-knight.png) in both appearances.

> Extend this charcoal chess illustration upward. Keep the existing drawing and horizontal framing intact. Complete the tips of both ears and the mane of the large knight on the right, with a clear band of lightly shaded paper above them, about 15% of the final image height. Match the original soft, rough graphite strokes, contrast, silhouettes and mist. Keep every chess piece in place. No text, borders, extra objects or interface elements. Landscape 3:2.
