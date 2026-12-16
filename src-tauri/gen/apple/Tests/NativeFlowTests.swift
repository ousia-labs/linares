import XCTest
import WebKit
import ImageIO
import PhotosUI

// PHPickerResult has no public initializer. Supply the item provider to
// the Objective-C delegate without reading anyone's photo library.
private final class LibrarySelection: NSObject {
    @objc let itemProvider: NSItemProvider
    init(_ provider: NSItemProvider) { itemProvider = provider }
}

@MainActor final class NativeFlowTests: XCTestCase {
    private let start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
    private var web: WKWebView!

    private func findWeb(_ view: UIView) -> WKWebView? {
        if let web = view as? WKWebView { return web }
        return view.subviews.lazy.compactMap { self.findWeb($0) }.first
    }
    override func setUp() async throws {
        for _ in 0..<200 {
            let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }
            web = windows.lazy.compactMap { self.findWeb($0) }.first
            if let web, (try? await web.evaluateJavaScript("Boolean(window.__TAURI_INTERNALS__?.invoke)")) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        XCTFail("The native WebView did not become ready.")
    }
    private func unwrap<T>(_ value: T?) throws -> T { try XCTUnwrap(value) }
    private func heic(_ image: CGImage, orientation: Int = 1) throws -> Data {
        let data = NSMutableData()
        let destination = try unwrap(CGImageDestinationCreateWithData(data, "public.heic" as CFString, 1, nil))
        CGImageDestinationAddImage(destination, image, [
            kCGImageDestinationLossyCompressionQuality: 1.0,
            kCGImagePropertyOrientation: orientation
        ] as CFDictionary)
        XCTAssertTrue(CGImageDestinationFinalize(destination), "HEIC fixture encoding failed")
        return data as Data
    }
    private func js(_ body: String, _ args: [String: Any] = [:]) async throws -> Any? {
        try await web.callAsyncJavaScript(body, arguments: args, in: nil, contentWorld: .page)
    }
    private func invoke(_ command: String, _ args: [String: Any] = [:]) async throws -> Any? {
        try await js("return await window.__TAURI_INTERNALS__.invoke(command, args)", ["command": command, "args": args])
    }
    private func waitFor(_ expression: String) async throws {
        for _ in 0..<300 {
            if (try? await web.evaluateJavaScript(expression)) as? Bool == true { return }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        throw NSError(domain: "NativeFlowTests", code: 1, userInfo: [NSLocalizedDescriptionKey: "Timed out: \(expression)"])
    }
    private func click(_ name: String) async throws {
        _ = try await js("""
            for (let i = 0; i < 300; i++) {
                const button = [...document.querySelectorAll('button, [role="button"]')].find(el => (el.getAttribute('aria-label') || el.innerText.replace(/\\s+/g, ' ').trim()) === name);
                if (button && !button.disabled && !button.closest('[inert]')) {
                    button.click();
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                    return;
                }
                await new Promise(resolve => setTimeout(resolve, 50));
            }
            throw new Error('Button unavailable: ' + name);
            """, ["name": name])
    }

    private func pickLibraryPhoto(_ provider: NSItemProvider?) async throws {
        let host = try unwrap(web.window?.rootViewController)
        try await click("Photo library")
        for _ in 0..<100 {
            if let picker = host.presentedViewController as? PHPickerViewController,
               picker.viewIfLoaded?.window != nil, picker.transitionCoordinator == nil {
                // PhotosUI's Swift overlay expects a Swift-created picker.
                // Read the configuration and delegate through their ObjC properties.
                XCTAssertEqual(picker.value(forKeyPath: "configuration.selectionLimit") as? Int, 1)
                let delegate = try unwrap(picker.value(forKey: "delegate") as? NSObject)
                let results = provider.map { [LibrarySelection($0)] } ?? []
                _ = delegate.perform(NSSelectorFromString("picker:didFinishPicking:"), with: picker, with: results)
                return
            }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        XCTFail("Photo library did not present PHPickerViewController directly")
    }

    func testPhotoLibraryOpensDirectlyAndCanRetryAfterCancellation() async throws {
        try await click("New position")
        try await pickLibraryPhoto(nil)
        try await waitFor("!!document.querySelector('.new-position-actions[aria-busy=false]') && !document.querySelector('[role=alert]')")
        let image = UIGraphicsImageRenderer(size: CGSize(width: 96, height: 96)).pngData { context in
            UIColor.brown.setFill()
            context.fill(CGRect(x: 0, y: 0, width: 96, height: 96))
        }
        let provider = NSItemProvider(item: image as NSData, typeIdentifier: "public.png")
        try await pickLibraryPhoto(provider)
        try await waitFor("!!document.querySelector('[data-testid=photo-board]') && !!document.querySelector('.compare-photo img[src^=\"data:image/png;base64,\"]')?.naturalWidth")
        try await click("Close board")
    }

    func testVisibleSetupExplorationAndSavedVariation() async throws {
        let before = try unwrap(try await invoke("bootstrap") as? [String: Any])
        let previous = Set((before["threads"] as? [[String: Any]] ?? []).compactMap { $0["id"] as? String })
        var created: String?
        do {
            try await click("New position")
            try await click("Set up position")
            try await click("Continue")
            try await click("Save position")
            try await waitFor("!!document.querySelector('[aria-label=\"Explore starting position\"]')")
            let saved = try unwrap(try await invoke("bootstrap") as? [String: Any])
            created = (saved["threads"] as? [[String: Any]] ?? []).compactMap { $0["id"] as? String }.first { !previous.contains($0) }
            let id = try unwrap(created)
            try await click("Explore starting position")
            try await waitFor("!!document.querySelector('.evaluation-white')")
            try await click("Square e2")
            try await click("Square e4")
            try await waitFor("[...document.querySelectorAll('.variation-moves button')].some(el => el.textContent === '1. e4' && !el.disabled)")
            try await click("Square e7")
            try await click("Square e5")
            try await waitFor("[...document.querySelectorAll('.variation-moves button')].some(el => el.textContent === '1... e5' && !el.disabled)")
            try await click("Save variation")
            try await waitFor("!!document.querySelector('[aria-label=\"Variation saved\"]:disabled')")
            try await click("Edit position")
            _ = try await js("""
                const input = document.querySelector('[aria-label="Position title"]');
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "Opening");
                input.dispatchEvent(new Event("input", {bubbles: true}));
                """)
            try await click("Close")
            try await waitFor("document.querySelector('.screen-title')?.textContent === 'Opening' && document.querySelector('.variation-moves [aria-current=step]')?.textContent === '1... e5'")
            try await click("Close board")
            try await waitFor("document.querySelector('.screen-title')?.textContent === 'Opening'")
            _ = try await js("window.nativeTestBeforeReload = true")
            web.reload()
            try await waitFor("!window.nativeTestBeforeReload && !!document.querySelector('.position-open') && !document.querySelector('.ios-app[inert]')")
            _ = try await js("document.querySelector('[data-board-id=\"library-' + id + '\"]').closest('button').click()", ["id": id])
            try await click("Explore starting position")
            try await waitFor("!!document.querySelector('.saved-variations > button')")
            _ = try await js("document.querySelector('.saved-variations > button').click()")
            try await click("1. e4 e5")
            try await click("1... e5")
            let board = try await js("return document.querySelector('[data-testid=\"chessboard\"]').dataset.fen") as? String
            XCTAssertEqual(board, "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2")
            let detail = try unwrap(try await invoke("get_thread", ["id": id]) as? [String: Any])
            XCTAssertEqual((detail["messages"] as? [Any])?.count, 0)
            XCTAssertEqual((detail["thread"] as? [String: Any])?["title"] as? String, "Opening")
            XCTAssertEqual((detail["thread"] as? [String: Any])?["tags"] as? [String], ["White"])
            XCTAssertEqual((detail["thread"] as? [String: Any])?["initialFen"] as? String, start)
            try await click("Close board")
            try await click("Back to positions")
            _ = try await invoke("delete_thread", ["id": id])
        } catch {
            if let created { _ = try? await invoke("delete_thread", ["id": created]) }
            throw error
        }
    }

    func testLaunchPaletteInBothDeviceAppearances() throws {
        let name = try unwrap(Bundle.main.object(forInfoDictionaryKey: "UILaunchStoryboardName") as? String)
        let screen = try unwrap(UIStoryboard(name: name, bundle: .main).instantiateInitialViewController())
        XCTAssertEqual(screen.view.subviews.count, 1)
        let logo = try unwrap(screen.view.subviews.first)
        XCTAssertEqual(logo.subviews.count, 3)
        for size in [CGSize(width: 402, height: 874), CGSize(width: 844, height: 390), CGSize(width: 768, height: 1024)] {
            screen.view.frame = CGRect(origin: .zero, size: size)
            screen.view.layoutIfNeeded()
            let side: CGFloat = 80
            XCTAssertEqual(logo.center.x, size.width * 0.5, accuracy: 0.5)
            XCTAssertEqual(logo.center.y, size.height * 0.5, accuracy: 0.5)
            XCTAssertEqual(logo.bounds.width, side, accuracy: 0.5)
            XCTAssertEqual(logo.bounds.height, side, accuracy: 0.5)
            let blue = try unwrap(logo.subviews.last)
            XCTAssertEqual(blue.frame.minX, 0, accuracy: 0.5)
            XCTAssertEqual(blue.frame.minY, side * 0.55, accuracy: 0.5)
            XCTAssertEqual(blue.frame.width, side * 0.45, accuracy: 0.5)
        }
        for style: UIUserInterfaceStyle in [.light, .dark] {
            screen.overrideUserInterfaceStyle = style
            let canvas: [CGFloat] = style == .dark ? [37, 36, 34] : [247, 246, 240]
            let ink: [CGFloat] = style == .dark ? [255, 253, 246] : [35, 35, 32]
            let accent: [CGFloat] = style == .dark ? [107, 200, 220] : [4, 124, 148]
            for (color, components) in [(screen.view.backgroundColor, canvas), (logo.subviews[0].backgroundColor, ink), (logo.subviews[2].backgroundColor, accent)] {
                let resolved = try unwrap(color).resolvedColor(with: UITraitCollection(userInterfaceStyle: style))
                var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
                XCTAssertTrue(resolved.getRed(&red, green: &green, blue: &blue, alpha: &alpha))
                XCTAssertEqual(red, components[0] / 255, accuracy: 0.001)
                XCTAssertEqual(green, components[1] / 255, accuracy: 0.001)
                XCTAssertEqual(blue, components[2] / 255, accuracy: 0.001)
                XCTAssertEqual(alpha, 1)
            }
        }
    }

    func testSystemAppearanceUpdatesWebViewAndSettings() async throws {
        let window = try unwrap(web.window)
        let original = window.overrideUserInterfaceStyle
        XCTAssertEqual(original, .unspecified)
        defer { window.overrideUserInterfaceStyle = original }
        for style: UIUserInterfaceStyle in [.light, .dark, .light] {
            window.overrideUserInterfaceStyle = style
            let mode = style == .dark ? "dark" : "light"
            try await waitFor("window.__LINARES_PLATFORM__ === 'ios' && document.documentElement.dataset.appearance === '\(mode)'")
            let background = try await js("return getComputedStyle(document.querySelector('.ios-app')).backgroundColor") as? String
            XCTAssertEqual(background, style == .dark ? "rgb(37, 36, 34)" : "rgb(247, 246, 240)")
            XCTAssertEqual(web.backgroundColor?.resolvedColor(with: web.traitCollection), UIColor(named: "LaunchCanvas")?.resolvedColor(with: web.traitCollection))
            _ = try await invoke("set_appearance", ["dark": style != .dark])
            XCTAssertEqual(window.overrideUserInterfaceStyle, style)
        }
        _ = try await js("window.appearanceTestBeforeReload = true")
        web.reload()
        try await waitFor("!window.appearanceTestBeforeReload && document.documentElement.dataset.appearance === 'light' && !document.querySelector('.ios-app[inert]')")
        try await click("Settings")
        let controls = try await js("return {appearance: document.querySelectorAll('input[name=appearance]').length, board: document.querySelectorAll('input[name=board-colour]').length}") as? [String: Int]
        XCTAssertEqual(controls?["appearance"], 0)
        XCTAssertEqual(controls?["board"], 2)
        try await click("Close")
    }

    func testPageScaleStaysFixed() async throws {
        try await waitFor("Boolean(document.querySelector('.ios-app:not([inert])'))")
        XCTAssertEqual(web.scrollView.zoomScale, 1, accuracy: 0.001)
        XCTAssertEqual(web.scrollView.minimumZoomScale, 1, accuracy: 0.001)
        XCTAssertEqual(web.scrollView.maximumZoomScale, 1, accuracy: 0.001)
    }

    func testNativeLaunchAndLocalPersistence() async throws {
        let bootstrap = try unwrap(try await invoke("bootstrap") as? [String: Any])
        XCTAssertEqual(bootstrap["platform"] as? String, "ios")
        XCTAssertEqual(bootstrap["nativeSplash"] as? Bool, true)
        XCTAssertEqual(bootstrap["analysisAvailable"] as? Bool, true)
        try await waitFor("Boolean(document.querySelector('.ios-app:not([inert])'))")
        for _ in 0..<40 {
            if !web.subviews.contains(where: { $0.accessibilityIdentifier == "launch-splash" }) { break }
            try await Task.sleep(nanoseconds: 50_000_000)
        }
        let reactSplashCount = try await js("return document.querySelectorAll('.launch-splash').length") as? Int
        XCTAssertEqual(reactSplashCount, 0)
        XCTAssertFalse(web.subviews.contains { $0.accessibilityIdentifier == "launch-splash" })
        let thread = try unwrap(try await invoke("create_thread", ["fen": start, "title": "Endgame", "tags": ["Black", "iOS native test"], "playerSide": "black"]) as? [String: Any])
        let id = try unwrap(thread["id"] as? String)
        do {
            XCTAssertEqual(thread["title"] as? String, "Endgame")
            let line = try unwrap(try await invoke("save_variation", ["threadId": id, "fen": start, "moves": ["e2e4", "e7e5"]]) as? [String: Any])
            _ = try await invoke("update_thread", ["id": id, "title": "Renamed endgame"])
            _ = try await invoke("update_thread", ["id": id, "tags": ["native persistence"]])
            let detail = try unwrap(try await invoke("get_thread", ["id": id]) as? [String: Any])
            XCTAssertEqual((detail["thread"] as? [String: Any])?["title"] as? String, "Renamed endgame")
            XCTAssertEqual((detail["thread"] as? [String: Any])?["playerSide"] as? String, "black")
            XCTAssertEqual((detail["thread"] as? [String: Any])?["tags"] as? [String], ["native persistence"])
            XCTAssertEqual((detail["messages"] as? [Any])?.count, 0)
            XCTAssertEqual((detail["thread"] as? [String: Any])?["initialFen"] as? String, start)
            let lines = try unwrap(try await invoke("list_variations", ["threadId": id]) as? [[String: Any]])
            XCTAssertEqual(lines.first?["id"] as? String, line["id"] as? String)
            XCTAssertEqual(lines.first?["moves"] as? [String], ["e2e4", "e7e5"])
            _ = try await invoke("delete_thread", ["id": id])
        } catch {
            _ = try? await invoke("delete_thread", ["id": id])
            throw error
        }
    }

    func testRealEngineCandidatesCancellationAndRecovery() async throws {
        _ = try await invoke("bootstrap")
        let response = try unwrap(try await js("""
            const invoke = window.__TAURI_INTERNALS__.invoke;
            const request = {fen, moves: [], searchMoves: ['e2e4','d2d4'], timeMs: 500, multiPv: 2};
            const result = await invoke('analyze_position', {requestId: crypto.randomUUID(), request});
            const requestId = crypto.randomUUID();
            const pending = invoke('analyze_position', {requestId, request: {...request, searchMoves: [], timeMs: 30000}}).then(() => 'unexpected success', String);
            await new Promise(resolve => setTimeout(resolve, 150));
            const began = performance.now();
            await invoke('cancel_analysis', {requestId});
            const cancelled = await pending;
            const cancellationMs = performance.now() - began;
            const recovered = await invoke('analyze_position', {requestId: crypto.randomUUID(), request: {...request, moves: ['e2e4','e7e5'], searchMoves: ['g1f3'], multiPv: 1, timeMs: 100}});
            return {result, cancelled, cancellationMs, recovered};
            """, ["fen": start]) as? [String: Any])
        let result = try unwrap(response["result"] as? [String: Any])
        XCTAssertTrue(["e2e4", "d2d4"].contains(result["bestMove"] as? String ?? ""))
        XCTAssertEqual((result["lines"] as? [Any])?.count, 2)
        XCTAssertEqual(result["scorePerspective"] as? String, "white")
        XCTAssertEqual(response["cancelled"] as? String, "Analysis cancelled.")
        XCTAssertLessThan(response["cancellationMs"] as? Double ?? .infinity, 2000)
        XCTAssertEqual((response["recovered"] as? [String: Any])?["bestMove"] as? String, "g1f3")
    }

    func testRealPhotoRecognitionAndResponsiveWebView() async throws {
        let bundle = Bundle(for: Self.self)
        guard let root = bundle.resourceURL?.appendingPathComponent("TestFixtures/recognition"),
              let data = try? Data(contentsOf: root.appendingPathComponent("samples.json")) else {
            throw XCTSkip("Run npm run recognition:prepare -- --test-fixtures before building tests.")
        }
        let samples = try unwrap(JSONSerialization.jsonObject(with: data) as? [[String: String]])
        for sample in samples {
            let original = try Data(contentsOf: root.appendingPathComponent(try unwrap(sample["image"])))
            let source = try unwrap(CGImageSourceCreateWithData(original as CFData, nil))
            let converted = try heic(unwrap(CGImageSourceCreateImageAtIndex(source, 0, nil)))
            for (data, expectsPreview) in [(original, false), (converted, true)] {
                let response = try unwrap(try await js("""
                    let ticks = 0;
                    const timer = setInterval(() => ticks++, 20);
                    try { const result = await window.__TAURI_INTERNALS__.invoke('recognize_position', {image}); return {result,ticks}; }
                    finally { clearInterval(timer); }
                    """, ["image": data.base64EncodedString()]) as? [String: Any])
                let result = try unwrap(response["result"] as? [String: Any])
                XCTAssertEqual(result["placement"] as? String, sample["placement"])
                XCTAssertEqual((result["squares"] as? [Any])?.count, 64)
                XCTAssertEqual((result["previewImage"] as? String)?.hasPrefix("data:image/jpeg;base64,") == true, expectsPreview)
                XCTAssertGreaterThan(response["ticks"] as? Int ?? 0, 0)
            }
        }
        let rejected = try await js("try { await window.__TAURI_INTERNALS__.invoke('recognize_position',{image:'invalid'}); return false; } catch { return true; }")
        XCTAssertEqual(rejected as? Bool, true)
    }

    private func photoFixture() throws -> Data {
        guard let url = Bundle(for: Self.self).resourceURL?.appendingPathComponent("TestFixtures/recognition/wood_oblique_01.jpg"),
              let data = try? Data(contentsOf: url) else {
            throw XCTSkip("Run npm run recognition:prepare -- --test-fixtures before building tests.")
        }
        return data
    }

    func testVisiblePhotoReviewAndSave() async throws {
        try await reviewPhotoAndSave(photoFixture(), name: "board.jpg", mimeType: "image/jpeg")
    }

    func testVisibleHeicReviewAndSaveWithoutMimeType() async throws {
        let source = try unwrap(CGImageSourceCreateWithData(photoFixture() as CFData, nil))
        let data = try heic(unwrap(CGImageSourceCreateImageAtIndex(source, 0, nil)))
        try await reviewPhotoAndSave(data, name: "board.HEIC", mimeType: "")
    }

    private func reviewPhotoAndSave(_ data: Data, name: String, mimeType: String) async throws {
        let before = try unwrap(try await invoke("bootstrap") as? [String: Any])
        let previous = Set((before["threads"] as? [[String: Any]] ?? []).compactMap { $0["id"] as? String })
        var created: String?
        do {
            try await click("New position")
            _ = try await js("""
                const file = new File([Uint8Array.from(atob(image), ch => ch.charCodeAt(0))], name, {type:mimeType});
                const transfer = new DataTransfer(); transfer.items.add(file);
                const input = document.querySelector('[data-testid="camera-photo-input"]');
                input.files = transfer.files; input.dispatchEvent(new Event('change', {bubbles:true}));
                """, ["image": data.base64EncodedString(), "name": name, "mimeType": mimeType])
            try await waitFor("!!document.querySelector('[data-testid=\"photo-board\"]')")
            if mimeType.isEmpty {
                try await waitFor("!!document.querySelector('.compare-photo img[src^=\"data:image/jpeg;base64,\"]')?.naturalWidth")
            }
            let blocked = try await js("return !document.querySelector('.position-actions')") as? Bool
            XCTAssertEqual(blocked, true)
            try await click("White to move")
            try await click("No castling")
            try await click("Confirm position")
            try await click("Save position")
            try await waitFor("!!document.querySelector('[aria-label=\"Explore starting position\"]')")
            let saved = try unwrap(try await invoke("bootstrap") as? [String: Any])
            let thread = try unwrap((saved["threads"] as? [[String: Any]] ?? []).first { !previous.contains($0["id"] as? String ?? "") })
            created = thread["id"] as? String
            let id = try unwrap(created)
            XCTAssertEqual(thread["initialFen"] as? String, start.replacingOccurrences(of: "KQkq", with: "-"))
            let detail = try unwrap(try await invoke("get_thread", ["id": id]) as? [String: Any])
            XCTAssertEqual((detail["messages"] as? [Any])?.count, 0)
            try await click("Explore starting position")
            try await waitFor("!!document.querySelector('.evaluation-white')")
            try await click("Close board")
            try await click("Back to positions")
            _ = try await invoke("delete_thread", ["id": id])
        } catch {
            if let created { _ = try? await invoke("delete_thread", ["id": created]) }
            throw error
        }
    }

    func testHeicOrientationAndInputValidation() async throws {
        let context = try unwrap(CGContext(data: nil, width: 64, height: 80, bitsPerComponent: 8, bytesPerRow: 256,
                                          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
        context.setFillColor(UIColor.red.cgColor)
        context.fill(CGRect(x: 0, y: 0, width: 64, height: 40))
        context.setFillColor(UIColor.blue.cgColor)
        context.fill(CGRect(x: 0, y: 40, width: 64, height: 40))
        let encoded = try heic(unwrap(context.makeImage()), orientation: 6)
        let result = try unwrap(try await invoke("recognize_position", ["image": encoded.base64EncodedString()]) as? [String: Any])
        let preview = try unwrap(result["previewImage"] as? String)
        let jpeg = try unwrap(Data(base64Encoded: String(preview.dropFirst("data:image/jpeg;base64,".count))))
        let source = try unwrap(CGImageSourceCreateWithData(jpeg as CFData, nil))
        let properties = try unwrap(CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any])
        XCTAssertEqual(properties[kCGImagePropertyOrientation] as? Int ?? 1, 1)
        let image = try unwrap(CGImageSourceCreateImageAtIndex(source, 0, nil))
        XCTAssertEqual(image.width, 80)
        XCTAssertEqual(image.height, 64)
        let pixels = try unwrap(CGContext(data: nil, width: 80, height: 64, bitsPerComponent: 8, bytesPerRow: 320,
                                         space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue))
        pixels.draw(image, in: CGRect(x: 0, y: 0, width: 80, height: 64))
        let rgb = try unwrap(pixels.data).assumingMemoryBound(to: UInt8.self)
        // Quartz puts red at the bottom; EXIF 6 rotates that half clockwise to the left.
        XCTAssertGreaterThan(rgb[(10 * 80 + 10) * 4], 220)
        XCTAssertGreaterThan(rgb[(10 * 80 + 70) * 4 + 2], 220)

        let small = try unwrap(CGImageSourceCreateImageAtIndex(source, 0, nil)?.cropping(to: CGRect(x: 0, y: 0, width: 32, height: 32)))
        for invalid in [try heic(small), Data(encoded.prefix(40)), Data("not a HEIC image".utf8)] {
            let rejected = try await js("try { await window.__TAURI_INTERNALS__.invoke('recognize_position',{image}); return false; } catch { return true; }", ["image": invalid.base64EncodedString()])
            XCTAssertEqual(rejected as? Bool, true)
        }
    }
}
