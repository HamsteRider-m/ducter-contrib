import AVFoundation
import MediaPlayer
import UIKit

/// D-PENDING (design/voice.md "A talk through the lock"): the app holds the phone's sound for the
/// length of one talk the person started (talk.begin … talk.end from the page), so a talk goes on
/// with the screen locked or the phone in a pocket:
///   - one audio session, play and record, from the talk's start to its end; the recognizer's turns
///     and the voice use it without switching it per turn, and it is let go the moment the talk ends;
///   - the `audio` background mode (Info.plist) keeps the app running while that session records;
///   - the Lock Screen shows the talk (Now Playing: 放手说, the partner, the clay art), and its pause
///     ends the talk at once, even when the page is not running;
///   - a call or alarm taking the sound, or the earphones going, ends it (never resumed by itself);
///   - away from the screen, WebKit suspends the page (research/263): the app knocks on it five
///     times a second (an evaluateJavaScript resumes it) so the talk's own tick keeps running;
///   - away from the screen and the page silent anyway (TalkHold.silence), the app ends it itself, says
///     the goodbye line, and lets go of the microphone; the page says why when it runs again.
/// The screen doesn't dim by itself while a talk is on in front (the page's Wake Lock may not be
/// granted in a web view). Nothing here starts a talk or listens on its own.
@MainActor
final class TalkAudio {
    /// Tells the page the app ended the talk: window.ducterTalk({ended}).
    var emit: ([String: Any]) -> Void = { _ in }
    private let voice: Voice
    private var hold = TalkHold()
    private var timer: Timer?
    private var bye = ""
    private var byeLang = "en-US"
    private var watching = false
    private var commands: [Any] = []
    /// One per talk, so a late let-go from an ended talk never touches the next one.
    private var gen = 0

    init(voice: Voice) {
        self.voice = voice
    }

    func handle(_ t: String, _ m: [String: Any]) -> [String: Any]? {
        switch t {
        case "talk.begin":
            return begin(title: m["title"] as? String ?? "", who: m["who"] as? String ?? "Ducter", bye: m["bye"] as? String ?? "", lang: m["lang"] as? String ?? "en-US")
        case "talk.alive":
            hold.pulse(at: Self.now())
            return [:]
        case "talk.end":
            if hold.on { release() }
            return [:]
        default: return nil
        }
    }

    private static func now() -> TimeInterval { Date.timeIntervalSinceReferenceDate }

    private func begin(title: String, who: String, bye: String, lang: String) -> [String: Any] {
        watch()
        let session = AVAudioSession.sharedInstance()
        do {
            try Self.configure(session)
            try session.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            return ["ok": false, "why": "busy"]
        }
        gen += 1
        self.bye = bye
        byeLang = lang
        hold.begin(at: Self.now(), away: UIApplication.shared.applicationState == .background)
        voice.held = true
        UIApplication.shared.isIdleTimerDisabled = true
        showOnLockScreen(title: title, who: who)
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        return ["ok": true]
    }

    /// Play and record for the whole talk: spoken audio where the system allows it with recording,
    /// other sound ducked, the phone's speaker rather than the earpiece, earphones and the car's
    /// Bluetooth for both ways.
    private static func configure(_ s: AVAudioSession) throws {
        let opts: AVAudioSession.CategoryOptions = [.duckOthers, .defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP]
        do {
            try s.setCategory(.playAndRecord, mode: .spokenAudio, options: opts)
        } catch {
            try s.setCategory(.playAndRecord, mode: .default, options: opts)
        }
    }

    /// Five times a second: away from the screen, a knock on the page, which wakes WebKit's
    /// suspended page long enough to run the talk's own tick (an evaluateJavaScript resumes it,
    /// research/263); then the check whether the page answers at all.
    private func tick() {
        if hold.knocks { emit(["knock": 1]) }
        if let e = hold.check(at: Self.now()) { end(e) }
    }

    /// The app ends the talk itself: the page first (so its recognizer's last events find it
    /// stopped), then the voice and the recognizer, then the sound let go.
    private func end(_ e: TalkHold.End) {
        guard hold.on else { return }
        emit(["ended": e.rawValue])
        voice.hush()
        if TalkHold.saysBye(e), !bye.isEmpty {
            hold.ended()
            stopWatching()
            let g = gen
            voice.say(bye, lang: byeLang) { [weak self] in
                guard let self, self.gen == g else { return }
                self.release()
            }
            // A voice that never says it finished (seen in the Simulator in the background) never
            // keeps the microphone: let go after the line's time at most.
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 6_000_000_000)
                guard let self, self.gen == g else { return }
                self.release()
            }
        } else {
            release()
        }
    }

    /// Lets go of everything the talk held; the app holds no sound when no talk is on.
    private func release() {
        guard voice.held else { return }
        hold.ended()
        stopWatching()
        voice.held = false
        voice.letGo()
        UIApplication.shared.isIdleTimerDisabled = false
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        let rc = MPRemoteCommandCenter.shared()
        for c in [rc.pauseCommand, rc.stopCommand, rc.togglePlayPauseCommand, rc.playCommand] {
            c.removeTarget(nil)
            c.isEnabled = false
        }
        commands = []
    }

    private func stopWatching() {
        timer?.invalidate()
        timer = nil
    }

    // MARK: the Lock Screen

    private func showOnLockScreen(title: String, who: String) {
        var info: [String: Any] = [
            MPMediaItemPropertyTitle: title,
            MPMediaItemPropertyArtist: who,
            MPNowPlayingInfoPropertyIsLiveStream: true,
            MPNowPlayingInfoPropertyPlaybackRate: 1.0,
        ]
        if let art = UIImage(named: "Idle") {
            info[MPMediaItemPropertyArtwork] = MPMediaItemArtwork(boundsSize: art.size) { _ in art }
        }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = info
        let rc = MPRemoteCommandCenter.shared()
        for c in [rc.pauseCommand, rc.stopCommand, rc.togglePlayPauseCommand] {
            c.removeTarget(nil)
            c.isEnabled = true
            commands.append(c.addTarget { [weak self] _ in
                Task { @MainActor in
                    guard let self, let e = self.hold.remote() else { return }
                    self.end(e)
                }
                return .success
            })
        }
        // Nothing on the Lock Screen starts a talk again.
        rc.playCommand.isEnabled = false
    }

    // MARK: what the system tells

    private func watch() {
        guard !watching else { return }
        watching = true
        let nc = NotificationCenter.default
        nc.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] n in
            let began = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init(rawValue:)) == .began
            Task { @MainActor in
                guard began, let self, let e = self.hold.interrupted() else { return }
                self.end(e)
            }
        }
        nc.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] n in
            let gone = (n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt).flatMap(AVAudioSession.RouteChangeReason.init(rawValue:)) == .oldDeviceUnavailable
            Task { @MainActor in
                guard let self, let e = self.hold.routeChanged(deviceGone: gone) else { return }
                self.end(e)
            }
        }
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.hold.left(at: TalkAudio.now()) }
        }
        nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.hold.back(at: TalkAudio.now()) }
        }
    }
}
