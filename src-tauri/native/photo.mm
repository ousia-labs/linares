#import <Foundation/Foundation.h>
#import <ImageIO/ImageIO.h>
#import <PhotosUI/PHPicker.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

// PHPicker's delegate is weak. Keep one delegate with the presented picker,
// and retain it through the provider's asynchronous file read.
typedef void (*PhotoReply)(void *, int, const uint8_t *, size_t);
enum PhotoStatus { PhotoReady, PhotoCancelled, PhotoUnreadable, PhotoTooLarge };

@interface LinaresLibraryPicker : NSObject <PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate>
@property (nonatomic) void *context;
@property (nonatomic) PhotoReply reply;
@property (nonatomic) size_t maxBytes;
@end

@implementation LinaresLibraryPicker
- (void)finish:(PhotoStatus)status data:(NSData *)data {
    // Rust hands us a single-use sender. Cancel and interactive dismissal
    // must never both consume it.
    @synchronized (self) {
        if (!_context) return;
        void *context = _context;
        _context = nullptr;
        _reply(context, status, (const uint8_t *)data.bytes, data.length);
    }
}

- (void)dealloc {
    if (_context) _reply(_context, PhotoCancelled, nullptr, 0);
}

- (void)presentationControllerDidDismiss:(UIPresentationController *)controller {
    [self finish:PhotoCancelled data:nil];
}

- (void)picker:(PHPickerViewController *)picker didFinishPicking:(NSArray<PHPickerResult *> *)results {
    picker.delegate = nil;
    picker.presentationController.delegate = nil;
    NSItemProvider *provider = results.firstObject.itemProvider;
    [picker dismissViewControllerAnimated:YES completion:^{
        if (!provider) {
            [self finish:PhotoCancelled data:nil];
            return;
        }
        // The temporary file is only valid inside this callback. Read it
        // off the UI thread, preserving the format and EXIF orientation.
        [provider loadFileRepresentationForTypeIdentifier:@"public.image" completionHandler:^(NSURL *url, NSError *error) {
            NSNumber *size = nil;
            if (error || !url || ![url getResourceValue:&size forKey:NSURLFileSizeKey error:nil]) {
                [self finish:PhotoUnreadable data:nil];
            } else if (size.unsignedLongLongValue > self.maxBytes) {
                [self finish:PhotoTooLarge data:nil];
            } else {
                NSData *data = [NSData dataWithContentsOfURL:url options:NSDataReadingMappedIfSafe error:nil];
                [self finish:data.length ? PhotoReady : PhotoUnreadable data:data];
            }
        }];
    }];
}
@end

extern "C" void linares_pick_library_photo(void *pointer, size_t maxBytes, void *context, PhotoReply reply) {
    WKWebView *web = (__bridge WKWebView *)pointer;
    UIViewController *host = web.window.rootViewController;
    if (!host || host.presentedViewController) {
        reply(context, PhotoUnreadable, nullptr, 0);
        return;
    }
    PHPickerConfiguration *config = [[PHPickerConfiguration alloc] init];
    config.filter = PHPickerFilter.imagesFilter;
    config.selectionLimit = 1;
    PHPickerViewController *picker = [[PHPickerViewController alloc] initWithConfiguration:config];
    LinaresLibraryPicker *delegate = [LinaresLibraryPicker new];
    delegate.context = context;
    delegate.reply = reply;
    delegate.maxBytes = maxBytes;
    static const char pickerKey = 0;
    objc_setAssociatedObject(picker, &pickerKey, delegate, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    picker.delegate = delegate;
    picker.presentationController.delegate = delegate;
    [host presentViewController:picker animated:YES completion:nil];
}

extern "C" int linares_heic_to_jpeg(const uint8_t *bytes, size_t length,
                                    uint64_t maxPixels, uint32_t maxSide,
                                    uint8_t *output, size_t capacity, size_t *written) {
    @autoreleasepool {
        NSData *data = [NSData dataWithBytesNoCopy:(void *)bytes length:length freeWhenDone:NO];
        CGImageSourceRef source = CGImageSourceCreateWithData((__bridge CFDataRef)data,
            (__bridge CFDictionaryRef)@{(__bridge NSString *)kCGImageSourceShouldCache: @NO});
        if (!source) return 3;
        NSString *type = (__bridge NSString *)CGImageSourceGetType(source);
        if (![type isEqualToString:@"public.heic"] && ![type isEqualToString:@"public.heif"]) {
            CFRelease(source);
            return 1;
        }
        size_t index = CGImageSourceGetPrimaryImageIndex(source);
        NSDictionary *properties = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source, index, nullptr));
        uint64_t width = [properties[(__bridge NSString *)kCGImagePropertyPixelWidth] unsignedLongLongValue];
        uint64_t height = [properties[(__bridge NSString *)kCGImagePropertyPixelHeight] unsignedLongLongValue];
        if (width < 64 || height < 64 || width > maxSide || height > maxSide || width * height > maxPixels) {
            CFRelease(source);
            return 2;
        }
        // Full-size decoding with the container/EXIF transform applied exactly once.
        CGImageRef image = CGImageSourceCreateThumbnailAtIndex(source, index, (__bridge CFDictionaryRef)@{
            (__bridge NSString *)kCGImageSourceCreateThumbnailFromImageAlways: @YES,
            (__bridge NSString *)kCGImageSourceCreateThumbnailWithTransform: @YES,
            (__bridge NSString *)kCGImageSourceThumbnailMaxPixelSize: @(MAX(width, height)),
            (__bridge NSString *)kCGImageSourceShouldAllowFloat: @NO
        });
        CFRelease(source);
        if (!image) return 3;
        NSMutableData *jpeg = [NSMutableData data];
        CGImageDestinationRef destination = CGImageDestinationCreateWithData((__bridge CFMutableDataRef)jpeg,
            CFSTR("public.jpeg"), 1, nullptr);
        if (!destination) { CGImageRelease(image); return 3; }
        CGImageDestinationAddImage(destination, image, (__bridge CFDictionaryRef)@{
            (__bridge NSString *)kCGImageDestinationLossyCompressionQuality: @0.95,
            (__bridge NSString *)kCGImagePropertyOrientation: @1
        });
        bool success = CGImageDestinationFinalize(destination);
        CFRelease(destination);
        CGImageRelease(image);
        if (!success || jpeg.length == 0) return 3;
        if (jpeg.length > capacity) return 4;
        memcpy(output, jpeg.bytes, jpeg.length);
        *written = jpeg.length;
        return 0;
    }
}
