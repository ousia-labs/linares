<p align="center">
  <img src="public/linares-logo-light-logo.png" alt="Linares logo" width="160">
</p>

<h1 align="center">Linares</h1>

<p align="center"><strong>Meet your new chess coach.</strong></p>

Linares is a free chess analysis app for Android and iPhone. Photograph a board,
explore moves with a chess engine, and ask questions about the position.

## License

Linares’s own code is licensed under [MIT](LICENSE). Third-party components retain
their own licenses. The ChessQ photo-recognition model uses
[PolyForm Noncommercial](third-party/chessq/LICENSE); the app’s MIT license does
not override the model’s restrictions.

## Run locally

For desktop development on an Apple Silicon Mac, install Node.js 22.12+, Rust
(the version in `rust-toolchain.toml`), CMake and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

Download [Arasan 26.1](https://github.com/jdart1/arasan-chess/releases/tag/v26.1).
Place `arasanx-64-neon` and its matching `.nnue` file in `.local/arasan/`.

From the project root:

```sh
npm ci
npm run recognition:prepare -- --download
npm run tauri dev
```

The model download is only needed on initial setup. For conversations, connect
ChatGPT in Settings and choose a model.
