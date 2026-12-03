# 263 · A hands-free talk on iPhone when the screen locks

Date: 2026-12-04. Question (research/private/261 item 3; `design/todo.md` "Talk hands-free", "The talk
on the Lock Screen"): the person starts 放手说 / Talk hands-free in the iPhone app, then locks the
phone or puts it in a pocket ("我那几个任务怎么样了", walking or driving). What happens to the talk
today, and what is the smallest change that keeps it going?

Method: the app's code (`apps/ios`, `apps/web/src/talk.tsx`, `voice-engine.ts`) at `f261bf555`;
WebKit's source, a fresh shallow sparse clone of `github.com/WebKit/WebKit` at `fd0e235e0a63`
(2026-12-03), read only; Apple's documentation as known (cited by page, not re-read today); and
runs of the real app in an iOS 27.2 Simulator (iPhone 17 Pro, headless through `simctl`, Debug
build) against `apps/web/demo-talk.ts` with the page's fake recognizer and voice (`?voice-fake`) and
the app's real audio session, Now Playing and background handling, driven by the `talk` scenario of
`NativeFeelProbe.swift`. The Simulator can't lock its screen headless (no `simctl` verb for it); the
background case was made by bringing another app (Settings) to the front. No real microphone,
speaker or locked iPhone was used.

## 1. What the app does today (before this change)

| Claim | Tag | Source |
|---|---|---|
| The iPhone app is a WKWebView around the phone web client; the talk (turns, the spoken form, cards, ending) runs in the page's JavaScript (`TalkCtl` over `talkStep`), driven by a 200 ms `setInterval`. | VERIFIED | `apps/web/src/talk.tsx`; `apps/ios/Ducter/WebShell.swift` |
| The recognizer and the voice are native (`SFSpeechRecognizer` over `AVAudioEngine`, `AVSpeechSynthesizer`), reached through the bridge per turn: `voice.start` / `voice.cancel` each turn, `speak` per reply. | VERIFIED | `apps/ios/Ducter/Voice.swift`; `voice-engine.ts` `AppRecognizer` |
| Every turn's end deactivated the audio session, and a reply switched it to `.playback`; the next turn switched it back to `.playAndRecord`/`.measurement`. Nothing held the session across a talk. | VERIFIED | `Voice.swift` `end()`, `deactivate()`, `speak()` (before) |
| The app's Info.plist had no `UIBackgroundModes`. | VERIFIED | `apps/ios/Ducter/Info.plist` (before) |
| An app without the `audio` background mode is suspended shortly after it leaves the foreground; recording or playing in the background needs `UIBackgroundModes` `audio` and an audio session that was active before the app left the foreground. | DOCUMENTED | Apple, "Configuring your app for media playback" / "Background execution"; `UIBackgroundModes` key reference |
| So today a lock mid-talk stops it: the app is suspended, the recognizer and voice stop with it, and the talk is found frozen when the phone is opened. | INFERRED | the rows above; not run on a phone |

## 2. What WebKit does with the page when the app leaves the screen

| Claim | Tag | Source |
|---|---|---|
| WebKit keeps a web content process in the foreground only while its view is visible, its page plays audible media, or its page captures media (`getUserMedia`); otherwise it drops the assertion and suspends the process. | VERIFIED | `Source/WebKit/UIProcess/WebPageProxy.cpp` `updateThrottleState` (`IsAudible`, `IsCapturingMedia`, `isViewVisible`); `WebProcessProxy.cpp` `updateAudibleMediaAssertions` |
| The app's own native audio (AVAudioEngine, AVSpeechSynthesizer) is not the page's media and gives the page no assertion. | INFERRED | the flags above come from the page's `MediaProducer` state; and the run below |
| A silent Web Audio graph doesn't count as audible (the destination detects silence), and Web Audio is restricted in a background process, so a page can't keep itself awake by playing silence. | VERIFIED | `Modules/webaudio/DefaultAudioDestinationNode.cpp` (`setIsSilent`, `m_isEffectivelyPlayingAudio`); `platform/audio/ios/MediaSessionManagerIOS.mm` (`BackgroundProcessPlaybackRestricted` for WebAudio) |
| On a lock, WebKit also lets go of a page's network activity at once (it otherwise waits for a load to finish). | VERIFIED | `UIProcess/ios/WebPageProxyIOS.mm` `applicationDidEnterBackground` (`isSuspendedUnderLock`) |
| With this change's session active (play and record, spoken audio), the web content process was told to suspend about 0.1 s after the app left the foreground. | VERIFIED (Simulator) | the app's log: `updateThrottleState: … releasing a foreground assertion because the view is no longer visible`, `PrepareToSuspend`, 06:19:30.465 → .577 |
| A call from the app into the page (`evaluateJavaScript`) resumes the suspended process for that call: WebKit starts a foreground activity for it and sends `ProcessDidResume`. | VERIFIED (Simulator) | the app's log: `Starting foreground activity / 'WebPageProxy::runJavaScriptInFrameInScriptWorld'`, `sending ProcessDidResume IPC because the process was suspended` |

## 3. The change, run in the Simulator

| Claim | Tag | Source |
|---|---|---|
| `.playAndRecord` with mode `.spokenAudio` (and `.duckOthers`, `.defaultToSpeaker`, `.allowBluetoothHFP`, `.allowBluetoothA2DP`) is accepted. | VERIFIED (Simulator) | probe `talk.session PASS AVAudioSessionCategoryPlayAndRecord AVAudioSessionModeSpokenAudio` |
| Now Playing carries 放手说 and the partner's name while a talk is on; the screen's idle timer is off. | VERIFIED (Simulator) | probe `talk.now-playing PASS 放手说 / 小鸭`, `talk.awake PASS` |
| Away 15 s with the app knocking on the page five times a second, a turn said while away ended on its gap, went to the home as a message, and its answer was said by the talk; the talk was still on when the app came back. | VERIFIED (Simulator, another app in front, fake recognizer and voice) | probe `talk.away-turn PASS ["好，记下了。","明天上海多云转小雨…"] sent-away=true`; `.shots/talk-locked/02-back-after-15s-away-zh.png` |
| Without the knocks (the first build), the page went quiet and the app ended the talk itself about four seconds later; the page got the end and its line when it ran. | VERIFIED (Simulator) | probe log 06:23:12 (`away away`, the page's `stop`) |
| In one background run the system's voice didn't report the app's own goodbye line as finished within 8 s, so the app kept Now Playing and the session; a 6 s cap now lets go regardless. | VERIFIED (Simulator) / INFERRED (the cause) | probe `talk.after-away.hold … shown` 8 s after the end |
| The `audio` background mode is an Info.plist key only: no entitlement and no App ID capability, so signing and the TestFlight build are unchanged. | DOCUMENTED / VERIFIED (build) | Xcode's Background Modes capability writes only `UIBackgroundModes`; the unsigned Release device build succeeded and its Info.plist lists `["audio"]` |
| App Review accepts the `audio` mode for an app that records and plays sound for the person in the background (a voice conversation); it rejects it for keeping an app alive without sound. | DOCUMENTED (Guideline 2.5.4) / INFERRED (how a reviewer reads a talk) | App Store Review Guidelines 2.5.4 |
| iOS shows an orange dot (and the app's name in Control Center) while any app uses the microphone, locked or not. | DOCUMENTED | Apple Platform Security / "About the orange and green indicators" |
| `AVAudioSession.interruptionNotification` (a call, an alarm, Siri) and `routeChangeNotification` with `oldDeviceUnavailable` (earphones out) tell the app; `MPRemoteCommandCenter` pause/stop/toggle reach it from the Lock Screen and Control Center. | DOCUMENTED | AVAudioSession, MPRemoteCommandCenter references |

## 4. Not known yet (owed to a real iPhone)

- Whether the knocks keep the page running **under a lock** as they do with another app in front:
  WebKit treats a lock differently (§2, the network activity), and the page's socket to the home
  must also come back each time. INFERRED likely; the Simulator can't lock headless.
- Whether the Lock Screen shows Now Playing for an app that records and speaks but plays no media
  file (Apple's "now playable" rules center on playback). INFERRED; not visible in the Simulator.
- Whether the real recognizer keeps the app running between turns (its engine restarts each turn;
  the session stays active). INFERRED yes, since the session never goes inactive during a talk.
- Battery: five small calls a second into the page while locked. INFERRED small; measure on a phone.

## Implications for Ducter

1. The step owed is real but not enough by itself: an app-level audio session keeps the native half
   alive; the page, where the talk lives, is suspended by WebKit within a tenth of a second. The
   smallest change that keeps the talk going uses only public API: the app holds the session and
   knocks on the page (an `evaluateJavaScript` five times a second) while a talk is on and the app is
   away; the page runs its tick on each knock.
2. Trust holds by construction: the hold begins only when the person starts a talk and ends with it;
   if the page doesn't answer for four seconds anyway, the app ends the talk itself, says its
   goodbye line, and lets go of the microphone; a call, earphones out or the Lock Screen's pause end
   it and nothing resumes it.
3. If a real locked iPhone shows the knocks don't keep the page or its socket alive, the next step is
   the page capturing its own microphone during a talk (WebKit's `IsCapturingMedia` keeps a web call
   alive) or the shell carrying the turn itself; the watchdog makes either failure a clean stop.

## Summary

Today a lock stops a talk: no background audio mode, a session switched per turn, and WebKit
suspends the page within 0.1 s anyway (VERIFIED in source and in the Simulator). The change holds one
play-and-record session for the whole talk, adds the `audio` background mode, shows the talk on the
Lock Screen with a pause that ends it, ends on a call or earphones out, and knocks the page awake
five times a second while away; in the Simulator a turn said while away went out and was answered.
The lock itself, the Lock Screen's Now Playing and battery are owed to a real iPhone.
