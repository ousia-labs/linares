fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("ios") {
        println!("cargo:rerun-if-changed=native/launch.mm");
        cc::Build::new().cpp(true).file("native/launch.mm")
            .flag("-fobjc-arc").compile("linares_launch");
        println!("cargo:rerun-if-changed=native/photo.mm");
        cc::Build::new().cpp(true).file("native/photo.mm")
            .flag("-fobjc-arc").compile("linares_photo");
        println!("cargo:rustc-link-lib=framework=ImageIO");
        println!("cargo:rustc-link-lib=framework=PhotosUI");
        let source = std::path::Path::new("../.local/arasan-src/src");
        assert!(source.join("search.cpp").is_file(), "Run npm run ios:prepare first.");
        println!("cargo:rerun-if-changed=native/arasan.cpp");
        println!("cargo:rerun-if-changed=native/arasan.h");
        println!("cargo:rerun-if-changed=native/arasan-sources.txt");
        println!("cargo:rerun-if-changed=../.local/arasan-src/src");
        let mut engine = cc::Build::new();
        engine.cpp(true).std("c++17").opt_level(3).warnings(false)
            .flag("-fno-strict-aliasing").define("NDEBUG", None)
            .define("SIMD", None).define("NEON", None)
            .include(source).include(source.join("nnue"))
            .file("native/arasan.cpp");
        for file in include_str!("native/arasan-sources.txt").split_whitespace() {
            engine.file(source.join(file));
        }
        engine.compile("linares_arasan");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        // NDK r26 defaults to 4 KiB; newer Android devices also use 16 KiB pages.
        println!("cargo:rustc-link-arg=-Wl,-z,max-page-size=16384");
        println!("cargo:rustc-link-arg=-Wl,-z,common-page-size=16384");
    }
    tauri_build::build()
}
