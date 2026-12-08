# Linares

Linares is a free chess analysis app for Android and iPhone, currently in beta.
Photograph a board, explore moves with Arasan, and ask questions about the position.
No Codex runtime or API key is required.

Website: [linares.app](https://linares.app) ·
Repository: [ousia-labs/linares](https://github.com/ousia-labs/linares).

## License

Linares's own source code and marketing site are licensed under [MIT](LICENSE).
Third-party components retain their own licenses and notices, including the
vendored GLib backport, ONNX Runtime, Arasan and the GitHub icon.

The ChessQ photo-recognition model is separately licensed under
[PolyForm Noncommercial 1.0.0](third-party/chessq/LICENSE). Its weights are
downloaded during setup and are not included in this repository. The app's MIT
license does not grant commercial rights to those weights. See the
[model provenance and notices](third-party/chessq/README.md).

## Run

```sh
npm ci
npm run recognition:prepare -- --download
npm run tauri dev
```

Requires Node 22.12+, the Rust toolchain in `rust-toolchain.toml`, and a C/C++ toolchain with CMake for the AWS-LC cryptography backend. The frontend runs at http://127.0.0.1:1425. The Tauri window is phone-sized so the iOS layout can be tested locally. A normal browser can preview the navigation and edit the board, but SQLite, authentication, chat and Arasan require the Tauri app. Nothing is simulated in browser preview.

The model download is needed only for a fresh checkout. Later builds verify the
local cache without network access. Arasan setup is described below; downloading
the photo model does not install the chess engine.

### Dependency security

JWT verification uses `jsonwebtoken` 10.4 with AWS-LC; regression tests cover
malformed time claims and independently signed RSA/EC tokens. Android's root
Gradle build enforces Jackson BOM 2.18.11 across the app and Tauri libraries,
including their tests. Preserve this override when regenerating the native project.

Tauri's Linux/BSD GTK3 stack still requires GLib 0.18. The local
[`third-party/glib`](third-party/glib/SECURITY-PATCH.md) override backports the
upstream fix for RUSTSEC-2024-0429 without changing its version or suppressing
the advisory. That note records provenance, optimized regression tests and when
to remove the override. Android and iOS do not use GLib.

The [2026-12-07 Socket scan](https://socket.dev/dashboard/org/ousia-labs/sbom/b25c3ca9-b14a-4d76-9534-c59d842d48ef)
reports no vulnerability advisories across the npm, Cargo and resolved Android
dependencies. Socket does not inspect the local GLib backport's code; it was
separately compared with upstream and its 11 optimized iterator tests passed.

## Marketing site

The independent static site lives in [`marketing/`](marketing/README.md), using
HTML/CSS templates and a translated-page build. Run
`npm --prefix marketing run preview` and open http://127.0.0.1:4176/.
The production domain is https://linares.app, hosted through Cloudflare Pages.
Beta onboarding is available for both platforms; app download links remain unset
until the store builds are available.

## Moving This Project

This directory is a self-contained project root. Keep all
source, tests, scripts, lockfiles, icons, third-party notices and hidden config
files. In particular, keep the customized source and project files under
`src-tauri/gen/android` and `src-tauri/gen/apple`; those directories are not just
disposable build output.

For an offline move on this Mac, also preserve these Git-ignored directories:

- `.local/recognition`: the validated photo model (about 36 MB).
- `.local/arasan`: the desktop engine and matching NNUE network (about 26 MB).
- `.local/recognition-fixtures`: the optional 22-photo development suite and its
  two JSON catalogs (about 42 MB). Photos retain their original relative paths
  and provenance notes; they are for local testing, not approved for redistribution.

The model can instead be downloaded again with the command above. Android engine
assets are recreated with `npm run android:prepare`; keeping `.local/arasan-src`
avoids downloading the pinned upstream source again. Other `.local` output is
not needed. Do not commit model weights, downloaded photos, credentials or
signing keys into the new repo.

`cargo clean` from `src-tauri` removes Rust build products, not the local model,
engine or fixtures. You may also omit `node_modules`, `dist`, `test-results`,
native `build`/`.gradle`/`.tauri`/`Externals` directories, generated native
libraries and machine-specific `local.properties`; they are regenerated. Do not
run `git clean -xfd`: it would delete the ignored model and local test data too.
After moving, use `npm ci`, then the build commands below from the new root.

Keep the new application identifier and signing identity unchanged for future
Linares updates without losing its data. Positions and authentication are stored
outside this checkout. The desktop app rebinds its auto-detected engine to the
new checkout and preserves an explicitly configured, existing custom engine.

## Android

The native project is `src-tauri/gen/android`. The functional APK targets ARM64 phones running Android 9+ (API 28). With OpenJDK 17, Android SDK/NDK and the `aarch64-linux-android` Rust target installed, build from the project root:

```sh
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/26.1.10909125"
npm run android:prepare
npm run tauri -- android build --debug --apk --ci --target aarch64 --split-per-abi
```

The installable, debug-signed APK is `src-tauri/gen/android/app/build/outputs/apk/arm64/debug/app-arm64-debug.apk`. No development server or computer connection is needed after installation. It installs alongside the old Lucena app. For later Linares updates, install over the existing build rather than uninstalling to preserve local positions.

Both best-move hints and the chat agent use the bundled Arasan engine. Hints work offline without an account. Chat requires internet and **Connect ChatGPT** in Settings, then a model selection. Sign-in opens the system browser; return to Linares after authorization. This uses the existing loopback/PKCE flow, not a copied desktop session. Live mobile sign-in and model responses still need an account-holder acceptance test; automated tests do not spend ChatGPT allowance.

The browser callback only confirms receipt of the authorization code, not completed sign-in. Token exchange, identity verification and secure credential storage still follow. Android waits up to two minutes for Linares's activity to resume before token exchange; cancelling sign-in also cancels this wait. The Moto G15 reported `APP_BACKGROUND` network blocking while the browser was foreground, surfacing as DNS failures. No battery exemptions or alternate DNS servers are used. A full account-holder sign-in still needs acceptance testing after this change.

Transport failures expose the error cause without the request URL or payload. `cargo run --example auth_transport` runs a credential-free HTTPS diagnostic against the public identity keys endpoint and an intentionally invalid token request; it makes no model calls. The example can also be cross-compiled for Android and run under ADB, but that does not reproduce app-specific background restrictions. Both endpoints were reachable under the debugging identity on the Moto G15, while hostname lookup under Linares's UID failed when its background network access was blocked.

`android:prepare` pins Arasan v26.1, verifies the matching NNUE checksum, and builds an ARM64 PIE with static C++ runtime. A small Makefile patch allows static runtime selection. The engine is installed in Android's read-only native library directory, not executed from writable storage. Its network is verified and copied from APK assets into private no-backup storage. Engine/network binaries and upstream sources stay Git-ignored; license notices are included in APK assets. Other ABIs are not yet supported by this engine build.

Android credentials use AES-GCM with a non-exportable Android Keystore key and an atomic no-backup record, following the `64x64` pattern. The native storage plugin rejects all WebView calls. SQLite holds conversations and preferences, never tokens. Backup is disabled.

Native libraries use 16 KiB alignment. Check both ELF and APK alignment when changing the toolchain; this does not replace testing on a physical 16 KiB device. The native tests cover encryption, recovery, system appearance and the real Rust-to-Arasan hint/variation/cancellation path:

```sh
cd src-tauri/gen/android
./gradlew :app:assembleArm64DebugAndroidTest -PtargetList=aarch64 -ParchList=arm64 -PabiList=arm64-v8a -x :app:rustBuildArm64Debug
adb -s <device> install -r app/build/outputs/apk/arm64/debug/app-arm64-debug.apk
adb -s <device> install -r app/build/outputs/apk/androidTest/arm64/debug/app-arm64-debug-androidTest.apk
adb -s <device> shell am instrument -w -e class com.robinsrimal.linares.SessionStorageTest com.robinsrimal.linares.test/androidx.test.runner.AndroidJUnitRunner
adb -s <device> shell am instrument -w -e class com.robinsrimal.linares.EngineBridgeTest com.robinsrimal.linares.test/androidx.test.runner.AndroidJUnitRunner
adb -s <device> shell am instrument -w -e waitForActivitiesToComplete false -e class com.robinsrimal.linares.AppearanceTest com.robinsrimal.linares.test/androidx.test.runner.AndroidJUnitRunner
```

Run the classes separately: Tauri exits its native process when instrumentation closes the activity, interrupting later tests in a combined run. The appearance test leaves its activity open and disables runner activity cleanup so Tauri cannot terminate the process before results are reported. The recognition bridge has its own test described below. No live ChatGPT requests are used by these tests.

### Voice drafts

Use the keyboard's built-in voice input in the normal message field. The result remains an editable draft until Send is pressed. Linares has no speech plugin or microphone permission; dictation availability, language selection and audio processing are controlled by the keyboard/OS, independently of the app language. Browser tests cover draft editing and explicit sending, not the keyboard's actual speech recognition.

## Photo Recognition

**Take photo** (mobile) and **Photo library** both run the bundled ChessQ Lite V6 INT8 model locally, without an account or image upload. It predicts 64 square classes directly; the old XCorner/grid-repair/piece-box pipeline is not used. Recognition runs on a blocking worker, with one cached native session and two CPU threads. The WebView remains available while it runs; closing the review discards late results. A running native invocation finishes in the background rather than being forcibly interrupted.

Camera capture uses Tauri's existing `image/*` file input with `capture="environment"`, requesting the rear camera. Accepting the photo goes directly to recognition and the shared correction/metadata screen. Cancelling leaves the new-position sheet unchanged. Android delegates to the system camera and uses the existing FileProvider for the full-size JPEG; no camera or storage permission is added to Linares. The manifest declares visibility for `IMAGE_CAPTURE` so WebView can resolve the camera activity on Android 11+. iOS uses its system capture UI and the existing camera usage description. The normal image size/format limits still apply.

The shared implementation is `src-tauri/src/recognition.rs`. It decodes JPEG, PNG and WebP, applies camera EXIF orientation, performs float32 antialiased bilinear resizing to 644x644, applies ImageNet normalization, and decodes the `[1,64,13]` logits. Backend heuristics keep the strongest king guess per color, recover missing kings only with image support, reject back-rank pawns, and limit each color to eight pawns and sixteen pieces. They use supported alternatives where possible; ambiguous squares and the weaker of two adjacent kings become `?`. Extra promoted queens, rooks, bishops and knights are allowed. The score gates are provisional, not calibrated accuracy probabilities; these rules do not prove full position legality. Returned scores describe the selected classes, with zero for `?`; placement is null while any square is unresolved. It accepts up to 20 MB and 24 megapixels, with decoder allocation limits. On iOS only, `native/photo.mm` uses ImageIO to convert HEIC/HEIF locally to an upright JPEG, shared by recognition and the review preview; the same size limits apply. The inference session uses CPU only and disables telemetry. Android packages official ONNX Runtime 1.30.0; the Rust binding's pinned static 1.31.0 distribution is used for Apple targets. See the [runtime mobile documentation](https://onnxruntime.ai/docs/tutorials/mobile/).

The correction board lets the user override every prediction. Tap a square to replace or remove a piece, drag pieces, undo corrections, or rotate the actual square assignments. Every `?` must explicitly become a piece or an empty square before confirmation and saving; undo restores this requirement if it brings back a `?`. Backend heuristics run only on recognition, never on manual edits. Side to move starts unknown. Castling asks “Select all that apply,” with explicit white/black kingside (O-O) and queenside (O-O-O) choices. All start unchecked; leaving them unchecked means no castling rights when the position is confirmed. Only choices with a king and rook on eligible home squares appear; last-move choices appear only when an adjacent pawn could be captured en passant. No rights or last move are inferred from the photograph. Confirm the position and orientation before **Start new analysis** becomes available; every correction resets the questions and confirmation. The confirmed FEN is revalidated by both chess.js and the native chess backend. Clocks start at `0 1`; repetition and earlier game history are not recovered. Manual setup shares these questions and validation through `PositionQuestions.tsx`, presented in a review sheet after **Continue**.

`npm run recognition:prepare` verifies the pinned 35,905,331-byte model and SHA-256 in Git-ignored `.local/recognition`, and stages license notices from `third-party/chessq` and `third-party/onnxruntime`. `predev` and `prebuild` run this offline check automatically. A fresh checkout needs `npm run recognition:prepare -- --download`, which fetches the commit-pinned publisher URL and verifies its bytes before replacing the cache. Alternatively, set `CHESSQ_MODEL_DIR` to a folder containing an authorized copy named `model.onnx` and run `npm run recognition:prepare` once; subsequent runs need only the local cache. No sibling repository is read. Weights are embedded into the native binary, not fetched at runtime or committed. Their PolyForm Noncommercial license and DINOv2 notices are bundled alongside runtime notices. This does not grant commercial model rights. The exact upstream revisions are recorded in `third-party/chessq/README.md`.

The Rust port, including the backend heuristics, matches all 22 existing photo references. This remains a small, correlated development suite, not a held-out accuracy estimate. Tests also compare preprocessing against torch reference values and check EXIF orientation, input limits, supported corrections and explicit uncertainty. Browser tests cover editing, resolving question marks, undo, metadata confirmation, retries, stale responses, light/dark layouts and saving without a chat request. Native iOS simulator tests run two reference photos through the real ONNX recognizer; physical-device recognition, peak memory and camera capture still need acceptance testing. The development app crate is optimized so debug APKs do not benchmark unoptimized pixel loops.

```sh
npm run recognition:prepare
npm test
npm run test:e2e
cd src-tauri
cargo test --lib recognition
cargo test --lib real_model_matches_photo_suite -- --ignored --nocapture
```

The optional real-model suite reads `pipeline_samples.json`, `middlegame_samples.json`, and their referenced images from `.local/recognition-fixtures`. That folder has been populated in this working copy. A fresh Git clone does not include these local-only photos; restore them separately before running the ignored suite. Normal unit tests and app builds do not need them.

For the Android bridge test, first run `node scripts/prepare-recognition.mjs --test-fixtures` from the project root, then build/install the instrumentation APK using the commands above. The two local reference photos are copied only into Git-ignored **test** assets, never the main APK. Run:

```sh
adb -s <emulator-or-device> shell am instrument -w -e class com.robinsrimal.linares.RecognitionBridgeTest com.robinsrimal.linares.test/androidx.test.runner.AndroidJUnitRunner
```

This exercises the actual WebView-to-Rust-to-ONNX path on wooden and plastic boards, checks exact placements, rejects invalid input, and checks that JavaScript stays responsive. It passed on the ARM64 Android 14 emulator, alongside the engine bridge test. It does not sign in, send chat requests, save positions or upload photos. Emulator timings are not phone performance measurements.

## iOS Simulator

The Xcode project is `src-tauri/gen/apple/explore.xcodeproj`. With Xcode and the `aarch64-apple-ios-sim` Rust target installed, run from the project root:

```sh
npm run ios:prepare
npm run tauri -- ios build --debug --target aarch64-sim --archive-only --ci
xcrun simctl install <simulator-uuid> src-tauri/gen/apple/build/explore_iOS.xcarchive/Products/Applications/Linares.app
xcrun simctl launch <simulator-uuid> com.robinsrimal.linares
```

This embeds the frontend and needs no running dev server. The local iPhone 16 Pro / iOS 18.5 simulator is `014C7A32-0FC3-415A-91F3-3688A4692055`. Preserve the bundle identifier and normal Xcode signing; reinstall over the app rather than uninstalling or clearing its data. Each simulator has its own SQLite library and Keychain, separate from the desktop app. Do not copy desktop credentials into it.

This build supports local position setup, photo recognition, saved analyses, tags, variations and real engine evaluation. iOS embeds the pinned Arasan 26.1 C++ search library and NNUE network instead of launching a subprocess. Searches run on a worker thread with cancellation, a 64 MB hash table and the same validated analysis results as desktop/Android. Engine-backed chat is enabled, but mobile OAuth and a live authenticated turn remain unverified. Physical-device inference, camera capture and distribution signing still need acceptance.

Native tests run inside the installed app's WKWebView, using real Tauri IPC, SQLite, Arasan and ONNX. They cover launch dismissal, persistence, search candidates/cancellation/recovery, JPEG/HEIC photo recognition, HEIC orientation and invalid input, and the visible setup/photo → save → evaluation → saved-variation flow. The HEIC flow also checks the converted preview and importing a file without a MIME type. The tests inject reference files into the photo input; they do not exercise the system photo picker or camera. No model requests are sent.

```sh
# Optional private reference photos; omit when the local fixture cache is absent.
npm run recognition:prepare -- --test-fixtures
# Run after the simulator build above; the flag reuses its compiled Rust library.
xcodebuild -project src-tauri/gen/apple/explore.xcodeproj -scheme explore_iOS \
  -configuration debug -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,id=<simulator-uuid>' \
  -derivedDataPath .local/ios-tests test CODE_SIGNING_ALLOWED=NO LINARES_SKIP_RUST_BUILD=1
# Restore the regular build after XCTest, preserving app data.
xcrun simctl install <simulator-uuid> src-tauri/gen/apple/build/explore_iOS.xcarchive/Products/Applications/Linares.app
```

All nine native flow tests passed without skips on the iPhone 16 Pro / iOS 18.5 simulator on 2026-12-07, including HEIC orientation, recognition, preview and saving. Photo tests report skipped when private fixtures are unavailable. Reinstall the regular archive after testing: the unsigned test host can report a missing Keychain entitlement when launched outside XCTest. The test target requires iOS 18.4+ to avoid Apple's SwiftWebKit test-runner compatibility issue; the app minimum is iOS 15.1, matching ONNX Runtime. Keep `OS_ACTIVITY_DT_MODE=NO` in the Xcode scheme: XCTest otherwise loops Tauri's stderr logging back through `os_log`. `npm run test:embedded-engine` checks the same C++ bridge on an Apple Silicon Mac, including missing networks, illegal moves, MultiPV, mate and cancellation recovery. `project.yml` is the source for `xcodegen` regeneration; preserve the custom native files and test target.

In Settings, use **Connect ChatGPT**, grant ChatGPT plan usage and choose an available model. Authentication opens the system browser. The app discovers models from the selected account rather than assuming a particular model is available, and each settings choice is saved immediately.

The published integration supports eligible Plus/Pro accounts and locally running personal projects/open-source tools. A future paid or remotely hosted product requires separate access. Plan/app usage limits apply. See [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) and [preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations).

## Arasan

The local Apple Silicon installation is `.local/arasan/arasanx-64-neon`, with its matching NNUE file beside it. It is auto-detected in this development checkout. Both executable and network are Git-ignored; desktop distribution does not bundle them. Android bundles its separately compiled ARM64 engine and matching network as described above.

On another machine, download the appropriate release from [Arasan](https://github.com/jdart1/arasan-chess/releases/tag/v26.1), retain its license notices, keep the matching network alongside the executable, and set the absolute executable path in Settings. The inspected engine/network license is MIT.

The included local download was the official `arasan26.1.dmg` release; its published SHA-256 is `a35de22c6653e5ba94cae7c54111ccabaf654cf80a2babff4ab870844c228189`.

## Navigation

The interface follows the system appearance on Android and iOS; desktop retains a manual light/dark choice: `#f4f4f0` light canvas or neutral `#2c2c2c` charcoal. Green boards are the default (`#5f795f` light, `#526b55` dark); Settings can switch to the Linares blue board (`#007A91`). Shared tokens live in `src/App.css`. The earlier design study is archival material, not a dependency of this project.

There is no tab bar. Home contains board-only thumbnails, a settings button and a full-width plus button in its footer. The plus opens **Take photo** (mobile), **Photo library** or **Set up position**. Captured and imported photos run local recognition and open the correction/confirmation screen described above. No logo or title appears in screen headers or completed chat messages. Android's adaptive launcher uses the bare squares from `src-tauri/icons/android/foreground.svg` over a separate light background; the rounded `public/linares-logo-light-logo.png` remains the legacy icon source. iOS uses `public/linares-logo-light.svg`, rendered into all 18 sizes in `gen/apple/Assets.xcassets/AppIcon.appiconset`; iOS supplies the rounded mask. Desktop retains its existing artwork. The empty library shows only text.

Regenerate the iOS icon sizes with `npm run tauri -- icon public/linares-logo-light.svg --output .local/ios-icons --ios-color '#f4f4f0'`, then copy `.local/ios-icons/ios/*.png` into `src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset/`. The native asset catalog is preserved by normal builds.

Debug builds optimize the `sha2` crate as well as image processing. Startup verifies the bundled and cached engine network; unoptimized SHA-256 on the simulator previously held the main thread before the first animated frame. Keep the optimization when changing development profiles.

Startup uses bare squares: the blue square moves top-right to bottom-left over 1 second, then fades into the app over 0.5 seconds. Android 12+ uses the native system splash (`MainActivity.kt`, `res/drawable/launch_logo.xml`, and `values-v31/themes.xml`), with no second React animation. `MainActivity.onCreate` clears older Android 12+ per-app night overrides with `UiModeManager.MODE_NIGHT_AUTO`, restoring system appearance. The `values`/`values-night` resources supply the splash colours; configuration changes also refresh the native window, WebView background and system bars. The frontend signals `finish_launch` after bootstrap; a WebView visual-state callback ensures the home frame is ready before the native fade. Fetching the model list does not delay this handoff. A 5-second fallback prevents a stuck splash if startup fails. iOS always follows the system appearance. Its launch storyboard, UIKit overlay in `src-tauri/native/launch.mm` and WebView use dynamic `LaunchCanvas`/`LaunchInk` colors: a light background with dark squares in light mode, charcoal with light squares in dark mode, plus the blue square in both. The frontend receives the native platform before React starts, ignores older saved appearance choices on Android and iOS and tracks system changes with `prefers-color-scheme`. After two rendered web frames, the overlay fades out over the matching app background. iOS Reduce Motion skips the movement/fade. Older Android and desktop retain the appearance-aware React animation. Web reduced-motion and Android system animation settings are respected.

Android's adaptive launcher foreground has a 12.5% inset on each edge in `icons/android/mipmap-anydpi-v26/ic_launcher.xml` and the matching generated Android resource. This keeps the squares away from circular launcher masks without changing the iOS artwork. Preserve this XML inset when regenerating icons; Tauri's `android_fg_scale` setting does not scale the adaptive foreground. Use the `android_fg` manifest option with `icons/android/foreground.svg`; the foreground must stay transparent outside the three squares. The browser test renders the mask and checks the blue/charcoal pixels remain inside the safe area.

Home shows the five most recently applied tags in a horizontally scrolling row. A plus on the left expands all tags when necessary; tapping pills filters by all selected tags. Selected tags remain available when collapsed, and filtering never reorders them. Recency changes when a position's tags change, not when its discussion is resumed. Long-press a library thumbnail to edit its tags or delete the position; right-click and Shift+F10 also work. Scrolling cancels the hold. The titleless editor previews the position; deletion is a separate action requiring confirmation. Positions do not have stored titles.

Tag editing lives only in the overview, not the analysis board. Attached tags are filled chips with a remove icon; available tags below are outlined chips with an add icon, without section headings. Each addition or removal saves immediately to SQLite. Failed writes leave the previous tags intact and preserve typed text for retry. The New tag field creates tags; it does not filter suggestions. Enter, comma or the add button commits the draft, including comma-separated pastes. Typed matches reuse the existing spelling. Closing needs no confirmation and discards only text not yet added; controls briefly lock during a write to avoid overlapping updates. The limit remains eight tags of up to 32 characters each.

Opening a library entry resumes its existing conversation. Board thumbnails and playable variations open full-screen exploration; closing the board leaves the original position and discussion unchanged. **Start new analysis** explicitly saves the displayed position as a separate library entry with a fresh, empty conversation, without invoking the model. There are no source links or branch trees. New analyses start untagged; existing positions keep their tags. Creating an analysis clears library filters so the new entry is visible when returning home.

Discussion keeps the centered 176px analysis board visible above the independently scrolling chat history, with ranks to its left and files below. Headers contain only Back and Settings. User bubbles are black in light mode and white in dark mode; assistant text uses the canvas. While an answer runs, the three-square indicator alternates diagonal corner movement with quarter turns, matching the website's 12.8-second Move & turn loop. Its moving square matches the selected board colour; companion squares are charcoal in light mode and board-white in dark mode. It has an accessible status label but no visible thinking text, and respects reduced motion. Send has no coloured fill. Exploration omits setup modes, flip/reset, player subtitles and visible FEN; setup retains the required position controls. The layout follows the visual viewport when the keyboard opens.

## Position and Chat

Settings presents Light/Dark choices on desktop, and solid Green/Blue board colour choices on every platform, without section labels. Android and iOS have no appearance control because they always follow the system. The colour controls have accessible names but no visible text. Model and Language open untitled selection modals. The language choices are English (default), Español and Català. Every choice is saved immediately. The saved language switches interface text, accessibility labels, board controls, tags controls and thinking statuses through the shared `src/i18n.ts` table, and applies to all new user-facing model text in every conversation. Model output language is fixed for the duration of each answer. Existing messages, user-created tags, model names, chess notation and structured tool data are not translated. Unknown system/service diagnostics retain their original text.

- `react-chessboard` renders the board and annotations; `chess.js` handles frontend legal moves, FEN, castling and promotions.
- Play by clicking or dragging. Positions reached through legal moves keep their turn, castling rights, en passant and move counters, and **Start new analysis** saves them without setup questions. Set up mode has a white piece row, a black piece row, and a two-row eraser at the right. Changing the placement requires **Continue** and the same turn/castling/last-move review used by photo imports, even after switching back to Play. Undo/redo preserves whether review is needed; resetting to the starting position restores known details. Closing review retains the draft; changing answers invalidates confirmation. Switching back to Play validates and keeps the placement.
- Rust revalidates all positions and continuations with MIT-licensed `cozy-chess` before sending them to Arasan.
- Each user message records its own FEN snapshot. Later board edits do not change earlier message context.
- Playable variations open with previous/next controls and move selection. The model uses Markdown links such as `[1. e4 e5](#variation=e2e4,e7e5)`. Each full UCI sequence is validated with `chess.js` against that message's immutable FEN; displayed notation is derived from the legal moves, not trusted link text. Malformed or illegal links remain plain text. Older plain-text variations are not automatically converted or guessed.
- Engine searches and tool decisions stay internal and do not add status rows or analysis payloads to chat. Stop cancels streaming and engine work; partial answers remain marked as incomplete.

Full-screen analysis shows a black/white evaluation bar to the left of the board, including when inspecting a chat variation. Scores are always from White's perspective, displayed horizontally to one decimal with full precision in the accessible label and tooltip. While a new search runs, the last successful bar and score remain visible with a dimmed number and an accessible updating label; the fill animates to the new value over 350 ms, respecting reduced motion. The previous best-move arrow is never carried over. Before the first result, on failure or when the engine is unavailable, the bar shows a dash instead of a fabricated equal evaluation. Mates and terminal positions have explicit values. The bar compresses large centipawn scores visually and is not a win-probability display.

The **Show best move** lightbulb stays above the board on the right, separate from the Settings header. It is off by default, persists in SQLite and has a neutral filled background when on. It is not in Settings, setup or chat-opened variations. When enabled, ordinary exploration shows a pale-yellow arrow at 82% opacity, with an L-shaped knight jump. The bar and arrow share one 700 ms local Arasan search after a 250 ms navigation debounce, without a model request. Toggling the arrow does not repeat the search. Position changes and closing the board cancel pending work; late results are discarded and returned scores and moves are validated. Searches pause during agent responses and never run for the small chat board or setup. Finished positions are evaluated locally. Builds without Arasan show an unavailable bar and disable the hint toggle. These are short-search estimates; FEN-only evaluation cannot account for earlier repetitions.

Played moves appear below the board, using the same previous/next controls and clickable move strip as chat variations. The strip stays hidden until there is a continuation. Playing from an earlier step replaces everything after that step; no branch tree is created. Forward remains visible but disabled at the end. Manual setup changes start a new move sequence while preserving setup undo/redo.

In an existing analysis, the save icon beside the move counter stores the entire displayed line, including moves ahead of the selected step. **Variations** appears below the move strip once a line is saved, expanding an inline list of opening sequences. Selecting one restores its starting board and full move navigation. Saved lines are immutable snapshots: later exploration does not overwrite them, exact duplicates are deduplicated, and individual deletion requires confirmation. Each snapshot stores its base FEN and 1-128 UCI moves, validated in Rust and rendered as legal SAN in React. Saving never starts a chat or changes the parent position/messages. Unsaved exploration is still temporary; **Start new analysis** separately saves the displayed position as a new discussion.

WebView tap highlights are disabled globally; buttons use neutral pressed feedback while keyboard focus remains visible.

## Local Threads

`rusqlite` stores independent position threads, immutable starting boards, tags and tag-update times, messages, response items, tool outputs and turn status in `conversations.sqlite3` under Tauri's app-data directory. Legacy continuation snapshots remain readable, but new explorations create separate analyses rather than appending snapshots. This workflow change needs no migration and preserves existing discussions. On macOS the database is normally under `~/Library/Application Support/com.robinsrimal.linares/`.

Schema version 4 deliberately deleted pre-existing positions and their discussions once, as requested for this redesign. Version 5 removes the unused title column while preserving every current position, message and tag. Version 6 adds `saved_variations` with an owning-thread foreign key and duplicate protection; deleting the parent also deletes its variations. These schema migrations preserve current positions, messages, settings and account registration. The Linares rename separately changes the app identifier and keychain service to `com.robinsrimal.linares`, so this app starts with a new database and credentials. It does not open or modify Lucena's data. Manual desktop appearance uses the separate `linares.appearance` localStorage key; Android and iOS ignore it.

Completed turns replay the full Responses API context, including opaque encrypted reasoning items and matching function-call outputs. Incomplete turns are preserved in the UI but excluded from replay. An interrupted app session is marked as interrupted on restart. Thread deletion cascades to its messages. WAL and foreign keys are enabled.

API-reported token usage and model IDs persist in SQLite for diagnostics, separately from the replayed conversation, but are not displayed in chat.

If a request is stopped, fails or loses its stream before a usage report arrives, its diagnostic record can cover only reported requests. These counts are cumulative consumption, not current context size or your remaining ChatGPT allowance. No dollar estimate or account-wide billing dashboard is included.

OAuth access/refresh/ID tokens live in the OS keychain, not SQLite or React. The host identifier and issued client ID are nonsecret local settings. The database is not encrypted; the macOS app-data directory is owner-only. Requests send the selected thread's completed history, board snapshots and tool results to OpenAI. There is no cloud thread store or cross-device sync.

## Agent

The Rust backend calls the public Responses API directly with OAuth, `store: false` and `stream: true`. It owns streaming, context and function execution. The `chess` namespace exposes three read-only tools:

- `inspect_position`: pieces, legal moves, board status and optional square attackers; supports legal hypothetical continuations.
- `analyze_position`: Arasan MultiPV and targeted `searchmoves`, bounded to 100-30000 ms per call, 1-5 lines and one CPU thread. The agent is instructed to start with short searches and can request longer ones when needed. The timeout allows 15 extra seconds for startup and overhead, and Stop can cancel an agent search.
- `no_search_needed`: an explicit, recorded exemption for social/app conversation, general concepts unrelated to the position, or rewriting without new claims. It is not displayed as a board or engine check.

Each turn starts with `tool_choice: required`, including follow-ups. Text is withheld until a tool succeeds or a valid no-search decision is recorded; failed calls do not satisfy this gate. Afterward the agent can continue investigating or answer. Instructions require targeted checks of disputed squares and new continuations, and Arasan comparisons for evaluative claims. This enforces a fresh tool step, not the semantic quality of the model's chosen checks or exemption; those still need evaluation with real conversations.

The instructions in `src-tauri/src/instructions.txt` use four research objectives: possibilities, constraints, consequential changes and attempts to refute conclusions. They are not mandatory answer headings or a chess-theme checklist. The agent has no arbitrary code or shell access. A turn has at most 16 tool executions over 8 tool rounds, followed by a tool-free answer request.

## Verification

```sh
npm test
npm run build
npm run test:e2e
cd src-tauri
cargo test --lib
ARASAN_PATH=/absolute/path/to/arasanx-64-neon cargo test --lib real_arasan -- --ignored
```

Playwright uses installed Google Chrome. Its native-IPC fixture tests UI wiring only; it does not claim to test the real OpenAI service. Rust tests separately exercise SQLite persistence, legal chess operations, OAuth callback checks and response completion. The optional Arasan test uses the actual engine and network.

`npm test` first runs the standalone recognition-setup and native asset-pin checks. Missing/invalid
model handling is always tested; import, offline-cache and optional-fixture checks
run when the pinned model has been prepared. Setup tests make no network requests. `third-party/runtime-assets.json` is the
source for pinned engine/model metadata; preparation scripts read it and tests
check native verification constants against it.

The frontend is grouped into `board/`, `chat/`, `library/`, `settings/` and `ui/`.
`App.tsx` coordinates navigation and shared state. Settings writes and sign-in
share one save path; refreshing the library does not overwrite local preferences.
Android prepares the engine once per process, retrying only failed preparation.
Browser tests are split by feature and share `tests/mock-native.ts`, which uses
the command types in `src/api.ts`. `npm run typecheck` checks the app and tests.

## Prototype Limits

- iOS has native launch, persistence, recognition and an embedded engine, tested in simulators. Mobile OAuth/live chat acceptance, physical-device performance/camera checks, release signing and App Store distribution remain unfinished.
- Android bundles Arasan for offline hints and engine-backed chat. The ARM64 APK is debug-signed for testing, not Play Store distribution. Live ChatGPT sign-in and a full authenticated turn still need physical-device acceptance; do not treat emulator engine tests as verification of the account flow.
- Photo recognition supports JPEG, PNG and WebP, plus HEIC/HEIF on iOS. Physical-device capture and inference/memory acceptance tests remain outstanding. Every result requires correction/confirmation; model scores are not calibrated accuracy probabilities.
- One ChatGPT registration is supported per installation. Signing out removes credentials but retains that registration for reconnecting the same account/workspace.
- Live OAuth consent, model availability and a full authenticated agent turn require the user's account and have not been verified by automated tests.
- FEN cannot recover repetition history before the snapshot. Supplied tool continuations preserve their own move history for engine search.
- Long conversations stop at a local context-size guard rather than silently dropping evidence. Automatic summarization and branching are intentionally omitted.
- Engine-backed explanations can still be wrong; this prototype is for evaluating that behavior, not claiming coaching reliability.
