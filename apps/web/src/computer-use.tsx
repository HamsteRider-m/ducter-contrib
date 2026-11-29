// D235, 用电脑 / Use the computer: tasks use the apps on a Mac (the home or a worker), gated at
// the effect. Its ⓘ on the card (how it works; added without macOS's two switches, which ones and
// the guide that opens on that Mac), the tasks in its apps under the chips with 停下 / Stop, and
// the opened task's line. The same rules as the Mac's (apps/desktop/internal/views/computeruse.go).
import type { DeviceView } from "@ducter/protocol";
import { useState } from "preact/hooks";
import { A } from "./app.ts";
import { Coin } from "./coin.tsx";
import { Btn, TextLink } from "./controls.tsx";
import { finished, type Task } from "./store.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
const send = (f: Parameters<typeof A.send>[0]) => A.send(f);
const ACTIVE = ["working", "queued", "needs_you", "blocked"];

/** D692 (issue #278): cua-driver's canonical installer, the same line core runs (core/src/cua-setup.ts). */
export const CUA_INSTALL_CMD = `/bin/bash -c "$(curl -fsSL https://cua.ai/driver/install.sh)" -- --no-connect --no-test --no-modify-path`;
export const CUA_GITHUB = "https://github.com/trycua/cua";

/** D692: the Go before a downloaded installer runs on the person's Mac, then its progress. */
function CuaInstall({ dv }: { dv: DeviceView }) {
  const [go, setGo] = useState(false);
  const cua = A.cua;
  if (cua?.state === "running") {
    return (
      <>
        <div class="small" role="status">
          {t("computeruse.cua.running", cua.seconds ?? 0)}
        </div>
        <div class="btns">
          <Btn kind="secondary" size="sm" label={t("computeruse.cua.stop")} about={t("computeruse.cua.stopAbout")} onClick={() => send({ t: "cua_setup", op: "cancel" })} />
        </div>
      </>
    );
  }
  if (cua?.state === "failed") {
    return (
      <>
        <div class="small cua-fail" role="alert">
          {t("computeruse.cua.failed", cua.detail ?? "")}
        </div>
        <div class="btns">
          <Btn kind="secondary" size="sm" label={t("computeruse.cua.retry")} about={t("computeruse.cua.retryAbout")} onClick={() => send({ t: "cua_setup", op: "install" })} />
        </div>
        <TextLink href={CUA_GITHUB} label={t("computeruse.cua.github")} about={t("computeruse.cua.githubAbout")} />
      </>
    );
  }
  if (cua?.state === "done") {
    return (
      <>
        <div class="small cua-done" role="status">
          {t("computeruse.cua.done")}
        </div>
        <div class="btns">
          <Btn kind="secondary" size="sm" label={t("computeruse.cua.again")} about={t("computeruse.cua.againAbout")} onClick={() => send({ t: "devices", refresh: true })} />
        </div>
      </>
    );
  }
  if (!go) {
    return (
      <>
        <div class="btns">
          <Btn kind="secondary" size="sm" label={t("computeruse.cua.install")} about={t("computeruse.cua.installAbout")} onClick={() => setGo(true)} />
        </div>
        <TextLink href={CUA_GITHUB} label={t("computeruse.cua.github")} about={t("computeruse.cua.githubAbout")} />
      </>
    );
  }
  return (
    <>
      {cua?.state === "canceled" && <div class="small sub">{t("computeruse.cua.canceled")}</div>}
      {/* The shared Go card's ask (D692): the card's heading, the same 800 ask face as a decision. */}
      <div class="cua-ask">{t("computeruse.cua.ask", dv.name)}</div>
      <div class="small sub">{t("computeruse.cua.what")}</div>
      <div class="small sub">{t("computeruse.cua.cmd")}</div>
      <code class="dev-cmd">{CUA_INSTALL_CMD}</code>
      <div class="btns">
        <Btn kind="primary" size="sm" label={t("computeruse.cua.go")} about={t("computeruse.cua.goAbout")} onClick={() => send({ t: "cua_setup", op: "install" })} />
        <Btn kind="text" size="sm" label={t("computeruse.cua.notNow")} onClick={() => setGo(false)} />
      </div>
      <TextLink href={CUA_GITHUB} label={t("computeruse.cua.github")} about={t("computeruse.cua.githubAbout")} />
    </>
  );
}

/** In 用电脑's ⓘ: how it works when on; the two switches and the guide when they're missing. */
export function ComputerInfo({ dv }: { dv: DeviceView }) {
  const [sent, setSent] = useState(false);
  const ab = dv.abilities.find((a) => a.id === "computer");
  if (!ab) return null;
  if (ab.state === "on") return <div class="small sub">{t("computeruse.where", dv.name)}</div>;
  if (ab.state === "unavailable" && ab.reason === "cua_missing") {
    // D692 (issue #278): only a Mac runs cua-driver: a Linux computer never offers the installer.
    if (dv.kind !== "laptop" && dv.kind !== "mini") return null;
    // The missing line only before the Go and after a cancel: running/failed/done say their own state.
    const state = A.cua?.state;
    return (
      <>
        {(!state || state === "canceled") && <div class="small sub">{t("computeruse.cua_missing")}</div>}
        {dv.home ? <CuaInstall dv={dv} /> : <div class="small sub">{t("computeruse.cua.worker")}</div>}
      </>
    );
  }
  if (ab.state !== "unavailable" || ab.reason !== "computer_permissions") return null;
  const rows: [string, boolean][] = [
    ["computeruse.perm.accessibility", !!ab.perms?.accessibility],
    ["computeruse.perm.screen", !!ab.perms?.screen],
  ];
  return (
    <>
      <div class="small">{t("computeruse.perms", dv.name)}</div>
      <ul class="cu-perms">
        {rows.map(([k, on]) => (
          <li key={k} class={on ? "on" : "off"}>
            <span>{t(k)}</span>
            <b>{t(on ? "computeruse.perm.on" : "computeruse.perm.off")}</b>
          </li>
        ))}
      </ul>
      <div class="small sub">{t("computeruse.perms.how")}</div>
      {sent ? (
        <div class="small" role="status">{t("computeruse.guide.sent", dv.name)}</div>
      ) : (
        dv.state === "awake" && (
          <div class="btns">
            <Btn kind="secondary" size="sm" label={t("computeruse.guide", dv.name)} onClick={() => (setSent(true), send({ t: "computer_grant", device: dv.id }))} />
          </div>
        )
      )}
      {dv.state === "awake" && <Btn kind="text" size="sm" label={t("computeruse.remove")} about={t("chip.computer")} onClick={() => send({ t: "ability", device: dv.id, ability: "computer", on: false })} />}
    </>
  );
}

/** Under the chips: each task in this Mac's apps now, with 停下 / Stop. */
export function ComputerBlock({ dv }: { dv: DeviceView }) {
  const busy = (A.S.onHand?.tasks ?? []).filter((c) => c.computing?.device === dv.id && ACTIVE.includes(c.attention));
  if (!busy.length) return null;
  return (
    <div class="dev-browsing">
      {busy.map((c) => (
        <div class="dev-site" key={c.taskId}>
          <Coin harness={c.harness} size={20} motion={c.attention === "working" ? "working" : "still"} />
          <div class="dev-site-what">
            <div class="small">{c.computing?.app ? t("computeruse.using", c.title, c.computing.app) : t("computeruse.using.0", c.title)}</div>
          </div>
          <Btn kind="secondary" size="sm" label={t("computeruse.stop")} about={c.title} onClick={() => send({ t: "computer_stop", taskId: c.taskId })} />
        </div>
      ))}
    </div>
  );
}

/** On the opened task: where it is using the person's apps, and 停下 / Stop. */
export function ComputerLine({ task }: { task: Task }) {
  if (finished(task)) return null;
  const cu = A.S.onHand?.tasks.find((c) => c.taskId === task.id)?.computing;
  if (!cu) return null;
  const name = (A.devices ?? []).find((d) => d.id === cu.device)?.name ?? cu.device;
  const line = cu.app ? t("computeruse.task", name, cu.app) : t("computeruse.task.0", name);
  return (
    <div class="outcome watch-row">
      <div class="said">{line}</div>
      <Btn kind="secondary" size="sm" label={t("computeruse.stop")} about={line} onClick={() => send({ t: "computer_stop", taskId: task.id })} />
    </div>
  );
}
