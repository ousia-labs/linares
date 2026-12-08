#import <Foundation/Foundation.h>
#import <ImageIO/ImageIO.h>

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
