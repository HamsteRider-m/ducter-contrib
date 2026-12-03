import SwiftUI
import WebKit

/// The phone client the main serves at /app, in a WKWebView. The page is the product (the same
/// code a browser gets); the app adds the bridge (window.ducterNative + messageHandlers.ducter):
/// APNs instead of Web Push, haptics, and the device token for notification buttons.
@MainActor
final class Shell: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    enum Phase: Equatable { case loading, ready, unreachable }
    @Published var phase: Phase = .loading
    /// D758: bumped when the page's paper changes, so SwiftUI's own ground (loading, can't reach) follows it.
    @Published var paperChanged = 0
    let web: WKWebView
    /// D578: the one view that says yes to the status bar's tap, a point wide and never seen.
    private let topTap = UIScrollView()
    private var loaded: URL?
    /// D305: hold to talk and read aloud (Voice.swift); events go to window.ducterVoice.
    private lazy var voice: Voice = {
        let v = Voice()
        v.emit = { [weak self] e in
            guard let self, let d = try? JSONSerialization.data(withJSONObject: e), let js = String(data: d, encoding: .utf8) else { return }
            self.web.evaluateJavaScript("window.ducterVoice && window.ducterVoice(\(js))")
        }
        return v
    }()
    /// D819: a talk holds the sound through the lock (TalkAudio.swift); its end by the app
    /// goes to window.ducterTalk.
    private lazy var talkAudio: TalkAudio = {
        let a = TalkAudio(voice: voice)
        a.emit = { [weak self] e in
            guard let self, let d = try? JSONSerialization.data(withJSONObject: e), let js = String(data: d, encoding: .utf8) else { return }
            self.web.evaluateJavaScript("window.ducterTalk && window.ducterTalk(\(js))")
        }
        return a
    }()

    /// D317: phone, tablet or foldable, from the idiom and the screen's size classes.
    static func shape(idiom: UIUserInterfaceIdiom = UIDevice.current.userInterfaceIdiom, traits: UITraitCollection = UIScreen.main.traitCollection) -> String {
        if idiom == .pad { return "tablet" }
        return traits.horizontalSizeClass == .regular && traits.verticalSizeClass == .regular ? "foldable" : "phone"
    }

    override init() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        // D317: the shape from the screen's own size class, not the model name: an iPhone Duo's inner screen
        // is regular both ways (research/111); an iPhone-idiom screen like that can only be a fold opened.
        config.applicationNameForUserAgent = "Mobile/15E148 DucterApp/\(Native.version) DucterShape/\(Shell.shape())"
        config.allowsInlineMediaPlayback = true
        config.dataDetectorTypes = []
        // D176: on an iPad too, the page as it is, laid out from the width it has (WebKit would
        // otherwise ask for it as a Mac's desktop page, and the pairing would name a "Browser").
        config.defaultWebpagePreferences.preferredContentMode = .mobile
        let info = "window.ducterNative = Object.freeze({platform: 'ios', version: '\(Native.version)', bundleId: '\(Native.bundleId)', apnsEnv: '\(Native.apnsEnv)', voice: 1, talk: 1});"
        config.userContentController.addUserScript(WKUserScript(source: info, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if DEBUG
        // Page errors and warnings in the app's log (`xcrun simctl spawn booted log stream`).
        let relay = "(()=>{const s=(k,a)=>{try{window.webkit.messageHandlers.ducter.postMessage({t:'log',k,m:a.map(String).join(' ')})}catch{}};for(const k of ['error','warn']){const o=console[k];console[k]=(...a)=>{s(k,a);o.apply(console,a)}};addEventListener('error',e=>s('error',[e.message,e.filename+':'+e.lineno]));addEventListener('unhandledrejection',e=>s('error',['unhandled',e.reason&&e.reason.stack||e.reason]))})();"
        config.userContentController.addUserScript(WKUserScript(source: relay, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
        web = WKWebView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "ducter")
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = Look.paper // #302: the chosen look's paper from the first frame
        web.scrollView.backgroundColor = Look.paper
        // The page lays itself out under the bars with env(safe-area-inset-*).
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.keyboardDismissMode = .interactive
        // D578: one back gesture on the left edge, the page's own (nav.ts `edgeSwipe`, which runs in
        // the app): it knows the sheet, the viewer and the list of partners, and moves as Ducter moves.
        // WebKit's history swipe took the same edge too, so one swipe went back two steps.
        web.allowsBackForwardNavigationGestures = false
        // D578: the page scrolls views of its own, never the document, so the status bar's tap had
        // nothing to move. Only the relay below says it wants the tap; the page moves the view read.
        web.scrollView.scrollsToTop = false
        topTap.scrollsToTop = true
        topTap.delegate = self
        topTap.backgroundColor = .clear
        topTap.showsVerticalScrollIndicator = false
        topTap.frame = CGRect(x: 0, y: 0, width: 1, height: 1)
        topTap.contentSize = CGSize(width: 1, height: 3)
        topTap.contentOffset = CGPoint(x: 0, y: 1)
        web.addSubview(topTap)
        web.allowsLinkPreview = false
        // D758 (native feel): no ‹ › 完成 / Done bar above the keyboard when a field in the page is
        // focused (NativeFeel.swift: WebKit's content view gets a runtime subclass whose
        // inputAccessoryView is nil; guarded, and the bar simply stays if WebKit changes).
        KeyboardBar.remove(from: web)
        // D743 (native feel): never zoomed by accident. The page's viewport caps the scale
        // (maximum-scale=1, which WKWebView honours), and the web view's own scroll view neither
        // pinches nor double-taps into a zoom (`viewForZooming` is nil, the scales are 1). Nor does
        // the page rubber-band as a whole, which showed the ground behind it: each list scrolls and
        // bounces in a view of its own. The person's text size is the page's root size (D452).
        web.scrollView.delegate = self
        web.scrollView.minimumZoomScale = 1
        web.scrollView.maximumZoomScale = 1
        web.scrollView.bouncesZoom = false
        web.scrollView.bounces = false
        web.scrollView.alwaysBounceVertical = false
        web.scrollView.alwaysBounceHorizontal = false
        #if DEBUG
        web.isInspectable = true
        #endif
        fitText(force: true)
        NotificationCenter.default.addObserver(forName: UIContentSizeCategory.didChangeNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.fitText() }
        }
    }

    // MARK: D447, D452: the system's text size

    /// iOS's body size at each text size (Apple's Dynamic Type table, Body style).
    private static let bodySize: [UIContentSizeCategory: CGFloat] = [
        .extraSmall: 14, .small: 15, .medium: 16, .large: 17, .extraLarge: 19, .extraExtraLarge: 21, .extraExtraExtraLarge: 23,
        .accessibilityMedium: 28, .accessibilityLarge: 33, .accessibilityExtraLarge: 40, .accessibilityExtraExtraLarge: 47, .accessibilityExtraExtraExtraLarge: 53,
    ]

    /// D452: the page's type is in rem, so the app follows the person's text size by setting the
    /// page's root size (`--text-scale`, a factor over the browser's 16px): every word grows with
    /// iOS's body text across the whole range, up to the largest accessibility size (53 / 17, x3.12),
    /// and the rows that hold words grow with them; the layout keeps the screen's width. Smaller
    /// sizes stay at 1 (the page's sizes are already the smallest it reads well at). D447 scaled
    /// the text with `-webkit-text-size-adjust` and stopped at 135%, where fixed-height pills held;
    /// `pageZoom` magnifies the page past the screen instead of laying it out again.
    static func textScale(_ c: UIContentSizeCategory) -> Double {
        let want = Double(bodySize[c] ?? 17) / 17
        return (max(want, 1) * 100).rounded() / 100
    }

    /// The script that sets it: at document start (the first frame is already at the size) and on a change.
    static func textScript(_ s: Double) -> String {
        #if DEBUG
        // `-textAdjust YES` (Debug only): D447's way at the same factor, to compare the two in the Simulator.
        if UserDefaults.standard.bool(forKey: "textAdjust") {
            let p = Int((s * 100).rounded())
            return "(()=>{let e=document.getElementById('ducter-text-adjust');if(!e){e=document.createElement('style');e.id='ducter-text-adjust';document.documentElement.appendChild(e)}e.textContent='html,body,.code{-webkit-text-size-adjust:\(p)% !important}'})()"
        }
        #endif
        // The page marks the largest sizes itself (`window.ducterTextSize`, once it has loaded).
        return "document.documentElement.style.setProperty('--text-scale','\(s)');window.ducterTextSize&&window.ducterTextSize()"
    }

    private var textScaleSent = 0.0
    private var textUserScript: WKUserScript?

    /// Called at start and when the text size changes; the page's next load starts at it too.
    func fitText(force: Bool = false) {
        let s = Shell.textScale(UIApplication.shared.preferredContentSizeCategory)
        guard force || s != textScaleSent else { return }
        textScaleSent = s
        let js = Shell.textScript(s)
        let ucc = web.configuration.userContentController
        let kept = ucc.userScripts.filter { $0 !== textUserScript }
        ucc.removeAllUserScripts()
        kept.forEach(ucc.addUserScript)
        let us = WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        ucc.addUserScript(us)
        textUserScript = us
        web.evaluateJavaScript(js)
    }

    /// D209: the page opens from the web view's cache when it has one (no round trip to the home
    /// before the first frame; its code and styles are named by content, so they come from the
    /// cache too), and paints the last screen it kept. Once caught up it asks the home for the page
    /// again and loads the newer one if it changed (app.ts checkBuild); a home it can't reach says
    /// so through the bridge ("reach"), and Try again goes to the network.
    func load(_ url: URL, fresh: Bool = false) {
        guard url != loaded else { return }
        loaded = url
        phase = .loading
        welcomed = false
        cacheFirst = !fresh && UserDefaults.standard.bool(forKey: Shell.namedKey(url))
        keptTried = false
        failing = false
        web.load(URLRequest(url: url, cachePolicy: cacheFirst ? .returnCacheDataElseLoad : .useProtocolCachePolicy))
    }

    /// The page in this load came from the cache first (D209).
    private var cacheFirst = false

    func retry() {
        let u = loaded
        loaded = nil
        if let u { load(u, fresh: true) }
    }

    /// The page has heard from its home since it loaded (the reach message).
    private var welcomed = false

    /// A notification was tapped: go there (same document, so it's a hash change and no reload).
    func open(_ path: String) {
        guard let base = AppState.shared.base, let u = URL(string: path, relativeTo: base)?.absoluteURL else { return }
        if phase == .ready, web.url?.host == u.host {
            let js = "location.assign(\(jsString(u.absoluteString)))"
            web.evaluateJavaScript(js)
        } else {
            loaded = nil
            load(u)
        }
    }

    /// A menu command or its hardware-keyboard shortcut (D176): the page does it (`A.command`).
    func command(_ name: String) {
        guard phase == .ready else { return }
        web.evaluateJavaScript("window.ducterCommand && window.ducterCommand(\(jsString(name)))")
    }

    /// D532: back to the front: the page redials its home now instead of waiting out its backoff.
    func resumed() {
        guard phase == .ready else { return }
        checkAlive()
        web.evaluateJavaScript("dispatchEvent(new Event('ducterresume'))")
    }

    // MARK: navigation: this Ducter in the app, everything else on the phone (D384)

    private func isOurs(_ url: URL?) -> Bool {
        guard let url, let base = AppState.shared.base else { return false }
        return url.scheme == base.scheme && url.host == base.host && url.port == base.port
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if isOurs(url) || url.scheme == "about" { return .allow }
        // A frame inside the page (the workbench's preview of a task's own site) loads in place.
        if let frame = action.targetFrame, !frame.isMainFrame, url.scheme == "http" || url.scheme == "https" { return .allow }
        openOutside(url)
        return .cancel
    }

    /// target=_blank links (a PR, a preview): never a second web view.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { openOutside(url) }
        return nil
    }

    /// D384: a link that isn't this Ducter goes to the phone, never a sheet inside the app. The
    /// system hands a universal link (github.com, a doc, a calendar) to its own app when the person
    /// has it, else to their default browser: both are where they are signed in. An in-app Safari
    /// sheet keeps cookies of its own, so a private repo's page there is a 404.
    private func openOutside(_ url: URL) {
        UIApplication.shared.open(url)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // D209: only a page that names its code by content (?v=) checks itself against the home, so
        // only such a home's page opens from the cache next time. A cached page that doesn't (from
        // before, or an older home) is loaded again from the network now.
        // D743: only Ducter's own page is ever shown (it has #app): a proxy's error page or a
        // café's sign-in page in its place goes to the kept page once, then the can't-reach screen.
        let fromCache = cacheFirst
        fitText(force: true)
        KeyboardBar.remove(from: webView) // D758: the content view exists now, and a reload keeps the no-bar class
        webView.evaluateJavaScript(Shell.pageCheck) { [weak self] r, _ in
            guard let self, let url = self.loaded else { return }
            let (ours, named) = Shell.readPageCheck(r)
            guard ours, !self.failing else { return self.fellOver(offline: true) }
            UserDefaults.standard.set(named, forKey: Shell.namedKey(url))
            if fromCache && !named {
                self.loaded = nil
                self.load(url, fresh: true)
                return
            }
            // A page from the cache is laid out before WebKit hands it the safe-area insets: its first
            // frame would draw under the status bar and jump a moment later. Show it once the page's
            // env(safe-area-inset-top) has caught up with the view's (a few frames at most).
            if fromCache { self.revealWhenInset(tries: 20) } else { self.show() }
        }
    }

    /// Whether the page is Ducter's own, and whether it names its code by content (D209).
    static let pageCheck = "[!!document.getElementById('app'), !!document.querySelector('script[src*=\"app.js?v=\"]')]"

    static func readPageCheck(_ r: Any?) -> (ours: Bool, named: Bool) {
        guard let a = r as? [Any], a.count == 2 else { return (false, false) }
        return ((a[0] as? Bool) ?? false, (a[1] as? Bool) ?? false)
    }

    /// The errors that are the network's or the home's address, not the page's: the kept page is worth a try.
    static func offline(_ e: NSError) -> Bool {
        guard e.domain == NSURLErrorDomain else { return false }
        return [NSURLErrorNotConnectedToInternet, NSURLErrorTimedOut, NSURLErrorCannotConnectToHost, NSURLErrorCannotFindHost,
                NSURLErrorNetworkConnectionLost, NSURLErrorDNSLookupFailed, NSURLErrorInternationalRoamingOff, NSURLErrorDataNotAllowed,
                NSURLErrorSecureConnectionFailed, NSURLErrorCannotLoadFromNetwork, NSURLErrorBadServerResponse].contains(e.code)
    }

    /// The kept page, once: when this load didn't already come from the cache and the network failed.
    static func tryKept(keptTried: Bool, cacheFirst: Bool, offline: Bool) -> Bool { !keptTried && !cacheFirst && offline }

    /// This load already fell back to the kept page once.
    private var keptTried = false
    /// The page itself answered with a proxy's or tunnel's error (5xx).
    private var failing = false

    /// D743: the page couldn't load: the last screen the web view kept, once (D209, D543), so a
    /// bad network shows what was there; with nothing kept, Ducter's own can't-reach screen. Never
    /// the web view's error or a white page.
    private func fellOver(offline: Bool) {
        guard phase != .unreachable else { return }
        if let u = loaded, Shell.tryKept(keptTried: keptTried, cacheFirst: cacheFirst, offline: offline || failing) {
            keptTried = true
            failing = false
            cacheFirst = true
            NSLog("[ducter] loading the kept page")
            web.load(URLRequest(url: u, cachePolicy: .returnCacheDataDontLoad))
            return
        }
        withAnimation(.easeOut(duration: 0.25)) { phase = .unreachable }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        // A proxy or tunnel in front of the home answering 502/503 for the page itself: never shown.
        if navigationResponse.isForMainFrame, let h = navigationResponse.response as? HTTPURLResponse, h.statusCode >= 500 {
            failing = true
        }
        return .allow
    }

    private func show() {
        guard phase == .loading else { return }
        withAnimation(.easeOut(duration: 0.25)) { phase = .ready }
    }

    private func revealWhenInset(tries: Int) {
        let want = web.safeAreaInsets.top
        guard tries > 0, want > 0 else { return show() }
        let probe = "(()=>{const d=document.createElement('div');d.style.cssText='position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)';document.documentElement.appendChild(d);const v=parseFloat(getComputedStyle(d).paddingTop)||0;d.remove();return v})()"
        web.evaluateJavaScript(probe) { [weak self] r, _ in
            guard let self else { return }
            // Caught up: one more frame, so what's painted is laid out with them too.
            if let v = r as? Double, v >= Double(want) - 0.5 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { self.show() }
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.016) { self.revealWhenInset(tries: tries - 1) }
        }
    }

    private static func namedKey(_ url: URL) -> String { "pageNamed:\(url.scheme ?? "")://\(url.host ?? ""):\(url.port ?? 0)" }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        NSLog("[ducter] page failed to load: %@", (error as NSError).description)
        fellOver(offline: Shell.offline(error as NSError))
    }

    /// The page started and then failed (the connection dropped mid-page): the same as never starting.
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        guard phase == .loading else { return }
        NSLog("[ducter] page failed while loading: %@", (error as NSError).description)
        fellOver(offline: Shell.offline(error as NSError))
    }

    // MARK: the page's process ending (D537 follow-up)

    /// When the page's own process ended lately: a few in a row wait a little longer each time.
    private var ended: [Date] = []
    private var revive: DispatchWorkItem?

    /// The page's process (WebContent) ended under it: a crash, or iOS taking its memory back while
    /// the app was away. Never a blank page: the partner and 正在连接… cover it at once, and it loads
    /// again; a process that won't start (it can fail again at once) is tried after 1, 2, 4 … 15 s,
    /// each covered the same way. What the page was showing comes back from its kept screen (D209,
    /// D543), and what waited in its outbox is still there.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        NSLog("[ducter] the page's process ended; loading it again")
        ended = ended.filter { $0.timeIntervalSinceNow > -60 } + [Date()]
        revive?.cancel()
        withAnimation(.easeOut(duration: 0.2)) { phase = .loading }
        let wait = min(15, ended.count <= 1 ? 0 : pow(2, Double(ended.count - 2)))
        let work = DispatchWorkItem { [weak self] in self?.retry() }
        revive = work
        DispatchQueue.main.asyncAfter(deadline: .now() + wait, execute: work)
        watch()
    }

    /// A load after the process ended that never finishes (its new process never started) is
    /// started again after 20 s: the cover stays, it never sits blank.
    private var watching = false
    private func watch() {
        guard !watching else { return }
        watching = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in
            guard let self else { return }
            self.watching = false
            guard self.phase == .loading, !self.ended.isEmpty else { return }
            NSLog("[ducter] the page hasn't come back in 20 s; loading it again")
            self.web.stopLoading()
            self.retry()
            self.watch()
        }
    }

    /// Back in front: a page whose process is gone without a word (a blank view) is loaded again.
    /// The page answers a trivial script at once when it is alive.
    func checkAlive() {
        guard phase == .ready, loaded != nil else { return }
        var answered = false
        web.evaluateJavaScript("1") { r, _ in if r != nil { answered = true } }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self, !answered, self.phase == .ready else { return }
            self.webViewWebContentProcessDidTerminate(self.web)
        }
    }

    /// D758: wears the page's paper on the app's own ground and puts the status bar on it: the window's
    /// interface style is the forced paper when there is one, else the phone's own.
    private func applyLook() {
        let paper = Look.paper
        web.backgroundColor = paper
        web.scrollView.backgroundColor = paper
        web.superview?.backgroundColor = paper
        Look.apply(to: web.window)
        paperChanged += 1
    }

    // MARK: the bridge

    func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        // Only this Ducter's own page, in the main frame, may talk to the app.
        guard message.frameInfo.isMainFrame, let base = AppState.shared.base, message.frameInfo.securityOrigin.host == base.host,
              let m = message.body as? [String: Any], let t = m["t"] as? String else { return (nil, "refused") }
        switch t {
        case "hello":
            if let token = m["token"] as? String, !token.isEmpty { Keychain.token = token }
            if let l = m["locale"] as? String { AppState.shared.locale = l }
            if let n = m["personaName"] as? String, !n.isEmpty, n != AppState.shared.personaName { AppState.shared.personaName = n }
            // D293: what a page at another of the home's addresses needs to be this same device.
            if let d = m["deviceId"] as? String, !d.isEmpty { AppState.shared.deviceId = d }
            if let n = m["name"] as? String, !n.isEmpty { AppState.shared.deviceName = n }
            // Notifications were on before: make sure the main has this phone's current token.
            if AppState.shared.pushOn, let tok = AppState.shared.apnsToken { await API.subscribe(token: tok) }
            // D200: the page is up and paired; is its home older than this app?
            Task { await HomeCheck.shared.check() }
            return (["ok": true], nil)
        case "reach":
            // D209: a page opened from the cache whose home never answered: the can't-reach screen,
            // as when the page itself couldn't load. Once it has answered, the page says offline itself.
            let ok = m["ok"] as? Bool ?? true
            if ok { welcomed = true } else if !welcomed, phase == .ready {
                withAnimation(.easeOut(duration: 0.25)) { phase = .unreachable }
            }
            return (nil, nil)
        case "ways":
            // D293: the home's ways and key; the fingerprint is kept from the first one (or the link).
            if let list = m["ways"] as? [[String: Any]] {
                AppState.shared.ways = list.compactMap { w in
                    guard let k = w["kind"] as? String, let u = w["url"] as? String else { return nil }
                    return Way(kind: k, url: u, primary: w["primary"] as? Bool)
                }
            }
            if AppState.shared.fp == nil, let fp = m["fp"] as? String, !fp.isEmpty { AppState.shared.fp = fp }
            return (nil, nil)
        case "device":
            // D293: the page opened at another of the home's addresses has empty storage.
            guard let tok = Keychain.token, let id = AppState.shared.deviceId else { return ([:], nil) }
            return (["token": tok, "deviceId": id, "name": AppState.shared.deviceName ?? "", "personaName": AppState.shared.personaName], nil)
        case "log":
            NSLog("[ducter page] %@: %@", m["k"] as? String ?? "", m["m"] as? String ?? "")
            return (nil, nil)
        case "haptic":
            Haptics.play(m["kind"] as? String ?? "light")
            return (nil, nil)
        case "open":
            // #395: a link clicked in a page the file viewer shows (a sandboxed frame, which never
            // reaches this bridge itself: the page asked this page, which checked it). On the phone,
            // never inside the app: its browser, or the app the link belongs to. Web and mail only.
            guard let s = m["url"] as? String, s.count <= 2048, let u = URL(string: s),
                  let scheme = u.scheme?.lowercased(), ["http", "https", "mailto"].contains(scheme), !isOurs(u) else { return (["ok": false], nil) }
            openOutside(u)
            return (["ok": true], nil)
        case "look":
            // #302: the home's active look's paper, kept for the next open and worn now.
            Look.keep(light: m["light"] as? String, dark: m["dark"] as? String)
            applyLook()
            return (nil, nil)
        case "paper":
            // D758: which paper the page is in (forced light/dark, or the phone's own): the window's
            // interface style, the status bar and the bar content follow that paper, never the phone's.
            Look.keepPaper(m["paper"] as? String)
            applyLook()
            return (nil, nil)
        case "push.state":
            return (["state": await AppDelegate.shared?.state() ?? "unsupported"], nil)
        case "push.enable":
            guard let d = AppDelegate.shared else { return (["state": "unsupported"], nil) }
            let r = await d.enable()
            var out: [String: Any] = ["state": r.state]
            if let tok = r.token {
                out["token"] = tok
                // D159: what the page hands its home: token, relay handle, the phone's key.
                out["apns"] = await API.subscription(token: tok)
                if Relay.unreachable { out["relay"] = "unreachable" }
            }
            return (out, nil)
        case "glance.shown":
            // D306: which tasks and calls are on the Lock Screen now; off: the page shows no switch.
            return (["on": GlanceLive.enabled, "shown": GlanceLive.shown()], nil)
        case "glance.start":
            guard let kind = m["kind"] as? String, let id = m["id"] as? String, let title = m["title"] as? String, let phase = m["phase"] as? String else { return (nil, "invalid") }
            return (await GlanceLive.start(kind: kind, id: id, title: title, phase: phase, since: m["since"] as? Int ?? Int(Date().timeIntervalSince1970)), nil)
        case "glance.update":
            if let kind = m["kind"] as? String, let id = m["id"] as? String, let phase = m["phase"] as? String {
                await GlanceLive.update(kind: kind, id: id, phase: phase, since: m["since"] as? Int ?? Int(Date().timeIntervalSince1970))
            }
            return (nil, nil)
        case "glance.end":
            if let kind = m["kind"] as? String, let id = m["id"] as? String { await GlanceLive.end(kind: kind, id: id) }
            return (nil, nil)
        case "push.disable":
            AppState.shared.pushOn = false
            let tok = AppState.shared.apnsToken
            UIApplication.shared.unregisterForRemoteNotifications()
            AppState.shared.apnsToken = nil
            await Relay.drop()
            return (tok.map { ["token": $0] } ?? [:], nil)
        case "voice.can", "voice.start", "voice.stop", "voice.cancel", "voice.settings", "speak", "speak.stop":
            return (await voice.handle(t, m), nil)
        case "talk.begin", "talk.alive", "talk.end":
            return (talkAudio.handle(t, m), nil)
        default:
            return (nil, "unknown")
        }
    }
}

private func jsString(_ s: String) -> String {
    let d = try! JSONSerialization.data(withJSONObject: [s])
    return String(String(data: d, encoding: .utf8)!.dropFirst().dropLast())
}

extension UIApplication {
    var topViewController: UIViewController? {
        var vc = connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first?.rootViewController
        while let p = vc?.presentedViewController { vc = p }
        return vc
    }
}

/// D578: the status bar's tap, relayed to the page (`window.ducterTop`), which moves the view being
/// read to its top; the relay itself never scrolls.
extension Shell: UIScrollViewDelegate {
    func scrollViewShouldScrollToTop(_ scrollView: UIScrollView) -> Bool {
        if scrollView === topTap { web.evaluateJavaScript("window.ducterTop && window.ducterTop()") }
        return false
    }

    /// D743: nothing to zoom, in the web view or the relay.
    func viewForZooming(in scrollView: UIScrollView) -> UIView? { nil }

    func scrollViewWillBeginZooming(_ scrollView: UIScrollView, with view: UIView?) {
        scrollView.pinchGestureRecognizer?.isEnabled = false
    }

    /// A zoom that happened anyway (WebKit applying an older page's viewport) goes back to 1.
    func scrollViewDidZoom(_ scrollView: UIScrollView) {
        if scrollView.zoomScale != 1 { scrollView.setZoomScale(1, animated: false) }
    }
}

/// The one web view, in a container SwiftUI may rebuild freely: whichever container is on
/// screen adopts it (handing SwiftUI the web view itself let a torn-down host detach it, and a
/// detached WKWebView keeps running its page but stops painting).
struct WebShellView: UIViewRepresentable {
    @ObservedObject var shell: Shell
    func makeUIView(context: Context) -> UIView {
        let v = Host()
        v.backgroundColor = Look.paper
        adopt(into: v)
        return v
    }
    func updateUIView(_ v: UIView, context: Context) { adopt(into: v) }
    private func adopt(into v: UIView) {
        guard shell.web.superview !== v else { return }
        shell.web.removeFromSuperview()
        shell.web.frame = v.bounds
        shell.web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        v.addSubview(shell.web)
        (v as? Host)?.fit()
    }

    /// D447: the web view ends where the keyboard begins, as a messaging app's own view does.
    /// WebKit otherwise lays the keyboard over the page and pans the whole page up to show the
    /// composer, which took the header off the top and drew the conversation under the status bar
    /// (seen in the Simulator). Resized, the page lays itself out on what is left (its 100% is the
    /// space above the keyboard, its bottom inset 0), the way Android's resizes-content does, and a
    /// sheet's field stays above the keyboard with no help from the page.
    final class Host: UIView {
        private var keyboardTop: CGFloat?

        override init(frame: CGRect) {
            super.init(frame: frame)
            NotificationCenter.default.addObserver(self, selector: #selector(keyboard(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
            NotificationCenter.default.addObserver(self, selector: #selector(keyboard(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
        }

        required init?(coder: NSCoder) { fatalError("not from a storyboard") }

        // D758: the first frame already wears the kept paper's interface style (the status bar and the
        // keyboard start on the right side), not the phone's when the page is in the other paper.
        override func didMoveToWindow() {
            super.didMoveToWindow()
            backgroundColor = Look.paper
            Look.apply(to: window)
        }

        @objc private func keyboard(_ n: Notification) {
            guard let end = (n.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue, let window else { return }
            let screen = window.screen.bounds
            // Hidden, or a hardware keyboard's bar only (an iPad's floating keyboard is not docked).
            let docked = n.name != UIResponder.keyboardWillHideNotification && end.minY < screen.maxY - 1 && end.maxY >= screen.maxY - 1 && end.width >= screen.width - 1
            keyboardTop = docked ? convert(end, from: nil).minY : nil
            let duration = (n.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0.25
            let curve = (n.userInfo?[UIResponder.keyboardAnimationCurveUserInfoKey] as? UInt) ?? 7
            UIView.animate(withDuration: duration, delay: 0, options: UIView.AnimationOptions(rawValue: curve << 16)) { self.fit() }
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            fit()
        }

        func fit() {
            guard let web = subviews.first(where: { $0 is WKWebView }) as? WKWebView else { return }
            let h = keyboardTop.map { min(bounds.height, max(0, $0)) } ?? bounds.height
            let f = CGRect(x: 0, y: 0, width: bounds.width, height: h)
            if web.frame != f { web.frame = f }
            // Nothing for WebKit to pan: the page fits above the keyboard.
            if web.scrollView.contentOffset != .zero, keyboardTop != nil { web.scrollView.contentOffset = .zero }
        }
    }
}
