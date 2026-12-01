// The Ducter apps host this client in a web view and add what a page can't do well. The iPhone app
// (apps/ios, WKWebView: webkit.messageHandlers.ducter): APNs notifications with Go / Hold on them,
// haptics, and the device token kept in the Keychain so those buttons work without opening the
// app. The Android app (apps/android, D178: window.ducterBridge over a WebMessageListener limited
// to this Ducter's origin): haptics, the fold (fold.ts) and its own updates; no notifications yet.
// In a browser all of this is absent and every function here does nothing.

export interface NativeInfo {
  platform: "ios" | "android";
  version: string;
  bundleId?: string; // iOS: the APNs topic
  apnsEnv?: "sandbox" | "production";
  appId?: string; // Android: the application id
}

type Bridge = { postMessage(m: unknown): Promise<unknown> };
const g = globalThis as unknown as { ducterNative?: NativeInfo; ducterBridge?: Bridge; webkit?: { messageHandlers?: { ducter?: Bridge } } };
const bridge = (): Bridge | undefined => g.webkit?.messageHandlers?.ducter ?? g.ducterBridge;

export const nativeInfo = (): NativeInfo | undefined => (g.ducterNative && bridge() ? g.ducterNative : undefined);
export const inApp = () => !!nativeInfo();

export async function nativeCall<T>(m: { t: string } & Record<string, unknown>): Promise<T | undefined> {
  const b = bridge();
  if (!b || !g.ducterNative) return;
  try {
    return (await b.postMessage(m)) as T;
  } catch (err) {
    console.warn("[ducter] app:", err);
    return;
  }
}

export const haptic = (kind: "light" | "success" | "warning") => void nativeCall({ t: "haptic", kind });

/** Hands the app what its notification buttons need (the token goes to the Keychain). */
export const tellApp = (d: { token?: string; base: string; locale: import("@ducter/protocol/src/lang.ts").LangTag; personaName?: string; deviceId?: string; name?: string }) => void nativeCall({ t: "hello", ...d });

/**
 * D293: the ways to reach the home and its key, for the iPhone and Android apps: they keep them
 * and open the home at the best way that proves it is the home, without pairing again.
 */
export const tellWays = (w: { ways: unknown[]; key?: string; fp?: string }) => void nativeCall({ t: "ways", ...w });

/**
 * D293: the app opened this page at another of the home's addresses: this origin's storage is
 * empty, so the device record comes from the app (it kept it in the Keychain or its own storage).
 */
export const deviceFromApp = () => nativeCall<{ token?: string; deviceId?: string; name?: string; personaName?: string }>({ t: "device" });

/** D209: whether the home answered. The apps open the page from their cache, so a home they can't
 *  reach no longer fails the page's load: the page says so, and the app shows its can't-reach screen
 *  until the home has answered once. */
export const tellReach = (ok: boolean) => void nativeCall({ t: "reach", ok });

/**
 * #302 (D262): the home's active look's paper, light and dark, for the app: it keeps it and draws its
 * shell (Android: window, root, web view; iPhone: root, loading screen, web view) in it from the next
 * open's first frame. Null is Pebble (the app's own). An older app answers "unknown", which nativeCall
 * only logs.
 */
export const tellLook = (bg: { light: string; dark: string } | null) => {
  if (!inApp()) return;
  void nativeCall({ t: "look", light: bg?.light ?? "", dark: bg?.dark ?? "" });
};

/**
 * D758 (native feel, round 2): which paper the page is in, as the device's own setting says:
 * the phone's light and dark ("system"), or this device's forced light or dark. The app puts its
 * status bar, its bar icons and the paper behind the page on that paper, never on the phone's own
 * light/dark; a forced dark paper on a light phone (or the reverse) keeps readable bar content.
 */
export const tellPaper = (paper: "system" | "light" | "dark") => {
  if (!inApp()) return;
  void nativeCall({ t: "paper", paper });
};

/** Why this phone gets no notifications, when it can't: a browser, the Android app (not yet), the iPhone app. */
export const unsupportedKey = () => (!inApp() ? "notify.unsupported" : nativeInfo()?.platform === "android" ? "notify.android.later" : "notify.app.unavailable");
