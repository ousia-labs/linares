use std::ffi::c_void;
use crate::store::Result;
use base64::{Engine, engine::general_purpose::STANDARD};
use sha2::{Digest, Sha256};
use tokio::sync::oneshot;

unsafe extern "C" {
    fn linares_launch_install(webview: *mut c_void);
    fn linares_launch_finish(webview: *mut c_void);
    fn linares_pick_library_photo(
        webview: *mut c_void, max_bytes: usize, context: *mut c_void,
        reply: extern "C" fn(*mut c_void, i32, *const u8, usize),
    );
    fn linares_heic_to_jpeg(bytes: *const u8, length: usize, max_pixels: u64, max_side: u32,
                            output: *mut u8, capacity: usize, written: *mut usize) -> i32;
}

type PhotoSender = oneshot::Sender<Result<Option<String>>>;

extern "C" fn library_photo_reply(context: *mut c_void, status: i32, bytes: *const u8, len: usize) {
    // The delegate completes exactly once, including cancellation. The
    // provider owns the bytes and keeps them alive only for this callback.
    let sender = unsafe { Box::from_raw(context.cast::<PhotoSender>()) };
    let result = match status {
        1 => Ok(None),
        3 => Err("Choose an image smaller than 20 MB.".into()),
        0 if !bytes.is_null() && (1..=crate::recognition::MAX_BYTES).contains(&len) => {
            let data = unsafe { std::slice::from_raw_parts(bytes, len) };
            let mime = match image::guess_format(data) {
                Ok(image::ImageFormat::Png) => "image/png",
                Ok(image::ImageFormat::WebP) => "image/webp",
                Ok(image::ImageFormat::Jpeg) => "image/jpeg",
                _ => "image/heic",
            };
            let mut url = format!("data:{mime};base64,");
            STANDARD.encode_string(data, &mut url);
            Ok(Some(url))
        }
        _ => Err("Could not read this photo.".into()),
    };
    let _ = sender.send(result);
}

pub async fn pick_library_photo(view: tauri::Webview) -> Result<Option<String>> {
    let (sender, receiver) = oneshot::channel::<Result<Option<String>>>();
    view.with_webview(move |web| unsafe {
        linares_pick_library_photo(
            web.inner(), crate::recognition::MAX_BYTES,
            Box::into_raw(Box::new(sender)).cast(), library_photo_reply,
        );
    }).map_err(|_| "Could not read this photo.")?;
    receiver.await.map_err(|_| "Could not read this photo.")?
}

pub fn heic_to_jpeg(bytes: &[u8], max_bytes: usize, max_pixels: u64, max_side: u32) -> Result<Vec<u8>> {
    let mut jpeg = vec![0; max_bytes];
    let mut written = 0;
    let status = unsafe {
        linares_heic_to_jpeg(bytes.as_ptr(), bytes.len(), max_pixels, max_side,
                            jpeg.as_mut_ptr(), jpeg.len(), &mut written)
    };
    match status {
        0 if written > 0 && written <= jpeg.len() => { jpeg.truncate(written); Ok(jpeg) }
        1 => Err("Use a JPEG, PNG, WebP or HEIC photo.".into()),
        2 => Err("Choose a photo between 64 pixels and 24 megapixels.".into()),
        4 => Err("Choose an image smaller than 20 MB.".into()),
        _ => Err("Could not read this photo.".into()),
    }
}

pub fn install(view: tauri::WebviewWindow) -> tauri::Result<()> {
    view.with_webview(|web| unsafe { linares_launch_install(web.inner()) })
}

pub fn finish(view: tauri::Webview) -> tauri::Result<()> {
    view.with_webview(|web| unsafe { linares_launch_finish(web.inner()) })
}

pub fn prepare_engine(cache: &std::path::Path) -> Result<String> {
    const NETWORK: &[u8] = include_bytes!("../../.local/arasan-src/network/arasanv8-20261005.nnue");
    const HASH: &str = "1f98bc6c1ac615646d66d409e138225c56765ad0c1065f1ce20a22a56c631927";
    if format!("{:x}", Sha256::digest(NETWORK)) != HASH { return Err("Bundled engine network failed verification.".into()); }
    std::fs::create_dir_all(cache).map_err(|e| e.to_string())?;
    let path = cache.join("arasanv8-20261005.nnue");
    let valid = std::fs::read(&path).is_ok_and(|bytes| format!("{:x}", Sha256::digest(&bytes)) == HASH);
    if !valid {
        let temporary = cache.join("arasan-network.tmp");
        std::fs::write(&temporary, NETWORK).map_err(|e| e.to_string())?;
        std::fs::rename(temporary, &path).map_err(|e| e.to_string())?;
    }
    path.to_str().map(str::to_string).ok_or_else(|| "Invalid engine network path.".into())
}
