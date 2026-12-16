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

    // Keep the system's centered logo in place until the app is ready.
    NSString *name = [NSBundle.mainBundle objectForInfoDictionaryKey:@"UILaunchStoryboardName"];
    UIView *launch = [UIStoryboard storyboardWithName:name bundle:nil].instantiateInitialViewController.view;
    launch.frame = web.bounds;
    launch.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
    launch.accessibilityIdentifier = @"launch-splash";
    [web addSubview:launch];
    objc_setAssociatedObject(web, &launchKey, launch, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    // Let the app through even if WebKit fails to send the handoff.
    __weak WKWebView *weakWeb = web;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 5*NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        WKWebView *owner = weakWeb;
        if (!owner) return;
        [objc_getAssociatedObject(owner, &launchKey) removeFromSuperview];
        objc_setAssociatedObject(owner, &launchKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    });
}

extern "C" void linares_launch_finish(void *pointer) {
    WKWebView *web = (__bridge WKWebView *)pointer;
    UIView *launch = objc_getAssociatedObject(web, &launchKey);
    if (!launch) return;
    [web callAsyncJavaScript:@"await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))"
                  arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld
          completionHandler:^(id, NSError *) {
        if (objc_getAssociatedObject(web, &launchKey) != launch) return;
        objc_setAssociatedObject(web, &launchKey, nil, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        [UIView animateWithDuration:UIAccessibilityIsReduceMotionEnabled() ? 0 : 0.22
                         animations:^{ launch.alpha = 0; }
                         completion:^(BOOL) { [launch removeFromSuperview]; }];
    }];
}
