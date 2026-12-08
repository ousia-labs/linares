# GLib 0.18 security backport

This is the crates.io `glib` 0.18.5 source archive, with the two-line
[upstream fix](https://github.com/gtk-rs/gtk-rs-core/pull/1343/files) for
[RUSTSEC-2024-0429](https://rustsec.org/advisories/RUSTSEC-2024-0429.html)
applied to `src/variant_iter.rs`. The output pointer is mutable and passed as
`&mut p`, so optimized builds cannot discard the C function's write through it.
The upstream MIT license and copyright notices are retained.

Archive: https://static.crates.io/crates/glib/glib-0.18.5.crate

SHA-256: `233daaf6e83ae6a12a52055f568f9d7cf4671dabb78ff9560ab6da230ce00ee5`

The package version remains 0.18.5. Tauri's Linux/BSD GTK3 stack requires
`glib ^0.18`; the released fix starts at 0.20.0 and cannot replace it directly.
Cargo's `[patch.crates-io]` selects this source without changing the GTK ABI.
Remove the override and this directory when Tauri supports a patched upstream
release. Do not suppress the advisory or change the version to claim an upgrade.

Verify the existing iterator regression tests with optimizations enabled
(requires GLib development libraries and `pkg-config`):

```sh
cargo test --manifest-path third-party/glib/Cargo.toml --release --lib variant_iter::tests --target-dir .local/glib-tests
```
