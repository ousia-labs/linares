#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

static const char launchKey = 0;

extern "C" void linares_launch_install(void *pointer) {
    WKWebView *web = (__bridge WKWebView *)pointer;
    if (objc_getAssociatedObject(web, &launchKey)) return;
    web.window.overrideUserInterfaceStyle = UIUserInterfaceStyleUnspecified;
    web.opaque = NO;
    web.backgroundColor = [UIColor colorNamed:@"LaunchCanvas"];
    web.scrollView.backgroundColor = web.backgroundColor;
    UIView *launch = [[UIView alloc] initWithFrame:web.bounds];
    launch.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    // Share the storyboard's dynamic palette so startup follows the device appearance.
    launch.backgroundColor = [UIColor colorNamed:@"LaunchCanvas"];
    launch.accessibilityIdentifier = @"launch-splash";
    UIView *logo = [[UIView alloc] initWithFrame:CGRectMake(0, 0, 112, 112)];
    logo.translatesAutoresizingMaskIntoConstraints = NO;
    [launch addSubview:logo];
    [NSLayoutConstraint activateConstraints:@[
        [logo.centerXAnchor constraintEqualToAnchor:launch.centerXAnchor],
        [logo.centerYAnchor constraintEqualToAnchor:launch.centerYAnchor],
        [logo.widthAnchor constraintEqualToConstant:112],
        [logo.heightAnchor constraintEqualToConstant:112]
    ]];
    const CGFloat scale = 112.0 / 128;
    for (int i = 0; i < 3; i++) {
        CGRect rect = i == 0 ? CGRectMake(24,22,36,36) : i == 1 ? CGRectMake(68,66,36,36) : CGRectMake(24,66,36,36);
        UIView *tile = [[UIView alloc] initWithFrame:CGRectMake(rect.origin.x*scale, rect.origin.y*scale, 36*scale, 36*scale)];
        tile.backgroundColor = i == 2 ? [UIColor colorWithRed:0 green:122.0/255 blue:145.0/255 alpha:1]
                                     : [UIColor colorNamed:@"LaunchInk"];
        [logo addSubview:tile];
    }
    [web addSubview:launch];
    objc_setAssociatedObject(web, &launchKey, launch, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    // A failed bootstrap must never leave the native overlay covering the app indefinitely.
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 5*NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        [launch removeFromSuperview];
    });
}

extern "C" void linares_launch_finish(void *pointer) {
    WKWebView *web = (__bridge WKWebView *)pointer;
    UIView *launch = objc_getAssociatedObject(web, &launchKey);
    // Reveal the home screen only once WebKit has committed its frame.
    [web callAsyncJavaScript:@"await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))"
                  arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld
          completionHandler:^(id value, NSError *error) {
        [launch removeFromSuperview];
    }];
}
