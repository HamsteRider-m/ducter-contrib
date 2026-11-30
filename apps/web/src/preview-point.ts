// D706 (#294, HamsteRider-m, Phase 2): 点选 / Point in the opened task's workbench › Preview. The
// workbench's own pure rules, shared by the toolbar, the message listener and the composer's chips:
// whose message it believes (the one preview frame, its exact origin, its marker — never any other
// page's postMessage), and the pin's page address as the task can open it (its route on the task's
// dev-server port; the address it rode in on is this home's preview port and would not open on the
// task's computer).
import type { AppPoint } from "@ducter/protocol";

/** A message the preview page posted, once the workbench's checks passed. */
export type PreviewPointMessage = { t: "point"; point: AppPoint } | { t: "pointRemove"; id: string } | { t: "pointClear" } | { t: "pointEnd" };

/**
 * Whether a message event is the preview page's own, and which it is. Only when all three hold —
 * the right frame, the preview origin exactly (the page's own origin, where it actually loaded),
 * and the page's marker — is a message believed; anything else is another site's postMessage and
 * is ignored.
 */
export function previewPointMessage(e: { origin?: string; source?: unknown; data?: unknown }, frame: { contentWindow?: unknown } | null | undefined, base: string | undefined): PreviewPointMessage | undefined {
  if (!frame || !base) return undefined;
  if (e.origin !== previewOriginOf(base) || e.source !== frame.contentWindow) return undefined;
  const m = e.data as { ducterPoint?: unknown; t?: unknown; point?: AppPoint; id?: unknown } | undefined;
  if (!m || m.ducterPoint !== true) return undefined;
  if (m.t === "point" && m.point) return { t: "point", point: m.point };
  if (m.t === "pointRemove" && typeof m.id === "string" && m.id) return { t: "pointRemove", id: m.id };
  if (m.t === "pointClear") return { t: "pointClear" };
  // No page-triggered send: any page can forge a postMessage, so the page's source stays data.
  // The overlay's Done only opens the composer; the person's Send there is the one send.
  if (m.t === "pointEnd") return { t: "pointEnd" };
  return undefined;
}

/** The preview origin of a preview address (its own protocol, host and port). */
export function previewOriginOf(base: string): string {
  try {
    return new URL(base).origin;
  } catch {
    return base;
  }
}

/** D706: a pin as the task should read its page: its route on `port` (the task's own dev server,
 *  where its computer opens the page), never the preview address it travelled through. */
export function pinOnPage(p: AppPoint, port: number): AppPoint {
  if (!p.page) return p;
  const route = p.page.route.startsWith("/") ? p.page.route : `/${p.page.route}`;
  return { ...p, page: { ...p.page, url: `http://localhost:${port}${route}` } };
}