// D-PENDING (#395): an HTML file read as the page it is, in the file viewer. The page is someone
// else's (a task made it, or the person was sent it): it runs in a frame with an opaque origin
// (PAGE_SANDBOX: scripts, never the home's origin, popups, forms or top navigation), served by the
// home under its own policy (`/media/<id>?k=&page=1`, page-view.ts): nothing from outside, nothing
// sent anywhere, nothing of this window. A link clicked in it opens outside Ducter (the browser,
// or the phone's own app for it), never inside; the page's paper stays white in every theme, as
// a PDF's does. The bridges of the iPhone and Android apps are never in the frame (their scripts
// and listeners are for this page's own origin, main frame only).
import { PAGE_SANDBOX, pageLink } from "@ducter/protocol";
import { useEffect, useRef } from "preact/hooks";
import { A } from "./app.ts";
import { mediaUrl } from "./media-fresh.ts";
import { inApp, nativeCall } from "./native.ts";

/** The page's own address on the home: the keyed media path, as a page. */
export const pageUrl = (m: { id: string; k: string }) => `${mediaUrl(m)}&page=1`;

let lastOpen = 0;
/**
 * Opens an address a page's link asked for, outside Ducter: the iPhone and Android apps hand it to
 * the phone (its browser, or the app the link belongs to); a browser opens a new tab with no
 * opener. At most one a second, so a page can't flood the phone with them.
 */
export async function openOutside(href: string, now = Date.now()): Promise<boolean> {
  if (now - lastOpen < 1000) return false;
  lastOpen = now;
  if (inApp()) {
    const r = await nativeCall<{ ok?: boolean }>({ t: "open", url: href });
    if (r?.ok) return true;
  }
  window.open(href, "_blank", "noopener,noreferrer");
  return true;
}

/** The test's way to let the next open through at once. */
export const resetOpenOutside = () => void (lastOpen = 0);

/** A message from a page: a link to open outside, only from that frame, only a real address. */
export function onPageMessage(e: Pick<MessageEvent, "source" | "data">, frame: HTMLIFrameElement | null, home: string): string | undefined {
  if (!frame || !e.source || e.source !== frame.contentWindow) return;
  return pageLink(e.data, home);
}

// Shots only (as voice.tsx's ?voice-fake): `?open-file=<words in its name>` opens that file's card once
// it is drawn, for a phone's Simulator, where nothing may be tapped for us; `&file-source=1` shows its
// source. Nothing happens without the parameter.
if (typeof location === "object" && typeof document === "object" && new URLSearchParams(location.search).has("open-file")) {
  const q = new URLSearchParams(location.search);
  const want = q.get("open-file") ?? "";
  let tries = 0;
  const t = setInterval(() => {
    const card = [...document.querySelectorAll<HTMLElement>("[data-file]")].find((e) => e.textContent?.includes(want));
    if (card || ++tries > 60) clearInterval(t);
    if (!card) return;
    card.click();
    if (q.get("file-source") === "1") setTimeout(() => document.querySelector<HTMLElement>(".fv-toggle")?.click(), 1200);
  }, 250);
}

export function PageBody({ m, name }: { m: { id: string; k: string }; name: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const href = onPageMessage(e, frame.current, String(A.base || location.href));
      if (href) void openOutside(href);
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [m.id]);
  return (
    <div class="fv-pagebox">
      <iframe ref={frame} class="fv-page-frame" title={name} sandbox={PAGE_SANDBOX} src={pageUrl(m)} referrerpolicy="no-referrer" allow="" loading="eager" />
    </div>
  );
}
