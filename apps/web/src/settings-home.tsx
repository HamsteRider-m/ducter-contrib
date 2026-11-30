// D469: Settings in On hand's language (D467), the same as the Mac's
// (apps/desktop/internal/views/settings_home.go). The partner reports on its own world in its own
// voice: the Settings list opens with its brief (the figure in its pose, one lead line, what needs
// you with the way to the fix, and — from 1000, where the rail is the list — the fact lines that each
// open their page). D-PENDING (Batch A): the Overview is the brief only; the devices, the accounts
// and the week's usage moved to their panes (Your devices, Accounts, Partner). Every pushed page's
// head is the partner saying that page's state, never a description of the page.
import type { ConnectionView, DeviceHarness, DeviceView } from "@ducter/protocol";
import { A, type SettingsPage } from "./app.ts";
import { tilesOf, tileWords } from "./accounts.tsx";
import { linkedChats } from "./channels.tsx";
import { Btn } from "./controls.tsx";
import { harnessName, keepClauses, memWords, modelName, shownDeviceName } from "./format.ts";
import { memCant, memLine, memPluginRows } from "./mem-plugin.tsx";
import { groupNoted, memNeeds, memPhase, memStateView, peersSwitchOn } from "./mem-view.ts";
import { peersReaching, peersSay } from "./memory.tsx";
import { memSetupNow } from "./mem-setup.tsx";
import { noBrain } from "./partner-story.tsx";
import { activeThemeName, pluginsSay } from "./plugins.tsx";
import { importsFrame } from "./imports.tsx";
import { savedPaper } from "./settings-more.tsx";
import { TS } from "./todos.tsx";
import { Avatar } from "./views.tsx";
const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** One thing on Settings that needs the person: the partner's sentence, and where its fix is. */
export type SetNeed = {
  key: string;
  text: string;
  go: string;
  page: Exclude<SettingsPage, "">;
  about?: string;
  /** D552: its fix is under way (更新中…): the button says so and takes no tap. */
  busy?: boolean;
  /** D469 round 2: a fix that can happen right here, the same one the page's button does. */
  fix?: { kind: "memp"; dv: DeviceView; h: DeviceHarness } | { kind: "update"; label: string };
  /** D697: its one fix is the row on the page itself (a Mem plugin's 更新 on Memory); here the need is
   *  the sentence and the way there, never a second button doing the same update. */
  row?: boolean;
};

const down = (c: ConnectionView) => c.state === "unreachable" || c.state === "unauthorized";
const sources = () => (A.connections ?? []).filter((c) => !c.phone);

/** How many updates wait, and whether Update all is under way (views.tsx's updatesWaiting, as a number). */
function updatesWaiting(): { n: number; running: boolean } {
  const v = A.updateAll;
  if (v?.plan && !v.plan.finishedAt) return { n: 0, running: true };
  return { n: v?.offer.length ?? 0, running: false };
}

/** Everything on Settings that needs the person, most blocking first (the Mac's setNeeds). */
export function setNeeds(): SetNeed[] {
  const out: SetNeed[] = [];
  if (A.settings && noBrain()) out.push({ key: "brain", text: t("need.brain"), go: t("need.go.signin"), page: "partner" });
  for (const c of sources()) if (down(c)) out.push({ key: `src:${c.id}`, text: t("need.source", c.name), go: t("need.go.look"), page: "accounts" });
  // D646: Mem's own states (signed out, closed, out of reach, too old) and any Agent messaging
  // problem that stops the partner hearing from the person's agents are needs here, with the same
  // line the pane says and the pane that holds the one fix (D552: never only in the pane's head).
  if (A.settings?.memory) {
    const peersOn = !!A.settings.peers && peersSwitchOn(A.settings.peers.reach, A.bridge);
    for (const n of memNeeds(A.mem, A.bridge, A.bridge?.home || homeName())) {
      if (n.page === "peers" && !peersOn) continue;
      out.push({ key: n.key, text: t(n.key, ...n.args), go: t(n.key === "need.mem.signed_out" ? "need.go.signin" : "need.go.look"), page: n.page });
    }
  }
  // D569: what Nowledge Mem couldn't settle by itself is its own bookkeeping, never a need: it waits,
  // one quiet row on Memory, the partner's suggestions in it.
  // D552: one per agent per computer, each saying which computer when there is more than one, so two
  // never read the same; one being updated stays, its fix the busy button, until the check clears it.
  // D569: only one that can run from here (the computer awake, any AI signed in there): its fix is the
  // pane's own Update, right here, never a 去更新 to a row with no button. One that can't is no need;
  // its row on Memory says why.
  const memp = memPluginRows(A.devices).filter(({ dv, h }) => h.mem?.state === "update" && !memCant(dv));
  // D646 (D590's leftover 6): while Mem itself has a way through, an agent plugin's update is
  // not a second need on the same head; its row on Memory stays an offer. D689: while the one
  // Nowledge Mem setup is not done (a sign-in waits), the plugin's update is not a need either: it
  // waits under the sign-in in the setup group, one thing to do at the top and the next after it.
  const memDown = out.some((n) => n.key.startsWith("need.mem."));
  const setupDone = !A.bridge || memSetupNow(false).done;
  const several = new Set(memp.map(({ dv }) => dv.id)).size > 1;
  for (const { dv, h } of memp) {
    if (memDown || !setupDone) continue;
    const w = memWords(A.L, memLine(dv, h), harnessName(h.harness), h.harness);
    if (!w.action && !w.busy) continue;
    // D569: a computer not the home is always named (haswell, not hel).
    const text = several || !dv.home ? t("need.memplug.on", harnessName(h.harness), shownDeviceName(dv.name)) : t("need.memplug", harnessName(h.harness));
    out.push({ key: `memp:${dv.id}:${h.harness}`, text, go: w.busy ?? t("need.go.look"), page: "memory", ...(w.busy ? { busy: true } : {}), row: true });
  }
  const u = updatesWaiting();
  if (u.n > 0 && !u.running) {
    // Devices' own one tap (Update all), which asks nothing more there either.
    const label = t(u.n === 1 ? "upall.button.one" : "upall.button");
    out.push({ key: "update", text: u.n > 1 ? t("need.update", u.n) : t("need.update.one"), go: label, page: "devices", fix: { kind: "update", label } });
  }
  return out;
}

export const needsOf = (page: SettingsPage) => setNeeds().filter((n) => n.page === page);

/** The accounts it reads, how many it keeps an eye on by itself, and the first apps' names, each once. */
export function watchedAccounts(): { total: number; watched: number; titles: string[] } {
  let total = 0;
  let watched = 0;
  const titles: string[] = [];
  for (const c of sources()) {
    for (const w of tilesOf(c)) {
      if (w.excluded) continue; // left out by the person: not read
      total++;
      if (w.watch) watched++;
      const [title] = tileWords(w);
      if (!titles.includes(title)) titles.push(title);
    }
  }
  return { total, watched, titles };
}

const homeName = () => A.devices?.find((d) => d.home)?.name || A.homeName || "";

// D475: each page's head is what is true there now, never what the page is for (the Mac's twins in
// settings_home.go: notifySay, todosSay, chatsSay, autofillSay).
function notifySay(): string {
  const s = A.settings;
  if (!s) return t("say.notify");
  if (!s.notify) return t("say.notify.off");
  return s.quiet ? t("say.notify.quiet") : t("say.notify.on");
}

function todosSay(): string {
  const items = (TS.frame?.sources ?? [])
    .filter((s) => s.state === "ok" && s.checkedAt && (s.open ?? 0) > 0)
    .map((s) => t("say.todos.item", (s.kind === "github" ? "GitHub" : s.kind === "obsidian" ? "Obsidian" : "Jira"), `${s.open}${s.openAtLeast ? "+" : ""}`));
  return items.length ? t("say.todos.n", items.join(t("say.todos.sep"))) : t("say.todos");
}


function chatsSay(): string {
  const names = linkedChats();
  return names.length ? t("say.chats.n", names.join(t("acct.sep"))) : t("say.chats");
}

function autofillSay(): string {
  const f = A.saved;
  if (!f) return t("say.autofill");
  const signins = f.items.filter((x) => x.kind === "signin").length;
  const cards = f.items.length - signins;
  const items: string[] = [];
  const count = (n: number, key: string) => n && items.push(n === 1 ? t(`${key}.one`) : t(key, n));
  count(signins, "say.af.signins");
  count(cards, "say.af.cards");
  count(f.keys?.length ?? 0, "say.af.keys");
  return items.length ? t("say.autofill.n", items.join(t("acct.sep"))) : t("say.autofill");
}

/** The partner's sentence at the head of a page: what is true there now, in its voice. "" for none. */
export function paneSay(page: SettingsPage): string {
  switch (page) {
    case "accounts": {
      // D475: a source down is said by its need alone, never a count it can't keep.
      if (needsOf("accounts").length) return "";
      const { total, watched } = watchedAccounts();
      if (!total) return t("say.accounts.none");
      return watched ? t("say.accounts", watched) : t("say.accounts.ask", total);
    }
    case "devices":
      // The web is always a window on the home.
      return homeName() ? t("say.run.remote", homeName()) : "";
    case "memory": {
      if (!A.settings) return "";
      // D552: Mem down or signed out is said by its need alone, never 「我都记在 Nowledge Mem 里」.
      if (needsOf("memory").some((n) => n.key.startsWith("need.mem."))) return "";
      const ph = memPhase(!!A.settings.memory, A.mem, A.bridge);
      if (ph === "on") {
        // D697: a connected Mem with nothing kept yet must not say 「我都记在」; the state is the
        // beginning, and the empty card below says how to start.
        const g = A.mem?.glance;
        // D697: until the glance is here, the page says only that Mem is connected; then what is
        // true of the list (kept, or nothing yet).
        if (!g) return t("say.memory.connected");
        if (!g.about.length && !(A.mem?.noted?.length ?? 0)) return t("say.memory.empty");
        return t("say.memory.on");
      }
      return ph === "off" ? t("say.memory.off") : ph === "closed" ? t("say.memory.closed") : t("say.memory.first");
    }
    case "notify":
      return notifySay();
    case "todos":
      return todosSay();
    case "import": {
      // D666, as the Mac: the state of what was brought in, never what the pane is for.
      const f = importsFrame();
      if (!f) return "";
      const n = f.sources.reduce((sum, s) => sum + (s.imported ?? 0), 0);
      return n === 0 ? t("say.import") : n === 1 ? t("say.import.one") : t("say.import.n", n);
    }
    case "plugins":
      return pluginsSay();
    case "chats":
      return chatsSay();
    case "autofill":
      return autofillSay();
    case "peers":
      return peersSay();
    case "phone": {
      // D501: the theme, the light and these screens' language, read back. The theme is the one in
      // use, by its own name (D673).
      const paper = savedPaper(), lang = A.uiLang;
      const theme = activeThemeName();
      if (paper === "system" && lang === "auto") return t("say.phone.auto", theme);
      return t("say.phone", theme, t(`say.look.paper.${paper}`), t(`say.look.lang.${lang}`));
    }
  }
  return "";
}

/** A pushed page's head under its title (D469): the partner, in the pose for this page, says what is true here; what needs you here follows. */
export function PaneSays({ page }: { page: SettingsPage }) {
  const say = paneSay(page);
  // D489: on Agent messaging the agent's own row carries its offer; the head says it once, as the partner.
  const needs = page === "peers" ? [] : needsOf(page);
  if (!say && !needs.length) return null;
  return (
    <div class={`pane-says${needs.length ? " needs" : ""}`}>
      <Avatar size={36} state={needs.length ? "needsyou" : "idle"} />
      <div class="ps-words">
        {say && <p class="ps-say">{keepClauses(say)}</p>}
        {needs.map((n) => (
          // D697: a need on its own page is the sentence alone; the fix is the row below it
          // (Accounts' 连不上, Memory's plugin update), never a second button for one act.
          <p key={n.key} class="ps-need">
            {n.text}
          </p>
        ))}
      </div>
    </div>
  );
}

/** The lead line of the brief. */
export function homeLead(needs: SetNeed[]): string {
  if (A.settings && noBrain()) return t("home.lead.first");
  if (needs.length === 1) return t("home.lead.one");
  if (needs.length > 1) return t("home.lead.many", needs.length);
  return t("home.lead.ok");
}

function homeLives(): string {
  const h = A.devices?.find((d) => d.home);
  const name = homeName();
  if (!name) return "";
  return h && !(h.alwaysOn || h.kind === "server") ? name : t("home.lives.on", name);
}

/** D568: what the partner you are talking with thinks with: its own agent when it has one, else the default's. */
export function speakerThinks(): string {
  const own = A.speakerBrain(A.speakerFor());
  if (!own) return homeThinks();
  const agent = harnessName(own.harness);
  if (!own.model) return agent;
  const m = (A.brainOptions?.find((o) => o.harness === own.harness)?.models ?? (A.brainNow?.harness === own.harness ? A.brainNow.models : [])).find((x) => x.id === own.model);
  return t("home.thinks", agent, m?.label || modelName(own.model));
}

export function homeThinks(): string {
  const b = A.brainNow ?? A.settings?.brain;
  if (!b) return "";
  const agent = harnessName(b.harness);
  const models = A.brainNow?.harness === b.harness ? A.brainNow.models : [];
  const m = models.find((x) => x.id === b.model) ?? models.find((x) => x.default);
  return m ? t("home.thinks", agent, m.label || modelName(m.id)) : agent;
}

function homeReads(): string {
  const { total, titles } = watchedAccounts();
  if (!total) return t("home.reads.none");
  return t("home.reads", titles.slice(0, 3).join(t("acct.sep")), total);
}

function homeMem(): string {
  if (!A.settings) return "";
  if (!A.settings.memory) return t("home.mem.off");
  // D646: the 记得 line says Mem's real state, the same one the pane says: closed is
  // 「Nowledge Mem 没开着」, never 「还没连上」.
  const sv = memStateView(A.mem, A.bridge, A.bridge?.home || homeName());
  // Agent messaging off by the person's own choice is not a problem to raise here.
  if (sv && (sv.need.page === "memory" || (!!A.settings.peers && peersSwitchOn(A.settings.peers.reach, A.bridge)))) return t(sv.overview.key, ...sv.overview.args);
  const ph = memPhase(true, A.mem, A.bridge);
  if (ph === "on") {
    const n = groupNoted(A.mem?.noted ?? []).filter((g) => g.when !== "earlier").reduce((k, g) => k + g.items.length, 0);
    return n > 0 ? t("home.mem.week", n) : t("home.mem.on");
  }
  return t("home.mem.none");
}

function homeReach(): string {
  const names = linkedChats();
  return names.length ? t("home.reach", names.join(t("acct.sep"))) : "";
}

/** D470: the person's own agents that reach the partner, standalone (never a leading-comma fragment). */
function homeReachAgents(): string {
  const names = peersReaching();
  if (!names.length) return "";
  return t("home.reach.agents", names.join(t("acct.sep")));
}

/** The labelled lines of the brief, each opening its page. */
type HomeLine = { key: string; label: string; text: string; page: Exclude<SettingsPage, "">; more?: { label: string; text: string; page: Exclude<SettingsPage, ""> } };
export function homeLines(): HomeLine[] {
  const out: HomeLine[] = [];
  const lives = homeLives();
  if (lives) out.push({ key: "lives", label: t("home.l.lives"), text: lives, page: "devices" });
  if (A.settings && !noBrain()) {
    const th = speakerThinks(); // D568: the brief speaks as the partner you are talking with
    if (th) out.push({ key: "thinks", label: t("home.l.thinks"), text: th, page: "partner" });
  }
  // D582: not said before the accounts are known (never 还没有 over accounts still on their way).
  if (A.connections) out.push({ key: "reads", label: t("home.l.reads"), text: homeReads(), page: "accounts" });
  const mem = homeMem();
  if (mem) out.push({ key: "mem", label: t("home.l.mem"), text: mem, page: "memory" });
  const reach = homeReach();
  const agents = homeReachAgents();
  // D470: the agents that reach it follow the chat apps, each part opening its own page with standalone words.
  if (reach) out.push({ key: "reach", label: t("home.l.reach"), text: reach, page: "chats", ...(agents ? { more: { label: t("settings.short.peers"), text: agents, page: "peers" as const } } : {}) });
  else if (agents) out.push({ key: "reach", label: t("home.l.reach"), text: agents, page: "peers" });
  return out;
}

/** The Settings list's head (D469): the partner's brief on its own world. */
export function SetBrief({ go }: { go: (p: SettingsPage) => void }) {
  const needs = setNeeds();
  const lines = homeLines();
  const pose = needs.length ? "needsyou" : A.status === "offline" ? "napping" : "done";
  if (phoneWidth()) return <PhoneBrief needs={needs} pose={pose} go={go} />;
  return (
    <div class={`set-brief${needs.length ? " needs" : ""}`}>
      <span class="sb-face">
        <Avatar size={88} state={pose} />
      </span>
      <div class="sb-says">
        <p class="sb-lead" aria-live="polite">
          {homeLead(needs)}
        </p>
        <div class="sb-lines">
          {needs.length > 0 && (
            <div class="sb-line need">
              <span class="sb-label">{t("lane.needs_you")}</span>
              <span class="sb-body">
                {needs.map((n) => (
                  <NeedLine key={n.key} n={n} go={go} />
                ))}
              </span>
            </div>
          )}
          {lines.map((l) => (
            <div key={l.key} class="sb-line">
              <span class="sb-label">{l.label}</span>
              <span class="sb-body">
                <button class="sb-text" onClick={() => go(l.page)}>
                  {l.text}
                </button>
                {l.more && (
                  <button class="sb-text" onClick={() => go(l.more!.page)}>
                    {l.more.text}
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** D547: Overview on a phone: one column for a thumb. */
const phoneWidth = () => typeof matchMedia === "function" && matchMedia("(max-width: 599px)").matches;

/**
 * D547: the brief on a phone, one column for a thumb, the most important first: the partner and its
 * lead on one line, then what needs you (each sentence with its fix, a full 44 button) on the
 * needs tint. D-PENDING (Batch A): no fact rows here — the panes' own list comes right under it and
 * the list's lines say them; never the wide brief's two columns squeezed.
 */
function PhoneBrief({ needs, pose, go }: { needs: SetNeed[]; pose: "needsyou" | "napping" | "done"; go: (p: SettingsPage) => void }) {
  return (
    <div class={`set-brief phone${needs.length ? " needs" : ""}`}>
      <div class="sb-top">
        <span class="sb-face">
          <Avatar size={48} state={pose} />
        </span>
        <p class="sb-lead" aria-live="polite">
          {homeLead(needs)}
        </p>
      </div>
      {needs.length > 0 && (
        <div class="set-card sb-needs" role="group" aria-label={t("lane.needs_you")}>
          {needs.map((n) => (
            <NeedLine key={n.key} n={n} go={go} phone />
          ))}
        </div>
      )}
    </div>
  );
}

/** One thing that needs you, and its fix: in place when the page's own action can run here (the D466 ask, Update all), else the way to the page. */
function NeedLine({ n, go, phone }: { n: SetNeed; go: (p: SettingsPage) => void; phone?: boolean }) {
  const f = n.fix;
  // D697: while a plugin's update runs the button says so; otherwise the need opens the pane where
  // its row carries the one 更新 (never a second update button here).
  const label = n.row && !n.busy ? t("need.go.look") : n.go;
  const press = () => {
    if (n.row) return go(n.page);
    if (!f) return go(n.page);
    if (f.kind === "update") return A.startUpdateAll();
    return go(n.page);
  };
  return (
    <span class="sb-need">
      <span class="sb-words">{n.text}</span>
      <Btn kind="secondary" {...(phone ? {} : { size: "sm" as const })} label={label} about={n.text} busy={n.busy} onClick={press} />
    </span>
  );
}

/** The partner's calm last word under the list (the Mac's home-foot). */
export function SetFoot() {
  return (
    <p class="set-foot">
      <Avatar size={28} state="idle" still />
      <span>{t("home.foot")}</span>
    </p>
  );
}
