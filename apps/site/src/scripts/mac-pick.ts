// One Mac CPU pick for every Mac download on the site (D688). /download and /start mark their
// button groups with data-mac-acts and their two links with data-arch; this module promotes the
// matching one and leaves both in the markup when the browser can't tell. Chromium's high-entropy
// architecture is the only signal: Safari's UA calls every Mac an Intel one, so it is never read.
import { detectMacArch, type MacArch } from "../lib/platform";

type Nav = Navigator & {
  userAgentData?: {
    platform?: string;
    getHighEntropyValues?: (keys: string[]) => Promise<{ architecture?: string }>;
  };
};

/** The visitor's Mac CPU when the browser says it; "unknown" leaves both buttons where they are. */
export async function browserMacArch(nav: Navigator = navigator): Promise<MacArch> {
  const n = nav as Nav;
  try {
    const v = await n.userAgentData?.getHighEntropyValues?.(["architecture"]);
    return detectMacArch(nav.userAgent, n.userAgentData?.platform ?? nav.platform ?? "", v?.architecture);
  } catch {
    return "unknown";
  }
}

/** The matching link leads, and becomes the one clay button; the other stays beside it. */
export function leadWith(acts: HTMLElement, arch: Exclude<MacArch, "unknown">): void {
  const primary = acts.querySelector<HTMLElement>(`[data-arch="${arch}"]`);
  if (!primary) return;
  acts.prepend(primary);
  for (const b of acts.querySelectorAll<HTMLElement>("[data-arch]")) {
    b.classList.add("btn");
    b.classList.toggle("secondary", b !== primary);
  }
}

/** Promote the matching Mac button in every marked group; unknown changes nothing. */
export async function applyMacArch(nav: Navigator = navigator, doc: Document = document): Promise<MacArch> {
  const arch = await browserMacArch(nav);
  if (arch === "unknown") return arch;
  doc.querySelectorAll<HTMLElement>("[data-mac-acts]").forEach((acts) => leadWith(acts, arch));
  return arch;
}
