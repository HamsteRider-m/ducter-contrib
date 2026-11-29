// D322: Settings › 伙伴 / Partner as one story on D273's grid, the same as the Mac's
// (apps/desktop/internal/views/loadout.go): what it thinks with (one row, the switch and the model
// only where there is a choice, the reassurance only then), who does the tasks (one row per signed-in
// AI agent, how Ducter picks, the override in a task), and one place to add another AI (an agent to
// sign in, or a pasted key) with what it would give. Coins at the tile size; the tray is on Devices.
import { FREE_TIERS, HARNESSES, isHarnessId, type DeviceHarness, type DeviceView, type FreeBudget } from "@ducter/protocol";
import { PARTNER_RESERVE } from "@ducter/protocol/src/loadout.ts";
import { useState } from "preact/hooks";
import { A } from "./app.ts";
import { Coin } from "./coin.tsx";
import { AddRow, Btn, DangerButton, Seg, Switch } from "./controls.tsx";
import { Select } from "./menu.tsx";
import { KeyCard } from "./first-words.tsx";
import { harnessName, modelName, padEnd, stamp, when } from "./format.ts";
import { GBlock, GConfirm, GFoot, GHead, GRow, Group, Said, say, Tile } from "./set-grid.tsx";
const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
/** D500: a rule as the partner wrote it ("后端的事 → Codex") with its arrow said in words: 后端的事：Codex. */
export const ruleWords = (text: string) => text.split("→").map((s) => s.trim()).join(t("loadout.rule.arrow"));
const pct = (f: number) => Math.round(f * 100);

/** The home's AI agents that can do tasks now: installed and signed in. */
export function readyAgents(): DeviceHarness[] {
  return (A.agents ?? []).filter((h) => h.installed && h.loggedIn);
}

/** The home said what it has, and nothing on it can think. */
export function noBrain(): boolean {
  const hs = A.agents ?? [];
  return hs.length > 0 && !hs.some((h) => h.installed && h.loggedIn && h.canBePartner);
}

/** D435: its own agent held (the home's settings.brainNow.held), or undefined. */
export function brainHeld() {
  return A.brainNow?.held;
}

/** D435: when it answers on its own agent again, in words ("20:53", "明天 9:00"); "" with no time known. */
export function heldAt(h: NonNullable<ReturnType<typeof brainHeld>>): string {
  return h.resetKnown ? stamp(A.L, h.until) : "";
}

/** D435: the one line under what it thinks with while its own agent is held. */
export function heldLine(h: NonNullable<ReturnType<typeof brainHeld>>): string {
  const at = heldAt(h);
  // D449: a free key's cap: the provider by name, its own reset and the paid way.
  if (h.free && at && h.why !== "error") {
    const name = FREE_TIERS[h.free].name;
    if (h.why === "rate_limited") return t("loadout.brain.wait.free.minute", name, at);
    return h.waits ? t("loadout.brain.wait.free", name, at, t(`loadout.free.more.${h.free}`)) : t("loadout.brain.held.free", name, at);
  }
  if (h.waits) return h.why === "quota" ? (at ? t("loadout.brain.wait.quota", at) : t("loadout.brain.wait.quota.soon")) : t(h.why === "rate_limited" ? "loadout.brain.wait.throttle" : "loadout.brain.wait.error");
  const from = harnessName(h.from);
  return h.why === "quota" ? (at ? t("loadout.brain.held.quota", from, at) : t("loadout.brain.held.quota.soon", from)) : t(h.why === "rate_limited" ? "loadout.brain.held.throttle" : "loadout.brain.held.error", from);
}

/** D449: Settings › Partner's line on a free key: about how many are left today, or when the day is back. */
export function budgetLine(b: FreeBudget): string {
  const name = FREE_TIERS[b.provider].name;
  if (b.out) return t("loadout.budget.out", name, stamp(A.L, b.resetsAt));
  return b.left !== undefined ? t("loadout.budget.left", name, b.left) : t("loadout.budget.page", name);
}

function brainNow() {
  return A.brainNow ?? A.settings?.brain ?? { harness: "claude-code", model: "opus" };
}

function AgentTile({ harness, off = false, enter = false }: { harness: string; off?: boolean; enter?: boolean }) {
  return (
    <Tile enter={enter}>
      <Coin harness={harness} size={40} off={off} />
    </Tile>
  );
}

const KeyMark = () => (
  <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
      <circle cx="15" cy="20" r="5" />
      <path d="M20 20h11M27 20v4.5M30.5 20v3.5" />
    </g>
  </svg>
);

/** An agent's limit as one phrase, or "" when it says none. */
function limitWords(h: DeviceHarness | undefined, brain: boolean): string {
  const al = h?.allowance;
  if (!al) return "";
  if (brain && al.left <= PARTNER_RESERVE) return t("loadout.left.reserve", pct(al.left));
  return al.resetsAt ? t("loadout.left.back", pct(al.left), when(A.L, al.resetsAt)) : t("loadout.left", pct(al.left));
}

/** 想事情用 / What it thinks with. */
export function ThinksSection() {
  const s = A.settings;
  const [choosing, setChoosing] = useState(false);
  if (!s) return null;
  // D536: with more than one partner this is the default every partner without its own follows.
  const many = (A.partners?.length ?? 0) > 1;
  const title = many ? t("loadout.brain.title.default") : t("loadout.brain.title");
  if (noBrain())
    return (
      <section class="set">
        <h3>{title}</h3>
        <Group label={title}>
          <GHead tile={null} name={t("loadout.brain.none")} line={t("loadout.brain.none.line")} />
        </Group>
      </section>
    );
  const b = brainNow();
  const h = (A.agents ?? []).find((x) => x.harness === b.harness);
  const others = readyAgents().filter((x) => x.canBePartner && x.harness !== b.harness);
  // D150: the models come from the home (settings.brainNow), never a list of the phone's own.
  const models = A.brainNow?.harness === b.harness ? A.brainNow.models : [];
  const lines: string[] = [];
  // D435: its own agent held: that comes first, said plainly (the person may be wondering why it changed).
  const held = brainHeld();
  if (held) lines.push(heldLine(held));
  if (!models.length) lines.push(t("loadout.model.default.line"));
  // Auto: the person never chose; the setting is only Ducter's default.
  if (!held && A.brainNow && !A.brainNow.auto && s.brain?.harness && s.brain.harness !== b.harness) lines.push(t("loadout.brain.fallback", harnessName(s.brain.harness)));
  // D449: on a free key, the day's readout and that results aren't looked over again, instead of "paid per use".
  const budget = A.brainNow?.budget;
  if (budget) {
    if (!held?.free) lines.push(budgetLine(budget));
    lines.push(t("loadout.budget.look"));
  } else if (h?.billing === "usage") lines.push(t("loadout.brain.key"));
  else if (h?.allowance && !held?.waits) lines.push(h.allowance.left > PARTNER_RESERVE ? t("loadout.left.kept", pct(h.allowance.left)) : limitWords(h, true));
  const setBrain = (harness: string, model?: string, label?: string) => {
    const m = model ?? (A.agents ?? []).find((x) => x.harness === harness)?.models?.[0]?.id;
    A.setSettings({ brain: { harness: harness as never, ...(m ? { model: m } : {}) } });
    say("brain", t("said.brain", label ?? harnessName(harness)));
  };
  // D390: no model named, the agent's own default is the one in use (Codex's live list says which).
  const model = models.find((m) => m.id === b.model) ?? models.find((m) => m.default) ?? models[0];
  // The tier table's word where it knows the model; its own default said as that; else no line.
  const modelLine = (m: { label: string; id: string; kind?: string; default?: true }) =>
    m.kind ? t(m.kind === "fast" ? "loadout.model.line.fast" : "loadout.model.line.smart", m.label || m.id) : m.default ? t("loadout.model.line.default", m.label || m.id, harnessName(b.harness)) : undefined;
  const pickModel = (m: string) => m !== model?.id && setBrain(b.harness, m, t("loadout.brain.with", harnessName(b.harness), models.find((x) => x.id === m)?.label ?? m));
  return (
    <section class="set">
      <h3>{title}</h3>
      {many && <p class="g-note">{t("loadout.brain.default.note", A.defaultName())}</p>}
      <Group label={title}>
        <GHead tile={<AgentTile harness={b.harness} />} name={harnessName(b.harness)} line={lines.join("\n")}>
          {choosing ? (
            <Btn kind="secondary" size="sm" label={t("loadout.cancel")} onClick={() => setChoosing(false)} />
          ) : (
            others.length > 0 && <Btn kind="secondary" size="sm" label={t("loadout.switch")} about={title} onClick={() => setChoosing(true)} />
          )}
        </GHead>
        {choosing &&
          others.map((o) => (
            <GRow key={o.harness} tile={<AgentTile harness={o.harness} />} title={harnessName(o.harness)} line={o.harness === "pi" && A.brainNow?.budget ? t("loadout.acct.free.short") : o.billing === "usage" ? t("loadout.acct.paid.short") : limitWords(o, false) || undefined}>
              <Btn kind="secondary" size="sm" label={t("loadout.use")} about={harnessName(o.harness)} onClick={() => (setChoosing(false), setBrain(o.harness))} />
            </GRow>
          ))}
        {models.length > 1 && !choosing && model && (
          <GRow title={t("loadout.brain.model")} line={modelLine(model)}>
            {models.length <= SEG_MAX ? (
              <Seg label={t("loadout.brain.model")} value={model.id} options={models.map((m) => ({ v: m.id, label: m.label || m.id }))} onPick={pickModel} />
            ) : (
              /* D445: an agent's own longer list (Codex's six) as one pop-up at the row's right edge, as the reply language, never chips wrapping onto a second line. */
              <Select label={t("loadout.brain.model")} value={model.id} options={models.map((m) => ({ v: m.id, label: m.label || m.id }))} onPick={pickModel} />
            )}
          </GRow>
        )}
        {/* D536: how hard it thinks, where the model names its levels (its own default first). */}
        {!choosing && model?.efforts?.length ? (
          <GRow title={t("newtask.effort")}>
            <Select
              label={t("newtask.effort")}
              value={b.effort && model.efforts.includes(b.effort) && (b.model ?? model.id) === model.id ? b.effort : ""}
              options={[{ v: "", label: t("newtask.effort.default") }, ...model.efforts.map((e) => ({ v: e, label: t(`effort.${e}`) }))]}
              onPick={(e) => {
                A.setSettings({ brain: { harness: b.harness, model: model.id, ...(e ? { effort: e } : {}) } });
                say("brain", t("said.effort", (e ? t(`effort.${e}`) : t("newtask.effort.default")).toLocaleLowerCase()));
              }}
            />
          </GRow>
        ) : null}
        {(others.length > 0 || models.length > 1) && <GFoot note={t("loadout.brain.keep")} />}
      </Group>
      <Said k="brain" />
    </section>
  );
}

/** D390: up to this many models fit a segmented control; more (Codex's own list) are one pop-up (D445). */
export const SEG_MAX = 3;

/** 做事的 / Who does the tasks. */
export function TasksSection() {
  const s = A.settings;
  if (!s) return null;
  const ready = readyAgents();
  if (!ready.length) return null; // 想事情用 already says nothing can; adding one is next
  const name = A.S.personaName;
  const title = t("loadout.tasks.title");
  const b = brainNow();
  const rules = A.rules ?? [];
  // D289/D296: a rule's removal asks in place, and its word waits for the home's rules frame.
  const [removing, setRemoving] = useState("");
  // D372: the built-in default per kind of work, in literal words (errands, then the rest).
  // A rule about errands (to an agent, or never one) speaks for them: its default row steps aside.
  // D510: New tasks start naming an agent speaks for the built-in default (shown in its own group).
  const defaults = s.newTasks?.agent ? [] : A.ruleDefaults.filter((d) => d.work !== "errand" || !rules.some((r) => r.kinds?.includes("errand")));
  const nameOf = (d: { harness: string; model?: string }) => (d.model ? t("who.name", harnessName(d.harness), modelName(d.model)) : harnessName(d.harness));
  const rest = defaults.find((d) => d.work === "rest");
  const note = ready.length === 1 ? t("loadout.tasks.only", harnessName(ready[0]!.harness)) : t("loadout.tasks.how");
  if (ready.length === 1 && ready[0]!.harness === b.harness && !rules.length && !defaults.length)
    return (
      <section class="set">
        <h3>{title}</h3>
        <p class="g-note">{note}</p>
      </section>
    );
  const accounts = (s.taskAccounts ?? {}) as Record<string, { enabled: boolean }>;
  return (
    <section class="set">
      <h3>{title}</h3>
      <p class="g-note">{note}</p>
      <Group label={title}>
        {ready.map((h) => {
          const agent = harnessName(h.harness);
          const lines: string[] = [];
          // D449: pi on the free key: its day is shared with the partner.
          if (h.harness === "pi" && A.brainNow?.budget) lines.push(t("loadout.acct.free.short"));
          else if (h.billing === "usage") lines.push(t("loadout.acct.paid.short"));
          else {
            const l = limitWords(h, h.harness === b.harness);
            if (l) lines.push(l);
            if (h.allowance?.sharedBy && h.allowance.sharedBy > 1) lines.push(t("loadout.acct.shared", h.allowance.sharedBy));
          }
          if (h.harness === b.harness && h.canBePartner) lines.push(t("loadout.acct.thinks"));
          // D536: the other partners that think with this agent of their own.
          const own = (A.partners ?? []).filter((p) => p.brain?.harness === h.harness).map((p) => p.name);
          if (own.length) lines.push(t("partners.thinks.acct", own.join(t("partners.thinks.and"))));
          const on = accounts[h.harness]?.enabled !== false;
          return (
            <GRow key={h.harness} tile={<AgentTile harness={h.harness} />} title={agent} line={lines.join("\n") || undefined}>
              {ready.length > 1 && (
                <Switch
                  label={`${t("loadout.acct.tasks")}, ${agent}`}
                  on={on}
                  onChange={(v) => (A.setSettings({ taskAccounts: { ...accounts, [h.harness]: { enabled: v } } }), say("tasks", t(v ? "said.tasks.on" : "said.tasks.off", agent)))}
                />
              )}
            </GRow>
          );
        })}
        {(ready.length > 1 || rules.length > 0 || defaults.length > 0) && (
          <>
            {rules.map((r) =>
              removing === r.id ? (
                <GConfirm
                  key={r.id}
                  ask={t("loadout.rule.remove.ask", ruleWords(r.text))}
                  keep={t("loadout.rule.remove.keep")}
                  go={t("loadout.rule.remove")}
                  about={ruleWords(r.text)}
                  onKeep={() => setRemoving("")}
                  onGo={() => {
                    setRemoving("");
                    A.send({ t: "rule_remove", id: r.id });
                    // D296: what will now happen, once the home's rules no longer have it.
                    A.sayAfter("tasks-rule", t("loadout.rule.removed", ruleWords(r.text)), () => !(A.rules ?? []).some((x) => x.id === r.id));
                  }}
                />
              ) : (
                <GRow key={r.id} cls="one-line" tile={r.harness ? <AgentTile harness={r.harness} off={!!r.never} /> : undefined} title={ruleWords(r.text)} line={t(r.never ? "loadout.rule.line.never" : "loadout.rule.line")}>
                  <DangerButton quiet label={t("loadout.rule.remove")} about={ruleWords(r.text)} onClick={() => setRemoving(r.id)} />
                </GRow>
              ),
            )}
            <Said k="tasks-rule" />
            {defaults.map((d) =>
              d.work === "errand" ? (
                <GRow key="default:errand" tile={<AgentTile harness={d.harness} />} title={t("loadout.default.errand", nameOf(d))} line={t("loadout.default.errand.line", rest ? padEnd(A.L, nameOf(rest)) : "")} />
              ) : (
                <GRow key="default:rest" tile={<AgentTile harness={d.harness} />} title={t("loadout.default.rest", nameOf(d))} line={t("loadout.default.rest.line")} />
              ),
            )}
            <AddRow label={t("loadout.rule.add")} help={t("loadout.rule.add.line")} onClick={() => A.tellRule()} />
            <GFoot note={t("loadout.tasks.override")} />
          </>
        )}
      </Group>
      <Said k="tasks" />
    </section>
  );
}

/** D510: the computers that run tasks (the home and the computers doing tasks for it), from the devices frame. */
export function taskComputers() {
  return (A.devices ?? []).filter((d) => d.kind !== "phone" && (d.home || d.harnesses.length > 0));
}

/** D510: the AI agents signed in somewhere tasks run, each once (the home's alone with one computer). */
export function taskAgents(): string[] {
  const comps = taskComputers();
  const hs = comps.length > 1 ? comps.flatMap((d) => d.harnesses) : readyAgents();
  return [...new Set(hs.filter((h) => h.installed && h.loggedIn && isHarnessId(h.harness) && HARNESSES[h.harness].task).map((h) => h.harness))];
}

/**
 * D690 (#276): the agents that can do tasks on one computer, from the devices frame (the same
 * source the device cards show: installed, signed in, a task agent). Undefined: every computer.
 */
export function agentsOn(dv: DeviceView | undefined): string[] {
  if (!dv) return taskAgents();
  return [...new Set(dv.harnesses.filter((h) => h.installed && h.loggedIn && isHarnessId(h.harness) && HARNESSES[h.harness].task).map((h) => h.harness))];
}

/** D690 (#276): the computer New tasks start names ("local" is the home), when it names one. */
export function newTasksComputer(where: string | undefined): DeviceView | undefined {
  if (!where) return undefined;
  return taskComputers().find((d) => (d.home ? "local" : d.id) === where);
}

/**
 * D510: 新任务默认 / New tasks start: where every new task starts and who does it, set once. Shown
 * only where there is a choice (two computers, two agents); 自动 / Automatic is Ducter's own pick.
 * The partner's new_tasks tool writes the same setting from the person's words.
 */
// D556: the agent picked here this visit, so its coin comes in with the pick (never on opening the page).
let whoPicked = "";

export function NewTasksSection() {
  const s = A.settings;
  if (!s) return null;
  const comps = taskComputers();
  const nt = s.newTasks ?? {};
  const name = A.S.personaName;
  const idOf = (d: { home: boolean; id: string }) => (d.home ? "local" : d.id);
  const whereOn = comps.find((d) => idOf(d) === nt.where);
  // D690 (#276): with a computer named, Who offers only the AIs signed in there (the device
  // card's own list); an AI not on it can't be picked for it, and the Add group below says how to
  // put one there. With 自动, every AI signed in where tasks run stays a choice.
  const agents = agentsOn(whereOn);
  const showWhere = comps.length > 1 || !!whereOn;
  const showWho = agents.length > 1 || (!!nt.agent && agents.includes(nt.agent));
  if (!showWhere && !showWho) return null;
  const set = (next: { where?: string; agent?: string }) => A.setSettings({ newTasks: { ...(next.where ? { where: next.where } : {}), ...(next.agent ? { agent: next.agent as never } : {}) } });
  const pickWhere = (v: string) => {
    if (v === (nt.where ?? "")) return;
    const c = comps.find((d) => idOf(d) === v);
    // Moving the default to a computer that doesn't have the chosen AI clears it (D690, #276):
    // a pin that can't run there would only fall back at the task.
    const kept = !!nt.agent && agentsOn(c).includes(nt.agent);
    set({ ...nt, where: v || undefined, ...(kept ? { agent: nt.agent } : {}) });
    const said = c ? t("said.newtasks.where", c.name) : t("said.newtasks.where.auto", name);
    say("newtasks", nt.agent && !kept ? `${said} ${t("said.newtasks.who.dropped", harnessName(nt.agent), c?.name ?? "")}` : said);
  };
  const pickWho = (v: string) => {
    if (v === (nt.agent ?? "")) return;
    set({ ...nt, agent: v || undefined });
    whoPicked = v;
    say("newtasks", v ? t("said.newtasks.who", harnessName(v)) : t("said.newtasks.who.auto", name));
  };
  const whereOpts = [{ v: "", label: t("newtasks.auto") }, ...comps.map((d) => ({ v: idOf(d), label: d.name }))];
  const whoOpts = [{ v: "", label: t("newtasks.auto") }, ...agents.map((h) => ({ v: h, label: harnessName(h) }))];
  const title = t("newtasks.title");
  const control = (label: string, value: string, options: { v: string; label: string }[], onPick: (v: string) => void) =>
    options.length <= SEG_MAX ? <Seg label={label} value={value} options={options} onPick={onPick} /> : <Select label={label} value={value} options={options} onPick={onPick} />;
  return (
    <section class="set">
      <h3>{title}</h3>
      {/* D556: no tile column while both are 自动; a picked agent's coin opens it for every row. */}
      <Group label={title} class={`picks${nt.agent && showWho ? "" : " bare"}`}>
        {showWhere && (
          <GRow title={t("newtasks.where")} line={whereOn ? t("newtasks.where.on", whereOn.name) : t("newtasks.where.auto")}>
            {control(t("newtasks.where"), whereOn ? idOf(whereOn) : "", whereOpts, pickWhere)}
          </GRow>
        )}
        {showWho && (
          <GRow
            tile={nt.agent ? <AgentTile harness={nt.agent} enter={nt.agent === whoPicked} /> : undefined}
            title={t("newtasks.who")}
            line={nt.agent ? t("newtasks.who.on", harnessName(nt.agent)) : whereOn ? t("newtasks.who.auto.here", whereOn.name) : t("newtasks.who.auto")}
          >
            {control(t("newtasks.who"), nt.agent ?? "", whoOpts, pickWho)}
          </GRow>
        )}
        <GFoot note={t("newtasks.foot")} />
      </Group>
      <Said k="newtasks" />
    </section>
  );
}

/**
 * 再添一个 AI agent / Add another AI agent (添一个 / Add an AI agent while none is ready): the
 * subscription agents not signed in yet and a pasted key, said once. D690 (#276): with 新任务默认
 * naming a computer, the list is that computer's own (the device card's list, never re-detected):
 * an AI already on it — installed and signed in — is not offered to be put there; 去装上 becomes
 * 去登录 once it is installed there; one signed in only elsewhere is offered for this computer.
 */
export function AddSection() {
  const [open, setOpen] = useState(false);
  const s = A.settings;
  if (!s) return null;
  const name = A.S.personaName;
  const whereOn = newTasksComputer(s.newTasks?.where);
  const computer = whereOn ?? taskComputers().find((d) => d.home);
  const computerName = computer?.name ?? A.homeName ?? "";
  // An AI installed and signed in here has nothing to add; one signed in only elsewhere says the
  // computer doesn't have it. `readyAgents()` falls back to the home's own list (one computer).
  const hs = computer && computer.harnesses.length ? computer.harnesses : (A.agents ?? []);
  const n = whereOn ? agentsOn(whereOn).length : readyAgents().length;
  const note = n === 0 ? t("loadout.add.none") : n === 1 ? t("loadout.add.one") : t("loadout.add.more");
  // Nothing to add "another" to yet: the first one is just "an AI agent".
  const title = t(n === 0 ? "loadout.add.title.first" : "loadout.add.title");
  const missing = hs.filter((h) => !h.loggedIn && (h.harness === "claude-code" || h.harness === "codex"));
  return (
    <section class="set">
      <h3>{title}</h3>
      <p class="g-note">{note}</p>
      <Group label={title}>
        {missing.map((h) => {
          const agent = harnessName(h.harness);
          const line = h.installed ? t("loadout.add.signin", computerName) : whereOn ? t("loadout.add.install.here", computerName) : t("loadout.add.install");
          return (
            <GRow key={h.harness} tile={<AgentTile harness={h.harness} off />} title={agent} line={line}>
              <Btn kind="secondary" size="sm" label={t(h.installed ? "loadout.add.signin.go" : "loadout.add.install.go")} about={agent} onClick={() => A.openSettings("devices")} />
            </GRow>
          );
        })}
        <GRow tile={<Tile mark><KeyMark /></Tile>} title={t("key.settings.row")} line={open ? undefined : t("key.paste.instead.note")}>
          {open ? <Btn kind="secondary" size="sm" label={t("key.paste.back")} onClick={() => setOpen(false)} /> : <Btn kind="secondary" size="sm" label={t("key.paste.check.open")} onClick={() => setOpen(true)} />}
        </GRow>
        {open && (
          <GBlock>
            <KeyCard inSettings />
          </GBlock>
        )}
      </Group>
    </section>
  );
}
