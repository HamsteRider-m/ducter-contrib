// D228: 从外面连 / From outside in its ⓘ, on the home: its own module, so the add sheet (lend.tsx) can
// run the setup in place without importing the whole device card (research/264 finding 7).
import type { DeviceView } from "@ducter/protocol";
import { useState } from "preact/hooks";
import { A } from "./app.ts";
import { Btn, DangerButton, LinkBtn } from "./controls.tsx";
import { Qr } from "./phone.tsx";
import { Mark } from "./updateall.tsx";
const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

const STEP_MARK = { todo: "queued", doing: "running", waiting: "waiting", done: "done", failed: "failed" } as const;

/**
 * D228: 从外面连 / From outside in its ⓘ, on the home. Off: what it needs in one line and 让 Ducter
 * 帮我设好 (a task on the home sets up the person's own Cloudflare tunnel to their own domain). Being
 * set up: the steps, ticking by themselves, the sign-in link (and a QR to open on a phone), and the
 * task. On: the address, who gets in, where TLS ends; 关掉 asks once more and says the tunnel stays
 * in their Cloudflare account.
 */
export function AnywhereInfo({ dv }: { dv: DeviceView }) {
  const [sure, setSure] = useState(false);
  const any = A.reach?.anywhere;
  const address = A.reach?.address;
  const awake = dv.state === "awake";
  const answer = A.anywhereAnswer && <div class="small sub any-why">{t(`anywhere.answer.${A.anywhereAnswer}`)}</div>;
  if (!any) {
    if (!awake) return null;
    return (
      <div class="dev-anywhere">
        <div class="small">{t("anywhere.need")}</div>
        <div class="small sub">{t("anywhere.setup.what")}</div>
        {answer}
        <div class="acts">
          <Btn kind="primary" size="sm" label={t("anywhere.setup")} onClick={() => A.beginAnywhere()} />
        </div>
      </div>
    );
  }
  if (any.state === "off")
    return (
      <div class="dev-anywhere">
        <div class="small sub">{t("anywhere.kept", any.hostname ?? "")}</div>
        {awake && (
          <div class="acts">
            <Btn kind="primary" size="sm" label={t("anywhere.turnOn")} onClick={() => A.anywhereOn(true)} />
          </div>
        )}
      </div>
    );
  if (any.state === "setup" && any.setup) {
    const s = any.setup;
    const failed = s.steps.find((x) => x.state === "failed");
    return (
      <div class="dev-anywhere" aria-live="polite">
        <div class="ua-list any-steps" role="list">
          {s.steps.map((x) => (
            <div key={x.id} class={`ua-row ${STEP_MARK[x.state]}`} role="listitem">
              <Mark state={STEP_MARK[x.state]} />
              <span class="ua-what">
                <span class="ua-name">{x.id === "name" && !s.hostname ? t("anywhere.step.name.bare") : t(`anywhere.step.${x.id}`, s.hostname ?? "")}</span>
              </span>
              {x.id === "name" && x.state === "waiting" && <span class="ua-state waiting">{t("anywhere.go.wait")}</span>}
              {x.state === "failed" && <span class="ua-state failed">{t(`anywhere.why.${x.reason ?? "failed"}`, s.hostname ?? "")}</span>}
            </div>
          ))}
        </div>
        {s.login && (
          <div class="any-login">
            <div class="small">{t(s.login.opened ? "anywhere.login.opened" : "anywhere.login.open")}</div>
            <div class="any-login-row">
              {!s.login.opened && s.login.qr && <Qr rows={s.login.qr} label={t("anywhere.login.qr")} />}
              <div class="any-login-go">
                <LinkBtn kind="primary" size="sm" href={s.login.url} label={t("anywhere.login.button")} />
                {!s.login.opened && s.login.qr && <div class="small sub any-qr-note">{t("anywhere.login.qr")}</div>}
              </div>
            </div>
          </div>
        )}
        {answer}
        <div class="acts">
          {failed && awake && <Btn kind="secondary" size="sm" label={t("anywhere.retry")} onClick={() => A.beginAnywhere()} />}
          {s.taskId && <Btn kind="text" size="sm" label={t("anywhere.task")} onClick={() => A.openTaskPage(s.taskId!)} />}
        </div>
      </div>
    );
  }
  if (any.state === "starting") return <div class="small sub">{t("anywhere.starting", any.hostname ?? "")}</div>;
  if (any.state === "failed")
    return (
      <>
        <div class="small sub">{t("anywhere.failed", t(`anywhere.why.${any.reason ?? "failed"}`, any.hostname ?? ""))}</div>
        {awake && (
          <div class="acts">
            <Btn kind="secondary" size="sm" label={t("anywhere.retry")} onClick={() => A.anywhereOn(true)} />
          </div>
        )}
      </>
    );
  const throughIt = !!address && typeof location === "object" && location.origin === new URL(address).origin;
  return (
    <div class="dev-anywhere">
      {address && <code class="dev-cmd">{address}</code>}
      <div class="small">{t("anywhere.who")}</div>
      <div class="small sub">{t(any.how === "own" ? "anywhere.own" : "anywhere.edge")}</div>
      {any.how !== "own" && awake && (
        <>
          {sure && <div class="small sub">{t(throughIt ? "anywhere.off.self" : "anywhere.off.note", dv.name)}</div>}
          <div class="acts">
            {sure && <Btn kind="secondary" size="sm" label={t("anywhere.keep")} onClick={() => setSure(false)} />}
            {sure ? <DangerButton label={t("anywhere.off.sure")} onClick={() => (setSure(false), A.anywhereOn(false))} /> : <Btn kind="text" size="sm" label={t("anywhere.off")} onClick={() => setSure(true)} />}
          </div>
        </>
      )}
    </div>
  );
}
