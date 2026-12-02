// D655/D668/D670 (private research, 2026-11-28 §3.10, §3.11): Settings › 导入 / Import.
//
// One row per installed reader. Readers come from plugin repositories: Ducter's official one and
// the ones the person adds. Under the rows, a quiet Available list shows what a repository lists
// (its app icon, its app name, from which source), detected apps first; Bring them in installs at
// the index's pinned commit and then shows the same literal consent card. The card names every
// declared read and every command the reader starts, says when it goes online, and makes an
// unreviewed online reader tick a second, explicit line. What comes in lives only in Past tasks,
// read only.
import type { ImportAvailable, ImportsServerFrame, ImportSourceId, ImportSourceRow, ImportRepository, ServerFrame } from "@ducter/protocol";
import { useEffect, useRef, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import { words } from "@ducter/protocol/src/lang.ts";
import { A } from "./app.ts";
import { BrandTile } from "./brand.tsx";
import { AddRow, Btn, DangerButton, Facts, Field, MoreButton, TextLink, Toggle } from "./controls.tsx";
import { Group, GRow, Tag, Tile, Waiting } from "./set-grid.tsx";
import { Menu, MenuHead, MenuItem, MenuSep } from "./menu.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** What Settings › Import and Past tasks know; the home's frames keep it current. */
export const IM: {
  frame?: Extract<ImportsServerFrame, { t: "imports" }>;
  /** A bring-in in flight (per source), until its answer or the next frame says otherwise. */
  busy: Record<string, boolean>;
  /** An install from an Available row in flight (per plugin). */
  installing: Record<string, boolean>;
  /** An update in flight (per source). */
  updating: Record<string, boolean>;
  /** The consent card open (per source), and the row's read list. */
  consent: Record<string, boolean>;
  read: Record<string, boolean>;
  more: Record<string, boolean>;
  /** 删掉这个来源 asked in place (per source). */
  remove: Record<string, boolean>;
  /** The second, explicit online line ticked (per source). */
  online: Record<string, boolean>;
  /** The last failure's words (per source). */
  err: Record<string, string>;
  /** What the last removal or update did, said under the sources where it happened (D296, D666: never a toast). */
  notice?: string;
  /** What the last repository change did, said under the repositories (D666: never a toast). */
  repoNotice?: string;
  /** An install finished: open its consent card when the installed row arrives. */
  pendingConsent: Record<string, boolean>;
  /** 加一个插件仓库 open, its typed URL, and a repository's in-place removal. */
  addRepo: boolean;
  adding: boolean;
  repoUrl: string;
  removeRepo: Record<string, boolean>;
  /** A consent card opened from Past tasks' offer: the pane shows it as it opens. */
  opening?: ImportSourceId;
  /** D742 (research/257 #3): Plugins' own reading of a rollback's answer (market.tsx). */
  answer?: (f: Extract<ImportsServerFrame, { t: "import_answer" }>) => void;
  /** Batch E: an importer's consent sheet, opened from Import or Plugins (the same sheet). */
  sheet?: string;
  ticked: boolean;
} = { busy: {}, installing: {}, updating: {}, consent: {}, read: {}, more: {}, remove: {}, online: {}, err: {}, pendingConsent: {}, addRepo: false, adding: false, repoUrl: "", removeRepo: {}, ticked: false };

function onImportsFrame(f: ImportsServerFrame) {
  if (f.t === "imports") {
    IM.frame = f;
    for (const s of f.sources) {
      if (!s.running) delete IM.busy[s.id];
      if (IM.pendingConsent[s.id]) {
        IM.pendingConsent[s.id] = false;
        IM.consent[s.id] = true;
      }
    }
    // A card opened from the offer: open its consent once the row is there.
    if (IM.opening) {
      IM.consent[IM.opening] = true;
      IM.opening = undefined;
    }
    return A.changed();
  }
  delete IM.busy[f.id];
  delete IM.updating[f.id];
  delete IM.installing[f.id];
  if (f.op === "rollback") {
    IM.answer?.(f);
    A.changed();
    return;
  }
  if (f.op === "install") {
    if (f.ok) {
      IM.pendingConsent[f.id] = true;
      delete IM.online[f.id];
      delete IM.err[f.id];
    } else IM.err[f.id] = f.error && A.L.t(`imports.error.${f.error}`) !== `imports.error.${f.error}` ? t(`imports.error.${f.error}`) : t("imports.error.install_failed");
    A.changed();
    return;
  }
  if (f.op === "source_add") {
    IM.adding = false;
    if (f.ok) {
      IM.addRepo = false;
      IM.repoUrl = "";
      IM.repoNotice = t("imports.repo.added");
    } else {
      IM.repoNotice = undefined;
      IM.err["source"] = f.error && A.L.t(`imports.error.${f.error}`) !== `imports.error.${f.error}` ? t(`imports.error.${f.error}`) : t("imports.error.repo_failed");
    }
    A.changed();
    return;
  }
  if (f.op === "source_remove") {
    if (f.ok) {
      delete IM.removeRepo[f.id];
      IM.repoNotice = t("imports.repo.removed");
    } else {
      IM.repoNotice = undefined;
      IM.err["source"] = t("imports.error.repo_failed");
    }
    A.changed();
    return;
  }
  if (f.op === "update") {
    if (f.ok) {
      IM.notice = f.upToDate ? t("imports.update.upToDate") : t("imports.updated");
      // A widened read list puts the consent card back before anything runs.
      if (f.needsConsent) {
        delete IM.online[f.id];
        IM.consent[f.id] = true;
      }
    } else IM.err[f.id] = f.error && A.L.t(`imports.error.${f.error}`) !== `imports.error.${f.error}` ? t(`imports.error.${f.error}`) : t("imports.error.update_failed");
    A.changed();
    return;
  }
  if (f.op === "remove") {
    if (f.ok) {
      IM.notice = t("imports.removed");
      delete IM.err[f.id];
    } else IM.err[f.id] = t("imports.error.failed");
  } else if (!f.ok) {
    IM.err[f.id] = f.error && A.L.t(`imports.error.${f.error}`) !== `imports.error.${f.error}` ? t(`imports.error.${f.error}`) : t("imports.error.failed");
  } else {
    delete IM.err[f.id];
    // A run or a consent that went through is newer than the removal: its line no longer stands.
    IM.notice = undefined;
  }
  A.changed();
}

// Past tasks imports this module too; app.ts is still building its one A as this file loads.
queueMicrotask(() => {
  A.onImportsFrame = onImportsFrame;
});

/** Opens Settings › Import with a source's consent card, the way Past tasks' offer leads there. */
export function openImportConsent(id: ImportSourceId) {
  IM.opening = id;
  IM.consent[id] = false;
  A.sheet = { kind: "settings", page: "import" };
  A.changed();
}

function dayWords(day: string | undefined): string {
  if (!day) return "";
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return A.L.date(new Date(y, m - 1, d), { month: "short", day: "numeric" });
}

/** The row's state in the person's words: how many, brought in when, or what's new. */
export function stateWords(r: ImportSourceRow): string {
  if (IM.updating[r.id]) return t("imports.updating");
  if (r.running) return t("imports.bringing");
  if (r.state === "looking") return t("imports.state.looking");
  if (r.state !== "ready") return t(`imports.problem.${r.problem ?? "failed"}`);
  if (r.fresh && r.fresh > 0) return t(r.fresh === 1 ? "imports.state.fresh.one" : "imports.state.fresh", r.fresh);
  if (r.imported > 0) return t("imports.state.brought", dayWords(r.importedDay ?? r.oldest));
  if (r.kind === "plugin") return t("imports.state.plugin");
  if (r.total !== undefined) return t(r.total === 1 ? "imports.state.total.one" : "imports.state.total", r.total);
  return t("imports.state.looking");
}

/** An app's icon from its plugin in the shared clay tile; the letter stays the fallback (D622). */
export function ImportTile({ app, icon, faded }: { app: string; icon?: string; faded?: boolean }) {
  if (!icon) return <BrandTile name={app} faded={faded} />;
  return (
    <span class={`g-tile mark brand import-tile${faded ? " faded" : ""}`} aria-hidden="true">
      <img class="brand-icon import-icon" src={icon} width={40} height={40} alt="" />
    </span>
  );
}

/** Batch E: the quiet fact for a plugin from outside Ducter's official repository (D731): Ducter
 *  checked it, your own repository, or you added it by hand. Official and built in say nothing. */
export function trustWord(official: boolean, reviewed: boolean, repo: boolean): string {
  if (official) return "";
  if (reviewed) return t("plugins.trust.reviewed");
  return t(repo ? "plugins.trust.yours" : "plugins.trust.added");
}

/** Batch E: install is offered only where it would bring something: the app is on this computer
 *  and the plugin can be read. A not-found app is one quiet row saying where it could be. */
export function importerCanInstall(a: { detected: boolean; problem?: string }): boolean {
  return !!a.detected && !a.problem;
}

/** An importer's art: the app's own icon on its white tile meeting Ducter's clay page. */
export function ImporterArt({ app, icon, locked }: { app: string; icon?: string; locked?: boolean }) {
  if (locked)
    return (
      <>
        <ImporterArt app={app} icon={icon} />
        <span class="plug-lock" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 20 20">
            <rect x="4.5" y="9" width="11" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M7 9V6.8a3 3 0 0 1 6 0V9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </span>
      </>
    );
  return (
    <div class="imp-art">
      <span class="imp-app">
        <ImportTile app={app} icon={icon} />
      </span>
      <svg class="imp-arrow" width="26" height="14" viewBox="0 0 26 14" aria-hidden="true">
        <path d="M2 7h19M16 2.5L21.5 7 16 11.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <img class="imp-clay" src="app/art/wait_file.webp" alt="" width={64} height={64} draggable={false} />
    </div>
  );
}

/** Batch E: the importer consent sheet, shared by Import and Plugins. It says 它会 / 它不会, where
 *  it came from and who made it; an unreviewed online reader ticks its second, explicit line. */
export function ImportSheet() {
  const id = IM.sheet;
  const f = IM.frame;
  if (!id || !f) return null;
  const a = f.available?.find((x) => x.id === id);
  const r = f.sources.find((x) => x.id === id);
  const src = a ?? r;
  if (!src) return null;
  const app = src.app;
  const reads = src.reads ?? [];
  const uses = src.uses ?? [];
  const online = !!src.online;
  const official = !!src.official;
  const reviewed = !!src.reviewed;
  const needsTick = online && !reviewed;
  const version = a?.version;
  const commit = a?.commit;
  const fromName = a?.sourceName ?? r?.sourceName ?? "";
  const close = () => ((IM.sheet = undefined), A.changed());
  const go = () => {
    IM.sheet = undefined;
    IM.installing[id] = true;
    if (a) A.send({ t: "import_install", source: a.source, id, consent: true, ...(online ? { online: true } : {}) });
    else A.send({ t: "import_consent", id, ...(online ? { online: true } : {}) });
    A.changed();
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") (e.stopPropagation(), close());
  };
  return createPortal(
    <>
      <div class="scrim plug-scrim" onClick={close} />
      <div class="past-sheet plug-sheet" role="dialog" aria-modal="true" aria-label={app} onKeyDown={keys}>
        <div class="plug-sheet-art" aria-hidden="true">
          <ImporterArt app={app} icon={src.icon} />
        </div>
        <div class="plug-sheet-head">
          <h2>{app}</h2>
          {!official && <Tag text={trustWord(official, reviewed, true)} />}
        </div>
        <section class="plug-sheet-part">
          <b>{t("plugins.sheet.will")}</b>
          <ul>
            {reads.length > 0 && (
              <li>
                {t("plugins.sheet.reads")}
                {reads.map((p) => (
                  <code key={p} class="plug-path">
                    {p}
                  </code>
                ))}
              </li>
            )}
            {uses.map((u) => (
              <li key={u.command}>
                <code class="plug-path">{u.command}</code>
                <span>{whyWords(u.why)}</span>
              </li>
            ))}
            <li>{t("imports.consent.past")}</li>
          </ul>
        </section>
        <section class="plug-sheet-part">
          <b>{t("plugins.sheet.wont")}</b>
          <ul>
            {!online && <li>{t("plugins.sheet.wont.net")}</li>}
            <li>{t("plugins.sheet.wont.talk")}</li>
            <li>{t("plugins.sheet.wont.change")}</li>
            <li>{t("plugins.sheet.wont.else")}</li>
          </ul>
        </section>
        <Facts
          class="plug-sheet-src"
          items={[official ? t("plugins.sheet.from.official") : t("plugins.sheet.from", fromName), version && t("plugins.sheet.version", version), commit && <code class="plug-commit">{t("plugins.sheet.pinned", commit.slice(0, 7))}</code>]}
        />
        <small class="plug-sheet-made">{official ? t("imports.consent.made.official") : t("imports.consent.made.plugin", r?.author ?? "")}</small>
        {needsTick && (
          <div class="import-online-ask">
            <Toggle label={t("imports.consent.online.unreviewed")} checked={IM.ticked} onChange={(v) => ((IM.ticked = v), A.changed())} />
          </div>
        )}
        <div class="btns plug-sheet-go">
          <Btn kind="primary" label={t("plugins.sheet.go")} about={app} disabled={needsTick && !IM.ticked} onClick={go} />
          <Btn kind="text" label={t("plugins.sheet.no")} onClick={close} />
        </div>
      </div>
    </>,
    document.body,
  );
}

/** The words a use says in the person's language; the manifest wrote both. */
export function whyWords(why: { en: string; zh?: string }): string {
  const tables: { en: string; zh?: string } = { en: why.en };
  if (why.zh) tables.zh = why.zh;
  return words(tables, A.L.lang);
}

/** The consent card's lines, all literal; `go` absent when it is only being read. */
function ReadList({
  go,
  no,
  reads,
  uses,
  needsOnlineConsent,
  ticked,
  onTick,
  added,
  author,
}: {
  go?: () => void;
  no?: () => void;
  reads?: string[];
  uses?: ImportSourceRow["uses"];
  needsOnlineConsent?: boolean;
  ticked?: boolean;
  onTick?: (v: boolean) => void;
  added?: boolean;
  author?: string;
}) {
  return (
    <div class="import-read">
      <b>{t("imports.consent.title")}</b>
      {reads?.length ? (
        <>
          {reads.map((p, i) => (
            <p key={i} class="import-read-path">
              {p}
            </p>
          ))}
        </>
      ) : null}
      {uses?.length ? (
        <div class="import-uses">
          {uses.map((u, i) => (
            <div key={i} class="import-use">
              <p class="import-use-command">{u.command}</p>
              <p>{whyWords(u.why)}</p>
              {!u.online && <p class="import-use-offline">{t("imports.consent.nonet")}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p>{t("imports.consent.nonet")}</p>
      )}
      <p>{t("imports.consent.past")}</p>
      {needsOnlineConsent && (
        <div class="import-online-ask">
          <Toggle label={t("imports.consent.online.unreviewed")} checked={!!ticked} onChange={(v) => onTick?.(v)} />
        </div>
      )}
      <small>{added ? t("imports.consent.made.plugin", author ?? "") : t("imports.consent.made.official")}</small>
      {go && (!needsOnlineConsent || ticked) && (
        <div class="btns import-consent-go">
          <Btn kind="primary" label={t("imports.consent.go")} onClick={go} />
          <Btn kind="text" label={t("imports.consent.no")} onClick={no!} />
        </div>
      )}
      {go && (!needsOnlineConsent || ticked) && <small class="import-once">{t("imports.consent.once")}</small>}
      {go && needsOnlineConsent && !ticked && (
        <div class="btns import-consent-go">
          <Btn kind="text" label={t("imports.consent.no")} onClick={no!} />
        </div>
      )}
    </div>
  );
}

/** One installed source's row. */
function ImportRow({ r }: { r: ImportSourceRow }) {
  const moreAt = useRef<HTMLSpanElement>(null);
  const more = !!IM.more[r.id];
  const consent = !!IM.consent[r.id];
  const read = !!IM.read[r.id];
  const asking = !!IM.remove[r.id];
  const busy = !!IM.busy[r.id] || !!r.running;
  const updating = !!IM.updating[r.id];
  const err = IM.err[r.id];
  const ticked = !!IM.online[r.id];
  const canBring = r.state === "ready" && !busy;
  const bring = () => {
    IM.err[r.id] = "";
    if (!r.consented) {
      IM.consent[r.id] = true;
      A.changed();
      return;
    }
    IM.busy[r.id] = true;
    A.send({ t: "import_run", id: r.id });
    A.changed();
  };
  const yes = () => {
    IM.consent[r.id] = false;
    IM.busy[r.id] = true;
    A.send({ t: "import_consent", id: r.id, ...(r.online ? { online: true } : {}) });
    A.changed();
  };
  const remove = () => {
    IM.remove[r.id] = false;
    A.send({ t: "import_remove", id: r.id });
    A.changed();
  };
  const askRemove = t(r.imported === 0 ? "imports.remove.ask.none" : r.imported === 1 ? "imports.remove.ask.one" : "imports.remove.ask", r.imported);
  return (
    <section class="set-card chat-app import-src" aria-label={r.app} data-source={r.id}>
      <div class="chat-head">
        <ImportTile app={r.app} icon={r.icon} faded={r.state !== "ready"} />
        <span class="grow">
          <b>{r.app}</b>
          <small class={r.state !== "ready" && r.state !== "looking" ? "tone-bad" : undefined}>{stateWords(r)}</small>
        </span>
        <span class="import-acts">
          {r.update && !consent && !asking && !busy && !updating && (
            <Btn
              kind="secondary"
              size="sm"
              label={t("imports.update")}
              about={r.app}
              onClick={() => {
                IM.updating[r.id] = true;
                IM.err[r.id] = "";
                IM.notice = undefined;
                A.send({ t: "import_update", id: r.id });
                A.changed();
              }}
            />
          )}
          {canBring && !consent && !asking && !busy && !updating && (
            <Btn kind={r.imported > 0 ? "secondary" : "primary"} size="sm" label={r.imported > 0 ? t("imports.again") : t("imports.bring")} about={r.app} disabled={busy} onClick={bring} />
          )}
          {r.state !== "ready" && r.state !== "looking" && <Btn kind="secondary" size="sm" label={t("imports.retry")} about={r.app} onClick={() => A.send({ t: "imports" })} />}
          <span class={`import-more${more ? " open" : ""}`} ref={moreAt}>
            <MoreButton label={t("imports.more")} open={more} onClick={() => ((IM.more[r.id] = !more), A.changed())} />
            {more &&
              createPortal(
                <Menu class="pmenu import-menu" label={r.app} anchor={moreAt} onClose={() => ((IM.more[r.id] = false), A.changed())}>
                  {r.repo && (
                    <MenuHead>
                      <span class="import-avail-url">{r.repo}</span>
                    </MenuHead>
                  )}
                  <MenuItem onClick={() => ((IM.more[r.id] = false), (IM.read[r.id] = !read), A.changed())}>{t(read ? "imports.details.close" : "imports.what")}</MenuItem>
                  <MenuSep />
                  <MenuItem danger onClick={() => ((IM.more[r.id] = false), (IM.remove[r.id] = true), A.changed())}>
                    {t("imports.remove")}
                  </MenuItem>
                </Menu>,
                document.body,
              )}
          </span>
        </span>
      </div>
      {(r.repo || r.added || r.unreviewed || r.reviewed) && (
        <div class="import-meta">
          <span class="import-source" title={r.repo}>
            {r.official ? t("imports.avail.official") : r.sourceName}
          </span>
          {r.added && <span class="import-added">{t("imports.added")}</span>}
          {r.unreviewed && <span class="import-unreviewed">{t("imports.unreviewed")}</span>}
          {r.reviewed && <span class="import-reviewed">{t("imports.reviewed")}</span>}
        </div>
      )}
      {r.state === "ready" && !!r.waiting?.length && <p class="small muted import-waiting">{t("imports.waiting", r.waiting.join(t("acct.sep")))}</p>}
      {read && <ReadList reads={r.reads} uses={r.uses} added={r.added} author={r.author} />}
      {consent && (
        <div class="import-consent" role="group" aria-label={t("imports.consent.title")}>
          <ReadList
            reads={r.reads}
            uses={r.uses}
            needsOnlineConsent={r.needsOnlineConsent}
            ticked={ticked}
            onTick={(v) => ((IM.online[r.id] = v), A.changed())}
            added={r.added}
            author={r.author}
            go={yes}
            no={() => ((IM.consent[r.id] = false), A.changed())}
          />
        </div>
      )}
      {err && <p class="small tone-bad">{err}</p>}
      {r.last && !r.running && (
        <div class="import-last">
          <p>{r.last.threads === 0 ? t("imports.last.none") : t(r.last.threads === 1 ? "imports.last.one" : "imports.last", r.last.threads, dayWords(r.last.oldest ?? r.oldest))}</p>
          {r.last.skipped > 0 && <p>{t(r.last.skipped === 1 ? "imports.last.skipped.one" : "imports.last.skipped", r.last.skipped)}</p>}
          {r.last.stopped && <p>{t("imports.last.stopped")}</p>}
        </div>
      )}
      {asking && (
        <div class="chat-row import-remove-ask">
          <small class="grow">{askRemove}</small>
          <Btn kind="text" size="sm" label={t("imports.remove.no")} onClick={() => ((IM.remove[r.id] = false), A.changed())} />
          <DangerButton label={t("imports.remove.yes")} about={r.app} onClick={remove} />
        </div>
      )}
    </section>
  );
}

/** An address that may wrap only after a slash (never inside a name: wey-/gu at 390). */
function urlBreaks(url: string) {
  const parts = url.split("/");
  return parts.map((p, i) => (i < parts.length - 1 ? [p, "/", <wbr key={i} />] : p));
}

/** 插件仓库 / Plugin repositories: a group as every other (its title and note above the card), one
 *  row per repository with its count at the right edge, and 加一个插件仓库 as the shared add row
 *  that opens the field in place. */
export function Repositories() {
  const repos = IM.frame?.repositories ?? [];
  const add = IM.addRepo;
  const count = (r: ImportRepository) => (r.state === "failed" ? t("imports.repo.unread") : r.plugins === undefined ? t("imports.repo.looking") : t(r.plugins === 1 ? "imports.repo.count.one" : "imports.repo.count", r.plugins));
  return (
    <section class="set import-repos" aria-label={t("imports.repo.title")}>
      <h3>{t("imports.repo.title")}</h3>
      <p class="g-note">{t("imports.repo.lede")}</p>
      <div class="set-card chat-app g-group import-repo-card">
        {repos.map((r) =>
          r.official ? (
            <div class="chat-row import-repo-row import-repo-official" key={r.id}>
              <span class="grow">
                <b class="import-repo-name">{t("imports.repo.official")}</b>
                <small class="import-repo-url">{urlBreaks(r.url)}</small>
              </span>
              <span class={`g-state import-repo-count${r.state === "failed" ? " tone-bad" : ""}`}>{count(r)}</span>
            </div>
          ) : (
            <div class="chat-row import-repo-row" key={r.id}>
              <span class="grow">
                <b class="import-repo-name">{urlBreaks(r.url)}</b>
                <small class={`import-repo-count${r.state === "failed" ? " tone-bad" : ""}`}>{count(r)}</small>
              </span>
              {IM.removeRepo[r.id] ? (
                <span class="g-acts import-repo-ask">
                  <small>{t("imports.repo.remove.ask")}</small>
                  <Btn kind="text" size="sm" label={t("imports.remove.no")} onClick={() => ((IM.removeRepo[r.id] = false), A.changed())} />
                  <DangerButton
                    label={t("imports.remove.yes")}
                    about={r.url}
                    onClick={() => {
                      A.send({ t: "import_source_remove", id: r.id });
                      A.changed();
                    }}
                  />
                </span>
              ) : (
                <DangerButton quiet label={t("imports.repo.remove")} about={r.url} onClick={() => ((IM.removeRepo[r.id] = true), A.changed())} />
              )}
            </div>
          ),
        )}
        {add ? (
          <div class="g-block import-repo-add">
            <Field value={IM.repoUrl} label={t("imports.repo.field")} placeholder="https://github.com/you/your-plugins" onInput={(v) => ((IM.repoUrl = v), A.changed())} onKeyDown={(e) => e.key === "Enter" && IM.repoUrl.trim() && (A.send({ t: "import_source_add", url: IM.repoUrl.trim() }), A.changed())} />
            <div class="btns">
              <Btn
                kind="primary"
                size="sm"
                label={t("imports.repo.submit")}
                busy={IM.adding}
                disabled={!IM.repoUrl.trim()}
                onClick={() => {
                  IM.adding = true;
                  A.send({ t: "import_source_add", url: IM.repoUrl.trim() });
                  A.changed();
                }}
              />
              <Btn kind="text" size="sm" label={t("imports.repo.close")} onClick={() => ((IM.addRepo = false), (IM.err["source"] = ""), A.changed())} />
            </div>
          </div>
        ) : (
          <AddRow label={t("imports.repo.add")} onClick={() => ((IM.addRepo = true), (IM.err["source"] = ""), A.changed())} />
        )}
      </div>
      {IM.repoNotice && (
        <p class="g-note import-notice" role="status">
          {IM.repoNotice}
        </p>
      )}
      {IM.err["source"] && <p class="g-note tone-bad">{IM.err["source"]}</p>}
    </section>
  );
}

/** Batch E: one importer a repository lists, the same row Plugins draws, here where bringing
 *  history in belongs. 安装 asks on the shared consent sheet; an app not on this computer is quiet
 *  and offers no install (it would bring nothing in). */
function AvailableImportRow({ a }: { a: ImportAvailable }) {
  const busy = !!IM.installing[a.id];
  const locked = a.problem === "hash_mismatch";
  const trust = trustWord(!!a.official, !!a.reviewed, true);
  const err = IM.err[a.id];
  const line = locked ? t("plugins.locked") : err ? err : t(importerCanInstall(a) ? "imports.avail.detected" : "imports.avail.away");
  return (
    <GRow tile={<ImportTile app={a.app} icon={a.icon} faded={locked} />} title={a.app} line={line} tone={locked || err ? "bad" : undefined} cls="plug-row">
      <span class="g-acts plug-row-acts">
        {trust && <Tag text={trust} />}
        {importerCanInstall(a) && (
          <Btn kind="secondary" size="sm" label={busy ? t("plugins.installing") : t("plugins.install")} about={a.app} busy={busy} fill onClick={() => ((IM.sheet = a.id), (IM.ticked = false), A.changed())} />
        )}
      </span>
    </GRow>
  );
}

/** Settings › 导入 / Import: the lede, the installed rows and what they brought in, and (Batch E)
 *  the importers still available, each with 安装; the repositories are on Plugins. */
export function ImportSettings() {
  useEffect(() => {
    // A removal's line belongs to the visit it happened in; a later visit starts from what is true now.
    IM.notice = undefined;
    IM.repoNotice = undefined;
    if (A.S.welcomed) A.send({ t: "imports" });
  }, [A.S.welcomed]);
  const f = IM.frame;
  if (!f) return <Waiting text={t("imports.state.looking")} />;
  const goPlugins = () => ((A.sheet = { kind: "settings", page: "plugins" }), A.changed());
  return (
    <section class="set imports">
      {/* D666: the head (PaneSays) says what was brought in; what is true of the whole pane is its note. */}
      <p class="small lede-note import-where">{t("imports.where")}</p>
      {f.sources.map((r) => (
        <ImportRow key={r.id} r={r} />
      ))}
      {/* Batch E: Import lists the importers itself, the same rows Plugins shows, each with 安装;
          one place for "bring my history in". */}
      {(f.available ?? []).length > 0 && (
        <section class="set">
          <h3>{t("imports.avail.title")}</h3>
          <p class="g-note">{t("imports.avail.note")}</p>
          <div class="set-card chat-app g-group plug-rows">
            {(f.available ?? []).map((a) => (
              <AvailableImportRow key={a.id} a={a} />
            ))}
          </div>
        </section>
      )}
      {!f.sources.length && !(f.available ?? []).length && (
        // D697: with nothing brought in the pane is one card that says what can come in and the one
        // way there (Plugins), never a bare sentence on the paper with ~1,200 below it.
        <section class="set">
          <h3>{t("imports.empty.title")}</h3>
          <Group class="imports" label={t("imports.empty.title")}>
            <GRow tile={<Tile art="app/art/wait_file.webp" />} title={t("imports.empty.what")} line={t("imports.empty.line")}>
              <Btn kind="secondary" size="sm" label={t("imports.more.plugins.go")} onClick={goPlugins} />
            </GRow>
          </Group>
        </section>
      )}
      {IM.notice && (
        <p class="small muted import-notice" role="status">
          {IM.notice}
        </p>
      )}
      {/* D678 (D677 part 4): what can be brought in, and the repositories, live in Plugins now;
          the empty card above already says the way there. */}
      {(f.sources.length > 0 || (f.available ?? []).length > 0) && (
        <p class="g-note import-to-plugins">
          <span>{t("imports.more.plugins")}</span>
          <TextLink label={t("imports.more.plugins.go")} onClick={goPlugins} />
        </p>
      )}
      <ImportSheet />
    </section>
  );
}

/** The offer as it stands now (Past tasks asks whether its section has a line at all). */
export const importOffer = () => IM.frame?.offer;

/** Past tasks' one quiet line: a source is here, nothing was brought in yet. It fades (D453). */
export function ImportOfferLine() {
  const offer = IM.frame?.offer;
  useEffect(() => {
    if (offer) A.send({ t: "import_offer", id: offer.id, action: "seen" });
  }, [offer?.id]);
  if (!offer) return null;
  const words = offer.total === 1 ? t("imports.offer.one") : offer.total ? t("imports.offer", offer.total) : t("imports.offer.none");
  return (
    <div class="past-import-offer" data-source={offer.id}>
      <span class="past-import-offer-words">{words}</span>
      <span class="past-import-offer-acts">
        <Btn kind="text" size="sm" label={t("imports.offer.go")} onClick={() => openImportConsent(offer.id)} />
        <Btn
          kind="text"
          size="sm"
          label={t("imports.offer.no")}
          onClick={() => {
            A.send({ t: "import_offer", id: offer.id, action: "decline" });
            if (IM.frame?.offer) delete IM.frame.offer;
            A.changed();
          }}
        />
      </span>
    </div>
  );
}

/** The pane's frame as it stands (the head's line reads what was brought in, D666). */
export const importsFrame = () => IM.frame;
