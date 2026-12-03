#if DEBUG
import AVFoundation
import MediaPlayer
import UIKit
import WebKit

/// D758 (native feel, round 2): the Simulator's native-feel probe, for the two fixes and the audit.
///
/// Launched with `-nativeFeelProbe <scenario>` and, for `paper`, `-probePaper light|dark`:
/// `simctl launch <device> co.nowledge.ducter.ios -pairLink '<demo link>' -nativeFeelProbe keyboard`
/// drives the real app against a demo core (apps/web/demo.ts, DEMO_PAIR=1) and prints
/// `DUCTER_PROBE <name> PASS|FAIL <detail>` to stdout and the unified log. It is a probe, not the
/// product: Debug builds only, never compiled into Release.
///
/// - `keyboard`: focuses the composer like a person does; the content view must have no input
///   accessory bar (D758 (1)) and typing must still land.
/// - `paper`: forces the page's paper (localStorage `ducter.paper`) and reloads; the window's
///   interface style and the status bar must follow the paper the page draws, not the phone's
///   light/dark (D758 (2)). Four runs: the phone light/dark x the paper light/dark.
/// - `top`: `window.ducterTop` (D578) must move the conversation, Tasks and Settings to their top.
/// - `talk` (D-PENDING, a talk through the lock; the page opened with `-open 'app/?voice-fake'`
///   against apps/web/demo-talk.ts): starts a talk through the page's fake recognizer, so the app's
///   real hold runs; the session must be play-and-record, Now Playing must show 放手说 and the
///   screen must not dim. Then send the app to the background (`simctl launch <device>
///   com.apple.Preferences`) and bring it back: the probe reports what the talk and the hold are then.
@MainActor
enum NativeFeelProbe {
    static func run(shell: Shell) {
        switch UserDefaults.standard.string(forKey: "nativeFeelProbe") {
        case "keyboard": keyboard(shell)
        case "paper": paper(shell)
        case "top": top(shell)
        case "talk": talk(shell)
        case let other?: report("scenario", false, "unknown \(other)")
        case nil: break
        }
    }

    private static func report(_ name: String, _ pass: Bool, _ detail: String = "") {
        let line = "DUCTER_PROBE \(name) \(pass ? "PASS" : "FAIL") \(detail)"
        print(line)
        NSLog("%@", line)
    }

    // MARK: the keyboard's accessory bar

    private static func keyboard(_ shell: Shell) {
        let web = shell.web
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
            web.evaluateJavaScript("(()=>{const e=document.getElementById('composer');if(!e)return 'missing';e.focus();return document.activeElement===e?'focused':'not'})()") { r, _ in
                report("keyboard.field", (r as? String) == "focused", String(describing: r))
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) {
                // The content view is WebKit's WKContent* view inside the scroll view; its bar is the
                // inputAccessoryView. The class must be the no-bar subclass (D758), and the same
                // mechanism is shown on a responder that really has an accessory.
                let content = web.scrollView.subviews.first {
                    let n = String(describing: type(of: $0))
                    return n.hasPrefix("WKContent") || n.hasPrefix("DucterNoKeyboardBar_")
                }
                let cls = content.flatMap { object_getClass($0) }.map { String(describing: $0) } ?? "not found"
                report("keyboard.content-view", content != nil, cls)
                report("keyboard.no-bar-class", cls.hasPrefix("DucterNoKeyboardBar_"), cls)
                report("keyboard.accessory", cls.hasPrefix("DucterNoKeyboardBar_") && content?.inputAccessoryView == nil, String(describing: content?.inputAccessoryView))
                let dummy = ProbeBarResponder()
                let made = KeyboardBar.noBar(type(of: dummy))
                if let made { object_setClass(dummy, made) }
                report("keyboard.override-class", made != nil && object_getClass(dummy) == made, "made=\(String(describing: made)) isa=\(String(describing: object_getClass(dummy)))")
                // Through UIResponder so the call is the ObjC one WebKit makes, not a Swift devirtualised one.
                report("keyboard.override", (dummy as UIResponder).inputAccessoryView == nil, String(describing: (dummy as UIResponder).inputAccessoryView))
                web.evaluateJavaScript("(()=>{const e=document.getElementById('composer');if(!e)return 'missing';e.value='probe 输入';e.dispatchEvent(new Event('input',{bubbles:true}));return e.value})()") { r, _ in
                    report("keyboard.typing", (r as? String) == "probe 输入", String(describing: r))
                }
            }
        }
    }

    // MARK: the status bar follows the paper

    private static func paper(_ shell: Shell) {
        let want = UserDefaults.standard.string(forKey: "probePaper") ?? "dark"
        let web = shell.web
        // The page's own setting: the same thing Settings › 浅色和深色 writes, then a reload (the page
        // reads it before its first frame). Checked after the reload and its themes frame.
        web.evaluateJavaScript("localStorage.setItem('ducter.paper','\(want)');location.reload()")
        DispatchQueue.main.asyncAfter(deadline: .now() + 7) {
            web.evaluateJavaScript("(()=>{const s=getComputedStyle(document.documentElement);return JSON.stringify({bg:s.getPropertyValue('--bg').trim(),paper:document.documentElement.dataset.theme||'system'})})()") { r, _ in
                guard let json = (r as? String)?.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: json) as? [String: Any],
                      let bg = o["bg"] as? String, let luma = luma(bg) else {
                    report("paper.page", false, String(describing: r))
                    return
                }
                let darkPaper = luma < 0.5
                let window = web.window
                let style = window?.windowScene?.statusBarManager?.statusBarStyle ?? .default
                let barIsLight = style == .lightContent || (style == .default && window?.traitCollection.userInterfaceStyle == .dark)
                let wantStyle: UIUserInterfaceStyle = darkPaper ? .dark : .light
                report("paper.page", (o["paper"] as? String) == want, "page=\(o["paper"] ?? "?") want=\(want) bg=\(bg) luma=\(String(format: "%.2f", luma))")
                report("paper.window", window?.overrideUserInterfaceStyle == wantStyle, "style=\(String(describing: window?.overrideUserInterfaceStyle.rawValue)) want=\(wantStyle.rawValue)")
                report("paper.status-bar", barIsLight == darkPaper, "bar=\(String(describing: style.rawValue)) darkPaper=\(darkPaper)")
                report("paper.background", same(web.backgroundColor, bg), "web=\(web.backgroundColor.map(hex) ?? "nil") page=\(bg)")
            }
        }
    }

    // MARK: the status bar's tap goes to the top (D578)

    private static func top(_ shell: Shell) {
        let web = shell.web
        // conversation, Tasks, Settings: navigate the place, scroll the view the person reads to 240,
        // then the status bar's relay (the same `ducterTop`) must put that view back at its top.
        // The scroller is found the way the page finds it: the nearest scrollable ancestor of the
        // element under the middle of the screen.
        let routes: [(String, String)] = [("conversation", "app"), ("tasks", "app#onhand"), ("settings", "app#settings=phone")]
        let finder = """
        (()=>{const at=document.elementFromPoint(innerWidth/2,innerHeight/2);
        const ok=(e)=>e&&e.scrollHeight>e.clientHeight+1&&['auto','scroll'].includes(getComputedStyle(e).overflowY);
        for(let e=at;e;e=e.parentElement) if(ok(e)) return e;
        return null})()
        """
        func step(_ i: Int) {
            guard i < routes.count else { return }
            let (name, hash) = routes[i]
            if i > 0 { web.evaluateJavaScript("location.assign('\(hash)')") }
            DispatchQueue.main.asyncAfter(deadline: .now() + (i > 0 ? 3 : 1.5)) {
                let scroll = """
                (()=>{const at=document.elementFromPoint(innerWidth/2,innerHeight/2);
                const ok=(e)=>e&&e.scrollHeight>e.clientHeight+1&&['auto','scroll'].includes(getComputedStyle(e).overflowY);
                let s=null;for(let e=at;e;e=e.parentElement) if(ok(e)){s=e;break}
                if(!s) return JSON.stringify({error:'no-scroller',at:at?at.className:'none'});
                s.scrollTop=Math.min(240,s.scrollHeight-s.clientHeight);
                const before=s.scrollTop;const moved=window.ducterTop&&window.ducterTop();
                return JSON.stringify({before,moved,cls:String(s.className),h:s.scrollHeight,c:s.clientHeight})})()
                """
                web.evaluateJavaScript(scroll) { r, _ in
                    guard let json = (r as? String)?.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: json) as? [String: Any], o["error"] == nil else {
                        report("top.\(name)", false, String(describing: r)); return step(i + 1)
                    }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
                        web.evaluateJavaScript(finder + ".scrollTop") { r2, _ in
                            let before = (o["before"] as? NSNumber)?.doubleValue ?? 0
                            let moved = (o["moved"] as? NSNumber)?.boolValue ?? false
                            let after = (r2 as? NSNumber)?.doubleValue ?? -1
                            report("top.\(name)", before > 0 && moved && after == 0, "cls=\(o["cls"] ?? "?") h=\(o["h"] ?? 0) c=\(o["c"] ?? 0) scrolled=\(before) after=\(after) moved=\(moved)")
                            step(i + 1)
                        }
                    }
                }
            }
        }
        step(0)
    }

    // MARK: colour helpers

    private static func luma(_ hex: String) -> Double? {
        var h = hex.trimmingCharacters(in: .whitespaces)
        if h.hasPrefix("#") { h.removeFirst() }
        guard h.count == 6, let v = UInt32(h, radix: 16) else { return nil }
        return 0.299 * Double((v >> 16) & 0xFF) / 255 + 0.587 * Double((v >> 8) & 0xFF) / 255 + 0.114 * Double(v & 0xFF) / 255
    }

    private static func same(_ c: UIColor?, _ hex: String) -> Bool {
        guard let c, let want = luma(hex) else { return false }
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        c.getRed(&r, green: &g, blue: &b, alpha: &a)
        return abs(0.299 * Double(r) + 0.587 * Double(g) + 0.114 * Double(b) - want) < 0.02
    }

    private static func hex(_ c: UIColor) -> String {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        c.getRed(&r, green: &g, blue: &b, alpha: &a)
        return String(format: "#%02X%02X%02X", Int(r * 255), Int(g * 255), Int(b * 255))
    }
}

extension NativeFeelProbe {
    // MARK: a talk through the lock (D-PENDING)

    private static var talkBack: NSObjectProtocol?
    private static var talkLeftAt: Date?

    static func talk(_ shell: Shell) {
        let web = shell.web
        let start = "(()=>{try{localStorage.setItem('ducter.talk.asked','1')}catch{};const f=globalThis.ducterVoiceFake;if(!f)return 'no fake';f.talk.start().then(()=>f.rec.hear('我那几个任务怎么样了'));return 'started'})()"
        // The page may still be loading: try once a second for up to 30 s.
        func attempt(_ n: Int) {
            web.evaluateJavaScript(start) { r, _ in
                if (r as? String) == "started" || n >= 30 {
                    report("talk.start", (r as? String) == "started", String(describing: r))
                    checks()
                } else {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { attempt(n + 1) }
                }
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { attempt(0) }
        func checks() {
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                let s = AVAudioSession.sharedInstance()
                report("talk.session", s.category == .playAndRecord, "\(s.category.rawValue) \(s.mode.rawValue)")
                let info = MPNowPlayingInfoCenter.default().nowPlayingInfo
                report("talk.now-playing", (info?[MPMediaItemPropertyTitle] as? String)?.isEmpty == false, "\(info?[MPMediaItemPropertyTitle] ?? "none") / \(info?[MPMediaItemPropertyArtist] ?? "none")")
                report("talk.awake", UIApplication.shared.isIdleTimerDisabled, "idle timer disabled")
                web.evaluateJavaScript("globalThis.ducterVoiceFake.talk.ui") { r, _ in report("talk.page-on", (r as? String) == "on", String(describing: r)) }
            }
        }
        let nc = NotificationCenter.default
        _ = nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { _ in
            talkLeftAt = Date()
            NSLog("%@", "DUCTER_PROBE talk.left at \(Date())")
            // Away, the person says something (the fake voice ends first, so the talk listens):
            // the turn must still end, go to the home and its answer be said, the page asleep.
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                web.evaluateJavaScript("(()=>{const f=globalThis.ducterVoiceFake;f.spk.finish();f.rec.hear('明天杭州下雨吗');return f.talk.st.phase})()") { r, _ in
                    report("talk.away-said", true, String(describing: r))
                }
            }
        }
        talkBack = nc.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            guard let left = talkLeftAt else { return }
            let away = Date().timeIntervalSince(left)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                web.evaluateJavaScript("(()=>{const t=globalThis.ducterVoiceFake.talk;return t.ui+' '+(t.note||'-')+' endedBy='+t.st.endedBy+' phase='+t.st.phase})()") { r, _ in
                    report("talk.after-away", true, "away \(Int(away)) s: page \(String(describing: r))")
                }
                web.evaluateJavaScript("(()=>{const f=globalThis.ducterVoiceFake;return JSON.stringify(f.spk.said.map(x=>x.text))+' sent-away='+document.body.innerText.includes('明天杭州下雨吗')})()") { r, _ in
                    report("talk.away-turn", (r as? String)?.hasSuffix("sent-away=true") == true, String(describing: r))
                }
                let info = MPNowPlayingInfoCenter.default().nowPlayingInfo
                report("talk.after-away.hold", true, "now playing \(info == nil ? "cleared" : "shown"), idle timer \(UIApplication.shared.isIdleTimerDisabled ? "off" : "on")")
            }
        }
    }
}

/// A responder that really has an accessory bar, to prove the runtime subclass takes it away.
private final class ProbeBarResponder: UIResponder {
    override var inputAccessoryView: UIView? { UIView() }
}
#endif
