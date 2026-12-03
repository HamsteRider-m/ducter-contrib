// Checks TalkHold (apps/ios/Ducter/TalkHold.swift, D-PENDING "A talk through the lock"): when the
// app ends a talk by itself, and when it never does. Run by apps/ios/scripts/check-talk-hold.sh.
import Foundation

var failed = 0
var ran = 0
func check(_ ok: Bool, _ what: String) {
    ran += 1
    if !ok { failed += 1; print("FAIL: \(what)") }
}

/// The app's check once a second from `from` to `to`: the first end, and when.
func ticks(_ h: inout TalkHold, _ from: Double, _ to: Double) -> (TalkHold.End, Double)? {
    for t in stride(from: from, through: to, by: 1.0) {
        if let e = h.check(at: t) { return (e, t) }
    }
    return nil
}

// Nothing is on: nothing ends.
var h = TalkHold()
check(h.check(at: 100) == nil, "no talk: the check ends nothing")
check(h.interrupted() == nil, "no talk: an interruption ends nothing")
check(h.routeChanged(deviceGone: true) == nil, "no talk: earphones out end nothing")
check(h.remote() == nil, "no talk: the Lock Screen's pause ends nothing")

// In front, the page slow: never ended by the app.
h.begin(at: 0, away: false)
check(h.on, "begin: on")
check(ticks(&h, 1, 60) == nil, "in front, a minute without a pulse: still on (a slow page is only slow)")

// Away with the page still running (WebKit kept it): the talk goes on.
h.left(at: 60)
for t in stride(from: 61.0, through: 120.0, by: 1.0) {
    h.pulse(at: t)
    check(h.check(at: t + 0.5) == nil, "away with a pulse each second at \(t): on")
}

// Away and the page went quiet: ended after `silence` seconds, not before.
check(h.check(at: 121.5) == nil, "away, quiet 1.5 s: on")
check(h.check(at: 122.5) == nil, "away, quiet 2.5 s: on")
check(h.check(at: 123.5) == nil, "away, quiet 3.5 s: on")
check(h.check(at: 124.5) == .away, "away, quiet 4.5 s: ended as away")

// Back in front: the clock starts again.
var b = TalkHold()
b.begin(at: 0, away: false)
b.left(at: 1)
check(ticks(&b, 1, 4).map { $0.1 } == 4, "away from 1 s, no pulse since 0: ended at 4 s")
b.back(at: 10)
check(ticks(&b, 10, 20) == nil, "back in front: never ended for quiet")
b.left(at: 20)
check(ticks(&b, 21, 21)?.0 == .away, "left again, the last pulse (back) 11 s ago: ended at the next check")

// A talk begun while away: watched from the start.
var w = TalkHold()
w.begin(at: 0, away: true)
check(ticks(&w, 1, 10).map { $0.1 } == TalkHold.silence, "begun away and quiet: ended after the limit")

// The app itself asleep (nothing recording, the system suspended it): the overdue check on waking
// doesn't end the talk the person is coming back to; quiet after waking still counts.
var z = TalkHold()
z.begin(at: 0, away: false)
_ = ticks(&z, 1, 5)
z.pulse(at: 5.5)
z.left(at: 5.5)
check(z.check(at: 6) == nil, "away 0.5 s: on")
check(z.check(at: 60) == nil, "the next check 54 s later (the app was asleep): not ended")
check(z.check(at: 61) == nil && z.check(at: 62) == nil && z.check(at: 63) == nil, "woken, quiet 3 s: on")
check(z.check(at: 64) == .away, "woken and the page still quiet for the limit: ended")

// Knocks: only while a talk is on and the app is away.
var k = TalkHold()
check(!k.knocks, "no talk: no knocks")
k.begin(at: 0, away: false)
check(!k.knocks, "in front: no knocks (the page runs itself)")
k.left(at: 1)
check(k.knocks, "away: knocks")
k.back(at: 2)
check(!k.knocks, "back: no knocks")
k.left(at: 3)
k.ended()
check(!k.knocks, "ended: no knocks")

// The system's reasons.
var s = TalkHold()
s.begin(at: 0, away: false)
check(s.interrupted() == .interrupted, "a call or alarm ends it")
check(s.routeChanged(deviceGone: true) == .route, "earphones out end it")
check(s.routeChanged(deviceGone: false) == nil, "earphones in (a new device) don't")
check(s.remote() == .remote, "the Lock Screen's pause ends it")

// Ended: nothing more.
s.ended()
check(!s.on, "ended: off")
check(s.check(at: 999) == nil && s.interrupted() == nil && s.remote() == nil, "ended: nothing ends it again")

// The goodbye line only when away; never out loud after the earphones went, after a call, or a pause.
check(TalkHold.saysBye(.away), "away: says it stopped")
check(!TalkHold.saysBye(.route), "earphones out: says nothing (it would be out loud)")
check(!TalkHold.saysBye(.interrupted), "a call: says nothing")
check(!TalkHold.saysBye(.remote), "paused: says nothing")

// The reasons are the page's note keys (talk.ended.<reason>).
check([TalkHold.End.away, .interrupted, .route, .remote].map(\.rawValue) == ["away", "interrupted", "route", "remote"], "reason names")

print("talk-hold: \(ran - failed) pass, \(failed) fail")
exit(failed == 0 ? 0 : 1)
