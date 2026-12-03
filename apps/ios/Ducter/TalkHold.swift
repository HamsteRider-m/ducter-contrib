import Foundation

/// D-PENDING (design/voice.md "A talk through the lock"): what the app decides while a talk holds
/// the phone's sound. The page runs the talk (talk.tsx); the app holds one audio session from the
/// talk's start to its end, so the recognizer and the voice keep going with the screen locked. The
/// page itself can stop running once the screen locks (WebKit suspends a web view that is neither
/// seen, playing its own audio nor capturing its own microphone, research/263), so the app knocks on
/// it while away (`knocks`) and watches
/// for the page's pulse: with the app away and no pulse for `silence` seconds, the app ends the talk
/// itself and lets go of the microphone. It never starts or restarts one.
///
/// Plain logic, Foundation only: `apps/ios/scripts/check-talk-hold.sh` compiles it as is.
struct TalkHold: Equatable {
    /// Why the app ended a talk; the page shows `talk.ended.<reason>` when it next runs.
    enum End: String, Equatable {
        /// Away (locked or another app in front) and the page went quiet.
        case away
        /// Another sound took the session (a call, an alarm, Siri).
        case interrupted
        /// The earphones or the car went away: the next word would go out loud.
        case route
        /// The Lock Screen's or Control Center's pause.
        case remote
    }

    /// How long the page may be silent, with the app away, before the app ends the talk.
    static let silence: TimeInterval = 4

    private(set) var on = false
    private(set) var away = false
    private(set) var lastPulse: TimeInterval = 0

    /// The page started a talk (talk.begin).
    mutating func begin(at now: TimeInterval, away: Bool) {
        on = true
        self.away = away
        lastPulse = now
        lastCheck = now
    }

    /// The page's pulse (talk.alive), about once a second while it runs.
    mutating func pulse(at now: TimeInterval) {
        lastPulse = now
    }

    /// The app went to the background (locked, or another app came to the front).
    mutating func left(at now: TimeInterval) {
        away = true
    }

    /// The app is in front again: a slow page in front is only slow.
    mutating func back(at now: TimeInterval) {
        away = false
        lastPulse = now
    }

    /// The app's own check, once a second: whether to end the talk now, and why. A check that
    /// comes long after the last one means the app itself was asleep (nothing was recording, so the
    /// system suspended it too): the page slept with it and is waking now, so the quiet is not
    /// counted against it (seen in the Simulator, research/263).
    mutating func check(at now: TimeInterval) -> End? {
        defer { lastCheck = now }
        guard on, away else { return nil }
        if lastCheck > 0, now - lastCheck > Self.asleep {
            lastPulse = now
            return nil
        }
        return now - lastPulse >= Self.silence ? .away : nil
    }

    /// A gap between two checks (once a second) that means the app was asleep.
    static let asleep: TimeInterval = 3
    private(set) var lastCheck: TimeInterval = 0

    /// Whether the app knocks on the page now: a talk on and the app away from the screen.
    var knocks: Bool { on && away }

    /// An audio interruption began. One that ends never brings the talk back by itself.
    func interrupted() -> End? { on ? .interrupted : nil }

    /// The route changed; `deviceGone` is AVAudioSession's oldDeviceUnavailable (earphones out,
    /// Bluetooth gone). Sound that was private would now be heard by the room.
    func routeChanged(deviceGone: Bool) -> End? { on && deviceGone ? .route : nil }

    /// Pause, stop or play/pause from the Lock Screen or Control Center.
    func remote() -> End? { on ? .remote : nil }

    /// The talk ended, by the page (talk.end) or by the app.
    mutating func ended() {
        on = false
    }

    /// Whether the app says its goodbye line when it ends the talk itself: only when away (the
    /// person may be walking with the phone in a pocket and should hear that it stopped), never
    /// when the route went (it would be said out loud), a call took the sound, or they paused it.
    static func saysBye(_ e: End) -> Bool { e == .away }
}
