/**
 * D-PENDING (native feel): the page is never zoomed by accident. index.html's viewport says
 * `maximum-scale=1` (the iPhone app's WKWebView and the Android WebView honour it; the shells also
 * turn their own pinch and double-tap off), and app.css gives the shell `touch-action:
 * manipulation`. A page that is zoomed anyway (a browser that ignores the limit, such as Safari
 * itself, or an older app without the fixes) is set back to 1 on the next resize or turn of the
 * phone: the viewport is written once with `user-scalable=no`, which clamps the scale, then
 * restored. The person's text size is untouched: it is the root's size (D452), never the zoom.
 */
export const VIEWPORT = "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover, interactive-widget=resizes-content";

type ViewportLike = { scale: number } | null | undefined;
type MetaLike = { content: string; setAttribute(name: string, value: string): void };

/** Zoomed past what rounding can explain. */
export const isZoomed = (vv: ViewportLike): boolean => !!vv && vv.scale > 1.01;

/**
 * Sets a zoomed page back to 1. Returns whether it had to. `later` restores the viewport after the
 * clamp has taken (a frame on a phone); tests pass a synchronous one.
 */
export function unzoom(vv: ViewportLike, meta: MetaLike | null, later: (f: () => void) => void): boolean {
  if (!meta || !isZoomed(vv)) return false;
  meta.setAttribute("content", `${VIEWPORT}, user-scalable=no`);
  later(() => meta.setAttribute("content", VIEWPORT));
  return true;
}

/** On every resize and turn of the phone, a zoomed page goes back to 1. */
export function holdZoom(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta && meta.content !== VIEWPORT) meta.setAttribute("content", VIEWPORT);
  const reset = () => void unzoom(window.visualViewport, meta, (f) => setTimeout(f, 300));
  window.addEventListener("orientationchange", reset);
  window.addEventListener("resize", reset);
  window.visualViewport?.addEventListener("resize", reset);
}
