// D-PENDING (#395): an HTML file read as the page it is, inside Ducter, on every client: a page a
// task made (a coverage report, a chart) or one the person sent. Both are someone else's page:
// it runs in a sandbox with an opaque origin (no cookies, no storage, nothing of the window around
// it, no way to the home), loads nothing from outside the file, sends nothing anywhere, opens no
// window and can't move the window around it. A link the person clicks in it opens outside Ducter
// (the browser, or the phone's own app for it), never inside. design/media.md "A page (HTML)".

/**
 * The policy a page runs under, the same on every client: its own inline scripts and styles, and
 * pictures, fonts and sounds inside the file (data: and blob:); nothing fetched, no form sent, no
 * frame, worker or plug-in. The home adds `frame-ancestors 'self'` and the sandbox (pageHeaders).
 */
export const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "object-src 'none'",
  "manifest-src 'none'",
].join("; ");

/**
 * The frame's sandbox on the web and the phone: scripts only. Never `allow-same-origin` (the page
 * would be the home's own origin: its token, its API), never popups, top navigation, forms,
 * modals or downloads. `page-view.test.ts` fails if any of them joins.
 */
export const PAGE_SANDBOX = "allow-scripts";

/** What the home's `GET /media/<id>?k=&page=1` answers with: the policy and the sandbox as headers too, so the page is sandboxed even opened on its own. */
export function pageHeaders(): Record<string, string> {
  return {
    "content-type": "text/html",
    "content-security-policy": `${PAGE_CSP}; frame-ancestors 'self'; sandbox ${PAGE_SANDBOX}`,
    "x-content-type-options": "nosniff",
    "x-frame-options": "SAMEORIGIN",
    "referrer-policy": "no-referrer",
    "cross-origin-resource-policy": "same-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), usb=(), serial=(), hid=(), bluetooth=(), payment=(), clipboard-read=(), clipboard-write=()",
    "cache-control": "private, no-cache",
  };
}

/**
 * Put before the page's own scripts in the frame (the web and the phone): a click on a link to
 * somewhere else asks the window around it to open that outside Ducter; a link within the page
 * (#section) stays in it. The page can undo this only for itself: whatever it posts is checked
 * (pageLink) and opens only http, https or mailto, outside.
 */
export const PAGE_LINK_JS = `(function(){function at(e){if(e.button>1)return;var t=e.target,a=t&&t.closest?t.closest("a[href],area[href]"):null;if(!a)return;var raw=a.getAttribute("href")||"";if(/^\\s*(#|javascript:)/i.test(raw))return;var u;try{u=new URL(a.href,document.baseURI)}catch(x){return}if(u.href.split("#")[0]===location.href.split("#")[0])return;e.preventDefault();try{parent.postMessage({ducterPage:"open",href:u.href},"*")}catch(x){}}addEventListener("click",at,true);addEventListener("auxclick",at,true);})();`;

const enc = new TextEncoder();

/**
 * The page as the frame gets it: the file's own bytes with PAGE_LINK_JS put in after its doctype
 * (before it, a page would lose its standards mode) and after a byte-order mark. Bytes in, bytes
 * out: a page in another character set keeps it.
 */
export function pageDoc(bytes: Uint8Array): Uint8Array {
  const head = Array.from(bytes.subarray(0, 4096), (b) => String.fromCharCode(b)).join("");
  let at = 0;
  if (head.startsWith("\xEF\xBB\xBF")) at = 3;
  const m = /^\s*(?:<!--[\s\S]*?-->\s*)*<!doctype[^>]*>/i.exec(head.slice(at));
  if (m) at += m[0].length;
  const tag = enc.encode(`<script>${PAGE_LINK_JS}</script>`);
  const out = new Uint8Array(bytes.length + tag.length);
  out.set(bytes.subarray(0, at), 0);
  out.set(tag, at);
  out.set(bytes.subarray(at), at + tag.length);
  return out;
}

/** The longest link a page may ask to open. */
const LINK_MAX = 2048;

/**
 * The address a page's message asks to open outside, when it is one: `{ducterPage: "open", href}`,
 * http, https or mailto, never the home's own address (a page's relative link points there, at
 * nothing). Anything else is nothing.
 */
export function pageLink(data: unknown, home?: string): string | undefined {
  if (!data || typeof data !== "object") return;
  const d = data as { ducterPage?: unknown; href?: unknown };
  if (d.ducterPage !== "open" || typeof d.href !== "string" || d.href.length > LINK_MAX) return;
  let u: URL;
  try {
    u = new URL(d.href);
  } catch {
    return;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:" && u.protocol !== "mailto:") return;
  if (u.username || u.password) return;
  if (home) {
    try {
      if (u.origin === new URL(home).origin) return;
    } catch {}
  }
  return u.href;
}

/**
 * Whether a page loads parts of itself from elsewhere (a script or a style sheet from a CDN, a
 * picture on the web, a file beside it): those don't load here, and the viewer says so once.
 */
export function pageReachesOut(html: string): boolean {
  const s = html.slice(0, 1024 * 1024);
  const ref = /<(script|img|link|iframe|video|audio|source|embed)\b[^>]*?\s(?:src|href)\s*=\s*["']?\s*([^"'\s>]+)/gi;
  for (let m = ref.exec(s); m; m = ref.exec(s)) {
    const tag = m[1]!.toLowerCase();
    const v = m[2]!;
    const whole = s.slice(m.index, s.indexOf(">", m.index) + 1 || undefined);
    // A link that is a part of the page (a style sheet), not one to read elsewhere (a canonical, an icon).
    if (tag === "link" && !/\brel\s*=\s*["']?[^"'>]*\b(stylesheet|preload|modulepreload)\b/i.test(whole)) continue;
    if (/^(data:|blob:|#|javascript:|about:)/i.test(v)) continue;
    return true;
  }
  return /@import\s|url\(\s*["']?(https?:)?\/\//i.test(s);
}
