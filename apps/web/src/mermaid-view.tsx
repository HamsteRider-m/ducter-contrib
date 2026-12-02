// #326: interactive 4-state Mermaid diagram card, pan/zoom lightbox, and DOM hydration hook.
// Built strictly from shared controls (D161/D519: Btn and IconBtn from controls.tsx).
import { render } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { A } from "./app.ts";
import { copyAndSay } from "./conv-copy.ts";
import { Btn, IconBtn } from "./controls.tsx";
import { hasMermaidBlocks, MermaidLoadError, onMermaidThemeChange, readMermaidTheme, renderMermaid, type MermaidTheme } from "./mermaid.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

const ExpandMark = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M3.5 8V3.5H8M16.5 8V3.5H12M3.5 12v4.5H8M16.5 12v4.5H12" />
  </svg>
);

const CrossMark = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
    <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
);

const PlusMark = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M10 4.5v11M4.5 10h11" />
  </svg>
);

const MinusMark = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M4.5 10h11" />
  </svg>
);

const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const clampScale = (s: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(s * 100) / 100));

function MermaidLightbox({ svg, onClose }: { svg: string; onClose: () => void }) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [pullY, setPullY] = useState(0);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const pan = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const pull = useRef<{ y: number; at: number } | null>(null);

  const zoomBy = (delta: number) => setScale((s) => clampScale(s + delta));
  const resetView = () => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  };

  // Capture-phase Esc closes ONLY this lightbox, keeping FileViewer underneath open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        e.stopPropagation();
        zoomBy(0.25);
      } else if (e.key === "-") {
        e.preventDefault();
        e.stopPropagation();
        zoomBy(-0.25);
      } else if (e.key === "0") {
        e.preventDefault();
        e.stopPropagation();
        resetView();
      }
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const onStageDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = Array.from(pts.current.values());
      pinch.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1, scale };
      pan.current = null;
      setDragging(false);
    } else if (pts.current.size === 1) {
      pan.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
      pinch.current = null;
      setDragging(true);
    }
  };

  const onStageMove = (e: PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2 && pinch.current) {
      const [a, b] = Array.from(pts.current.values());
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      setScale(clampScale(pinch.current.scale * (dist / pinch.current.dist)));
      return;
    }
    if (pts.current.size === 1 && pan.current) {
      setPos({ x: pan.current.ox + (e.clientX - pan.current.sx), y: pan.current.oy + (e.clientY - pan.current.sy) });
    }
  };

  const onStageUp = (e: PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
    if (pts.current.size === 0) {
      pan.current = null;
      setDragging(false);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.15 : -0.15;
    setScale((s) => clampScale(s + step));
  };

  // Touch pull-down on header closes the lightbox effortlessly on narrow screens.
  const onHeadDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    pull.current = { y: e.clientY, at: Date.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onHeadMove = (e: PointerEvent) => {
    if (!pull.current) return;
    setPullY(Math.max(0, e.clientY - pull.current.y));
  };
  const onHeadUp = () => {
    const p = pull.current;
    pull.current = null;
    if (!p) return;
    const fast = Date.now() - p.at < 250 && pullY > 36;
    if (pullY > 96 || fast) return onClose();
    setPullY(0);
  };

  return (
    <div class="md-mermaid-lb" role="dialog" aria-modal="true" aria-label={t("mermaid.title")}>
      <div class="md-mermaid-lb-scrim" onClick={onClose} style={{ opacity: Math.max(0, 1 - pullY / 360) }} />
      <div class="md-mermaid-lb-sheet" style={pullY ? { transform: `translateY(${pullY}px)`, transition: "none" } : undefined}>
        <header class="md-mermaid-lb-head" onPointerDown={onHeadDown as any} onPointerMove={onHeadMove as any} onPointerUp={onHeadUp} onPointerCancel={onHeadUp}>
          <span class="md-mermaid-lb-grab" aria-hidden="true" />
          <span class="md-mermaid-lb-title">{t("mermaid.title")}</span>
          <div class="md-mermaid-lb-tools">
            <IconBtn cls="md-mermaid-zbtn" label={t("mermaid.zoomOut")} disabled={scale <= MIN_SCALE} onClick={() => zoomBy(-0.25)}>
              <MinusMark />
            </IconBtn>
            <Btn kind="text" size="sm" label={`${Math.round(scale * 100)}%`} about={t("mermaid.reset")} onClick={resetView} />
            <IconBtn cls="md-mermaid-zbtn" label={t("mermaid.zoomIn")} disabled={scale >= MAX_SCALE} onClick={() => zoomBy(0.25)}>
              <PlusMark />
            </IconBtn>
          </div>
          <Btn kind="secondary" size="sm" class="md-mermaid-lb-done" label={t("media.close")} onClick={onClose} />
          <IconBtn cls="md-mermaid-lb-x" label={t("media.close")} onClick={onClose}>
            <CrossMark />
          </IconBtn>
        </header>
        <div
          class={`md-mermaid-lb-stage${dragging ? " dragging" : ""}`}
          onPointerDown={onStageDown as any}
          onPointerMove={onStageMove as any}
          onPointerUp={onStageUp as any}
          onPointerCancel={onStageUp as any}
          onWheel={onWheel as any}
          onDblClick={() => {
            if (scale === 1 && pos.x === 0 && pos.y === 0) setScale(2);
            else resetView();
          }}
        >
          <div class="md-mermaid-lb-canvas" style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})` }} dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      </div>
    </div>
  );
}

type CardState =
  | { kind: "loading" }
  | { kind: "ready"; svg: string }
  | { kind: "error"; errorKind: "syntax" | "load"; detail: string };

export function MermaidCard({ source }: { source: string }) {
  const [state, setState] = useState<CardState>({ kind: "loading" });
  const [theme, setTheme] = useState<MermaidTheme>(() => readMermaidTheme());
  const [showSource, setShowSource] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => onMermaidThemeChange(setTheme), []);

  useEffect(() => {
    let cancelled = false;
    setState((prev) => (prev.kind === "ready" ? prev : { kind: "loading" }));
    renderMermaid(source, theme).then(
      (svg) => {
        if (!cancelled) setState({ kind: "ready", svg });
      },
      (err: unknown) => {
        if (cancelled) return;
        const load = err instanceof MermaidLoadError;
        const detail = err instanceof Error ? err.message : String(err ?? "");
        setState({ kind: "error", errorKind: load ? "load" : "syntax", detail });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [source, theme.key, attempt]);

  // Mount lightbox on document.body so parent sheet transforms or overflow never trap position:fixed.
  useEffect(() => {
    if (!lightbox || state.kind !== "ready" || typeof document === "undefined") return;
    const host = document.createElement("div");
    host.className = "md-mermaid-lb-host";
    document.body.appendChild(host);
    render(<MermaidLightbox svg={state.svg} onClose={() => setLightbox(false)} />, host);
    return () => {
      render(null, host);
      host.remove();
    };
  }, [lightbox, state.kind === "ready" ? state.svg : ""]);

  const copySrc = () => {
    void copyAndSay(source, (ok) => {
      if (!ok) return A.toast(t("media.copy.failed.text"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div class={`md-mermaid-card st-${state.kind}`}>
      <div class="md-mermaid-bar">
        <span class="md-mermaid-tag">Mermaid</span>
        <span class="grow" />
        <div class="md-mermaid-acts">
          {state.kind === "ready" && !showSource && (
            <IconBtn cls="md-mermaid-act" label={t("mermaid.zoom")} onClick={() => setLightbox(true)}>
              <ExpandMark />
            </IconBtn>
          )}
          {state.kind === "ready" && (
            <Btn kind="text" size="sm" pressed={showSource} label={showSource ? t("mermaid.diagram") : t("mermaid.source")} onClick={() => setShowSource((v) => !v)} />
          )}
          {state.kind === "error" && state.errorKind === "load" && (
            <Btn kind="text" size="sm" label={t("media.retry")} onClick={() => setAttempt((n) => n + 1)} />
          )}
          <Btn kind="text" size="sm" label={copied ? t("media.copied") : t("media.copy")} onClick={copySrc} />
        </div>
      </div>

      {state.kind === "loading" && (
        <div class="md-mermaid-skel" aria-busy="true" aria-live="polite">
          <div class="md-mermaid-skel-bars" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span class="md-mermaid-skel-lbl">{t("mermaid.loading")}</span>
        </div>
      )}

      {state.kind === "ready" && !showSource && (
        <div
          class="md-mermaid-svg"
          role="button"
          tabIndex={0}
          aria-label={t("mermaid.zoom")}
          onClick={() => setLightbox(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setLightbox(true);
            }
          }}
          dangerouslySetInnerHTML={{ __html: state.svg }}
        />
      )}

      {state.kind === "ready" && showSource && (
        <pre class="md-code md-mermaid-src" data-lang="mermaid">
          <code>{source}</code>
        </pre>
      )}

      {state.kind === "error" && (
        <div class="md-mermaid-fallback">
          <div class="md-mermaid-err" role="status">
            <p class="md-mermaid-err-title">{t(state.errorKind === "load" ? "mermaid.loadFailed" : "mermaid.syntaxFailed")}</p>
            {state.detail && <p class="md-mermaid-err-detail">{state.detail}</p>}
          </div>
          <pre class="md-code md-mermaid-src" data-lang="mermaid">
            <code>{source}</code>
          </pre>
        </div>
      )}
    </div>
  );
}

/**
 * Hydrates every .md-mermaid block inside `root` into an interactive MermaidCard.
 * Returns a cleanup function. Does nothing (and never loads mermaid.js) when no blocks exist.
 */
export function hydrateMermaid(root: ParentNode | null | undefined): () => void {
  if (!root || !hasMermaidBlocks(root)) return () => {};
  const nodes = Array.from(root.querySelectorAll<HTMLElement>(".md-mermaid"));
  const mounted: HTMLElement[] = [];
  for (const el of nodes) {
    const src = el.dataset.mermaidSrc ?? el.querySelector("pre.md-mermaid-src code")?.textContent ?? "";
    el.dataset.mermaidSrc = src;
    el.textContent = "";
    render(<MermaidCard source={src} />, el);
    mounted.push(el);
  }
  return () => {
    for (const el of mounted) render(null, el);
  };
}

/** Hook that hydrates Mermaid diagrams inside a rendered Markdown container, only when present. */
export function useMermaid(ref: { current: HTMLElement | null }, html: string) {
  useEffect(() => {
    if (!html || !html.includes("md-mermaid")) return;
    return hydrateMermaid(ref.current);
  }, [html]);
}

/** Renders sanitized Markdown HTML and lazily hydrates any Mermaid diagrams within it. */
export function MarkdownHtml({ html, class: cls, dir }: { html: string; class?: string; dir?: "auto" | "ltr" | "rtl" }) {
  const ref = useRef<HTMLDivElement>(null);
  useMermaid(ref, html);
  return <div ref={ref} class={cls} dir={dir} dangerouslySetInnerHTML={{ __html: html }} />;
}

const cleanups = new WeakMap<HTMLElement, () => void>();
const hydratedHtml = new WeakMap<HTMLElement, string>();

/**
 * Ref callback for inline markdown bubbles (<div class="md" dir="auto" ref={mermaidRef} ...>).
 * Hydrates Mermaid blocks only when present and avoids re-hydrating unchanged bubbles.
 */
export function mermaidRef(el: HTMLElement | null) {
  if (!el) return;
  if (!hasMermaidBlocks(el)) {
    cleanups.get(el)?.();
    cleanups.delete(el);
    hydratedHtml.delete(el);
    return;
  }
  const sig = Array.from(el.querySelectorAll<HTMLElement>(".md-mermaid"))
    .map((n) => n.dataset.mermaidSrc ?? n.querySelector("pre.md-mermaid-src code")?.textContent ?? "")
    .join("\u0000");
  if (hydratedHtml.get(el) === sig && el.querySelector(".md-mermaid-card")) return;
  cleanups.get(el)?.();
  hydratedHtml.set(el, sig);
  cleanups.set(el, hydrateMermaid(el));
}
