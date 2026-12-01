// D-PENDING (supersedes D769's placement): a person's own ACP agents live on a computer, so they
// are found, added, turned on and off and removed on that computer's card (Your devices › a device):
// the 再登录一个 panel gains "ACP agents on {device}" (each found one with its exact command and
// 添加 / Add, then 用命令添加 / Add by its command, a folder or git address as a quiet second way),
// and an added one is a tile in the agents grid whose panel is D763's trust sheet in the panel's
// own look: what it runs, where, the variables it gets, how it speaks, then 打开 / Turn on. Finding
// runs nothing; nothing runs before the Go. The Mac's devacp.go.
import type { AcpAgentRow, AcpDeviceCant, AcpFoundRow, AgentsServerFrame, DeviceHarness, DeviceView } from "@ducter/protocol";
import { useEffect } from "preact/hooks";
import { A } from "./app.ts";
import { Btn, DangerButton, Facts, Field } from "./controls.tsx";
import { Coin, noteAcpAgents } from "./coin.tsx";
import { harnessName, noteAgentNames } from "./format.ts";
import { words } from "@ducter/protocol/src/lang.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** Each computer's ACP agents as it last said them, what was found on it, and the panel's own. */
export const ACP: {
  rows: Record<string, AcpAgentRow[]>;
  cant: Record<string, AcpDeviceCant | undefined>;
  /** What was found on a computer; absent while it looks. */
  found: Record<string, AcpFoundRow[] | undefined>;
  /** The add part on one computer: the words typed, the one add in flight, why the last didn't take. */
  add?: { device: string; open: boolean; from: "line" | "source"; name: string; line: string; source: string; busy?: string; err?: { at: "found" | "typed"; text: string } };
  /** Removal asked in place, per `${device}|${id}`. */
  removing?: string;
  /** A new tile to open once its device's frame lists it (the selection lives in devcard). */
  select?: { device: string; id: string };
  err: Record<string, string>;
} = { rows: {}, cant: {}, found: {}, err: {} };

const dev = (f: { device?: string }) => f.device ?? "local";
const nameOf = (n: { en: string }) => words(n as { en: string } & Record<string, string>, A.L.lang);

/** Asks a computer for its ACP agents (each time its card shows one or its panel opens). */
export function askAgents(dv: DeviceView) {
  A.send({ t: "agents", device: dv.id });
}

/** Asks a computer what it has that speaks ACP (it resolves commands; nothing runs). */
export function findAgents(dv: DeviceView) {
  // What was found last stays until the new answer replaces it: no flash of "looking".
  A.send({ t: "agents_find", device: dv.id });
}

/** The agents frames: each computer's own rows, what it found, an add's answer. */
export function acpFrame(f: AgentsServerFrame) {
  const d = dev(f);
  if (f.t === "agents") {
    ACP.rows[d] = f.agents;
    ACP.cant[d] = f.cant;
    noteAcpAgents(f.agents.map((a) => a.id));
    noteAgentNames(f.agents.map((a): [string, string] => [a.id, nameOf(a.name)]));
  } else if (f.t === "agents_found") {
    ACP.found[d] = f.found;
    ACP.cant[d] = f.cant;
  } else if (f.t === "agent_added") {
    const s = ACP.add;
    if (s && s.device === d) {
      if (f.ok && f.id) {
        // The new tile opens on its own panel: what it runs and gets, and 打开 / Turn on.
        ACP.add = undefined;
        ACP.select = { device: d, id: f.id };
      } else {
        s.err = { at: s.busy && s.busy !== "typed" ? "found" : "typed", text: addCant(f.error, f.detail) };
        s.busy = undefined;
      }
    }
  }
  A.changed();
}

/** Why an add didn't take, in the person's words (the computer's code; its own detail when it has one). */
function addCant(error?: string, detail?: string): string {
  const k = `acp.dev.cant.${error ?? "failed"}`;
  if (error === "no_command") return t(k, detail ?? "");
  if (error === "away" || error === "old") return t(`acp.dev.${error}.short`);
  return A.L.t(k) !== k ? t(k) : t("acp.dev.cant.failed", detail ?? error ?? "");
}

/** The exact command, broken only after a "/" on a narrow screen (never mid-name). */
function Run({ command, args }: { command: string; args: string[] }) {
  const path = command.split(/(?<=\/)/).flatMap((part, i) => (i ? [<wbr key={i} />, part] : [part]));
  // Each argument whole ("--acp" never splits at its dashes); a line break only between words.
  return (
    <code class="acp-run">
      {path}
      {args.map((a, i) => [
        " ",
        <span key={`a${i}`} class="arg">
          {a}
        </span>,
      ])}
    </code>
  );
}

/**
 * The ACP part of a computer's 再登录一个 panel: what was found on it (each with its exact command
 * and 添加 / Add), then 用命令添加 / Add by its command, with a folder or git address the quiet second
 * way. A computer that can't answer says so plainly, never another computer's agents.
 */
export function AcpAddPart({ dv }: { dv: DeviceView }) {
  useEffect(() => findAgents(dv), [dv.id]);
  const found = ACP.found[dv.id];
  const cant = ACP.cant[dv.id];
  const s = ACP.add?.device === dv.id ? ACP.add : undefined;
  const open = () => {
    ACP.add = { device: dv.id, open: true, from: "line", name: "", line: "", source: "" };
    A.changed();
  };
  const add = (at: string, frame: Record<string, unknown>) => {
    const st = ACP.add?.device === dv.id ? ACP.add : (ACP.add = { device: dv.id, open: false, from: "line", name: "", line: "", source: "" });
    st.busy = at;
    st.err = undefined;
    A.send({ t: "agent_add", device: dv.id, ...frame });
    A.changed();
  };
  const err = (at: "found" | "typed") =>
    s?.err?.at === at ? (
      <div class="ln warn" role="status">
        {s.err.text}
      </div>
    ) : null;
  if (cant)
    return (
      <section class="acp-part" aria-label={t("acp.dev.found", dv.name)}>
        <div class="ln soft">{t(`acp.dev.${cant}`, dv.name)}</div>
      </section>
    );
  return (
    <section class="acp-part" aria-label={t("acp.dev.found", dv.name)}>
      <div class="dh">
        <b>{t("acp.dev.found", dv.name)}</b>
      </div>
      {!found ? (
        <div class="ln" role="status">
          {t("acp.dev.looking", dv.name)}
        </div>
      ) : found.length === 0 ? (
        <div class="ln">{t("acp.dev.none", dv.name)}</div>
      ) : (
        found.map((x) => {
          const name = nameOf(x.name);
          return (
            <div class="ag-row acp-found" key={x.key}>
              <div class="ag-head">
                <span class="ag-coin">
                  <Coin harness="acp" size={36} />
                </span>
                <span class="ag-t">
                  <b>{name}</b>
                  <Run command={x.command} args={x.args} />
                </span>
                {x.added ? <small class="acp-added">{t("acp.dev.added")}</small> : <Btn kind="secondary" size="sm" label={t("acp.dev.add")} about={name} busy={s?.busy === x.key} disabled={!!s?.busy} onClick={() => add(x.key, { key: x.key })} />}
              </div>
            </div>
          );
        })
      )}
      {err("found")}
      {!s?.open ? (
        <Btn kind="text" size="sm" flush label={t("acp.dev.typed")} expanded={false} onClick={open} />
      ) : (
        <AddTyped dv={dv} s={s} go={(frame) => add("typed", frame)} />
      )}
      {err("typed")}
    </section>
  );
}

/** 用命令添加 / Add by its command: a name and the command line; or a folder or git address. */
function AddTyped({ dv, s, go }: { dv: DeviceView; s: NonNullable<typeof ACP.add>; go: (frame: Record<string, unknown>) => void }) {
  const typed = s.from === "source" ? !!s.source.trim() : !!s.name.trim() && !!s.line.trim();
  const submit = () => typed && !s.busy && go(s.from === "source" ? { source: s.source.trim() } : { name: s.name.trim(), line: s.line.trim() });
  const enter = (e: KeyboardEvent) => e.key === "Enter" && submit();
  const set = (k: "name" | "line" | "source") => (v: string) => ((s[k] = v), A.changed());
  return (
    <div class="acp-typed" role="group" aria-label={t(s.from === "line" ? "acp.dev.typed" : "acp.dev.from.source")}>
      <div class="ln soft">
        <b>{t(s.from === "line" ? "acp.dev.typed" : "acp.dev.from.source")}</b>
      </div>
      {s.from === "line" ? (
        <>
          <label class="acp-field">
            <span>{t("acp.dev.name")}</span>
            <Field value={s.name} label={t("acp.dev.name")} placeholder="Kestrel" maxLength={64} autoFocus onInput={set("name")} onKeyDown={enter} />
          </label>
          <label class="acp-field mono">
            <span>{t("acp.dev.line")}</span>
            <Field value={s.line} label={t("acp.dev.line")} placeholder="kestrel --acp" onInput={set("line")} onKeyDown={enter} />
          </label>
          <div class="ln small">{t("acp.dev.line.note", dv.name)}</div>
        </>
      ) : (
        <>
          <label class="acp-field mono">
            <span>{t("acp.dev.source")}</span>
            <Field value={s.source} label={t("acp.dev.source")} placeholder="~/agents/kestrel" autoFocus onInput={set("source")} onKeyDown={enter} />
          </label>
          <div class="ln small">{t("acp.dev.source.note")}</div>
        </>
      )}
      <div class="acp-acts">
        <Btn kind="text" size="sm" flush label={t(s.from === "line" ? "acp.dev.from.source" : "acp.dev.from.line")} onClick={() => ((s.from = s.from === "line" ? "source" : "line"), (s.err = undefined), A.changed())} />
        <Btn kind="primary" size="sm" label={t("acp.dev.go")} busy={s.busy === "typed"} disabled={!typed} onClick={submit} />
      </div>
    </div>
  );
}

/** How the agent says it will speak (its manifest's own preference), in one phrase. */
function via(a: AcpAgentRow): string {
  const v = a.acp.prefer === "v2" ? "v2" : "v1";
  return t(`acp.dev.via.${v}${a.acp.fallback ? "" : ".only"}`);
}

/**
 * An ACP agent's tile, opened: D763's sheet in the panel's own look. Off: exactly what it will
 * run and get, what it won't do, who wrote it, then 打开 / Turn on (the person's Go) and 删掉 /
 * Remove. On: what it runs and how it speaks, then 关掉 / Turn off and 删掉 / Remove.
 */
export function AcpCoinDetail({ dv, h }: { dv: DeviceView; h: DeviceHarness }) {
  useEffect(() => askAgents(dv), [dv.id, h.harness]);
  const a = (ACP.rows[dv.id] ?? []).find((x) => x.id === h.harness);
  const name = a ? nameOf(a.name) : harnessName(h.harness);
  const key = `${dv.id}|${h.harness}`;
  const on = !!a?.granted;
  const awake = dv.state === "awake";
  const state = !a ? "" : a.problem ? t(`plugins.cant.${a.problem}`) : on ? t("acp.dev.on") : t("acp.dev.off");
  const send = (frame: Record<string, unknown>) => (A.send({ ...frame, device: dv.id } as never), A.changed());
  const asking = ACP.removing === key;
  const foot = (
    <div class="acp-acts">
      {asking ? (
        <span class="acp-ask" role="group" aria-label={t("acp.dev.remove.ask", name)}>
          <span class="ln">{t("acp.dev.remove.ask", name)}</span>
          <Btn kind="text" size="sm" label={t("acp.dev.remove.no")} onClick={() => ((ACP.removing = undefined), A.changed())} />
          <DangerButton label={t("acp.dev.remove")} about={name} onClick={() => ((ACP.removing = undefined), send({ t: "agent_remove", id: h.harness }))} />
        </span>
      ) : (
        <>
          <Btn kind="text" size="sm" flush label={t("acp.dev.remove")} about={name} disabled={!awake} onClick={() => ((ACP.removing = key), A.changed())} />
          {on ? (
            <Btn kind="text" size="sm" label={t("acp.dev.turnoff")} about={name} disabled={!awake} onClick={() => send({ t: "agent_off", id: h.harness })} />
          ) : (
            a && !a.problem && <Btn kind="primary" size="sm" label={t("acp.dev.turnon")} about={name} disabled={!awake} onClick={() => send({ t: "agent_consent", id: a.id, env: a.env, secrets: a.secrets, mcp: a.mcp })} />
          )}
        </>
      )}
    </div>
  );
  return (
    <>
      <div class="dh">
        <b>{name}</b>
        {state && <small class={a?.problem ? "warn" : on ? "ok" : ""}>{state}</small>}
      </div>
      {!a ? (
        <div class="ln" role="status">
          {t(ACP.cant[dv.id] ? `acp.dev.${ACP.cant[dv.id]}` : "acp.dev.reading", dv.name)}
        </div>
      ) : on ? (
        <>
          <div class="acp-will">
            <div class="ln soft">{t("acp.dev.runs.now")}</div>
            <Run command={a.command} args={a.args} />
          </div>
          <div class="ln">{t("acp.dev.on.line", via(a))}</div>
        </>
      ) : (
        <>
          <div class="acp-will" role="group" aria-label={t("acp.dev.will")}>
            <div class="ln soft">
              <b>{t("acp.dev.will")}</b>
            </div>
            <ul class="acp-list">
              <li>
                {t("acp.dev.runs")}
                <Run command={a.command} args={a.args} />
              </li>
              <li>{t(a.cwd === "plugin" ? "acp.dev.where.plugin" : "acp.dev.where.task")}</li>
              {a.env.length > 0 && (
                <li>
                  {t("acp.dev.vars")}
                  {a.env.map((v) => (
                    <code key={v} class="acp-run">
                      {v}
                      {a.secrets.includes(v) ? ` (${t("acp.dev.secret")})` : ""}
                    </code>
                  ))}
                  <small>{t("acp.dev.vars.note")}</small>
                </li>
              )}
              {a.mcp.length > 0 && (
                <li>
                  {t("acp.dev.mcp")}
                  {a.mcp.map((m) => (
                    <code key={m} class="acp-run">
                      {m}
                    </code>
                  ))}
                </li>
              )}
              <li>{t("acp.dev.speaks", via(a))}</li>
            </ul>
            <div class="ln soft">
              <b>{t("acp.dev.wont")}</b>
            </div>
            <ul class="acp-list">
              <li>{t("acp.dev.wont.env")}</li>
              <li>{t("acp.dev.wont.auto")}</li>
              <li>{t("acp.dev.wont.yes")}</li>
            </ul>
          </div>
          {a.made ? <div class="ln small">{t(`acp.dev.made.${a.made}`, dv.name)}</div> : <div class="ln small"><Facts items={[t("plugins.sheet.version", a.version), a.author]} /></div>}
          {!a.problem && <div class="ln small">{t("acp.dev.turnon.note")}</div>}
        </>
      )}
      {a && foot}
    </>
  );
}

/** The agents frames land here (each computer's own; Plugins no longer asks). */
queueMicrotask(() => {
  A.onAgentsFrame = acpFrame;
});
