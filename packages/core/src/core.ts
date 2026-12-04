// Assembles the control plane: Log, registry, decisions, living message, MCP hub, WS server.
import { createPreviews, loopbackOf } from "./preview.ts";
import { actAs, actingPersona } from "./acting.ts";
import { createAlways, type Always } from "./always.ts";
import { createBackgroundIndex } from "./background.ts";
import { createWbFrames } from "./workbench.ts";
import { createMentions } from "./mentions.ts";
import { effectiveBrain } from "./brain.ts";
import { createBrainHold } from "./brain-hold.ts";
import { createFreeBudget } from "./free-budget.ts";
import { createFreshLook, diffFromWorkbench } from "./fresh-look.ts";
import { createDocCheck } from "./doc-check.ts";
import { createMediaStore } from "./media.ts";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { thisComputer } from "./this-computer.ts";
import { basename, join, resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { APP_SANDBOX, accountKey, accountOfKey, moreAccounts, appCsp, appTasks, HARNESSES, HARNESS_IDS, TASK_STEP_ACTIONS, MEM_AUTO_SESSION, MEM_BRIDGE_SKILL,MEM_CONNECT_TOOLS, agentBack, fill, harnessName, normalizeTag, sameComputer, pickTag, words, type Bodies, type HarnessId, type LangTag, type HelperWork, type LogEvent, type OnHand, type PartnerAsk, type Place, type TaskCard, type TaskNeeds, type MoveControl, type MoveState } from "@ducter/protocol";
import { intlLocale, talkLang } from "./lang.ts";
import type { CoreApi, ListedModel, MemIdentity, MemLookPort, NativeEntry, Partner, Runner, TaskMemoryPort } from "@ducter/protocol/src/internal.ts";
import { jsonArg } from "@ducter/protocol/src/tool-schema.ts";
import { answerWakesPartner } from "@ducter/protocol/src/answer-wake.ts";
import { reportMayWake } from "@ducter/protocol/src/report-wake.ts";
import { outwardOf } from "@ducter/protocol/src/outward.ts";
import { migrateKeys, readKeys, scrubKeysFromEnv } from "@ducter/protocol/src/keys.ts";
import { HeldClock, realClock, type Clock } from "./clock.ts";
import { createDecisions, forwardFrom, plainAsk, type Decisions } from "./decisions.ts";
import { createLiving, type Living } from "./living.ts";
import { openLog, type SqliteLog } from "./log.ts";
import { createMcpHub, type CoreMcpHub } from "./mcp.ts";
import { DEFAULT_IDENTITY, otherIdentity, type Persona } from "./persona.ts";
import { createRegistry, isActive, type CoreRegistry } from "./registry.ts";
import { createMarks, createPast } from "./past.ts";
import { importInto } from "./imports/service.ts";
import { createImportSources } from "./imports/sources.ts";
import { createPluginRuntime } from "./imports/plugins.ts";
import { createAgentPlugins } from "./plugins/agent.ts";
import { acpOp } from "./plugins/acp-ops.ts";
import { createThemeRuntime } from "./plugins/theme.ts";
import { createDevLook } from "./plugins/dev.ts";
import { createTidied, holdOf } from "./tidied.ts";
import { createResourceProbe, resourcesMoved } from "@ducter/protocol/src/resources.ts";
import { roomFor } from "./candidates.ts";
import { createPlacementMem, HINTS_EVERY_MS, type PlacementMemClient } from "./placement-mem.ts";
import { createRedo } from "./redo.ts";
import { createOutside } from "./outside.ts";
import { createHandovers } from "./handovers.ts";
import { createMade, type Made } from "./made.ts";
import { createMemFiles, type MemFiles, type MemFilesDeps } from "./mem-files.ts";
import { createLocalAgents, type LocalAgents } from "./local-agents/index.ts";
import { bridgeOnWords, connectsByItself, createBridgeAuto } from "./bridge-auto.ts";
import { createDid } from "./did.ts";
import { registerDidTool } from "./did-tool.ts";
import { registerUsageTool } from "./usage-tool.ts";
import { recentFolders } from "./first-words.ts";
import { createOngoing } from "./ongoing.ts";
import { registerCoreTools } from "./tools.ts";
import type { Waiters } from "./waiters.ts";
import { createWork, type Work } from "./work.ts";
import { createHarnessAsk, createHarnessJudge, type LookUsed } from "./judge.ts";
import { createWebLook } from "./web-look.ts";
import { createProactive, type Proactive } from "./proactive/engine.ts";
import { dayAfterFacts } from "./day-after.ts";
import { replayProactive } from "./proactive/replay.ts";
import { readShadowEvents, readWeekEvents, weekReport, weeksSince, WEEKS_DEFAULT, WEEKS_MAX } from "./proactive/week.ts";
import { readShadowLog } from "./proactive/shadow-review.ts";
import { W } from "./proactive/words.ts";
import { modelTriage, type Triage } from "./proactive/triage.ts";
import { modelDrafter } from "./proactive/reply.ts";
import { modelJudge, type FindJudge } from "./proactive/judge.ts";
import { gatherLeads, modelSpotter } from "./proactive/wider.ts";
import { briefReader, talkFromLog } from "./proactive/talk-facts.ts";
import { modelCross } from "./proactive/cross.ts";
import { registerProactiveTools } from "./proactive/tools.ts";
import { createWsHandler, type WsData } from "./ws.ts";
import { createKeyCopy } from "./key-copy.ts";
import { MCP_CALL_WAIT } from "@ducter/protocol/src/harness-facts.ts";
import { openPartners, type Partners, type PartnerError } from "./partners.ts";
import { openCustomFigures, type CustomFigures } from "./partner-kit.ts";
import { registerPartnerTool } from "./partner-tool.ts";
import { createPartnerDrafts, type DraftRunner, type PartnerDrafts } from "./partner-draft.ts";
import { createSettingTalk, type SettingTalk } from "./setting-talk.ts";
import { DEFAULT_PARTNER, channelOf, isOtherChannel } from "@ducter/protocol/src/partners.ts";
import { asSeenBy, createWhose, partnerView } from "./partner-view.ts";
import { createGate, openDeviceAuth, type DeviceAuth } from "./auth.ts";
import { handleDoorbell } from "./doorbell.ts";
import { createWorkers, deviceRoutes, splitSockets, type Workers, type WorkerSocketData } from "./workers.ts";
import { createPusher, inQuiet, openPushStore, type Pusher, type PushStore } from "./push.ts";
import { offerRoom, quietGap } from "./quiet-gap.ts";
import { createReviewCover } from "./review-cover.ts";
import { createApnsSender, createAppPushSender, http2Transport, loadApnsConfig, type ApnsSender, type ApnsTransport } from "./apns.ts";
import { createActivitySender, createAmbient, openAmbientStore } from "./ambient.ts";
import { createRelayClient, relayUrl, type RelayFetch } from "./push-relay.ts";
import { serveFile, webApi, webStatic } from "./web.ts";
import { CHECK_PATH, createAnywhere, type AnywhereCtl, type TunnelSys } from "./anywhere.ts";
import { createLend } from "./lend.ts";
import { createCuaSetup } from "./cua-setup.ts";
import { callAbility, createDevicesView, publicAddress, qrRows, homeName as savedHomeName, type DeviceProbes, type DevicesView } from "./devices.ts";
import { openSettings, type SettingsStore } from "./settings.ts";
import { createHelpers, HELPER_RETRY_MS, helperItems, helperSaidWords, type Helpers } from "./helpers.ts";
import { createHandoffs } from "./handoffs.ts";
import { createHoldings, HOLDINGS_EVERY_MS, type Holdings } from "./holdings.ts";
import { createCloseLoopRepair } from "./close-loop-repair.ts";
import { isHelperWork } from "@ducter/protocol/src/helpers.ts";
import { helperQuestions } from "@ducter/protocol/src/handoff.ts";
import { createKeeps, keepEndAsk, keepRoundAsk, keepRulesAsk, nextRoundLine, registerKeepTools, type Keeps } from "./keeps.ts";
import { createKeepSpecs, ghSpecReader } from "./keep-specs.ts";
import { createBridgeLink, lastArrivalIn, nmemCall, type NmemCall } from "./bridge-link.ts";
import { connectLinkFrom } from "./mem-cli.ts";
import { createMemGlance } from "./mem-glance.ts";
import { createMemCheck } from "./mem-check.ts";
import { createMemHealth } from "./mem-health.ts";
import { scrub as scrubMem } from "./worker-mem.ts";
import { realMemUpdateSys, runMemPluginUpdate } from "./mem-plugin-update.ts";
import { createMemRelay, homeClaudeMemPlugin, readMemCredential } from "./mem-relay.ts";
import { createWorkingMemory } from "./working-memory.ts";
import { identityIdFor, readMemIdentity } from "./mem-identity.ts";
import { keepSaidAtOnce, keepSaidOnGo, openSaid, type SaidStore } from "./said.ts";
import { openStanding, prFirstLine, type StandingStore } from "./standing.ts";
import { createWriteGoes } from "./write-goes.ts";
import { takeBackAtOnce } from "./mem-takeback.ts";
import { openRules, type RulesStore } from "./rules.ts";
import { openPins, type PinsStore } from "./pins.ts";
import { openApps, type AppsStore } from "./apps.ts";
import { appIconResponse } from "./app-icon.ts";
import { APP_DATA_SCHEMA, createAppFill } from "./app-fill.ts";
import { createLoadout, isRuleHint, registerRuleTools, registerSwitchTool, registerBrainSwitchTool, registerNewTasksTool, type Loadout } from "./loadout.ts";
import { createKindRetry, type KindRetry } from "./kind-retry.ts";
import { createMender } from "./mend.ts";
import { hostAlias } from "./bound.ts";
import { readRepairEvents, repairReport, repairSince, REPAIR_WEEKS_DEFAULT, REPAIR_WEEKS_MAX } from "./mend-week.ts";
import { usageDays } from "./usage-days.ts";
import { openConnections, type ConnectionsStore, type Linker, type OoSource } from "./connections.ts";
import { openSources, type SourcesStore } from "./plugins/source.ts";
import { withSources } from "./plugins/source-broker.ts";
import { callWakes, neverCall, openPhone, type Phone } from "./phone.ts";
import { openOwnPhone } from "./phone-own/index.ts";
import { providerOf } from "./phone-provider.ts";
import { registerConnectionTools } from "./connection-tools.ts";
import { createCalendar, type Calendar } from "./calendar.ts";
import { briefOf, createTaskSources, placeForRepo, type TaskSources, type TaskSourcesDeps } from "./task-sources/index.ts";
import { dayKey } from "./proactive/detect.ts";
import { createChanges, type Changes } from "./changes.ts";
import { createModelCatalog, type ModelCatalog } from "./models.ts";
import { browseFolders, changeDucterFolder, cloneProject, createFoundRepos, ghInstallHome, gitLoginOn, isOldOp, newFolderProject, languageOf, newTaskOptions, openYourTask, type FolderProjects, type GitLoginAction, type GitRun, type NewTaskComputers, type NewTaskInput, type NewTaskResult } from "./newtask.ts";
import { BROWSE_MAX, folderRoots, insideRoots, listFolders, projectRepos, realFs, type BrowseResult } from "@ducter/protocol/src/repos.ts";
import { cloneRepo, type CloneResult } from "@ducter/protocol/src/clone.ts";
import { answerClones, remoteKey, type ClonesAnswer } from "@ducter/protocol/src/clones.ts";
import { folderInfo, projectShortName, realGit as realGitInfo, type FolderInfo } from "@ducter/protocol/src/folder-info.ts";
import { createPlaces, createRepoWhere, type WhereComputer } from "./repo-where.ts";
import { newProjectFolder, type NewFolderResult } from "@ducter/protocol/src/new-folder.ts";
import { createGitLogin, type GitLogin, type GitLoginState } from "@ducter/protocol/src/git-login.ts";
import { createGhInstaller, useOwnTools, type GhInstaller } from "./gh-install.ts";
import { ducterFolder } from "@ducter/protocol/src/ducter-folder.ts";
import { createProjects } from "./projects.ts";
import { createViews } from "./views.ts";
import { createBulk } from "./bulk.ts";
import { createProjectIdentities } from "./project-identity.ts";
import { createTaskGroups, type TaskGroups } from "./task-groups.ts";
import { createOnHandAway } from "./onhand-away.ts";
import { createAsks, type Asks } from "./asks.ts";
import { createSubjects, type Subjects } from "./subjects.ts";
import { createGists, taskGistAsk, type Gists } from "./gists.ts";
import { countsOfTruth, onHandTruth, truthOf } from "./truth.ts";
import { holderIndexOf } from "./holdings.ts";
import { PLAN_SCHEMA } from "./task-sources/handover.ts";
import { createReleaseWatch, type Fetch as ReleaseFetch, type ReleaseWatch } from "./release.ts";
import { createUpdates, type Updates, type UpdatesDeps } from "./updates.ts";
import { createAgentLatest, createAgentUpdates, type AgentUpdates, type AgentUpdatesDeps } from "./agents.ts";
import { createUpdateAll, type UpdateAll } from "./update-all.ts";
import { bundledPiVersion, detectAgent, dimRuntimeAvailable, probeHarnesses, signedInNow } from "./harness-probe.ts";
import { createMemPlugins, type MemPlugins } from "./mem-plugins.ts";
import { checkMemPluginUpdates, inspectMemBridge, inspectMemPlugins, nmemInspectExec } from "@ducter/protocol/src/mem-plugins.ts";
import { realSys, updateHow, writeAlive, type UpdateSys } from "./update.ts";
import { DUCTER_VERSION } from "@ducter/protocol/src/version.ts";
import { createAutofill, type Autofill } from "./saved/index.ts";
import { createKeys } from "./saved/keys.ts";
import { createDeviceSignIn } from "./device-signin.ts";
import { createDucterBrowser, type DucterBrowser, type DucterBrowserOptions } from "./browser/index.ts";
import { createDucterPhone, type DucterPhone, type DucterPhoneOptions } from "./android/index.ts";
import { createHandsets } from "./handset/index.ts";
import { createComputerUse, type ComputerUse, type ComputerUseOptions } from "./computer/index.ts";
import { readSites } from "./browser/sites.ts";
import { createClosing, registerClosingTool } from "./closing.ts";
import { allowanceOf, createAccountUsage } from "./account-usage.ts";
import { probeAccount, realEnvExec } from "./accounts.ts";
import { accountSlots, dropAccount, newAccountSlot } from "@ducter/protocol/src/accounts.ts";
import { createAgentLimits } from "./agent-limits.ts";
import { retireOnOpen } from "./replaces.ts";
import { createLimitWaits } from "./limits.ts";
import { workerProfile } from "./browser/remote.ts";
import { profileName } from "@ducter/protocol/src/browser-profile.ts";
import { createChannels, type ChannelDeps, type Channels } from "./channels/index.ts";
import { homeIdentity, okNonce } from "./home-key.ts";
import { addWay, bookHas, createReach, removeWay, viaOf, type ReachWatch } from "./reach-book.ts";
import { CHALLENGE_PATH, STANDING_PATH } from "@ducter/protocol/src/reach.ts";
import { proveHome } from "@ducter/protocol/src/reach-verify.ts";
import { whichNow } from "@ducter/protocol/src/which.ts";
import { createAgentSetup, installAndWait, realAgentSetupSys } from "./agent-setup.ts";
import { agentSignature, widenAgentPath } from "./agent-path.ts";

declare const DUCTER_COMMIT: string | undefined; // set by packages/cli/build.sh via --define
/** The build this core runs ("dev" from a checkout): /health says it, so Ducter.app can tell a background
 *  Ducter still on the helper it replaced (the app dragged in by hand) and restart it. */
/**
 * D540: model-visible: what every round of a review task hears when the person said reviews go
 * without asking: the fact (where, their words) and the one means (review_report posts at once).
 */
const REVIEW_GO = {
  zh: {
    line: "对方说过 PR 评审不用问、直接发（{where}，原话：「{said}」）。写好的评审都用 review_report 交上来，Ducter 当场发到 GitHub：挑不出问题的，也把结论写在 body 里发出去；一个 PR 这一轮没有新提交但还没发过评审，也照样交（changed 填 true）。不要自己跑 gh pr review，不要把草稿写进报告等别人发，也不要留到下一轮。",
    where: "{orgs} 下的 PR",
    any: "所有 PR",
    sep: "、",
  },
  en: {
    line: 'The person said PR reviews go without asking ({where}; their words: "{said}"). Send every finished review through review_report and Ducter posts it to GitHub at once: when you find nothing to change, the body with your conclusion is the review and goes too; a PR with no new commit this round but no review posted yet goes the same way (changed: true). Never run gh pr review yourself, never leave a draft in a report for someone else to post, never hold it for the next round.',
    where: "PRs in {orgs}",
    any: "every PR",
    sep: ", ",
  },
};

/** D593: the review requests the to-do sources saw, handed to a review round. */
const REVIEW_ASKS = {
  zh: { line: "待办来源 {at} 看到这些 PR 在等对方评审：{refs}。这一轮逐个核对，最新提交上还没有对方评审的都要评审。", sep: "、" },
  en: { line: "At {at} the to-do sources saw these PRs waiting for the person's review: {refs}. Go through each this round: review every one whose latest commit has no review of theirs yet.", sep: ", " },
};
const REVIEW_ASKS_MAX = 20;

/** D394: what a review task's round says (review_report). */
const REVIEW_ROUND_SCHEMA = {
  type: "object",
  properties: {
    prs: {
      type: "array",
      description: "Every pull request waiting on the person this round, reviewed again or not",
      items: {
        type: "object",
        properties: {
          ref: { type: "string", description: "owner/repo#number" },
          title: { type: "string", description: "The PR's title" },
          head: { type: "string", description: "The head commit you looked at (sha)" },
          ci: { type: "string", enum: ["passing", "failing", "pending", "none"], description: "Its checks at that head" },
          changed: { type: "boolean", description: "true: you reviewed it this round (its head moved, it is new, the person asked, or no review of yours is on it at this head yet)" },
          gist: { type: "string", description: "One line in the person's language: what the PR does" },
          mention: { type: "boolean", description: "true when it only mentions or assigns the person and didn't ask for their review" },
          body: { type: "string", description: "Only when changed: the review's own words in the PR's language: your conclusion and what you checked, a few lines. With no notes it is the whole review (nothing to change still gets one)" },
          notes: {
            type: "array",
            description: "Only when changed: your drafted review comments, at most 6",
            items: {
              type: "object",
              properties: { kind: { type: "string", enum: ["problem", "suggestion"] }, path: { type: "string" }, line: { type: "number" }, text: { type: "string" } },
              required: ["kind", "text"],
            },
          },
        },
        required: ["ref", "changed"],
      },
    },
  },
  required: ["prs"],
} as const;

const BUILD = typeof DUCTER_COMMIT === "string" ? DUCTER_COMMIT : "dev";

/** D228: the Go card for a tunnel in the person's own Cloudflare account (D292: zh and en; ko → en). */
const ANYWHERE_ASK = {
  zh: {
    question: "在你的 Cloudflare 账号里建一条通道，把 {hostname} 指到 {name}？以后在哪儿打开 {hostname}，都是这台电脑上的 Ducter。想用别的名字，直接回我。",
    go: "建好它",
  },
  en: {
    question: "Create a tunnel in your Cloudflare account and point {hostname} at {name}? Opening {hostname} anywhere will then reach Ducter on this computer. Want another name? Just reply with it.",
    go: "Set it up",
  },
};

export interface CoreOptions {
  /** D299: the reader of the person's own agents' sessions (Past tasks' 也在这台电脑上). Default:
   *  this computer's, at DUCTER_OUTSIDE_HOME or the home folder; none under `bun test` or with
   *  DUCTER_OUTSIDE=0 (tests never read a real person's sessions). */
  localAgents?: LocalAgents;
  /** D809 test seam: the transcript size from which a handed-over session is carried on from its summary (LARGE_TRANSCRIPT_BYTES). */
  outsideLargeBytes?: number;
  /** D809 demo seam: the home folder the outside sessions' folders are said from (~/…). */
  outsideHome?: string;
  dataDir?: string;
  port?: number; // 0 = random (tests)
  hostname?: string; // default env DUCTER_HOST or 127.0.0.1; anything else is an explicit choice
  persona?: Persona;
  /** D309: more than one partner (tests); D486 default: on unless DUCTER_PARTNERS=off. */
  partners?: boolean;
  clock?: Clock;
  defaultDelayMs?: number;
  /** D233: how long ask_for_key waits in the call for the person (tests); default per harness. */
  keyWaitMs?: number;
  /** D599: how often a one-time-code sign-in's status command runs (tests). */
  deviceCheckMs?: number;
  /**
   * D539 test and eval seams: the home's shelf of kept keys, and how an op is called on a computer
   * ("local" = the home), so fake workers answer keys_has, keys_offer, keys_seal and keys_take.
   */
  keyCopy?: { shelf?: import("@ducter/protocol/src/key-shelf.ts").KeyShelf; call?: import("./key-copy.ts").KeyCall };
  batchMs?: number;
  sweepMs?: number; // how often live device sockets are re-checked for revocation (default 10 s)
  push?: boolean; // send Web Push (default on; env DUCTER_PUSH=off turns it off)
  pushHoldMs?: number;
  pushFetch?: (url: string, init: RequestInit) => Promise<Response>; // tests
  /** Sends to the iPhone app (tests pass a fake; default: <dataDir>/apns.json or DUCTER_APNS_*). */
  apns?: ApnsSender;
  /** Test seam: how the notification relay is called (default fetch to DUCTER_PUSH_RELAY or ducter.ai). */
  relayFetch?: RelayFetch;
  /** D306 test seam: how Live Activity pushes reach Apple with this home's own key. */
  ambientTransport?: ApnsTransport;
  /** Test seams for Your devices and abilities (cua-driver, harness logins, device kind). */
  deviceProbes?: Partial<DeviceProbes>;
  /** D692 (issue #278) test seam: 装 cua-driver's installer (never the real one in tests). */
  cuaSetup?: import("./cua-setup.ts").CuaSetup;
  /** D228: test seam for 从外面连's tunnel (cloudflared, its metrics, the network). */
  anywhereSys?: TunnelSys;
  anywherePollMs?: number;
  /** D293 test seam: how the home checks one of its ways (none in tests: no network). */
  reachCheck?: (url: string) => Promise<boolean>;
  anywhereStartMs?: number;
  anywhereStepWaitMs?: number;
  /** D-PENDING test seam: how a source plugin reaches its host (none in tests: no network). */
  sourceFetch?: import("./plugins/source.ts").SourceFetch;
  /** Test seams for connections: the MCP link, and the oo CLI's config. */
  connectionLinker?: Linker;
  ooSource?: OoSource;
  /** D193 test seams: how OAuth sign-in reaches the server, and ms per second of its poll interval. */
  oauthFetch?: (url: string, init?: RequestInit) => Promise<Response>;
  signInMsPerSec?: number;
  /** Test seam for New task (D128): how newtask.ts runs its repo commands. */
  git?: GitRun;
  /** D197 test seam: the workers as New task and projects see them (names, a folder read there). */
  newTaskComputers?: NewTaskComputers;
  /**
   * D298: the partner's first words. Present: said once when an app opens a fresh conversation
   * (main.ts turns them on); `home` and `env` say whose agents' records to read (tests: a scratch
   * home with fake Claude Code and Codex folders). Absent: no first words.
   */
  firstWords?: { home?: string; env?: Record<string, string | undefined> };
  /** D566 test seams: how `nmem` runs for keeping files in Mem (a fake nmem). */
  memFiles?: Partial<Pick<MemFilesDeps, "run" | "bin">>;
  /** D298 test seams for a pasted key: the network, and which agents this computer can run. */
  keyFetch?: typeof fetch;
  keyCanRun?: (h: HarnessId) => boolean;
  /** D769 test seam: a command on this home's agent PATH, for Plugins' Add an ACP agent (never runs one). */
  agentWhich?: (cmd: string) => string | null;
  /** D440 test seams: putting the agent a key needs on the home (default: D363's install of pi into its tools folder), and its time zone. */
  keyPrepare?: (h: HarnessId) => Promise<boolean>;
  keyTz?: () => string | undefined;
  /** D204 test seam: the home's own Ducter folder and its projects (default: <Ducter folder>/projects here). */
  homeRepos?: () => FolderProjects;
  /** D395 test seam: the home's own clones of a repository, and whether its git can read it (default: this computer's code folders; none in tests). */
  homeClones?: (remote: string, probe: boolean) => Promise<ClonesAnswer>;
  /** D395 test seam: what a folder on the home is (default: git here). */
  homeFolderInfo?: (path: string) => Promise<FolderInfo>;
  /** D476 test seam: the other names the home is called by (default: its host name; none in tests). */
  hostAliases?: string[];
  /** D204 test seam: clone into the home's own Ducter folder (default: git, with this computer's sign-in). */
  cloneHome?: (address: string) => Promise<CloneResult>;
  /** D203 test seam: the home's own subfolders for 找一个文件夹… (default: this computer's home folder). */
  browseHome?: (path: string | undefined) => BrowseResult;
  /** D272 test seam: make a folder in the home's own Ducter folder (default: <Ducter folder>/projects here). */
  newFolderHome?: (name: string) => NewFolderResult;
  /** D272 test seam: the home's own GitHub sign-in (default: this computer's gh). */
  gitLoginHome?: GitLogin;
  /** D345 test seam: puts gh on the home (default: Homebrew or GitHub's own build; tests: none). */
  ghInstaller?: GhInstaller;
  /** D668/D670 (private research, 2026-11-28 §3.6): test seams for a plugin's git, sandbox and curated list. */
  importsPlugins?: Partial<Omit<import("./imports/plugins.ts").PluginOptions, "dataDir" | "now">>;
  /** D741: test seams for `ducter plugin dev`'s folder watch (the wait after a save). */
  pluginDev?: Partial<Omit<import("./plugins/dev.ts").DevLookOptions, "dataDir" | "themes">>;
  /** D673 (private research, 2026-11-28 phase 1): test seams for the theme runtime's git and host range. */
  themePlugins?: Partial<Omit<import("./plugins/theme.ts").ThemeOptions, "dataDir" | "now">>;
  /** D670: the official plugin repository (tests and demos point it at a local fixture). */
  importsOfficialUrl?: string;
  /** D670: the repositories' own git seam (the same fake as the plugins' when not given). */
  importsGit?: import("./imports/plugins.ts").GitExec;
  /** D655 test seam: what the partner may say about a detected source, without a `lody` process. */
  importsOffer?: import("@ducter/protocol/src/internal.ts").ImportSourcesPort;
  /** D341: 待办来源 / To-do sources: the seams (a fake gh, a scratch home for Obsidian's vault list, the look's pace). Tests default to no gh and no vaults. */
  taskSources?: Partial<Pick<TaskSourcesDeps, "ghRun" | "ghEnv" | "home" | "pollMs" | "boundMs" | "quietMs" | "today" | "now">> & { /** D359: the model the pile sorts and pre-reads with (tests, demos: a fake). */ ask?: import("./task-sources/pile.ts").Ask; /** A review's PR state read (tests: a fake; the home: D633's holdings reader). */ prState?: import("./task-sources/handover.ts").HandoverDeps["prState"] };
  /** D202 test seam: each agent's models on each computer (else read from the agents themselves). */
  models?: ModelCatalog;
  /** D148 test seams: the release feed, the update side effects, how this process updates. */
  /** D205: the persona's Bridge connection (bridge-link.ts): tests pass a fake nmem. */
  /** D340: whether this home connects to the person's Mem by itself (default: connectsByItself(dataDir)). */
  bridgeByItself?: boolean;
  bridgeLink?: { run?: NmemCall; env?: Record<string, string | undefined>; exec?: import("./bridge-link.ts").MemExec; sys?: import("./mem-cli.ts").MemSys };
  /** D368: Nowledge Mem's Working Memory, read-only: tests and the eval pass a fake nmem (else bridgeLink's, else none in tests). */
  workingMemory?: { run?: NmemCall; ttlMs?: number };
  /** D569: the partner's judge for Nowledge Mem's asks (tests and demos: a fake; else the cheap model, never in a test). */
  memAdvise?: (prompt: string) => Promise<string>;
  /** D380: the quick web look (tests, the eval and demos: a fake; else one on the agent the partner thinks with). */
  webLook?: import("@ducter/protocol/src/internal.ts").WebLookPort;
  /** D218: seams for the own-number phone (tests and demos: a fake phone, a loopback cable, a fake voice engine). */
  ownNumber?: Partial<import("./phone-own/index.ts").OwnPhoneDeps>;
  update?: { fetch?: ReleaseFetch; sys?: UpdateSys; run?: UpdatesDeps["run"]; how?: import("@ducter/protocol").UpdateHow; version?: string; homeName?: string; execPath?: string; autoEveryMs?: number; graceMs?: number; criticalWaitMs?: number };
  /** D156 test seams: the channels' feed, the agents' updaters, this machine's copies. */
  /** D224 test seams: how often a running plan looks again, and the night's look. */
  updateAll?: { tickMs?: number; nightEveryMs?: number; tz?: string };
  agents?: { fetch?: ReleaseFetch; sys?: UpdateSys; which?: (c: string) => string | null; detect?: AgentUpdatesDeps["detect"]; loggedIn?: AgentUpdatesDeps["loggedIn"]; exists?: (p: string) => boolean; settleMs?: number; autoEveryMs?: number };
  /** D363 test seams: putting agents on the home (default: the real network and npm, never in tests). */
  /** D363 test seams; D518: signedIn (the agent's own check), waitMs and checkMs (how long a sign-in and a pasted code wait). */
  agentSetup?: { sys?: import("./agent-setup.ts").AgentSetupSys; signedIn?: (h: string) => Promise<boolean | "unknown">; waitMs?: number; checkMs?: number };
  /** D169 test seams: the Mem plugin check on the home (default: the real `nmem`, never in tests). */
  /** D393: test seams for the Mem relay (mem-relay.ts): the home's credential, the upstream fetch, the plugin's folder. */
  memRelay?: { credential?: () => import("./mem-relay.ts").MemCredential | undefined; fetch?: typeof fetch; kitDir?: (harness: string) => string | undefined };
  memPlugins?: { inspectLocal?: () => Promise<Record<string, import("@ducter/protocol").MemPluginView> | undefined>; checkUpdates?: () => Promise<Record<string, string> | undefined>; everyMs?: number; now?: () => number; connected?: () => boolean; connectLocal?: (args: string[]) => Promise<{ code: number; out: string; err: string } | undefined>; /** D480: the mailbox look on the home itself (demos, tests; never the real nmem then). */ bridgeLookLocal?: () => Promise<import("@ducter/protocol/src/mem-plugins.ts").MemBridgeLook | undefined>; /** D597: the direct plugin update on the home (tests: a fake; never the real agents then). */ updateLocal?: (harness: string) => Promise<import("@ducter/protocol/src/mem-plugins.ts").MemUpdateRun | undefined> };
  /** D151 test seams for Ducter's own browser (false: none). */
  browser?: false | Partial<Omit<DucterBrowserOptions, "mcp" | "log" | "tasks" | "decisions" | "persona" | "dataDir">>;
  /** D217: Ducter's phone (用手机); false leaves it out (tests). */
  ownPhone?: false | Partial<Omit<DucterPhoneOptions, "mcp" | "log" | "tasks" | "decisions" | "dataDir">>;
  /** D253: test seams for the person's own phone's loan (its timings). */
  handset?: Partial<Pick<import("./handset/index.ts").HandsetsOptions, "callMs" | "beatMs" | "quietMs" | "lostMs" | "graceMs" | "idleMs" | "recordWaitMs" | "recordAskMs" | "endedMs" | "pauseMs">>;
  /** D235: 用电脑 / Use the computer test seams (a fake cua-driver; false leaves it out). */
  computer?: false | Partial<Omit<ComputerUseOptions, "mcp" | "log" | "tasks" | "dataDir">>;
  /** The machine's platform as Devices sees it (tests: "linux"). */
  platform?: string;
  /** Work over time test seams (D112-D114): fake commands, a lower look floor, the judge. */
  /** D511: the cheap model's reading of a Keep's end (tests and demos pass a fake; else the partner's agent's). */
  keeps?: { endAsk?: import("./keeps.ts").KeepEndAsk; roundAsk?: import("./keeps.ts").KeepRoundAsk; rulesAsk?: import("./keeps.ts").KeepRulesAsk; /** D650: the read a testable end runs (a fake in tests). */ endLook?: (ref: string, kind: "pr" | "issue") => Promise<"open" | "merged" | "closed" | undefined>; /** D829 (research/266): how a Keep's file is read (a fake in tests; the home's gh otherwise). */ specRead?: import("./keep-specs.ts").SpecReader; specEveryMs?: number };
  /** D661 (private research, 2026-11-27 §3.3 rule 4): the cheap model's one line per report (tests and demos pass a fake). */
  gists?: { ask?: import("./gists.ts").TaskGistAsk };
  /** D661 demo/test seam: false leaves the old board (no derived truth, no gists), for a before shot. */
  truth?: false;
  /** D522 test seam: the slug writer's model (a fake in tests; else the cheapest model of the partner's agent). */
  branchAsk?: (prompt: string) => Promise<string>;
  work?: { exec?: import("@ducter/protocol/src/checks-run.ts").Exec; /** D429 test seam: the move of a late loop to an awake computer (the real one is task_switch's). */ loopsMove?: import("./loops.ts").LoopWhere["move"]; minEveryMs?: number; judgeMinMs?: number; restartLookMs?: number; ownedEveryMs?: number; /** D633: how often outside things are read from GitHub (0/absent in tests: none). */ holdingsEveryMs?: number; defaultZone?: string; judge?: import("./waiters.ts").Judge; connectionFetch?: (url: string, init: RequestInit) => Promise<Response> };
  /** D165 test seams: the cheap triage and the bar (faked in tests; real ones need the runner's harness), the month's budget. */
  proactive?: { triage?: Triage; judge?: FindJudge; drafter?: import("./proactive/reply.ts").Drafter; spotter?: import("./proactive/wider.ts").Spotter; cross?: import("./proactive/cross.ts").CrossAsk; monthTokens?: number; zone?: string };
  /** D458 test seam: a fake Mem the offers read (the partner sets the real one with setMemLook). */
  memLook?: MemLookPort;
  /** D276 test seams for 聊天软件 / Chat apps: the adapters against fake servers, the outbox's sleep. */
  channels?: Pick<ChannelDeps, "make" | "sleep" | "gapMs" | "openUrl" | "wechat" | "dingtalk" | "wecom">;
}

export interface Core extends CoreApi {
  /** D277: a chat app reaches the person now (a Mac app's iMessage bridge says on). */
  channelUp(via: string): boolean;
  /** D226: the harness and model the partner thinks with now (triage, the bar and the cheap judge use it). */
  brainInUse(): { harness: HarnessId; model?: string };
  log: SqliteLog;
  tasks: CoreRegistry;
  mcp: CoreMcpHub;
  decisions: Decisions;
  living: Living;
  /** D653: one living card per subject (research/244 rules 1 and 8). */
  subjects: Subjects;
  devices: DeviceAuth;
  workers: Workers;
  /** 你的设备和本事 / Your devices and abilities. */
  devicesView: DevicesView;
  waiters: Waiters;
  /** Waiters, until loops and routines (D112-D114). */
  work: Work;
  /** D829 (research/266): Keeps declared in a file (export, adopt, the one-way read). */
  keepSpecs?: import("./keep-specs.ts").KeepSpecs;
  /** D633: open hand-offs' PRs and issues read from GitHub (start, hourly; tests call sweep). */
  holdings: Holdings;
  /** D627: freeze this home for a move, ask how it stands, lift the freeze. */
  move: MoveControl;
  /** D627: the New task path (the freeze refuses it; the app and tests use it). */
  newTask: { open(input: NewTaskInput): Promise<NewTaskResult> };
  /** D599: one-time-code sign-in cards, looked at by their CLI's own check. */
  deviceSignIn: import("./device-signin.ts").DeviceSignIn;
  /** D285, D427: 一直在跑的 / Ongoing (routines and tasks in rounds, their health). */
  ongoing: import("./ongoing.ts").Ongoing;
  push: PushStore;
  pusher: Pusher;
  /** D276: 聊天软件 / Chat apps (channels/). */
  channels: Channels;
  /** The partner's settings (D71). */
  settings: SettingsStore;
  /** D205: the persona's Bridge connection (bridge-link.ts). */
  bridgeLink: import("./bridge-link.ts").BridgeLink;
  /** 你的规则 / Your rules and who does the tasks (D89). */
  rules: RulesStore;
  /** D381: 置顶 / Pinned, at the top of the default conversation. */
  pins: PinsStore;
  /** D405: 小应用 / Apps the partner made for the person (apps.ts). */
  apps: AppsStore;
  /** D379: who does which work, said and never saved as a rule. */
  said: SaidStore;
  /** D413: 不用问我的 / Without asking: what the person said may go without asking. */
  standing: StandingStore;
  loadout: Loadout;
  /** D-PENDING: source plugins, public places Ducter reads (Hacker News). */
  sources: SourcesStore;
  /** The user's connections (D96). */
  connections: ConnectionsStore;
  /** D193: phone calls through the calling connection. */
  phone: Phone;
  /** D218: calls from the owner's own phone and number. */
  ownNumber: import("./phone-own/index.ts").OwnPhone;
  /** D165: what Ducter notices in them, and how it says so. */
  proactive: Proactive;
  /** D222: the person's calendars as one day, and changes behind a Go. */
  calendar: Calendar;
  /** D341: 待办来源 / To-do sources: the person's to-dos in other apps and the tasks bound to them. */
  taskSources: TaskSources;
  /** D360: groups of tasks that are one piece of work, and the members held in line. */
  taskGroups: TaskGroups;
  /** D426: what one message asked for, line by line, under it; and the hold on single lines' successes. */
  asks: Asks;
  /** D299: the sessions the person ran in their own agents here; D376: found and carried on from the conversation. */
  outside: import("./outside.ts").Outside;
  /** D809: 交给 Ducter / Hand it to Ducter: conversations handed over, waiting for them to close where they run. */
  handovers: import("./handovers.ts").Handovers;
  /** D383: 给你做的 / Made for you: what Ducter made, found again by words, kind and time (read from the Log). */
  made: Made;
  /** D566: what Ducter made, kept in the person's Nowledge Mem (on a tap, the partner's word, or the Settings default). */
  memFiles: MemFiles;
  /** D391: 做过的事 / Past tasks for the partner (task_find), and 从这一步重来 / Redo from here (task_fork). */
  past: import("./past.ts").Past;
  /** D609: a hand-off as one record with an owner, keyed by sender + receiver + item. */
  handoffs: import("./handoffs.ts").Handoffs;
  /** D285: the person's marks on tasks (a star, a name; D514: keep the working copy). */
  marks: import("./past.ts").Marks;
  redo: import("./redo.ts").Redo;
  /** What each repo task changed so far (D128). */
  changes: Changes;
  /** D148: updating devices in place, and the newest release. */
  updates: Updates;
  release: ReleaseWatch;
  /** D156: the AI agents' own versions and their updates. */
  agents: AgentUpdates;
  /** D224: 全部更新 / Update all. */
  updateAll: UpdateAll;
  /** D169: Nowledge Mem's plugin in each device's own agents. */
  memPlugins: MemPlugins;
  /** D151: Ducter's own browser. */
  ducterBrowser?: DucterBrowser;
  /** D217: Ducter's phone (用手机). */
  ducterPhone?: DucterPhone;
  /** D238: the person's own phones (用这台手机). */
  handsets: import("./handset/index.ts").Handsets;
  /** D235: 用电脑 / Use the computer. */
  computer?: ComputerUse;
  /** D191: 密码和银行卡 / Passwords & cards (D336; Autofill in code). */
  autofill: Autofill;
  /** D539: keys copied between the person's computers. */
  keyCopy: import("./key-copy.ts").KeyCopy;
  port: number;
  url: string; // ws URL for clients
  /** D673: the looks (Settings › Plugins); D741: the dev look over them. */
  themes: import("./plugins/theme.ts").ThemeRuntime;
  /** issue #343: the person's own local ACP agents (plugins, kind `agent`). */
  pluginAgents: import("./plugins/agent.ts").AgentPluginRuntime;
  setRunner(r: Runner): void;
  /** D228: 从外面连 / From outside (the tunnel and its guided setup). */
  anywhere: AnywhereCtl;
  setPartner(p: Partner): void;
  /** D524: memory is low: drop what can be read again (the outside agents' session records). */
  shedCaches(): void;
  stop(): Promise<void>;
  /** D309: 伙伴们 / Partners. */
  partners: Partners;
  /** D808 (#374): a partner makes a partner: the drawing tasks, their cards and the Add it. */
  partnerDrafts: PartnerDrafts;
  settingTalk: SettingTalk;
  /** #374: validated custom clay figure packs under <dataDir>/figures/. */
  customFigures: CustomFigures;
  /**
   * D312: how another partner's session is made (main.ts: createPartner on its view). Each one
   * starts on its first trigger (or at once when it ran before, so a restart picks up what it
   * was doing) and parks itself when idle, like the default.
   */
  setPartnerFactory(make: PartnerFactory): void;
  /** D312: the core another partner's session runs on (tests, the eval). */
  partnerView(id: string): CoreApi;
  /** D312: another partner's own folder (session state, its Mem identity): <dataDir>/partners/<id>. */
  partnerDir(id: string): string;
  /** D312: its Mem identity, once bound (main.ts binds it when Mem is on). */
  setPartnerMem(id: string, mem: MemIdentity | undefined): void;
  /** D312: the other partners' sessions running now, by id (tests). */
  partnerSessions(): Map<string, Partner>;
  /** D486: another partner's own Mem bundle as identity text (main.ts reads it at its session's start). */
  setPartnerBundle(id: string, text: string | undefined): void;
  /** D538: the Mem client the person's computer rules are mirrored through, while Mem is on (main.ts). */
  setPlacementMem?(c: PlacementMemClient | undefined): void;
  /** D486: removes another partner: its session ends, its conversation stays, its tasks become the default's. */
  removePartner(id: string): { ok: true } | { ok: false; error: PartnerError };
}

/** D312: makes another partner's session on its own view of core. */
export type PartnerFactory = (view: CoreApi, id: string, o: { dir: string; boot: boolean }) => Partner | Promise<Partner>;

export const defaultDataDir = () => process.env.DUCTER_DATA_DIR || join(homedir(), ".ducter");

// #295: the harnesses with an OAR skills reader (research/224 §1: every runtime has skills,
// commands, mcpServers and tools readers; Dim's has no inventory at all). The fallback for the
// partner's / Your skills before the home's probe first reports what is installed.
const SKILL_READER_HARNESSES: readonly string[] = HARNESS_IDS.filter((h) => h !== "dim");

/** D587: a done report made in a turn the person opened with their own words in the task. */
export const directDone = (r: Bodies["report"]): boolean => r.state === "done" && !!r.direct;

/** Events that wake the partner (principle 6): user messages, resolutions, non-progress reports, fired waiters. */
export function triggersPartner(e: LogEvent, decisionFor?: (id: string) => Bodies["decision"] | undefined): boolean {
  if (e.kind === "user_msg") return true;
  // D623: code found what was set up on the day after; the partner says it in its own words.
  if (e.kind === "day_after") return true;
  // D380: a quick web look came back (its answer, or why a browsing task should take it).
  if (e.kind === "web_look") return (e.body as Bodies["web_look"]).state !== "looking";
  // D659 (#257): a staged write's own outcome wakes the partner, never the answer line (which
  // arrives before the write runs). Done, failed and held all carry what actually happened.
  if (e.kind === "connection_call") {
    const c = e.body as Bodies["connection_call"];
    if (!c.staged || !c.decisionId || !["done", "failed", "held"].includes(c.state)) return false;
    return c.wake === "none" ? false : c.wake === "quietDone" ? c.state !== "done" : c.wake === "fail" ? c.state === "failed" : true;
  }
  // D236: a question answered by a reply wakes it through the reply, which says so.
  // D481: a question closed by what happened (by "ended") wakes nobody.
  // D499: one Ducter said Go to for them (by "said") came from the partner's own turn: it wakes nobody.
  // D585: one closed by the person's own words in the task (inTask) wakes nobody: the task heard them.
  // D712: a task's own question answered is carried out by that task; the partner waits for its
  // report and never wakes to speak a pre-Go status of the answer (answer-wake.ts).
  if (e.kind === "decision_resolved") {
    const r = e.body as Bodies["decision_resolved"];
    if (r.write) return false; // the write's outcome (the connection_call) is the wake
    return !r.msgSeq && !r.inTask && r.by !== "ended" && r.by !== "said" && answerWakesPartner(decisionFor?.(r.decisionId));
  }
  // D341: new to-dos in a source the person wants told (or taken under the standing go); a write
  // they said Go to that didn't go through. A to-do closed by someone else while its task runs is a
  // fact the partner judges (research/244 §5.3); one already handled or a finished task logs none.
  if (e.kind === "source_seen") {
    const b = e.body as Bodies["source_seen"];
    // research/244 rule 5: an offer is a card of code's own (Go takes them); the partner is not
    // woken to say a bubble question over it.
    if (b.change === "new" && (b.offered || b.coveredBy)) return false;
    return b.change === "new" || b.change === "closed";
  }
  if (e.kind === "source_write") {
    const w = e.body as Bodies["source_write"];
    return w.state === "failed" && w.by === "go";
  }
  if (e.kind === "waiter") {
    const w = e.body as Bodies["waiter"];
    // A routine's watch starts a run; a task's own check wakes that task, not the partner.
    if (w.routineId) return false;
    // D297: a task waiting on its agent's limit is the task's own wait; the partner hears it only
    // when it matters (no reset time and nobody else to take it), once.
    if (w.limit) return w.state === "armed" && !!w.limit.tell;
    if (w.wakes === "task") return false; // D267: the task's own timer wakes the task
    // D483: a task's own wait that runs out goes back to the task, which decides; the partner hears its report.
    if (w.state === "expired") return !w.taskId;
    // D145: it can no longer come true (a check failed): said once, by the partner.
    if (w.state === "cancelled" && w.unmet && e.origin === "waiter" && !w.taskId) return true;
    return w.state === "fired" && !(w.taskId && (w.check || w.event));
  }
  // An `until` loop that ends (met or stopped short) is said once, by the partner (D113).
  if (e.kind === "until") return (e.body as Bodies["until"]).state !== "on" && (e.body as Bodies["until"]).stop !== "user";
  // A routine Ducter paused by itself (failures, unread, budget) is said once (D114); one that
  // keeps hitting an account error, and then works again, is said once each (D245).
  if (e.kind === "routine") {
    const r = e.body as Bodies["routine"];
    if (r.news) return r.state === "active";
    return r.state === "paused" && r.pausedBy === "system" && r.pauseReason !== "review";
  }
  // D587: a done made in a turn the person opened in the task (direct) wakes nobody: they read it
  // there, the card says it, and an ask it carries is its own card.
  // A progress report wakes it only when it shows files (D746): they reach the conversation only with a turn.
  if (e.kind === "report") return reportMayWake(e.body as Bodies["report"]);
  // D473: a failure Ducter couldn't mend by itself goes to the partner to rethink, with what was tried.
  if (e.kind === "mend") return (e.body as Bodies["mend"]).rung === "rethink";
  // An incoming Bridge message wakes the partner, unless it was set aside or predates Bridge (D170).
  // Ducter's own traffic is not conversation (research/244 §5.2): a helper's reply in a local
  // hand-off thread wakes nobody. A local hand-off itself still wakes the partner to open the
  // helper's task, but that turn says nothing to the person (partner.ts's `internal` turn).
  if (e.kind === "bridge_msg") {
    const b = e.body as Bodies["bridge_msg"];
    if (b.direction !== "in" || b.state) return false;
    return !(b.local && b.inReplyTo);
  }
  // The second switch the same way: the partner offers a rule once (loadout.ts).
  if (isRuleHint(e)) return true;
  // D193: a call that ended on its own (not the owner's hang-up or Not now) is said once.
  if (e.kind === "phone_call") return callWakes(e.body as Bodies["phone_call"]);
  return false;
}

/**
 * No Origin (a native client), or this server's own origin as the browser reached it: the Host
 * itself, or another loopback name for it on the same port (localhost vs 127.0.0.1).
 */
export function sameOriginWs(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin == null) return true;
  try {
    const o = new URL(origin);
    const h = new URL(`http://${req.headers.get("host") ?? ""}`);
    if ((o.protocol !== "http:" && o.protocol !== "https:") || o.pathname !== "/") return false;
    if (o.host === h.host) return true;
    const loop = (n: string) => n === "127.0.0.1" || n === "localhost" || n === "[::1]";
    return loop(o.hostname) && loop(h.hostname) && o.port === h.port;
  } catch {
    return false;
  }
}

function loadSecret(dataDir: string): string {
  const p = join(dataDir, "mcp.secret");
  if (existsSync(p)) return readFileSync(p, "utf8").trim();
  const s = randomBytes(32).toString("base64url");
  writeFileSync(p, s, { mode: 0o600 });
  chmodSync(p, 0o600);
  return s;
}

/** D596: a GitHub clone address's owner and owner/repo, lower case (undefined: not GitHub's shape). */
export function repoOfClone(clone: string): { owner: string; repo: string } | undefined {
  const m = clone.match(/^(?:https?:\/\/github\.com\/|git@github\.com:)?([A-Za-z0-9][\w.-]*)\/([\w.-]+?)(?:\.git)?\/?$/);
  return m ? { owner: m[1]!.toLowerCase(), repo: `${m[1]}/${m[2]}`.toLowerCase() } : undefined;
}

export function startCore(opts: CoreOptions = {}): Core {
  const dataDir = opts.dataDir ?? defaultDataDir();
  // D621: a received home is not switched over. Starting it would put a second Ducter on the
  // same chat apps, routines and Bridge mailbox; the cut-over slice is what clears this marker.
  if (existsSync(join(dataDir, "move-receiving.json"))) throw new Error("this Ducter was received from another computer and has not been switched over yet: keep using the old computer until the switch-over step");
  // Owner-only when we create it: it holds the Log, worktrees, browser profiles, the key file.
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  // An existing dir from an older install (0755/0775) is tightened too, when it is ours.
  try {
    const st = statSync(dataDir);
    if (process.getuid && st.uid === process.getuid() && (st.mode & 0o077) !== 0) chmodSync(dataDir, 0o700);
  } catch {
    /* not ours or not a plain dir: leave it */
  }
  // D102: keys live in <dataDir>/keys.env (0600), read only by the code that passes each one to
  // its harness. Keys an older install left in <dataDir>/env move there, and any a server's unit
  // already loaded from that file leave this process's environment.
  try {
    const moved = migrateKeys(dataDir).moved;
    if (moved.length) console.log(`[ducter] moved ${moved.length} key(s) from ${join(dataDir, "env")} to ${join(dataDir, "keys.env")}`);
    scrubKeysFromEnv(readKeys(dataDir));
  } catch (err) {
    console.warn(`[ducter] could not move keys to keys.env: ${(err as Error).message}`);
  }
  const clock = opts.clock ?? realClock;
  // D627: the work's own clock, which a move freezes without touching a running turn's timers.
  const workClock = new HeldClock(clock);
  let frozen = false;
  const persona = opts.persona ?? { id: "default", name: "Ducter", identity: DEFAULT_IDENTITY };

  const log = openLog({ path: join(dataDir, "ducter.db"), persona: persona.id, clock });
  // D591: every one of Ducter's own looks (judges, second looks, reads, Keep checks) says what it used.
  const lookUsed: LookUsed = (u) => void log.append({ stream: "looks", origin: "system", kind: "look_used", body: u });
  const tasks = createRegistry(log, clock, () => settings.get().quiet?.tz ?? opts.work?.defaultZone);
  let runner: Runner | undefined;
  let partner: Partner | undefined;
  const push = openPushStore(dataDir);
  const settings = openSettings({ dataDir, log, push, persona, memoryPinnedOff: process.env.DUCTER_MEMORY === "off" });
  // D309: the partners on this home (the default is persona; more only in the preview).
  const customFigures = openCustomFigures({ dataDir });
  const partners = openPartners({ dataDir, log, persona, customFigures, ...(opts.partners !== undefined ? { on: opts.partners } : {}) });
  // D312: whose an event is, and where core's own writes to the conversation go: a write that
  // belongs to another partner's task, question, wait, call or routine (or is made while that
  // partner's tool call is handled) lands in that partner's conversation. One partner: as before.
  const isOther = (id: string | undefined) => !!id && id !== DEFAULT_PARTNER && id !== persona.id && partners.has(id);
  // D312/D546: whether a Keep's persona belongs to a partner (absent and a removed partner are the default's).
  const isOf = (p: string | undefined, want: string) => (want === persona.id ? !isOther(p) : p === want);
  /** D631 (#243): the plain name a refusal says for a Keep's owner. */
  const keepOwnerName = (p: string | undefined) => (isOther(p) ? partners.nameOf(p!) : persona.name);
  const whose = createWhose({ log, tasks, isOther });
  /** #407: the conversation a task's words are read in: its partner's (each keeps its own read position). */
  const conversationOfTask = (taskId: string) => channelOf(whose.ofTask(taskId));
  if (partners.on()) {
    const append = log.append.bind(log);
    log.append = ((input: Parameters<typeof append>[0]) => append(whose.route(input))) as typeof log.append;
    log.subscribe(whose.learn);
  }
  let limitsDecorate = (o: OnHand) => o; // D297: set once the limit waits are made (below)
  // D809: conversations handed to Ducter, shown on Tasks as task-less waits (set once made, below).
  let handoversRef: import("./handovers.ts").Handovers | undefined;
  /** D292: the conversation's language now (the setting, else what the person writes in, else English). */
  const langNow = (): LangTag => talkLang(settings, log) ?? "en";
  let workRef: Work | undefined; // set below: until loops hold their tries' done reports (D113)
  let alwaysRef: Always | undefined; // D601: set below, once the standing store and the tasks' owners are
  const decisions = createDecisions({
    log,
    tasks,
    clock,
    // DUCTER_DECISION_DEFAULT_MS: how long a reversible default waits (soak runs and demos use seconds).
    defaultDelayMs: opts.defaultDelayMs ?? (Number(process.env.DUCTER_DECISION_DEFAULT_MS) || undefined),
    delayMs: () => settings.defaultAfterMs(),
    holds: (taskId) => Boolean(workRef?.untils.active(taskId)),
    rests: (taskId) => Boolean(workRef?.waiters.views().some((w) => w.taskId === taskId && w.state === "armed" && (w.check || w.event || w.watch || w.judge || w.wakes === "task"))),
    keeps: (taskId) => Boolean(workRef?.loops.keeps(taskId)),
    dress: (d, step) => alwaysRef?.dress(d, step) ?? {},
    // D780: a task that started from untrusted content: on the person's own Go, Ducter pushes its
    // branch (and opens a draft PR) through its own git, never the task's gated environment.
    takeStep: async (taskId, step) => {
      if (!runner?.pushBranch || !runner.openPr) return "Ducter couldn't push from here right now: nothing went out. Say so in your report.";
      const r = step === "pr_open" ? await runner.openPr(taskId, { ready: false }) : await runner.pushBranch(taskId);
      if (r.ok && step === "pr_open" && r.ref) log.append({ stream: "channel", origin: "system", kind: "job_status", body: { jobId: `pr_${taskId}`, taskId, state: "done", text: `Ducter opened this task's draft PR on the user's Go: ${r.ref}`, act: "open_pr", ref: r.ref } });
      return r.ok ? `Done on the user's Go: ${r.message}${r.ref && step === "pr_open" ? ` ${r.ref}` : ""} Carry on; anything else that goes out still asks the same way.` : `It didn't go out: ${r.message} Say so in your report, or fix it and ask again.`;
    },
    onDecision: async (taskId, text, r) => {
      if (!runner) return console.warn(`[core] no runner: decision for ${taskId} not forwarded`);
      // D284: a Go relayed is Ducter's words, a reply the person's. #363: an answer: nobody hears a
      // throw here, so the runner never loses it (held for the next words, or for its computer) and
      // makes the card true when it can't carry on; the throw that still comes is only logged.
      await runner.send(taskId, text, undefined, forwardFrom(r), undefined, undefined, { answer: true });
    },
  });
  // D815: 说一声就改: what the partner can set by talk, and the floor card's Go, through settings.set.
  const settingTalk = createSettingTalk({ settings, log, decisions: () => decisions, lang: langNow });
  const living = createLiving({ log, tasks, decisions, clock, partnerHears: () => !!partner, ...(partners.on() ? { streamOf: (c: TaskCard) => channelOf(whose.ofTask(c.taskId)) } : {}) });
  const mcpSecret = loadSecret(dataDir);
  const mcp = createMcpHub({ secret: mcpSecret });
  registerCoreTools(mcp, log, tasks, partners.on() ? whose : undefined);
  // D486: make, pass to and rename partners from the conversation; D649: switch in a chat app.
  // D808 (#374): a partner makes a partner: one task draws it, one card offers it, the person's Go adds it.
  const partnerDrafts = createPartnerDrafts({
    dataDir,
    log,
    partners,
    figures: customFigures,
    runner: () => runner as unknown as DraftRunner | undefined,
    mediaPath: (id) => media.path(id),
    decisions: () => decisions,
    lang: langNow,
    now: () => clock.now(),
  });
  if (partners.on()) registerPartnerTool(mcp, { log, partners, now: () => clock.now(), settings, drafts: partnerDrafts });
  mcp.registerWhen(
    "task",
    "partner_draft_check",
    "Check your partner draft (your partner folder: partner.json and figure/) with the partner kit's own checks, read from where you work. folder: the full path of that folder. It says what to fix, or that it checks out; once it does, report done.",
    { type: "object", properties: { folder: { type: "string", description: "The full path of your partner folder" } }, required: ["folder"] },
    async (args, ctx) => {
      if (!ctx.taskId) throw new Error("partner_draft_check requires a task token");
      const r = await partnerDrafts.check(ctx.taskId, String((args as { folder?: unknown })?.folder ?? ""));
      if (!r.ok) return `Not yet. Fix these, then call partner_draft_check again:\n${r.issues.map((i) => `- ${i}`).join("\n")}`;
      const poses = [...r.figure.poses, ...(r.figure.hasClosed ? ["idle_closed"] : [])].join(", ");
      return `It checks out: ${r.blueprint.name}, a ${r.figure.format.toUpperCase()} figure with ${poses}.${r.notes.length ? ` Noted: ${r.notes.join(" ")}` : ""} A pose you didn't draw shows as its idle with that state's mark. Report done now in one short line; Ducter shows the user the card.`;
    },
    (ctx) => partnerDrafts.isDraftTask(ctx.taskId),
  );
  // D312: a task's tool calls carry the partner it is for (its memory_search is that partner's).
  mcp.setTaskPersona((taskId) => {
    const p = whose.ofTask(taskId);
    return p === DEFAULT_PARTNER ? undefined : p;
  });
  const rules = openRules(dataDir);
  // D538: a computer rule names one of the home's computers (checked when the rule is saved).
  registerRuleTools(mcp, rules, { computers: () => whereComputers() });
  // D381: what the person pinned at the top of the conversation.
  const pins = openPins({ dataDir, log });
  // D405: the apps the partner made (the partner frees an app's ask when it answers it).
  const apps = openApps({ dataDir });
  // D379: who does which work, said and never saved: read from the Log and recalled memories; Go keeps it.
  const said = openSaid({ log, rules, dataDir });
  keepSaidOnGo(log, rules);
  // D401: what the person says about who does which work is their rule the moment it lands (before
  // the partner's turn); what they said before this was built is kept now.
  keepSaidAtOnce(log, said);
  // D413: what the person says may go without asking (不用问我的), bounded by where the review routine
  // looks now. D495: the partner records it (without_asking); no code reads their words for it.
  // D499: a go kept for one task ends with it (listed and honoured while the task is open).
  // D596: a pr_open go said with no owners holds where the person's tasks work now (their repos' owners).
  const taskOwners = (): string[] => [...new Set(tasks.list().flatMap((c) => (c.place.kind === "repo" && c.place.clone ? [repoOfClone(c.place.clone)?.owner] : [])).filter((x): x is string => !!x))];
  const standing = openStanding({ log, dataDir, taskOwners, reviewOrgs: () => taskSourcesRef?.pile.reviewOrgs() ?? [], alive: (id) => ((a) => !!a && !["done", "done_claimed", "superseded", "dropped", "failed"].includes(a))(tasks.get(id)?.attention) });
  // D444: 别记这个, said right after the partner noted something, takes it back the moment it lands.
  const takeBack = takeBackAtOnce({ log, undo: (seq) => settings.undo(seq) });
  try {
    const back = said.backfill();
    if (back.length) console.log(`[said] kept ${back.length} rule(s) from what you said earlier: ${back.map((r) => r.text).join(" | ")}`);
  } catch (err) {
    console.warn("[said] couldn't keep earlier sayings:", (err as Error).message);
  }
  // D-PENDING: installed source plugins reach the partner and tasks through the same connection tools.
  const sources = openSources({ dataDir, ...(opts.sourceFetch ? { fetch: opts.sourceFetch } : {}) });
  const connections = withSources(openConnections({ dataDir, log, linker: opts.connectionLinker, oo: opts.ooSource, fetcher: opts.work?.connectionFetch, oauthFetch: opts.oauthFetch, signInMsPerSec: opts.signInMsPerSec, clientName: "Ducter", knownName: (ts) => providerOf(ts)?.name }), sources, log);
  // D659 (#257): a staged connection write is Ducter's to run, for every connection and every
  // partner. The answer only starts it; the written connection_call (done/failed/held, in the
  // conversation that staged it) is both the record and the partner's wake. A process restart never
  // replays a past Go here: only a newly appended resolution starts a run.
  log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    if (!r.write || r.by === "ended") return;
    void connections.runApproved(r.decisionId).catch((err) => console.warn(`[connections] Go on ${r.decisionId}: ${(err as Error).message}`));
  });
  registerConnectionTools(mcp, connections);
  let workersRef: Workers | undefined;
  // D511: 照看 / Looking after: every routine, task in rounds and helper is a Keep (keeps.ts).
  // Declared before the work, because the loop keeper asks it which tasks are a Keep's own rounds
  // (D711: one owner of the cadence; a routine's run task is never a loop of its own).
  let keepsRef: Keeps | undefined;
  let keepSpecsRef: import("./keep-specs.ts").KeepSpecs | undefined;
  // D234, D235: an ability as a worker last said it (its hello, then its abilities frames).
  const workerAbility = (id: string, ability: "phone" | "computer") => workersRef?.online().find((w) => w.deviceId === id)?.hello?.abilities?.find((a) => a.id === ability);
  // D805: the person's own zone, undefined until a client, Settings, or the home's configured
  // default says one. The routine clock waits for it: a server home in UTC must never read
  // 「跟着你的时区」 as UTC. `proactiveRef` is declared later, so reading it during construction
  // throws TDZ and is read as "not known yet".
  const personalZoneNow = (): string | undefined => {
    try {
      return opts.proactive?.zone ?? proactiveRef?.clientZone() ?? settings.get().quiet?.tz ?? opts.work?.defaultZone;
    } catch {
      return opts.proactive?.zone ?? settings.get().quiet?.tz ?? opts.work?.defaultZone;
    }
  };
  const work = createWork({
    log,
    tasks,
    mcp,
    runner: () => runner,
    workers: () => workersRef,
    connections,
    clock: workClock,
    persona: persona.id,
    dataDir,
    exec: opts.work?.exec,
    minEveryMs: opts.work?.minEveryMs,
    ownedEveryMs: opts.work?.ownedEveryMs,
    judgeMinMs: opts.work?.judgeMinMs,
    restartLookMs: opts.work?.restartLookMs,
    defaultZone: opts.work?.defaultZone,
    conversationOf: conversationOfTask, // #407: a routine's reports are read in its partner's conversation
    // D528: the person's zone (theirs from Settings or their device), not the server's clock.
    zone: personalZoneNow,
    lang: () => langNow(),
    // D711: one owner of the cadence. A task that is one round of a Keep's own clock (a
    // routine's run) is never a loop of its own: the loop keeper must not arm a second round.
    roundOf: (taskId) => !!keepsRef?.isRound(taskId),
    // D540: a round's wake carries the person's one-off ask for it (keep_change next_round) and,
    // for a review task, the standing permission to post reviews with its means.
    roundNote: (taskId, l) => {
      const ask = keepsRef?.takeNext(taskId);
      // D593: a Keep's round hears its ask inside the Keep's own words (standing), not twice.
      const kept = !!keepsRef?.standingFor(taskId, l);
      const lines = [ask && !kept ? nextRoundLine(ask, l) : "", reviewGoLine(taskId, l), reviewAsksLine(taskId, l)].filter(Boolean);
      return lines.length ? lines.join("\n\n") : undefined;
    },
    standing: (taskId, l) => ((text, k) => (text && k ? { title: k.name, text } : undefined))(keepsRef?.standingFor(taskId, l), keepsRef?.ofTask(taskId)),
    // D429: the late line names the computer, and offers another awake one (the home first: it is the one keeping time).
    loopsWhere: {
      nameOf: (dev) => (dev === "local" ? computers.homeName() : computers.nameOf(dev)),
      awake(taskId) {
        const c = tasks.get(taskId);
        // A folder lives on its computer; a repo's move pushes its branch, which waits for its own Go (task_switch).
        if (!c || c.place.kind === "folder" || c.place.kind === "repo") return undefined;
        const on = c.place.device && c.place.device !== "local" ? c.place.device : "local";
        if (on !== "local") return { device: "local", name: computers.homeName() };
        const fits = (hs?: { id: string; installed: boolean; loggedIn: boolean }[]) => !hs?.length || hs.some((h) => h.id === c.harness && h.installed && h.loggedIn);
        const w = (workersRef?.list() ?? []).find((x) => x.id !== on && x.online && fits(x.harnesses));
        return w ? { device: w.id, name: w.name } : undefined;
      },
      async move(taskId, device) {
        if (opts.work?.loopsMove) return opts.work.loopsMove(taskId, device);
        const c = tasks.get(taskId);
        if (!c) return { ok: false, message: "I can't find that task." };
        const comps = (await loadout.computers()) ?? [];
        const to = device === "local" ? comps.find((x) => x.home) : comps.find((x) => x.id === device || x.name === device);
        if (!to) return { ok: false, message: "That computer isn't one of this home's any more." };
        return loadout.switchTask(taskId, c.harness, c.model, runner, to.id);
      },
    },
  });
  workRef = work;
  const waiters = work.waiters;
  // D128: what each repo task changed (cached counts), for On hand by project.
  let onHandChanged = () => {};
  const changes = createChanges({ log, tasks, runner: () => runner, onChange: () => onHandChanged() });
  let decorateBrowsing = (o: OnHand) => o; // D190: set once Ducter's browser is made (below)
  // D186: the projects the user added by hand; On hand shows them before their first task.
  // D197: a folder on a worker (the user's Mac, for a home on a server) is read there.
  const computers: NewTaskComputers = opts.newTaskComputers ?? {
    nameOf: (dev) => workersRef?.link(dev)?.name,
    homeName: () => savedHomeName(dataDir) ?? thisComputer(opts.update?.homeName),
    async folderInfo(dev, path, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<import("@ducter/protocol/src/folder-info.ts").FolderInfo>("folderInfo", { path }, ms);
      } catch (err) {
        if ((err as { offline?: boolean }).offline) return "offline";
        if (isOldOp(err)) throw Object.assign(new Error(`${link.name} runs an older Ducter that can't read its folders for this home yet; update it first.`), { old: true });
        throw err;
      }
    },
    // D203: the workers, the repos each one reports, and its folders one level at a time.
    workers: () => (workersRef?.list() ?? []).map((w) => ({ id: w.id, name: w.name, online: w.online })),
    async repos(dev, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<FolderProjects>("repos", {}, ms);
      } catch (err) {
        // D204: an older Ducter without the op says so (the card asks to update it); away or slow: none.
        return isOldOp(err) ? "old" : "offline";
      }
    },
    async browse(dev, path, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<BrowseResult>("browse", path ? { path } : {}, ms);
      } catch (err) {
        if ((err as { offline?: boolean }).offline) return "offline";
        if (isOldOp(err)) return "old";
        throw err;
      }
    },
    // D272: a new folder in that worker's Ducter folder, and its GitHub sign-in, there.
    async newFolder(dev, name, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<NewFolderResult>("newFolder", { name }, ms);
      } catch (err) {
        if ((err as { offline?: boolean }).offline) return "offline";
        if (isOldOp(err)) return "old";
        throw err;
      }
    },
    async gitLogin(dev, action, token, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return { state: "offline" };
      try {
        return await link.call<GitLoginState>("gitLogin", { action, ...(token !== undefined ? { token } : {}) }, ms);
      } catch (err) {
        if ((err as { offline?: boolean }).offline) return { state: "offline" };
        if (isOldOp(err)) return { state: "old" };
        throw err;
      }
    },
    // D204 (the person's choice): that worker moves its own Ducter folder, there.
    async moveFolder(dev, path, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<import("@ducter/protocol/src/folder-move.ts").FolderMoveResult>("moveFolder", { path }, ms);
      } catch (err) {
        if ((err as { offline?: boolean }).offline) return "offline";
        if (isOldOp(err)) return "old";
        throw err;
      }
    },
    // D204: 从 Git 地址加… on that worker: it clones into its own Ducter folder, with its own git.
    async clone(dev, address, ms) {
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<CloneResult>("clone", { address }, ms);
      } catch (err) {
        if ((err as { offline?: boolean }).offline) return "offline";
        if (isOldOp(err)) return "old";
        throw err;
      }
    },
  };
  // D455: the folders this computer lets Ducter look through and add (DUCTER_FOLDER_ROOTS, set here).
  const homeRoots = folderRoots();
  const projects = createProjects({
    dataDir,
    ...(opts.git ? { git: opts.git } : {}),
    onChange: () => onHandChanged(),
    remote: (dev, path) => computers.folderInfo(dev, path, 15_000),
    ...(homeRoots.explicit ? { allowed: (p: string) => insideRoots(p, homeRoots.roots) } : {}),
  });
  // D662 (private research, 2026-11-27 §3.5): 列表's filter + sort + mode, saved with a name on the home.
  const boardViews = createViews({ dataDir, onChange: () => onHandChanged() });
  // D654: one computer, one project key: a place that says the home's name is the home, and a
  // worker's name is its id.
  const canonicalDevice = (dev: string): string => {
    if (!dev || dev === "local") return "local";
    if (sameComputer(dev, computers.homeName())) return "local";
    const w = (computers.workers?.() ?? []).find((x) => x.id === dev || sameComputer(x.name, dev));
    return w?.id ?? dev;
  };
  // D654 (private research, 2026-11-27 §3.2): the project identity, read once per folder per computer.
  const projectIdentities = createProjectIdentities({
    projects,
    deviceKey: canonicalDevice,
    ...(opts.git ? { git: opts.git } : {}),
    remoteFolder: (dev, path) =>
      computers.folderInfo(dev, path, 8_000).then((r) => (r === "offline" ? ("offline" as const) : r.remote ? { remote: r.remote } : {})),
    nameOf: (dev) => (dev === "local" ? computers.homeName() : computers.nameOf(dev) ?? dev),
    changed: () => onHandChanged(),
  });
  // D193: phone calls (the partner drafts; the owner's Go places; Ducter polls and keeps the rails).
  let autofillRef: Autofill | undefined;
  const savedPhone = () => {
    try {
      return autofillRef?.store.secret("me.phone") ?? undefined;
    } catch {
      return undefined;
    }
  };
  const callZone = () => settings.get().quiet?.tz ?? opts.work?.defaultZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  // D218: calls from the owner's own Android phone and SIM, plugged into this home.
  const ownNumber = openOwnPhone({
    dataDir,
    clock,
    where: () => savedHomeName(dataDir) ?? thisComputer(opts.update?.homeName),
    partnerName: () => persona.name,
    savedNumber: savedPhone,
    zone: callZone,
    neverCall,
    // D278: a Linux home is a server (devices.ts's rule): never offered as the place for the phone.
    ...(opts.platform ? { platform: opts.platform } : {}),
    ...(opts.ownNumber ?? {}),
    onChange: () => onHandChanged(), // the live call's row in On hand
  });
  const phone = openPhone({
    own: ownNumber,
    dataDir,
    log,
    connections,
    clock,
    quiet: () => push.settings().quiet,
    zone: () => settings.get().quiet?.tz ?? opts.work?.defaultZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"),
    partnerName: () => persona.name,
    // D208: the owner's saved phone (Your details) is their own number: no callee hours for it.
    ownNumbers: () => {
      try {
        const n = autofillRef?.store.secret("me.phone");
        return n ? [n] : [];
      } catch {
        return [];
      }
    },
    onChange: () => onHandChanged(),
    onCalling: () => devicesView?.changed(), // D199: the home's 打电话
  });
  // D360: groups of tasks that are one piece of work; the later members of a line are held here.
  // D426: the lines one message asked for; a held part that opens takes its lines with it.
  let asksRef: Asks | undefined;
  const taskGroups = createTaskGroups({ dataDir, tasks, runner: () => runner, now: () => clock.now(), changed: () => onHandChanged(), opened: (taskId, bind, group) => taskSourcesRef?.handover?.opened(taskId, bind, group), heldOpened: (key, taskId) => asksRef?.heldOpened(key, taskId), heldFailed: (groupId, key, error, bind) => taskSourcesRef?.handover?.heldFailed(groupId, key, error, bind) });
  log.subscribe((e) => taskGroups.onEvent(e));
  // D454: 移走 / Remove: finished cards and groups the person took off On hand.
  const onHandAway = createOnHandAway({ dataDir, now: () => clock.now(), groupOf: (id) => taskGroups.of(id)?.id, changed: () => onHandChanged() });
  log.subscribe((e) => onHandAway.onEvent(e));
  // D473, D471: a failure or a stop Ducter is mending right now is said so on its card (On hand
  // stands it at work), from the task's own newest event: a repair under way, never the rethink.
  const mendingDecorate = (o: OnHand): OnHand => ({
    ...o,
    tasks: o.tasks.map((c) => {
      if (c.attention !== "failed" && c.attention !== "blocked") return c;
      const last = log.read({ stream: `task:${c.taskId}`, kinds: ["mend", "task_state", "report"], limit: 1 })[0];
      if (last?.kind !== "mend") return c;
      const b = last.body as Bodies["mend"];
      if (b.state !== "going" || b.rung === "rethink" || b.cls === "round") return c;
      return { ...c, mending: { cls: b.cls, ...(b.how ? { how: b.how } : {}), ...(b.name ? { name: b.name } : {}) } };
    }),
  });
  // D498 (D210, D427): a working card says when this turn began (never since the task opened), and a
  // task in rounds carries its rhythm and where its rounds stand, so On hand says it as Ongoing.
  let ongoingRef: import("./ongoing.ts").Ongoing | undefined;
  // D507 (D494): which task is which helper's work (the helper's claim went out naming it), kept as the
  // Log grows, and the first messages each helper took (its week): On hand stands a helper's tasks under it.
  let helpersRef: Helpers | undefined;
  let wsUp = false;
  const helperIndex = { tasks: new Map<string, string>(), ins: [] as { helper: string; at: number }[], questions: new Set<string>() };
  const indexHelper = (e: LogEvent) => {
    if (e.kind !== "bridge_msg") return;
    const b = e.body as Bodies["bridge_msg"];
    if (!b.helper) return;
    if (b.direction === "out" && b.taskId) helperIndex.tasks.set(b.taskId, b.helper);
    // D609: only a question one of the helper's tasks asked makes a reply an answer; a reply under
    // any other old message (its claim, its outcome) is new work.
    if (b.direction === "out" && b.by === "task" && b.taskId && b.messageId && helperIndex.tasks.has(b.taskId)) helperIndex.questions.add(b.messageId);
    if (isHelperWork(b, helperIndex.questions)) helperIndex.ins.push({ helper: b.helper, at: Date.parse(e.ts) });
  };
  for (const e of log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 5000 })) indexHelper(e);
  log.subscribe((e) => {
    if (e.kind !== "bridge_msg") return;
    indexHelper(e);
    onHandChanged();
  });
  // D656, D661 §3.3: a task's sent Bridge message with no answer yet is a named wait that
  // comes back by itself. Indexed from the one Log, the same fact the card's own row reads.
  const bridgeWaits = new Map<string, { who?: string; seq: number }>();
  const bridgeAnswered = new Set<string>();
  const indexBridgeWait = (e: LogEvent) => {
    if (e.kind !== "bridge_msg") return;
    const b = e.body as Bodies["bridge_msg"];
    if (b.direction === "in" && b.inReplyTo) bridgeAnswered.add(b.inReplyTo);
    if (b.direction !== "out" || b.by !== "task" || !b.taskId || !b.messageId || b.state !== "sent" || bridgeAnswered.has(b.messageId)) return;
    const prev = bridgeWaits.get(b.taskId);
    if (!prev || e.seq > prev.seq) bridgeWaits.set(b.taskId, { ...(b.to || b.agent ? { who: b.to || b.agent } : {}), seq: e.seq });
  };
  for (const e of log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 5000 })) indexBridgeWait(e);
  log.subscribe(indexBridgeWait);
  /** D507: what each helper keeps now (the one model: On hand's sheet reads it, a helper's app will too). */
  const helperItemsOf = (id: string) => helperItems(id, { tasksOf: () => helperIndex.tasks, card: (t) => tasks.get(t) });
  const helperHolds = (taskId: string): boolean => {
    const id = helperIndex.tasks.get(taskId);
    return !!id && helperItemsOf(id).some((x) => x.taskId === taskId);
  };
  const helperWorks = (): HelperWork[] => (helpersRef?.views(helperCount) ?? []).filter((h) => h.state === "on").map((h) => ({ ...h, items: helperItemsOf(h.id) }));
  const helpersDecorate = (o: OnHand): OnHand => {
    const hs = helpersRef?.list() ?? [];
    if (!hs.length) return o;
    const name = new Map(hs.map((h) => [h.id, h.name]));
    const on = helperWorks();
    return {
      ...o,
      tasks: o.tasks.map((c) => {
        const id = helperIndex.tasks.get(c.taskId);
        return id && name.has(id) ? { ...c, helper: { id, name: name.get(id)! } } : c;
      }),
      ...(on.length ? { helpers: on } : {}),
    };
  };
  // D511: 看守中 / Looking after: each Keep its own sheet, and every task it owns names it.
  const keepsDecorate = (o: OnHand): OnHand => {
    const ks = keepsRef;
    if (!ks) return o;
    // D546: every partner's Keeps (D24: one On hand), each sheet carrying its own persona.
    const others = partners.on() ? partners.list().map((p) => p.id).filter((id) => isOther(id)) : [];
    const sheets = [persona.id, ...others].flatMap((id) => ks.sheets(id));
    if (!sheets.length) return o;
    const of = new Map<string, { id: string; name: string }>();
    for (const s of sheets) for (const t of s.taskIds) of.set(t, { id: s.id, name: s.title });
    return { ...o, tasks: o.tasks.map((c) => (of.has(c.taskId) ? { ...c, keep: of.get(c.taskId)! } : c)), keeps: sheets };
  };
  const turnsDecorate = (o: OnHand): OnHand => ({
    ...o,
    tasks: o.tasks.map((c) => {
      const loop = work.loops.get(c.taskId);
      const rounds = loop && loop.state !== "ended" ? ongoingRef?.rounds(c.taskId) : undefined;
      let turnAt: string | undefined;
      if (c.attention === "working" || c.attention === "queued") {
        for (const e of log.read({ stream: `task:${c.taskId}`, kinds: ["task_state"], limit: 12 }).reverse()) {
          const a = (e.body as Bodies["task_state"]).attention;
          if (a !== "working" && a !== "queued") break;
          turnAt = e.ts;
        }
      }
      return rounds || turnAt ? { ...c, ...(rounds ? { rounds } : {}), ...(turnAt ? { turnAt } : {}) } : c;
    }),
  });
  // D521: each task's background work, from its Log (its agent's background shells, subagents, watches, jobs).
  const backgroundIndex = createBackgroundIndex(log);
  log.subscribe((e) => {
    if (backgroundIndex.onEvent(e)) onHandChanged();
  });
  // D661 (private research, 2026-11-27 §3.3): the one state every surface reads, derived from the decorated
  // snapshot's facts. One holder per repo#n first: a PR appears once, under the Keep item that holds
  // it, else the task that opened it, else the hand-off; the others are attributes on that row.
  const truthDecorate = (o: OnHand): OnHand => {
    const holder = holderIndexOf(o.tasks, o.keeps ?? []);
    const withHolders = o.tasks.map((c) => {
      const h = holder.byTask.get(c.taskId);
      if (!h) return c;
      return h.holder
        ? { ...c, ...(h.attrs.length ? { holders: h.attrs } : {}) }
        : { ...c, heldUnder: { ref: h.ref, taskId: h.taskId } };
    });
    const tasksWithHeld = withHolders.map((c) => (c.heldUnder ? c : c));
    const keepItems = new Map<string, import("@ducter/protocol").KeepItem>();
    for (const k of o.keeps ?? []) for (const it of k.items ?? []) keepItems.set(it.taskId, it);
    const truth = onHandTruth({
      now: clock.now(),
      day: dayKey(clock.now(), zone()),
      tasks: tasksWithHeld,
      ...(o.keeps?.length ? { keeps: o.keeps.map((k) => ({ id: k.id, title: k.title, life: k.life, ...(k.pausedWhy ? { pausedWhy: k.pausedWhy } : {}), ...(k.pausedBy ? { pausedBy: k.pausedBy } : {}), ...(k.routineId ? { routineId: k.routineId } : {}), ...(k.projectKey ? { projectKey: k.projectKey } : {}), ...(k.persona ? { persona: k.persona } : {}), items: k.items })) } : {}),
      // D312, D650: a partner-level ask (the partner's own question, a Keep's stall or a routine
      // paused by Ducter) needs the same person, through the same function. A task's own decision
      // is already its card's question; only the task-less ones are added here.
      asks: [
        ...(o.asks ?? []).map((a) => ({ persona: a.persona, decisionId: a.decisionId, question: a.question, at: a.at })),
        ...decisions
          .openIds()
          .map((id) => decisions.get(id))
          .filter((d): d is NonNullable<typeof d> => !!d && !d.taskId && !d.offer)
          .map((d) => ({ persona: "default", decisionId: d.decisionId, question: d.question, at: d.defaultAt ?? new Date(clock.now()).toISOString(), ...(d.keep?.id ? { keepId: d.keep.id } : {}), ...(d.keep?.title ? { title: d.keep.title } : {}), ...(d.routineId ? { routineId: d.routineId } : {}) })),
      ],
      ...(o.calls?.length ? { calls: o.calls.map((c) => ({ callId: c.callId, state: c.state, ...(c.plan?.name ? { name: c.plan.name } : {}) })) } : {}),
      waiters: o.waiters.map((w) => ({ waiterId: w.waiterId, ...(w.taskId ? { taskId: w.taskId } : {}), ...(w.reason ? { reason: w.reason } : {}), state: w.state, ...(w.persona ? { persona: w.persona } : {}) })),
      waiterOf: (id) => o.waiters.find((w) => w.taskId === id && w.state === "armed"),
      bridgeOf: (id) => bridgeWaits.get(id),
      subjectOf: (id) => subjects.cardOf(id),
      keepItemOf: (id) => keepItems.get(id),
      mendingOf: (id) => !!o.tasks.find((c) => c.taskId === id)?.mending,
      asOf: log.head(),
    });
    const byTask = new Map(truth.needsYou.concat(truth.working, truth.waiting, truth.stopped, truth.done, truth.failed).filter((x) => x.taskId).map((x) => [x.taskId!, x]));
    const tasks = withHolders.map((c) => {
      const it = byTask.get(c.taskId);
      if (!it) {
        // A row held under another (or a never-started task): its card still carries the derived
        // state, so opening it anywhere says the same thing.
        const t = truthOf({
          now: clock.now(),
          card: c,
          ...(o.waiters.find((w) => w.taskId === c.taskId && w.state === "armed") ? { waiter: o.waiters.find((w) => w.taskId === c.taskId && w.state === "armed")! } : {}),
          ...(keepItems.get(c.taskId) ? { keepItem: keepItems.get(c.taskId)! } : {}),
          ...(bridgeWaits.get(c.taskId) ? { bridge: bridgeWaits.get(c.taskId) } : {}),
          ...(subjects.cardOf(c.taskId) ? { subject: subjects.cardOf(c.taskId) } : {}),
          ...(c.mending ? { mending: true } : {}),
        });
        return { ...c, truth: t };
      }
      const t = { state: it.state, ...(it.needs ? { needs: it.needs } : {}), ...(it.waitsFor ? { waitsFor: it.waitsFor } : {}), ...(it.wait ? { wait: it.wait } : {}), ...(it.since ? { since: it.since } : {}) };
      return { ...c, truth: t };
    });
    return { ...o, tasks, truth, counts: countsOfTruth(truth) };
  };
  tasks.setDecorator((o0) => {
    const awayIds = onHandAway.tasks();
    const o = awayIds.length ? { ...o0, tasks: o0.tasks.filter((c) => !onHandAway.isTask(c.taskId)), away: awayIds } : o0;
    const base = backgroundIndex.decorate(keepsDecorate(helpersDecorate(turnsDecorate(mendingDecorate(decorateBrowsing(changes.decorate(limitsDecorate(((x: OnHand) => handoversRef?.decorate(x) ?? x)(work.decorate(o))))))))));
    const added = projects.list();
    // D654 (private research, 2026-11-27 §3.2): the project decorator sees the folders added by hand too, so a
    // project with no task yet is a row (and the partner's project_change can find its key).
    const on = projectIdentities.decorate(added.length ? { ...base, projects: added } : base);
    const calls = phone.calls();
    // D312: every partner's own open questions, so On hand lists another partner's (a client leaves out the one it shows).
    const asks: PartnerAsk[] = partners.questions();
    const groups = taskGroups.list().filter((g) => !onHandAway.isGroup(g.id));
    // D481: every question open at the home, as of now: the one source of truth every client closes its stale cards by.
    const openAsks = { ids: decisions.openIds(), asOf: log.head() };
    const savedViews = boardViews.list();
    const final = { ...on, ...(added.length ? { projects: added } : {}), ...(calls.length ? { calls } : {}), ...(asks.length ? { asks } : {}), ...(groups.length ? { groups } : {}), ...(savedViews.length ? { views: savedViews } : {}), openAsks };
    return opts.truth === false ? final : truthDecorate(final);
  });
  if (opts.work?.judge) work.setJudge(opts.work.judge);

  let proactiveRef: Proactive | undefined;
  // D388: `ducter proactive replay`, one at a time (set once the engine and its sources exist).
  let weekRef: (n?: number) => import("@ducter/protocol").WeekReport = () => {
    throw new Error("not ready yet");
  };
  let replayRef: ((o: { days?: number; web?: boolean }) => Promise<import("@ducter/protocol").ReplayReport>) | undefined;
  let calendarRef: Calendar | undefined;
  let taskSourcesRef: TaskSources | undefined;
  // D624: a small app can still be filled by a task's app_data; no board is offered.
  let isReview: (taskId: string) => boolean = () => false;
  /** D540: the standing permission to post reviews, as a fact with its means, for a review task (or nothing). */
  function reviewAsksLine(taskId: string, l: LangTag): string {
    if (!isReview(taskId)) return "";
    const r = taskSourcesRef?.reviewAsks?.();
    if (!r?.items.length) return "";
    const w = words(REVIEW_ASKS, l);
    const at = r.at ? new Intl.DateTimeFormat(l.startsWith("zh") ? "zh-CN" : "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, ...(zone() ? { timeZone: zone() } : {}) }).format(new Date(r.at)) : "";
    return fill(w.line, { at, refs: r.items.slice(0, REVIEW_ASKS_MAX).map((i) => i.url ?? i.ref).join(w.sep) });
  }
  function reviewGoLine(taskId: string, l: LangTag): string {
    if (!isReview(taskId)) return "";
    const s = standing.list().find((x) => x.action === "pr_review" && !x.taskId);
    if (!s) return "";
    const w = words(REVIEW_GO, l);
    const where = s.orgs?.length ? fill(w.where, { orgs: s.orgs.join(w.sep) }) : w.any;
    return fill(w.line, { where, said: s.text.slice(0, 200) });
  }
  const appFill = createAppFill({
    apps,
    persona: () => persona.id,
    keepOf: (id) => {
      const k = keepsRef?.ofTask(id);
      return k ? { id: k.id, title: k.name } : undefined;
    },
    tasksOfKeep: (keepId) =>
      (keepsRef?.sheets(persona.id).find((k) => k.id === keepId)?.taskIds ?? []).map((taskId) => ({ id: taskId, title: tasks.get(taskId)?.title ?? taskId })),
    tell: (id, text) => void runner?.send(id, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${id} about its app:`, (e as Error).message)),
  });
  // D612: the apps this task may fill: its own, or one its Keep's rounds fill.
  const appFor = (taskId: string) => {
    const keep = keepsRef?.ofTask(taskId);
    return [...apps.byTask(taskId), ...(keep ? apps.byKeep(keep.id) : [])].filter((m) => !m.kind);
  };
  // D407: a task given an app writes its data (never its file), once a round.
  mcp.registerWhen(
    "task",
    "app_data",
    "Write this round's results into the person's small app you were given (its id came in a [Ducter] message): set {key: whole JSON value}, null removes a key. Data only; the app's look is the person's. Once a round, then wait_for the next; a round that only updated the app needs no report_to_main.",
    APP_DATA_SCHEMA,
    async (args, ctx) => {
      if (!ctx.taskId) throw new Error("app_data requires a task token");
      const a = args as { app?: unknown; set?: unknown };
      // D479: the keys come as JSON text (a schema every model family can hold).
      let set: Record<string, unknown>;
      try {
        set = jsonArg(a.set, "set") ?? {};
      } catch (err) {
        return { ok: false, error: (err as Error).message };
      }
      const r = apps.fill(String(a.app ?? ""), ctx.taskId, set);
      return r.ok ? `Kept: ${r.keys.join(", ")}. Every device with the app open shows it now. Now wait_for the next round and end your turn.` : r.error;
    },
    (ctx) => !!ctx.taskId && appFor(ctx.taskId).length > 0,
  );
  // D276: 聊天软件 / Chat apps: the person's own Telegram bot and Slack app, more windows on this
  // one conversation (channels/hub.ts). Their quiet hours and "notifications off" are push's.
  const channels = createChannels({
    dataDir,
    log,
    decisions,
    always: (id) => alwaysRef?.tap(id) ?? { ok: false, error: "Open it in Ducter" },
    media: { put: (b, o) => media.put(b, o), path: (id) => media.path(id) },
    clock,
    quiet: () => push.settings().quiet,
    notifyOff: () => push.settings().off === true,
    // D292: the conversation's language, else this computer's (nothing said yet).
    lang: () => talkLang(settings, log) ?? normalizeTag(Intl.DateTimeFormat().resolvedOptions().locale) ?? "en",
    personaName: () => persona.name,
    // D516: every partner in the one thread of each chat app (the bot is the default's).
    partners: () => (partners.on() ? partners.list().map((p) => ({ id: p.id, name: p.name })) : []),
    // D531: each partner's own name and face where the chat app shows a sender per message (Slack).
    face: (id) => {
      const p = partners.get(id) ?? partners.get(DEFAULT_PARTNER);
      return p ? { name: p.name, look: p.look } : undefined;
    },
    openUrl: opts.channels?.openUrl ?? (() => {
      const v = anywhereRef?.view();
      return v?.state === "on" && v.hostname ? `https://${v.hostname}/` : undefined;
    }),
    ...(opts.channels?.make ? { make: opts.channels.make } : {}),
    ...(opts.channels?.sleep ? { sleep: opts.channels.sleep } : {}),
    ...(opts.channels?.gapMs !== undefined ? { gapMs: opts.channels.gapMs } : {}),
    ...(opts.channels?.wechat ? { wechat: opts.channels.wechat } : {}),
    ...(opts.channels?.dingtalk ? { dingtalk: opts.channels.dingtalk } : {}),
    ...(opts.channels?.wecom ? { wecom: opts.channels.wecom } : {}),
  });
  const early: LogEvent[] = []; // triggers that arrive before the partner is wired
  const trigger = (e: LogEvent) => {
    try {
      // #268: the turn runs as the default partner, never as another partner whose tool call
      // happened to wake it: AsyncLocalStorage would route its lines into that partner's conversation.
      actAs(undefined, () => partner!.onTrigger(e));
    } catch (err) {
      console.error(`[core] partner.onTrigger failed on ${e.kind}#${e.seq}:`, err);
    }
  };
  // D312: the other partners' sessions, each started on its first trigger (others.ts below).
  const sessions = new Map<string, Partner>();
  const starting = new Map<string, LogEvent[]>(); // triggers that came while its session was being made
  let factory: PartnerFactory | undefined;
  const views = new Map<string, CoreApi>();
  const partnerDir = (id: string) => join(dataDir, "partners", id);
  /** D486: removes another partner: its session ends; its conversation stays in the Log; its tasks and routines are the default's now. */
  const removeOther = (id: string): { ok: true } | { ok: false; error: PartnerError } => {
    const r = partners.remove(id);
    if (!r.ok) return r;
    const p = sessions.get(id) as (Partner & { close?: () => Promise<void> | void }) | undefined;
    sessions.delete(id);
    views.delete(id);
    bundleOf.delete(id);
    void Promise.resolve(p?.close?.()).catch((err) => console.warn(`[core] closing partner ${id}:`, (err as Error).message));
    return { ok: true };
  };
  const startOther = (id: string, boot: boolean) => {
    if (!factory || sessions.has(id) || starting.has(id)) return;
    starting.set(id, []);
    void Promise.resolve()
      .then(() => factory!(viewOf(id), id, { dir: partnerDir(id), boot }))
      .then((p) => {
        sessions.set(id, p);
        for (const e of starting.get(id) ?? []) triggerOther(id, e);
      })
      .catch((err) => console.error(`[core] couldn't start partner ${id}:`, err))
      .finally(() => starting.delete(id));
  };
  const triggerOther = (id: string, e: LogEvent) => {
    const p = sessions.get(id);
    if (!p) {
      const q = starting.get(id);
      if (q) return void (q.length < 100 && q.push(e));
      if (!factory) return; // no way to answer yet (a stub home): its conversation is kept
      startOther(id, false);
      return void starting.get(id)?.push(e);
    }
    try {
      // #268: its turn runs as itself, not as whoever caused the wake (a pass from the default).
      actAs(id, () => p.onTrigger(asSeenBy(id, e)));
    } catch (err) {
      console.error(`[core] partner ${id} onTrigger failed on ${e.kind}#${e.seq}:`, err);
    }
  };
  const wake = (e: LogEvent) => {
    // D312: another partner's conversation, task, wait or routine wakes that partner, never the default.
    const who = partners.on() ? whose.ofEvent(e) : DEFAULT_PARTNER;
    if (who !== DEFAULT_PARTNER) return triggerOther(who, e);
    if (isOtherChannel(e.stream)) return;
    if (partner) trigger(e);
    else if (early.length < 100) early.push(e);
  };
  // D372: an errand's failed report that Ducter answers by retrying it on the smartest (set below).
  let kindRetryRef: KindRetry | undefined;
  // D426: before the wake below, so a report's lines are counted before it decides to hold it.
  const asks = createAsks({ log, tasks, release: (evs) => evs.forEach((e) => wake(e)) });
  asksRef = asks;
  log.subscribe((e) => asks.onEvent(e));
  // D653 (research/244 rules 1 and 8): one living card per subject, and who speaks. The card
  // is kept before the wake below decides, so a repeated done/progress only revises it.
  let handoffsForSubjects: ReturnType<typeof createHandoffs> | undefined;
  const subjects = createSubjects({ log, tasks, handoffs: () => handoffsForSubjects });
  log.subscribe((e) => subjects.onEvent(e));
  // D661 (private research, 2026-11-27 §3.3 rule 4): one cheap-model line per report for the task's row. The
  // asker is set once the runner exists (below); until then reports wait in its queue.
  const gists: Gists = createGists({ log, ...(opts.gists?.ask ? { ask: opts.gists.ask } : {}) });
  log.subscribe((e) => gists.onEvent(e));
  const unsubscribePartner = log.subscribe((e) => {
    if (!triggersPartner(e, (id) => decisions.get(id)) || (e.kind === "report" && !subjects.shouldWake(e)) || !asks.wakes(e) || !work.wakes(e) || (proactiveRef && !proactiveRef.wakes(e)) || (calendarRef && !calendarRef.wakes(e)) || (taskSourcesRef && !taskSourcesRef.wakes(e)) || (kindRetryRef && !kindRetryRef.wakes(e)) || !appFill.wakes(e)) return;
    wake(e);
  });

  // D191: 密码和银行卡 / Passwords & cards (D336; Autofill in code): saved sign-ins, cards and details, filled by reference in Ducter's browser.
  const autofill = createAutofill({ dataDir, persona: persona.id, mcp, log, tasks: tasks as never, ...(opts.platform ? { platform: opts.platform } : {}) });
  autofillRef = autofill;
  // D233: 密钥 / Keys a task asks the person for. No key value ever enters the Log: every event's
  // body is scrubbed of them on the way in (a command that printed one shows dots everywhere).
  // D539: keys copied between the person's computers on their Go; a task's ask_for_key looks there too.
  const keyWait = (h: string) => opts.keyWaitMs ?? MCP_CALL_WAIT[h as HarnessId]?.value ?? 50_000;
  const keyCopy = createKeyCopy({
    dataDir,
    log,
    decisions,
    tasks,
    mcp,
    workers: () => workersRef,
    homeName: () => computers.homeName(),
    computers: () => computers.workers?.() ?? [],
    lang: () => langNow(),
    waitMs: keyWait,
    ...(opts.keyCopy?.shelf ? { shelf: opts.keyCopy.shelf } : {}),
    ...(opts.keyCopy?.call ? { call: opts.keyCopy.call } : {}),
  });
  const keys = createKeys({ dataDir, mcp, log, decisions, store: autofill.store, tasks, copy: keyCopy, ...(opts.keyWaitMs !== undefined ? { waitMs: () => opts.keyWaitMs! } : {}) });
  autofill.keys = keys;
  // D599: 用一次性码登录 / a sign-in with a one-time code: the card with Open and Copy, settled by the CLI's own check.
  const deviceSignIn = createDeviceSignIn({ log, mcp, decisions, tasks, look: (spec, taskId) => work.look(spec, taskId), ...(opts.keyWaitMs !== undefined ? { waitMs: () => opts.keyWaitMs! } : {}), ...(opts.deviceCheckMs !== undefined ? { everyMs: opts.deviceCheckMs } : {}) });
  {
    const append = log.append.bind(log);
    log.append = ((input: Parameters<typeof log.append>[0]) => append({ ...input, body: keys.scrub(input.body) })) as typeof log.append;
  }
  // D436: the media store is made further down; the browser keeps the checkout picture through this.
  const mediaRef: { store?: ReturnType<typeof createMediaStore> } = {};
  // D151: Ducter's own browser (a server's 上网): its tools are listed only for tasks attached to it.
  const browser =
    opts.browser === false
      ? undefined
      : createDucterBrowser({ dataDir, mcp, log, tasks, decisions, persona: persona.id, device: () => thisComputer(opts.update?.homeName), ...(opts.platform ? { platform: opts.platform } : {}), lang: () => { const l = settings.get().language; return intlLocale(l === "auto" ? undefined : l); }, workers: () => workersRef, workerBrowserVersion: (id) => workersRef?.online().find((w) => w.deviceId === id)?.hello?.abilities?.find((a) => a.id === "web")?.detail, scrub: (t) => autofill.scrub(t), wants: (taskId, brief, needs) => { const open = log.read({ stream: `task:${taskId}`, fromSeq: 0, limit: 1, kinds: ["task_open"] })[0]?.body as { brief?: string; needs?: TaskNeeds } | undefined; return !!(needs ?? open?.needs)?.buy || autofill.wants(brief !== undefined ? { brief } : open); }, mayPay: (taskId, site) => autofill.fill?.mayPay(taskId, site) ?? false, media: () => mediaRef.store, signInElsewhere: (taskId, site) => loadout.signInElsewhere(taskId, site, runner), chromeSites: { has: (site) => !!settings.get().chromeSites?.includes(site), add: (site) => settings.rememberChrome(site) }, tell: (taskId, text) => runner?.send(taskId, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${taskId} the browser is back:`, (e as Error).message)), ...(opts.browser ?? {}) });
  if (browser) autofill.attachBrowser(browser.host);
  if (browser) decorateBrowsing = (o) => browser.decorate(o);
  // D238: 用这台手机 / Use this phone: the person's own Android phones, through the Ducter app on each.
  let deviceAuthRef: { list(): { id: string; name: string; kind: string }[] } | undefined;
  const handsets = createHandsets({
    dataDir,
    log,
    tasks,
    deviceName: (id) => deviceAuthRef?.list().find((d) => d.id === id && d.kind === "client")?.name,
    interrupt: (taskId) => runner?.interrupt(taskId) ?? Promise.resolve(),
    // The pill speaks the language of the lines the home sends it (zh and en tables; ko → en).
    language: () => { const l = settings.get().language; return l === "auto" ? undefined : pickTag(l, ["zh", "en"]); },
    tell: (taskId, text) => runner?.send(taskId, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${taskId} about the phone:`, (e as Error).message)),
    ...(opts.handset ?? {}),
  });
  // D217: Ducter's phone (an Android emulator on a Mac), on this computer's card as 用手机.
  const ownPhone =
    opts.ownPhone === false
      ? undefined
      : createDucterPhone({ dataDir, mcp, log, tasks, decisions, deviceName: () => savedHomeName(dataDir) ?? thisComputer(opts.update?.homeName), ...(opts.platform ? { platform: opts.platform } : {}), tell: (taskId, text) => runner?.send(taskId, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${taskId} the phone is back:`, (e as Error).message)), workers: () => (workersRef ? { link: (d) => workersRef!.link(d), ability: (id) => workerAbility(id, "phone") } : undefined), handsets: () => handsets, ...(opts.ownPhone ?? {}) });
  if (ownPhone) {
    const before = decorateBrowsing;
    decorateBrowsing = (o) => ownPhone.decorate(before(o));
  }
  // D235: 用电脑 / Use the computer: a task in a Mac app uses the person's apps on the Mac it runs on.
  const computer =
    opts.computer === false
      ? undefined
      : createComputerUse({
          dataDir,
          mcp,
          log,
          tasks,
          ...(opts.platform ? { platform: opts.platform } : {}),
          workers: () => (workersRef ? { link: (d) => workersRef!.link(d), ability: (id) => workerAbility(id, "computer") } : undefined),
          interrupt: (taskId) => runner?.interrupt(taskId) ?? Promise.resolve(),
          tell: (taskId, text) => runner?.send(taskId, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${taskId} it was stopped:`, (e as Error).message)),
          // Tests with fake device probes never ask the real cua-driver.
          ...(opts.deviceProbes ? { perms: async () => undefined, ...(opts.deviceProbes.cua ? { cua: opts.deviceProbes.cua } : {}) } : {}),
          ...(opts.computer ?? {}),
        });
  if (computer) {
    const before = decorateBrowsing;
    decorateBrowsing = (o) => computer.decorate(before(o));
  }
  let devicesView: DevicesView | undefined;
  // D692 (issue #278): 装 cua-driver from the 用电脑 card. Its progress rides the devices
  // frame; when it ends the abilities are probed again, so the card moves on to the two switches.
  const cuaSetup =
    opts.cuaSetup ??
    createCuaSetup({
      ...(opts.platform ? { platform: opts.platform } : {}),
      onChange: () => {
        devicesView?.refresh();
        devicesView?.changed();
      },
    });
  // D157: the sites Ducter's own browser on each computer is signed in to (the ranking prefers the
  // computer where the user already signed in, over their Chrome: least access that does the job).
  const sitesOn = (deviceId: string) => {
    const p = profileName(persona.id);
    try {
      return readSites(dataDir, deviceId === "local" ? p : workerProfile(deviceId, p)).map((s) => s.site);
    } catch {
      return [];
    }
  };
  // D202: each agent's models on each computer: the home's through the runner's harness port, a
  // worker's through its `models` op (an older worker can't say: the card keeps the tier table).
  const modelCatalog =
    opts.models ??
    createModelCatalog({
      async read(device, harness) {
        if (device === "local") return runner?.harness.models?.(harness);
        const link = workersRef?.link(device);
        if (!link?.online()) return undefined;
        const r = await link.call<ListedModel[] | null>("models", { harness }, 20_000).catch(() => null);
        return Array.isArray(r) ? r : undefined;
      },
      // D352: the home's agents' versions as last probed: an updated agent's list is read again at once.
      version: (device, harness) => (device === "local" ? devicesView?.harnessesNow()?.find((h) => h.harness === harness)?.version : undefined),
    });
  const loadout = createLoadout({ log, tasks, settings, rules, said, devices: () => devicesView, sites: sitesOn, models: modelCatalog, handset: () => handsets.any(), handsetOffer: () => handsets.offer(),
    // D770 (#361): another partner's own task default, only while it has partners (D486).
    partnerTasks: (persona) => {
      const p = persona && partners.on() ? partners.get(persona) : undefined;
      return p?.taskAgent ? { name: p.name, agent: p.taskAgent } : undefined;
    },
    // D503: the partner's own account, as last read, is kept for the partner when another way to the same model exists.
    // D536: and every agent another partner thinks with of its own.
    reserve: () => {
      const hs = new Set<string>([effectiveBrain(settings.get().brain, settings.brainChosen(), devicesView?.harnessesNow()).harness]);
      for (const p of partners.list()) if (p.brain) hs.add(p.brain.harness);
      return [...hs].map((h) => { const usage = accountUsage.peek(h)?.usage; return { harness: h, ...(usage ? { usage } : {}) }; });
    },
    limitsNow: () => agentLimits.now(),
  });
  // D157: 我要合电脑了 / Move before closing: one decision for a computer.
  const closing = createClosing({ log, tasks, loadout, runner: () => runner });
  registerClosingTool(mcp, closing, langNow);
  // D352: the partner's 换成 … / "use … for this": a task's model, effort or agent, as the person said it.
  registerSwitchTool(mcp, { loadout, tasks, models: modelCatalog, runner: () => runner });
  // D390: 用 astra 跟我聊 / "switch yourself to Opus": what the partner itself thinks with.
  registerBrainSwitchTool(mcp, { settings, models: modelCatalog, home: () => devicesView?.harnessesNow(), partners });
  // D372: an errand on a fast tier that fails or stalls carries on on the smartest, once.
  kindRetryRef = createKindRetry({ log, loadout, runner: () => runner, retell: wake });
  log.subscribe((e) => kindRetryRef?.onEvent(e));
  // D473: a task that couldn't start, or stopped without a report, is mended by Ducter first:
  // retried or its place repaired within budgets, then handed to the partner to rethink.
  const mender = createMender({ log, tasks, places: () => { try { return api.places; } catch { return undefined; } }, runner: () => runner, clock, taken: (e) => !!kindRetryRef?.took(e) });
  log.subscribe((e) => mender.onEvent(e));
  // D293: the home's own key pair (made before the Bridge link: D324 names its connection with it).
  const identity = homeIdentity(dataDir);
  // D205: Settings › 伙伴's one-tap Bridge connection for the persona, run by the home's nmem.
  // D340: only the person's own home connects to their Mem by itself; a scratch, demo or test home waits to be asked.
  const byItself = opts.bridgeByItself ?? connectsByItself(dataDir);
  const bridgeLink = createBridgeLink({
    dataDir,
    byItself: () => byItself,
    // D369: the partner's word that Mem must sort out its mailbox, said on the connected pane.
    trouble: () => settings.bridgeTrouble(),
    identity: () => (settings.memMissing() ? undefined : persona.mem?.agentId),
    // D225: before Mem is in, the row still offers to put it in; connect names the persona's own id.
    fallbackIdentity: () => identityIdFor(persona.id),
    // Tests never reach the machine's real nmem (or Mem): without a fake one injected, the row is off.
    memoryOn: () => settings.get().memory && process.env.DUCTER_MEMORY !== "off" && (process.env.NODE_ENV !== "test" || !!opts.bridgeLink?.run),
    home: () => computers.homeName(),
    // D324: the home's key (D293) names its connection, so Mem's list says which computer holds each one.
    homeFp: () => identity.fp,
    // D757 (research/258 item 3): when the last message arrived — the Log's newest incoming
    // `bridge_msg`, read-only; the views say it in words and the health check reports it.
    lastArrival: () => lastArrivalIn(log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 200 })),
    ...(opts.bridgeLink ?? {}),
  });
  bridgeLink.onChange(() => settings.bridgeChanged());
  // D494: 帮手 / Helpers: named addresses of the person's in Bridge, owned by this home (helpers.json).
  // Their addresses are made while the home's Bridge is connected; a scratch home (byItself false) waits too.
  const helpers = createHelpers({
    dataDir,
    link: () => (bridgeLink.context() ? bridgeLink : undefined),
    partnerName: () => persona.name || "Ducter",
    home: () => computers.homeName(),
    // D507: the partner's creation reply said the address was being made: when it is ready (or Mem
    // refused the name) the person hears it once, in the conversation, as the partner's own line.
    say: (h, how) => log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: helperSaidWords(langNow(), h, how) } }),
  });
  helpersRef = helpers;
  helpers.onChange(() => settings.bridgeChanged());
  helpers.onChange(() => onHandChanged());
  bridgeLink.onChange(() => void helpers.tick());
  bridgeLink.onMemReady(() => void helpers.tick());
  const helperTimer = setInterval(() => void helpers.tick(), HELPER_RETRY_MS);
  // D609: one record per hand-off item, all doors through it. The partner sets the way back to an
  // agent in its Space; a task gets it by the runner's send.
  const handoffs = createHandoffs({
    log,
    helper: (id) => helpersRef?.get(id),
    now: () => clock.now(),
    lang: () => langNow(),
    taskTitle: (id) => tasks.get(id)?.title,
    tellTask: async (taskId, text) => {
      const c = tasks.get(taskId);
      if (!c) return false;
      if (["done", "failed", "dropped", "superseded"].includes(c.attention)) {
        log.append({ persona: c.persona, stream: `task:${taskId}`, origin: "system", kind: "task_event", body: { taskId, role: "system", from: "ducter", text } });
        return true;
      }
      if (!runner) return false;
      await runner.send(taskId, text, undefined, "partner");
      return true;
    },
    onChange: () => onHandChanged(),
    // D628: an issue hand-off settles when GitHub says the issue is closed (a merged PR is
    // the usual way); the look runs only for an issue a helper was handed.
    ...(process.env.NODE_ENV === "test"
      ? {}
      : {
          issueState: async (ref: string) => {
            const [repo, n] = ref.split("#");
            if (!repo || !n) return undefined;
            const r = await work.look({ argv: ["gh", "api", `repos/${repo}/issues/${n}`, "--jq", "{state: .state, reason: .state_reason}"], succeedWhen: { path: "state", equals: "closed" } }, "");
            if (!r.ok) return undefined;
            try {
              const j = JSON.parse(r.output ?? "") as { state?: string };
              return j.state === "closed" ? "closed" : undefined;
            } catch {
              return undefined;
            }
          },
        }),
  });
  // D653: the subject cards read the hand-off records lazily (this one is made after them).
  handoffsForSubjects = handoffs;
  // D633: one settle path for everything Ducter holds about an outside thing (a task, a
  // hand-off, a Keep's item and a wait). Its own looks (owned_news) and a new hand-off settle at
  // once; GitHub is read on start and hourly for the rest. Tests enable the read with holdingsEveryMs.
  const holdings = createHoldings({
    log,
    tasks,
    handoffs,
    waiters: work.waiters,
    loops: work.loops,
    look: (spec, taskId) => work.look(spec, taskId),
    keeps: () => keepsRef,
    clock: workClock,
    ...(opts.work?.holdingsEveryMs !== undefined ? { everyMs: opts.work.holdingsEveryMs } : process.env.NODE_ENV === "test" ? {} : { everyMs: HOLDINGS_EVERY_MS }),
  });
  // D633: the first start of this version repairs hel's stale 在做 / 等结果 cards once (a
  // marker file), logged on each task; absent in ordinary unit tests unless enabled.
  const closeLoopRepair = createCloseLoopRepair({ dataDir, log, tasks, waiters: work.waiters, loops: work.loops, holdings, onChange: () => onHandChanged() });
  // DUCTER_CLOSE_LOOP_REPAIR=0 is a demo's seam to draw the old board; never a person's setting.
  if (process.env.DUCTER_CLOSE_LOOP_REPAIR !== "0" && (opts.work?.holdingsEveryMs !== undefined || process.env.NODE_ENV !== "test")) void closeLoopRepair.run().catch((err) => console.warn(`[core] the close-loop repair failed: ${(err as Error).message}`));
  // D628: a task that wakes anyway after its hand-off's ref ended hears the truth once.
  work.setSettledNote((taskId, lang) => holdings.noteFor(taskId, lang));
  /** D494: a helper's work on hand (its tasks it still holds, D507) and what it took in the last 7 days, from the Log. */
  const helperCount = (id: string) => {
    const since = Date.now() - 7 * 86_400_000;
    const week = helperIndex.ins.filter((x) => x.helper === id && x.at >= since).length;
    const open = [...helperIndex.tasks].filter(([t, h]) => h === id && helperHolds(t)).length;
    return { open, week };
  };
  (helperTimer as { unref?: () => void }).unref?.();
  // D295: a glance at Mem itself for Settings › 记忆 (its count, what other AI tools saved), gated like the row.
  const memGlance = createMemGlance({
    run: opts.bridgeLink?.run ?? nmemCall({ env: opts.bridgeLink?.env }),
    on: () => settings.get().memory && process.env.DUCTER_MEMORY !== "off" && process.env.DUCTER_BRIDGE !== "0" && !settings.memMissing() && (process.env.NODE_ENV !== "test" || !!opts.bridgeLink?.run),
    changed: () => settings.bridgeChanged(),
    // D710: the glance's and the pasts' TTL follow the home's clock (a demo's fake one included).
    now: () => clock.now(),
  });
  settings.setGlance(() => memGlance.get(), memGlance);
  // D465: what Mem would like the person to settle, and the rules on, for the same page, gated like the glance.
  const memCheck = createMemCheck({
    run: opts.bridgeLink?.run ?? nmemCall({ env: opts.bridgeLink?.env }),
    on: () => settings.get().memory && process.env.DUCTER_MEMORY !== "off" && process.env.DUCTER_BRIDGE !== "0" && !settings.memMissing() && (process.env.NODE_ENV !== "test" || !!opts.bridgeLink?.run),
    changed: () => settings.bridgeChanged(),
    // D569: the partner's suggestion for each ask, on its cheap model, judged from Mem's own facts.
    advise: opts.memAdvise ?? (process.env.NODE_ENV === "test" ? undefined : async (prompt) => (await createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: () => brainInUse(), dataDir, cheap: true, dir: "judge", timeoutMs: 60_000, system: "You answer with one line of JSON and nothing else. You never use tools." })(prompt)).text),
    lang: () => langNow(),
  });
  settings.setCheck(() => memCheck.get(), (id, answer) => memCheck.answer(id, answer));
  // D375: Mem's own health on the home (its doctor) for the same page's Nowledge Mem head, gated like the glance.
  const memHealth = createMemHealth({
    run: opts.bridgeLink?.run ?? nmemCall({ env: opts.bridgeLink?.env }),
    on: () => settings.get().memory && process.env.DUCTER_MEMORY !== "off" && process.env.DUCTER_BRIDGE !== "0" && !settings.memMissing() && (process.env.NODE_ENV !== "test" || !!opts.bridgeLink?.run),
    agents: async () => ((await devicesView?.frame())?.devices ?? []).find((x) => x.home)?.harnesses.filter((h) => h.installed).map((h) => h.harness) ?? [],
    changed: () => settings.bridgeChanged(),
  });
  settings.setHealth(() => memHealth.get());
  // D368: the person's Working Memory (their day's focus in Mem), for the partner's L4 and the morning note; gated like the glance.
  const wmRun = opts.workingMemory?.run ?? opts.bridgeLink?.run;
  const workingMemory = createWorkingMemory({
    run: wmRun ?? nmemCall({ env: opts.bridgeLink?.env }),
    on: () => settings.get().memory && process.env.DUCTER_MEMORY !== "off" && !settings.memMissing() && (process.env.NODE_ENV !== "test" || !!wmRun),
    space: () => persona.mem?.space,
    now: () => clock.now(),
    today: () => dayKey(clock.now(), zone()),
    ...(opts.workingMemory?.ttlMs !== undefined ? { ttlMs: opts.workingMemory.ttlMs } : {}),
  });
  // D206: pictures and files, content-addressed on the home (media.ts).
  const media = createMediaStore(dataDir);
  mediaRef.store = media;
  // D293: its ways to be reached (the address book, reach-book.ts); the home's own key is made above.
  let reachRef: ReachWatch | undefined;
  const waysFrame = () => ({ t: "ways" as const, ways: reachRef?.ways() ?? [], key: identity.key, fp: identity.fp });
  // D288: each agent's account usage limits on the home, read by the agent itself and kept current by its sessions.
  const accountUsage = createAccountUsage({ read: async (h) => (await runner?.harness.accountUsage?.(h)) ?? { why: "unsupported" } });
  // D297: a task whose agent hits its usage limit waits for the reset (or is handed on) and carries on.
  // D503: first the same agent and model another way (another account on another computer), from every agent's limits as last known.
  const limitWaits = createLimitWaits({ log, tasks, waiters: work.waiters, loadout, settings, usage: accountUsage, runner: () => runner, clock, limitsNow: () => agentLimits.now(), homeAgents: () => devicesView?.harnessesNow() as ReturnType<NonNullable<Parameters<typeof createLimitWaits>[0]["homeAgents"]>> });
  limitsDecorate = (o) => ({ ...o, waiters: o.waiters.map((w) => limitWaits.decorate(w)) });
  // D478: each agent's limit per computer, a fact in the partner's world line (agent-limits.ts).
  const agentLimits = createAgentLimits({ log, tasks, waiters: () => work.waiters.views(), usage: accountUsage, home: () => devicesView?.harnessesNow(), clock });
  // D435: the partner's own agent, held after a turn failed on it; another signed-in agent answers meanwhile.
  const brainHold = createBrainHold({ log, clock, base: () => effectiveBrain(settings.get().brain, settings.brainChosen(), devicesView?.harnessesNow()).harness as HarnessId, home: () => devicesView?.harnessesNow(), rules: () => rules.list(), usage: accountUsage,
    // D446: tasks on the home waiting for their agent's reset share the partner's account there.
    waits: () =>
      work.waiters
        .views()
        .filter((w) => w.state === "armed" && w.limit && w.taskId && ((tasks.get(w.taskId)?.place as { device?: string } | undefined)?.device ?? "local") === "local")
        .map((w) => ({ harness: w.limit!.harness, ...(w.at ? { at: w.at } : {}), resetKnown: w.limit!.resetKnown })),
  });
  const workFrames: typeof work.frames = { ...work.frames, waiter: (id, action) => handoversRef?.act(id, action) ?? limitWaits.act(id, action) ?? (action === "handoff" ? Promise.resolve(false) : work.frames.waiter(id, action)) };
  // D388: the pages the last noticed call rested on (a holder: the Core is a copy of api).
  const noticedSources: { links?: { label: string; url: string }[]; whys?: { text: string; why: string }[] } = {};
  // D449: a free key's day: known, spent on what the person sees first, its reset said truly.
  const freeBudget = createFreeBudget({ dataDir, clock, log, brain: () => settings.get().brain, taskHarness: (id) => tasks.get(id)?.harness, lang: langNow });
  // D437: another AI's one look before a result goes out: its agent is the home's, its turn tool-less.
  const freshLook = createFreshLook({
    log,
    tasks,
    rules: () => rules.list(),
    home: () => devicesView?.harnessesNow(),
    ask: (who, prompt) => createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: () => who, dataDir, cheap: false, dir: "fresh-look", timeoutMs: 120_000, system: "You answer with one line of JSON and nothing else. You never use tools." })(prompt),
    diff: async (id) => {
      const r = runner;
      return r?.workbench ? diffFromWorkbench((req) => r.workbench!(id, req)) : undefined;
    },
    send: (id, text) => (runner ? runner.send(id, text, "queue", "ducter") : Promise.reject(new Error("no runner yet"))),
    off: () => (process.env.DUCTER_FRESH_LOOK ?? process.env.DUCTER_SECOND_LOOK) === "off",
    // D449: on a free key a result's look is skipped; an outward Go's still gets one until the day runs low.
    frugal: (by, what) => freeBudget.frugal(by.harness) && (what === "code" || freeBudget.low()),
    onFrugal: () => void freeBudget.lookSkipped(),
  });
  // D439: a document to send is checked page by page before it reaches the person; the pages are
  // drawn into the task's own evidence folder when it works on this computer.
  const docCheck = createDocCheck({
    log,
    path: (id) => media.path(id),
    picturesDir: (id, open) => {
      const dev = open?.place && "device" in open.place ? open.place.device : undefined;
      return !dev || dev === "local" ? join(dataDir, "evidence", id, "pages") : undefined;
    },
    off: () => process.env.DUCTER_DOC_CHECK === "off",
    // D449: a task on the free key: the pages are checked, never sent back for another round.
    codeOnly: (id) => freeBudget.frugal(tasks.get(id)?.harness ?? ""),
  });
  // D655 (private research, 2026-11-28): Settings › 导入 / Import. The reader runs only when the pane, Past's
  // offer or a run asks; a look at startup costs one `lody workspace list` (the index only).
  const themeRuntime = createThemeRuntime({ dataDir, now: () => clock.now(), ...opts.themePlugins });
  // issue #343: the person's own local ACP agents live in the one plugin ledger beside looks and
  // importers. They are recorded at install and run only after the person's Go (plugins/agent.ts).
  const agentPlugins = createAgentPlugins({ dataDir, now: () => clock.now() });
  const pluginAgents = agentPlugins;
  // D772: an ACP agent added, turned on or off, or removed is a tile on the home's card at once.
  agentPlugins.onChange(() => {
    devicesView?.refresh();
    devicesView?.changed();
  });
  // D741: `ducter plugin dev` wears a local look over the active one, nothing installed.
  const pluginDev = createDevLook({ dataDir, themes: themeRuntime, ...opts.pluginDev });
  const importSources = createImportSources({
    log,
    tasks,
    dataDir,
    persona: persona.id,
    now: () => clock.now(),
    zone: () => settings.get().quiet?.tz ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"),
    theme: themeRuntime,
    ...(opts.importsPlugins ? { plugins: createPluginRuntime({ dataDir, now: () => clock.now(), ...opts.importsPlugins }) } : {}),
    ...(opts.importsOfficialUrl ? { officialUrl: opts.importsOfficialUrl } : {}),
    ...(opts.importsGit ? { git: opts.importsGit } : {}),
  });
  const api = { log, tasks, mcp, persona, dataDir, frozen: () => frozen, importSources: opts.importsOffer ? () => opts.importsOffer! : () => importSources, settings, connections, phone, bodies: loadout, said, standing, spine: log.spine, bridgeLink, helpers, handoffs, media, limits: accountUsage, workingMemory, pins, apps, noticedSources, brainHold, freeBudget, freshLook, takenBackFrom: (seq: number) => takeBack.heardFrom(seq), takenBackSettled: (seq: number) => takeBack.settled(seq), docCheck: (id: string, body: Bodies["report"]) => docCheck.check(id, body), ...(opts.branchAsk ? { branchAsk: opts.branchAsk } : {}), ...(browser ? { browser: browser.port } : {}) } as CoreApi;
  // D654 (private research, 2026-11-27 §3.2): a place's project identity, the one derivation every surface reads.
  api.projectKeyFor = async (place) => {
    const id = await projectIdentities.read(place);
    const path = place.kind === "repo" ? place.repoPath : place.kind === "folder" ? place.path : "";
    const name = id.remote ? projectShortName(id.remote) : basename(path.replace(/\/+$/, ""));
    return { key: id.key, name: id.key ? name || id.key : "", ...(id.remote ? { remote: id.remote } : {}) };
  };
  work.routines.setProjectOf?.((place) => api.projectKeyFor!(place).then((p) => (p.key ? { key: p.key, name: p.name } : undefined)));
  // #371: the partner's task_send mode end goes through the one end every door uses (D633).
  api.endTask = (id, reason) => work.endTask(id, reason);
  api.projectChange = (change) => {
    const r = projects.change(change);
    return r.ok ? { ok: true, changed: change } : r;
  };
  api.projectList = () => tasks.onHand().projectList ?? [];
  api.views = () => boardViews.list();
  api.viewSave = (view, remove) => {
    if (remove) return boardViews.remove(view.id);
    const r = boardViews.save(view);
    return r.ok ? { ok: true, views: r.views } : r;
  };
  // D312: with more than one partner, the default partner keeps to its own too, and a task's
  // brief and Mem identity are those of the partner it is for.
  const memOf = new Map<string, MemIdentity | undefined>();
  const otherMem = (id: string) => {
    if (!memOf.has(id)) memOf.set(id, process.env.DUCTER_MEMORY === "off" ? undefined : readMemIdentity(partnerDir(id)));
    return memOf.get(id);
  };
  if (partners.on()) api.mine = { event: (e) => whose.ofEvent(e) === DEFAULT_PARTNER, task: (c) => whose.ofTask(c.taskId) === DEFAULT_PARTNER };
  api.personaFor = (id) => (isOther(id) ? { name: partners.nameOf(id), ...(otherMem(id!) ? { mem: otherMem(id!) } : {}) } : { name: persona.name, ...(persona.mem ? { mem: persona.mem } : {}) });
  // A task's memory is recalled by the partner it is for (each partner's own Mem client).
  const taskMemOf = new Map<string, TaskMemoryPort>();
  let defaultTaskMemory: TaskMemoryPort | undefined;
  const taskMemory: TaskMemoryPort = {
    on: () => defaultTaskMemory?.on() ?? [...taskMemOf.values()].some((p) => p.on()),
    recall: (w) => (isOther(w.persona) ? taskMemOf.get(w.persona) : defaultTaskMemory)?.recall(w) ?? Promise.resolve(undefined),
  };
  Object.defineProperty(api, "taskMemory", {
    enumerable: true,
    get: () => (defaultTaskMemory || taskMemOf.size ? taskMemory : undefined),
    set: (p: TaskMemoryPort | undefined) => void (defaultTaskMemory = p),
  });
  // D458: the default partner's own read of Mem (memory_search's path), for the morning's offers; read-only.
  let memLookRef: MemLookPort | undefined = opts.memLook;
  api.setMemLook = (m) => void (memLookRef = m ?? opts.memLook);
  // D486: who the person's partners are, for every partner's [partners] line (the view sets `me`).
  if (partners.on()) api.partnersNow = () => ({ me: DEFAULT_PARTNER, list: partners.list() });
  // D486: another partner's own Mem bundle (the person's profile, its own rules), read at its session's start.
  const bundleOf = new Map<string, string>();
  /** The L1 identity of another partner: its own name, what it looks after, that the person has others, and its own Mem bundle. */
  const identityOf = (id: string) => {
    const me = partners.get(id);
    const name = me?.name ?? partners.nameOf(id);
    const others = partners.list().filter((p) => p.id !== id).map((p) => p.name);
    const base = otherIdentity(name, others, me?.about, me?.profile);
    const bundle = bundleOf.get(id);
    return bundle ? `${base}\n\n${bundle}` : base;
  };
  function viewOf(id: string): CoreApi {
    let v = views.get(id);
    if (!v) {
      v = partnerView({
        core: api,
        id,
        whose,
        mcp,
        name: () => partners.nameOf(id),
        identity: () => identityOf(id),
        mem: () => otherMem(id),
        activity: { set: (a) => ws.setActivity(a, id) },
        setTaskMemory: (p) => (p ? taskMemOf.set(id, p) : taskMemOf.delete(id)),
        // D536: what it thinks with, when the person gave it its own.
        brain: () => partners.get(id)?.brain,
      });
      views.set(id, v);
    }
    return v;
  }
  // D150: the one helper (brain.ts) the runner and the settings frame share.
  api.partnerFallback = () => {
    // D435: its own agent held, the next that can answer does (none: it waits, the drain holds the messages).
    const held = brainHold.now();
    if (held?.to) return { harness: held.to };
    const e = effectiveBrain(settings.get().brain, settings.brainChosen(), devicesView?.harnessesNow());
    return e.why ? { harness: e.harness } : undefined;
  };
  /** D226: what the partner thinks with now: the fallback (D150) when it applies, else the setting. */
  const brainInUse = (): { harness: HarnessId; model?: string } => api.partnerFallback?.() ?? settings.get().brain;
  // D380: a quick web look runs on the agent the partner thinks with, holding only its web tools.
  api.webLook = opts.webLook ?? createWebLook({ harness: () => runner?.harness, pick: brainInUse, dataDir });
  // 开一个任务 / New task (D128): the one opening path the card and `ducter task` share.
  // D204: the home's own Ducter folder (~/ducter, or <dataDir>/ducter for a Ducter with a data
  // folder of its own) and the projects in it; clones go there with this computer's own git.
  const homeFolderNow = () => ducterFolder({ dataDir });
  const homeFolder = () => homeFolderNow().path;
  const found = createFoundRepos({ computers, home: opts.homeRepos ?? (() => ({ folder: homeFolder(), why: homeFolderNow().why, repos: projectRepos(realFs.real(join(homeFolder(), "projects"))) })) });
  const cloneHome = opts.cloneHome ?? ((address: string) => cloneRepo(address, { dataDir }));
  // D272: a new folder in the home's own Ducter folder, and the home's own GitHub sign-in.
  const newFolderHome = opts.newFolderHome ?? ((name: string) => newProjectFolder(name, { dataDir }));
  const gitLoginHome = opts.gitLoginHome ?? createGitLogin();
  // D345: gh Ducter put in its own folder is first on its PATH (its gh calls and every task's).
  useOwnTools(dataDir);
  const ghInstaller = opts.ghInstaller ?? (process.env.NODE_ENV === "test" ? { plan: () => undefined, install: async () => ({ ok: false as const, how: "release" as const, where: "", reason: "unsupported" as const, message: "not in tests" }) } : createGhInstaller({ dataDir }));
  const newTaskDeps = { log, tasks, runner: () => runner, persona, dataDir, loadout, settings, routines: work.routines, untils: work.untils, projects, computers, models: modelCatalog, found, cloneHome, newFolderHome, gitLoginHome, ghInstaller, held: () => frozen, browseHome: opts.browseHome ?? ((p: string | undefined) => listFolders(p, homedir(), realFs, BROWSE_MAX, homeRoots.roots)), ...(opts.git ? { git: opts.git } : {}) };
  // D395: where a repository task works, from the repository itself: every computer is asked
  // which clones of it it has (the home here, a worker by its clones op), the best one wins, and
  // with none anywhere it is cloned where git can read it. task_open checks its place with it first.
  const whereTesting = process.env.NODE_ENV === "test";
  const homeClones =
    opts.homeClones ??
    ((remote: string, probe: boolean) =>
      whereTesting ? Promise.resolve({ clones: [], canRead: false }) : answerClones({ remote, probe }, { home: homedir(), ducterProjects: join(homeFolder(), "projects") }));
  const whereComputers = (): WhereComputer[] => {
    const online = new Map((workersRef?.online() ?? []).map((w) => [w.deviceId, w] as const));
    const away = workersRef?.away();
    const platform = opts.platform ?? process.platform;
    const homeServer = platform === "linux";
    return [
      // D476: the home's host name is a name the person calls it by ("hel").
      { id: "local", name: computers.homeName(), home: true, online: true, build: homeServer ? 0 : 2, aliases: opts.hostAliases ?? (whereTesting ? [] : hostAlias()), os: platform },
      // The same computers New task and the hand-over sheet list (their workers, away ones too).
      ...(computers.workers?.() ?? []).map((w) => {
        const hello = online.get(w.id)?.hello ?? away?.get(w.id)?.hello;
        const os = (hello?.os ?? "").toLowerCase();
        return { id: w.id, name: w.name, home: false, online: w.online, build: os.startsWith("darwin") || os.startsWith("mac") ? 2 : 1, ...(os ? { os } : {}) };
      }),
    ];
  };
  // D538: the awake computers without room for heavy work now, with their free memory (no frame: none).
  const noRoomNow = async () => ((await loadout.computers().catch(() => undefined)) ?? []).filter((c) => c.state === "awake" && !roomFor(c)).map((c) => ({ id: c.id, ...(c.mem ? { free: c.mem.free } : {}) }));
  const repoWhere = createRepoWhere({
    computers: whereComputers,
    async clones(dev, remote, probe, ms) {
      if (dev === "local") return homeClones(remote, probe);
      if (computers.clones) return computers.clones(dev, remote, probe, probe ? ms + 15_000 : ms);
      const link = workersRef?.link(dev);
      if (!link?.online()) return "offline";
      try {
        return await link.call<ClonesAnswer>("clones", { remote, probe }, probe ? ms + 15_000 : ms);
      } catch (err) {
        return isOldOp(err) ? "old" : "offline";
      }
    },
    async folder(dev, path, ms) {
      if (dev === "local") return (opts.homeFolderInfo ?? ((p: string) => folderInfo(p, opts.git ?? realGitInfo)))(path);
      return computers.folderInfo(dev, path, ms).catch(() => "offline" as const);
    },
    rules: () => rules.list(),
    // D510: New tasks start's computer, preferred for a repository whenever it can have the code.
    prefer: () => settings.get().newTasks?.where,
    // D538: heavy work goes where there is room (each computer's own measured memory, its heavy tasks).
    noRoom: async () => (await noRoomNow()).map((x) => x.id),
  });
  // D510: 以后默认在 hel 上跑，用 Codex: the partner sets New tasks start from the person's words.
  registerNewTasksTool(mcp, { settings, computers: whereComputers, partners });
  // D815: 说一声就改 / a setting changed by saying it: the partner's setting_change, through the same write.
  api.settingTalk = settingTalk;
  // D476: the home in the partner's [devices] line: its name, the names the person calls it, its agents.
  api.homeDevice = () => {
    const home = whereComputers()[0]!;
    const hs = devicesView?.harnessesNow();
    return { name: home.name, ...(home.aliases?.length ? { aliases: home.aliases } : {}), ...(hs ? { harnesses: hs.map((h) => ({ id: h.harness, ...(h.installed !== undefined ? { installed: h.installed } : {}), loggedIn: h.loggedIn, ...(h.version ? { version: h.version } : {}), ...(h.billing ? { billing: h.billing } : {}), ...(h.trouble ? { trouble: h.trouble } : {}) })) } : {}), ...(homeLook ? { resources: homeLook } : {}) };
  };
  // D538: the person's computer rules (Ducter's own rules.json is their source of truth), mirrored to
  // Mem as the person's preferences while Mem is on; Mem's own labelled ones come back as hints.
  const placementMem = createPlacementMem({ dataDir, rules, on: () => (memOnRef?.() ?? false) && !!placementClient, client: () => placementClient, persona: () => persona.id });
  rules.onChange(() => void placementMem.sync().catch(() => {}));
  const hintsTimer = setInterval(() => void placementMem.refreshHints().catch(() => {}), HINTS_EVERY_MS);
  (hintsTimer as { unref?: () => void }).unref?.();
  api.placement = () => ({
    rules: rules.list().filter((r) => r.where && r.device).map((r) => ({ device: r.device!, text: r.text, ...(r.where!.avoid ? { avoid: true } : {}), ...(r.where!.heavy ? { heavy: true } : {}), ...(r.where!.web ? { web: true } : {}) })),
    hints: placementMem.takeHints(),
    heavy: Object.fromEntries(loadout.heavyNow()),
  });
  // D560: whether the partner's replies reach each of the person's agents whose Mem plugin carries Bridge,
  // as Settings › Agent messaging says it (agentBack): only what isn't whole, every turn while so.
  api.agentMail = () => {
    if (!settings.get().memory || !bridgeLink?.context()) return [];
    const open = new Set((bridgeLink.mailboxesNow?.() ?? []).filter((m) => m.open).map((m) => m.harness));
    const heard = new Set(
      log
        .read({ stream: "channel", kinds: ["bridge_msg"], limit: 2000 })
        .map((e) => e.body as Bodies["bridge_msg"])
        .filter((b) => b.direction === "in" && b.host)
        .map((b) => b.host),
    );
    const out: { harness: string; back: "next" | "old"; version?: string; update?: true }[] = [];
    // D576: pi too (MEM_BRIDGE_SKILL): 0.8.20+ is whole (nothing said); older can't pass a message at all.
    for (const h of [...Object.keys(MEM_AUTO_SESSION), ...Object.keys(MEM_BRIDGE_SKILL)]) {
      const lines = (memPluginsRef?.lines(h) ?? []).filter((x) => x.line.state === "installed" || x.line.state === "update");
      if (!lines.length) continue;
      const back = agentBack(h, { open: open.has(h), heard: heard.has(harnessName(h)), versions: lines.map((x) => x.line.version) });
      if (back !== "next" && back !== "old") continue;
      const v = lines.find((x) => x.line.version)?.line;
      out.push({ harness: h, back, ...(v?.version ? { version: v.version } : {}), ...(lines.some((x) => x.line.state === "update") ? { update: true as const } : {}) });
    }
    return out;
  };
  api.places = createPlaces({
    where: repoWhere,
    computers: whereComputers,
    rules: () => rules.list(),
    noRoom: () => noRoomNow(),
    tasks,
    opened: (id) => {
      const b = log.read({ stream: `task:${id}`, kinds: ["task_open"], limit: 50 }).at(-1)?.body as Bodies["task_open"] | undefined;
      return b ? { title: b.title, brief: b.brief, ...(b.language ? { language: b.language } : {}) } : undefined;
    },
    lang: () => langNow(),
    // #371: the origin a repository task's project was read with, for its move to another computer.
    remoteOf: (p) => projectIdentities.of(p).remote,
    staged: () => taskSourcesRef?.stagedItem(),
    fs: { isDir: (p) => realFs.isDir(p), readText: (p) => realFs.readText?.(p), home: homedir() },
    // D472: a folder task's folder looked for there first.
    folder: (dev, path, ms) => (dev === "local" ? (opts.homeFolderInfo ?? ((p: string) => folderInfo(p, opts.git ?? realGitInfo)))(path) : computers.folderInfo(dev, path, ms).catch(() => "offline" as const)),
    // D477: the person's word on where, as the partner recorded it on the task (its task_open's bound).
    boundKept: (id) => {
      for (const e of log.read({ stream: `task:${id}`, kinds: ["task_open"], limit: 50 }).reverse()) {
        const b = (e.body as Bodies["task_open"]).bound;
        if (b) return b;
      }
      return undefined;
    },
  });
  // D477: the code Ducter knows is on each computer, for the partner's [devices] line: the person's
  // projects (with their origin when kept) and the repositories tasks worked in (a clone's address),
  // never a place that turned out not to be there. A fact to place work by; nothing here decides.
  api.agentLimits = () => agentLimits.now();
  // D483: what each task owns outside (its PRs), for the partner's [live] line.
  api.owned = () => work.owned.all();
  // D499: a task's ask answered for the person under what they said. The partner judges that the
  // ask is the step a kept permission names (the model judges); code checks the invariants: a task's
  // plain question, open, not the floor (plainAsk), a step a task's ask can go under, and a kept
  // permission covering that step for this task (kept for it, or for its repo's owner).
  const ownerOfTask = (taskId: string): string | undefined => repoOfTask(taskId)?.owner;
  /** D596: the task's GitHub repo (owner and owner/repo), from its clone, else the PR it owns. */
  const repoOfTask = (taskId: string): { owner: string; repo?: string } | undefined => {
    const p = tasks.get(taskId)?.place;
    const fromClone = p?.kind === "repo" && p.clone ? repoOfClone(p.clone) : undefined;
    if (fromClone) return fromClone;
    const pr = work.owned.of(taskId)[0];
    return pr ? { owner: pr.split("/")[0]!.toLowerCase(), repo: pr.split("#")[0]!.toLowerCase() } : undefined;
  };
  const whereOf = (taskId: string) => ((r) => (r ? { owner: r.owner, ...(r.repo ? { repo: r.repo } : {}) } : {}))(repoOfTask(taskId));
  // D601: 以后这类直接做 / Always do this on a Go card whose step a standing permission can cover.
  const always = (alwaysRef = createAlways({ log, standing, decisions: () => decisions, ownerOfTask, lang: () => langNow(), now: () => clock.now() }));
  api.always = always;
  // D774 (#353): Without asking for connection writes: a kept go runs a covered write now, under code's guards.
  api.writeGoes = createWriteGoes({ log, standing, connections: () => connections, always: () => always, now: () => clock.now() });
  // D528: the person's zone for a task's brief (a server's own clock is often UTC).
  api.zone = () => zone();
  // D539: the keys a task holds, put in its session on the computer it runs on.
  api.keyCopy = { refsFor: (id) => keyCopy.refsFor(id), withKeys: (spec) => keyCopy.withKeys(spec) };
  api.goesFor = (taskId) => [
    // D596: one line per kept go (a pr_open go covers branch_push too: listed once).
    ...[...new Map(TASK_STEP_ACTIONS.flatMap((a) => {
      const s = standing.covers(a, { taskId, ...whereOf(taskId) });
      return s ? [[s.id, s] as const] : [];
    })).values()],
    // D540: a review task's brief says the person let reviews go without asking, and how they go.
    ...(isReview(taskId) ? standing.list().filter((s) => s.action === "pr_review" && !s.taskId).slice(0, 1) : []),
  ];
  api.askOf = (decisionId) => {
    const d = decisions.get(decisionId);
    if (!d?.taskId) return undefined;
    const owner = ownerOfTask(d.taskId);
    return { taskId: d.taskId, title: tasks.get(d.taskId)?.title ?? d.taskId, ...(owner ? { owner } : {}), open: decisions.isPending(decisionId) };
  };
  api.answerFor = (decisionId, action) => {
    const d = decisions.get(decisionId);
    if (!d?.taskId) return { ok: false, error: "That isn't a task's open question." };
    if (!decisions.isPending(decisionId)) return { ok: false, error: "That question was answered already." };
    if (!plainAsk(d)) return { ok: false, error: "This one is the user's own to answer (a payment, a sign-in, a key, a tap on a phone or computer, deleting, or something another AI flagged): it stays on its card." };
    if (!TASK_STEP_ACTIONS.includes(action)) return { ok: false, error: `A task's question can go only under ${TASK_STEP_ACTIONS.join(", ")}.` };
    const s = standing.covers(action, { taskId: d.taskId, ...whereOf(d.taskId) });
    if (!s) return { ok: false, error: "Nothing the user said covers that step for this task. It stays on its card: ask it as usual." };
    decisions.goOnTheirWord(decisionId, { said: s.text, action, standing: s.id });
    return { ok: true, standing: s, question: d.question };
  };
  // D478, D479, D747 (#338): a task_open that records `replaces` retires that task (replaces.ts):
  // by its id, never by title, whatever the open's origin (the runner's real opens are origin system).
  retireOnOpen({ log, tasks, away: onHandAway });
  api.codeOn = () => {
    const out = new Map<string, { device: string; name: string; remote?: string }>();
    const add = (device: string, name: string, remote?: string) => {
      const r = remote ? remoteKey(remote).replace(/^github\.com\//, "") : undefined;
      const k = `${device}\u0000${r ?? name}`;
      const had = out.get(k);
      if (!had || (!had.remote && r)) out.set(k, { device, name, ...(r ? { remote: r } : {}) });
    };
    for (const p of projects.list()) if (p.place.kind === "repo") add(p.place.device || "local", p.name, p.remote);
    for (const c of tasks.list()) {
      if (c.place.kind !== "repo" || !c.place.repoPath) continue;
      if (c.cant && (c.cant.why === "no_folder" || c.cant.why === "no_repo" || c.cant.why === "clone_failed")) continue;
      add(c.place.device || "local", basename(c.place.repoPath), c.place.clone);
    }
    return [...out.values()];
  };
  // D285: 做过的事 / Past tasks: the person's marks, and every task findable again.
  const marks = createMarks({ dataDir });
  tasks.setMarks((p, id) => marks.get(p, id));
  const past = createPast({ log, tasks, marks, computerName: (dev) => computers.nameOf(dev), round: (id) => !!keepsRef?.isRound(id) });
  // D383: 给你做的 / Made for you: the files, pictures, tables and links Ducter made, from the Log.
  const made = createMade({ log, tasks, pins: () => pins.list(), app: (id) => apps.get(id), now: () => clock.now() });
  (api as { made?: Made }).made = made;
  // D566: files kept in the person's Nowledge Mem (mem-files.ts): on a tap, when asked, or by the Settings default.
  const memFiles = createMemFiles({
    dataDir,
    log,
    media,
    memory: () => settings.get().memory && process.env.DUCTER_MEMORY !== "off",
    autoOn: () => settings.get().memFiles === true,
    memState: () => (settings.memMissing() ? "missing" : "connected"),
    identity: () => persona.mem,
    taskTitle: (id) => tasks.get(id)?.title,
    changed: () => settings.memChanged(),
    ...(opts.memFiles ?? {}),
  });
  settings.setFiles(() => {
    const trouble = memFiles.trouble();
    const place = memFiles.place();
    return { files: memFiles.view(), ...(trouble ? { fileTrouble: trouble } : {}), ...(place ? { filesPlace: place } : {}) };
  });
  (api as { memFiles?: MemFiles }).memFiles = memFiles;
  // D299: the sessions the person ran in their own agents here (read only when Past tasks asks).
  const outsideReader = opts.localAgents ?? (process.env.NODE_ENV === "test" || process.env.DUCTER_OUTSIDE === "0" ? createLocalAgents({ home: join(dataDir, "no-outside"), env: {} }) : createLocalAgents(process.env.DUCTER_OUTSIDE_HOME ? { home: process.env.DUCTER_OUTSIDE_HOME, env: {} } : {}));
  // D298: the first words read the same records (D299's reader), or a scratch home's in tests.
  const firstReader = opts.firstWords?.home ? createLocalAgents({ home: opts.firstWords.home, env: opts.firstWords.env ?? {} }) : outsideReader;
  const outside = createOutside({ reader: outsideReader, dataDir, log, tasks, ducterFolder: homeFolder, language: () => languageOf("", settings), looks: () => settings.localAgents(), computer: () => computers.homeName(), workers: () => workersRef, ...(opts.outsideLargeBytes ? { largeBytes: opts.outsideLargeBytes } : {}), ...(opts.outsideHome ? { home: opts.outsideHome } : {}) });
  // D809: 交给 Ducter / Hand it to Ducter: conversations handed over here (`ducter take` on the
  // home) and on each computer for tasks, carried on once each closes where it runs.
  const handovers = (handoversRef = createHandovers({ dataDir, log, reader: outsideReader, outside: () => outside, runner: () => runner, persona: () => persona.id, workers: () => workersRef, homeName: () => computers.homeName(), language: () => langNow(), now: () => clock.now(), onChange: () => onHandChanged() }));
  if (process.env.NODE_ENV !== "test") handovers.start();
  // D327: what the first words may say about the records: whether there are any (file times alone),
  // what they offer once the person asks, the home's name, and forgetting what was read.
  const firstWordsDeps = opts.firstWords
    ? {
        projects: () => recentFolders(firstReader, { exclude: [dataDir, homeFolder()], leftOut: outside.leftOut, ...(opts.firstWords?.home ? { home: opts.firstWords.home } : {}) }),
        has: () => firstReader.active({ since: Date.now() - 14 * 86_400_000, skip: [dataDir, homeFolder(), tmpdir(), "/tmp", "/private/tmp", "/var/folders", "/private/var/folders"] }),
        computer: () => computers.homeName(),
        forget: () => {
          firstReader.forget();
          outsideReader.forget();
        },
        ...(opts.firstWords.home ? { home: opts.firstWords.home } : {}),
      }
    : undefined;
  // D332: whether the person runs their own AI agents here (Claude Code, Codex, pi): the agents with a
  // record changed in the last 14 days, by file times alone (D327's rule), Ducter's own and temporary
  // folders left out (unless the records read are themselves in one: a test's, the demo's). Settings
  // shows 和你的其他 agent 通信 / Talk with your other agents to them; read only while looking at records is on; a minute's cache.
  let ownCache: { at: number; agents: import("./local-agents/index.ts").LocalAgent[] } | undefined;
  const ownAgents = () => {
    if (!settings.localAgents()) return [];
    if (ownCache && Date.now() - ownCache.at < 60_000) return ownCache.agents;
    const roots = Object.values(outsideReader.roots()).map((r) => resolve(r));
    const under = (p: string, root: string) => p === root || p.startsWith(root.endsWith(sep) ? root : root + sep);
    const skip = [dataDir, homeFolder(), tmpdir(), "/tmp", "/private/tmp", "/var/folders", "/private/var/folders"].map((p) => resolve(p)).filter((t) => !roots.some((r) => under(r, t)));
    let agents: import("./local-agents/index.ts").LocalAgent[] = [];
    try {
      agents = outsideReader.active({ since: Date.now() - 14 * 86_400_000, skip });
    } catch {
      /* unreadable records: nothing to say */
    }
    ownCache = { at: Date.now(), agents };
    return agents;
  };
  // D332: the partner connects with the person's own agents by itself once Mem is ready (no tap), says so
  // once, and the one switch (peers.reach) connects or revokes.
  const bridgeAuto = createBridgeAuto({
    link: bridgeLink,
    on: () => settings.get().peers?.reach !== "off",
    own: () => ownAgents().map((a) => harnessName(a)),
    dataDir,
    byItself: () => byItself,
    say: (agents) => log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: bridgeOnWords(langNow(), agents) } }),
  });
  let reachWas = settings.get().peers?.reach;
  settings.onChange(() => {
    const r = settings.get().peers?.reach;
    if (r === reachWas) return;
    reachWas = r;
    void bridgeAuto.switched(r !== "off");
  });
  let autoAt: ReturnType<typeof setTimeout> | undefined;
  const autoSoon = () => {
    clearTimeout(autoAt);
    autoAt = setTimeout(() => void bridgeAuto.tick(), 1500);
    (autoAt as { unref?: () => void }).unref?.();
  };
  bridgeLink.onChange(autoSoon);
  autoSoon();
  // D300: 替你做过的 / Done for you: every outward action, read from the Log and Autofill's uses.
  const did = createDid({ log, tasks, uses: () => autofill.store.view().uses, deviceName: (dev) => (dev === "local" ? computers.homeName() : computers.nameOf(dev)), folder: (id) => changes.folder(id), now: () => clock.now() });
  registerDidTool(mcp, did, () => clock.now());
  // D591: "这周谁用掉了我的额度" from the conversation: D588's count, with each agent's limit as last read.
  registerUsageTool(mcp, { report: (days, tz) => usageDays(log, { now: clock.now(), days, tzOffsetMin: tz, top: 5 }), limits: (h) => accountUsage.peek(h)?.usage, zone: callZone, now: () => clock.now() });
  // D285: 一直在跑的 / Ongoing: routines and tasks that look again on their own, paused and resumed.
  const ongoing = (ongoingRef = createOngoing({ dataDir, log, tasks, waiters: work.waiters, routines: work.routines, marks, clock, onChange: () => (ws.ongoingChanged(), apps.liveMoved()), reviews: (id) => taskSourcesRef?.pile.standing(id), asking: (id) => !!taskSourcesRef?.pile.asking(id), app: (id) => ((m) => (m ? { id: m.id, name: m.name } : undefined))(appFill.appOf(id)), loops: work.loops, deviceName: (dev) => (dev === "local" ? computers.homeName() : computers.nameOf(dev)), drop: async (taskId) => { await runner?.drop(taskId); } }));
  // D511: 照看 / Looking after. Every routine, task in rounds and helper becomes a Keep on start (the
  // migration: their own records stay as they are), and whatever becomes one later is kept at once.
  const keeps = (keepsRef = createKeeps({
    dataDir,
    log,
    tasks,
    routines: work.routines,
    loops: work.loops,
    helpers: () => helpersRef,
    ongoing: () => ongoingRef,
    helperTasks: () => helperIndex.tasks,
    helperWeek: (id) => helperCount(id).week,
    handoffs: () => handoffs,
    // D620: a doorbell URL uses the address the person already reaches the home by, when one is
    // set (the primary way); with none, the clients build it from where they reached the home.
    homeBase: () => reachRef?.ways().find((w) => w.primary)?.url,
    // D650: only a review task's Keep keeps a review standing (B10).
    isReviewTask: (taskId) => isReviewTask(taskId),
    // D650: a testable end's read: the home's own gh (an end about github.com is a fact about the
    // site, read where it can be read), never a task's computer.
    endLook:
      opts.keeps?.endLook ??
      (async (ref, kind) => {
        const [repo, n] = ref.split("#");
        if (!repo || !n) return undefined;
        const r = await work.look(
          {
            argv: kind === "pr" ? ["gh", "api", `repos/${repo}/pulls/${n}`, "--jq", "{state: .state, merged: .merged}"] : ["gh", "api", `repos/${repo}/issues/${n}`, "--jq", "{state: .state}"],
            succeedWhen: { exitCode: 0 },
          },
          "",
        );
        if (!r.ok) return undefined;
        try {
          const j = JSON.parse(r.output ?? "") as { state?: string; merged?: boolean };
          return j.merged ? "merged" : j.state === "closed" ? "closed" : "open";
        } catch {
          return undefined;
        }
      }),
    // D533: a task in rounds moved on its page (another computer, another agent), as task_switch moves it.
    move: async (taskId, to) => {
      const c = tasks.get(taskId);
      if (!c) return { ok: false, message: "I can't find that task." };
      const harness = to.harness ?? c.harness;
      return loadout.switchTask(taskId, harness, harness === c.harness ? c.model : undefined, runner, to.device);
    },
    deviceName: (dev) => (dev === "local" ? computers.homeName() : computers.nameOf(dev)),
    persona: () => persona.id,
    isOf,
    lang: () => langNow(),
    zone: () => opts.work?.defaultZone,
    clock,
    onChange: () => (onHandChanged(), wsUp && ws.ongoingChanged()),
    // D540: a one-off ask while a round is under way reaches it now.
    tell: (taskId, text) => (runner ? runner.send(taskId, text, undefined, "partner").then(() => true) : Promise.resolve(false)),
    // D609: keep_change hand is one door, through the one record (never a second arrival for the same item).
    hand: ({ helper, text }) => handoffs.giveLocal({ helper, text, fromName: persona.name, ...(persona.id ? { persona: persona.id } : {}) }),
  }));
  let keepSync = false;
  const syncKeeps = () => {
    if (keepSync) return;
    keepSync = true;
    queueMicrotask(() => ((keepSync = false), keeps.sync()));
  };
  log.subscribe((e) => void ((e.kind === "task_loop" || e.kind === "routine") && syncKeeps()));
  helpers.onChange(syncKeeps);
  api.keeps = keeps;
  // D829 (research/266): a Keep bound to a file in a repository reads it at each wake and every
  // 10 minutes, through the home's own gh (read-only; nothing is written to the repository).
  const keepSpecs = (keepSpecsRef = createKeepSpecs({
    keeps,
    log,
    clock,
    lang: () => langNow(),
    onChange: () => (onHandChanged(), wsUp && ws.ongoingChanged()),
    ...(opts.keeps?.specEveryMs ? { everyMs: opts.keeps.specEveryMs } : {}),
    read:
      opts.keeps?.specRead ??
      ghSpecReader(async (args, outputMax) => {
        const r = await work.look({ argv: ["gh", ...args], succeedWhen: { exitCode: 0 } }, "", outputMax);
        return { ok: r.ok, ...(r.exitCode !== undefined ? { exitCode: r.exitCode } : {}), output: r.output ?? r.error ?? "" };
      }),
  }));
  log.subscribe((e) => {
    // A Keep's wake (a round's timer or look fired, a routine's run, work at a helper's address, a ring): its file is looked at.
    const b = e.body as { taskId?: string; state?: string; routineId?: string; direction?: string; helper?: string; keepId?: string };
    let id: string | undefined;
    if (e.kind === "waiter" && b.state === "fired" && b.taskId) id = keeps.ofTask(b.taskId)?.id;
    else if (e.kind === "routine_run" && b.state === "started" && b.routineId) id = keeps.all().find((k) => k.from.kind === "routine" && k.from.routineId === b.routineId)?.keepId;
    else if (e.kind === "bridge_msg" && b.direction === "in" && b.helper) id = keeps.all().find((k) => k.from.kind === "helper" && k.from.helperId === b.helper)?.keepId;
    else if (e.kind === "keep_ring" && b.keepId) id = b.keepId;
    if (id) keepSpecs.wake(id);
  });
  // D662 (private research, 2026-11-27 §3.5): the list's many-at-once. Every op goes through the task's own
  // door; the batch is logged once, and its undo lives ten seconds.
  const bulk = createBulk({
    task: (id) => {
      const c = tasks.get(id);
      if (!c) return undefined;
      const place = (c as { place?: import("@ducter/protocol").Place }).place;
      return { id: c.taskId, title: c.title, attention: c.attention, harness: c.harness, ...(c.model ? { model: c.model } : {}), device: place && "device" in place && place.device ? place.device : "local", ...(c.imported ? { imported: true } : {}) };
    },
    end: (id) => work.endTask(id),
    interrupt: async (id) => {
      if (!runner?.interrupt) throw new Error("Pausing isn't available here.");
      await runner.interrupt(id);
    },
    reopen: async (id) => {
      if (!runner?.reopen) throw new Error("Continue isn't available here.");
      await runner.reopen(id);
    },
    drop: async (id) => {
      if (runner?.drop) await runner.drop(id);
      const now = tasks.get(id);
      if (now && now.attention !== "dropped") tasks.setState(id, "dropped", now.residency);
    },
    undrop: async (id) => (runner?.undrop ? runner.undrop(id) : { ok: false, message: "Undo isn't available." }),
    switch: (id, to) => {
      const c = tasks.get(id);
      if (!c) return Promise.resolve({ ok: false, message: "I can't find that task." });
      const harness = to.harness ?? c.harness;
      return loadout.switchTask(id, harness, to.model ?? (harness === c.harness ? c.model : undefined), runner, to.device);
    },
    keepOf: (id) => ((k) => (k ? { id: k.id, name: k.name } : undefined))(keeps.ofTask(id)),
    stopKeep: async (id) => {
      const r = await keeps.change(id, { act: { action: "stop" } }, { by: "you" });
      return r.ok ? { ok: true } : { ok: false, message: r.error };
    },
    logBatch: (b) => {
      log.append({ stream: "channel", origin: "user", kind: "task_bulk", body: { op: b.op, taskIds: b.taskIds, done: b.done, skipped: b.skipped, pending: b.pending, ...(b.keeps.length ? { keeps: b.keeps } : {}) } });
    },
    now: () => clock.now(),
  });
  // A queued end lands at the turn's boundary: the task's state leaves working (its turn ended,
  // whatever it ended in), never mid-turn.
  log.subscribe((e) => {
    if (e.kind !== "task_state") return;
    const b = e.body as import("@ducter/protocol").Bodies["task_state"];
    if (b.attention !== "working" && b.attention !== "queued") void bulk.turnEnded(b.taskId);
  });
  api.bulk = (req) => bulk.run(req);
  api.bulkUndo = (id) => bulk.undo(id);

  // D627: freeze for a move. The work clock holds every routine/loop/wait/owned timer, Keeps
  // holds its sweeps and doorbells, the chat apps stop polling (their cursors are written), and a
  // new task is refused. Running turns are reported, never killed; the CLI waits for them or asks.
  const runningTasks = () => tasks.list().filter((c) => c.attention === "working" || c.attention === "queued").map((c) => ({ taskId: c.taskId, title: c.title }));
  const move: MoveControl = {
    freeze() {
      if (!frozen) {
        frozen = true;
        work.routines.hold();
        workClock.hold();
        keeps.hold();
        channels.pause();
        try {
          writeFileSync(join(dataDir, "move-frozen.json"), JSON.stringify({ v: 1, at: new Date(clock.now()).toISOString() }, null, 2) + "\n", { mode: 0o600 });
        } catch {
          /* the freeze holds in memory even if the marker can't be written */
        }
      }
      return { frozen, running: runningTasks() };
    },
    unfreeze() {
      if (frozen) {
        frozen = false;
        work.routines.release();
        workClock.release();
        keeps.release();
        void channels.resume().catch((e) => console.warn("[move] chat apps didn't start again:", (e as Error).message));
        try {
          rmSync(join(dataDir, "move-frozen.json"), { force: true });
        } catch {
          /* nothing left to remove */
        }
      }
      return { frozen, running: runningTasks() };
    },
    status: () => ({ frozen, running: runningTasks() }),
    frozen: () => frozen,
  };
  // D514: what holds a task's working copy beyond its own state, for the runner's tidy.
  api.tidyHold = (taskId) =>
    holdOf(taskId, {
      waiting: (id) => work.waiters.views().some((w) => w.taskId === id && w.state === "armed"),
      keepLife: (id) => ((k) => (k ? keeps.get(k.id)?.life : undefined))(keeps.ofTask(id)),
      openPrs: (id) => work.owned.of(id),
      mark: (id) => ((c) => (c ? marks.get(c.persona, id) : undefined))(tasks.get(id)),
    });
  if (opts.gists?.ask) gists.setAsk(opts.gists.ask);
  if (opts.keeps?.endAsk) keeps.setEndAsk(opts.keeps.endAsk);
  if (opts.keeps?.endLook) keeps.setEndLook(opts.keeps.endLook);
  if (opts.keeps?.roundAsk) keeps.setRoundAsk(opts.keeps.roundAsk);
  if (opts.keeps?.rulesAsk) keeps.setRulesAsk(opts.keeps.rulesAsk);
  // D533: a round of a Keep the person changed hears its rules as they are now.
  work.setKeepRules((of) => keeps.rulesFor(of));
  // D612: an app a Keep's rounds fill: each round's task may write it with app_data, and hears how once.
  apps.taskKeep((taskId) => {
    const k = keeps.ofTask(taskId);
    return k ? { id: k.id, title: k.name } : undefined;
  });
  work.setAppNote((taskId) => appFill.appNote(taskId));
  // D612: a task that opens under an app its Keep fills hears how to write it (a helper's task
  // arrives after the app was made; a loop's round hears it again in its wake).
  const appTold = new Set<string>();
  log.subscribe((e) => {
    if (e.kind !== "task_open") return;
    const id = (e.body as Bodies["task_open"]).taskId;
    if (appTold.has(id) || !appFor(id).length) return;
    appTold.add(id);
    setTimeout(() => {
      const text = appFill.appNote(id);
      if (text) void runner?.send(id, text, undefined, "ducter").catch((err) => console.warn(`[core] couldn't tell ${id} about its Keep's app:`, (err as Error).message));
    }, 0);
  });
  // D593: a round whose context was compacted hears the Keep again first.
  api.keepNow = (taskId) => keeps.standingFor(taskId);
  // D511: the partner's keep_list and keep_change (keep_make is the partner's own, with its receipt card).
  // D631 (#243): the caller (the hub sets it with actAs), never the captured default, so each
  // partner lists and changes its own Keeps, and another partner's is a plain refusal.
  registerKeepTools(mcp, keeps, () => actingPersona() ?? persona.id, (name) => (name === "local" || name === computers.homeName() ? "local" : ((computers.workers?.() ?? []).find((w) => w.name === name || w.id === name)?.id ?? (computers.nameOf(name) ? name : undefined))), { isOf, nameOf: keepOwnerName });
  // D407: an app given to a task (or taken back) changes what its Ongoing card opens.
  apps.onChange((c) => void (c.kind === "give" && setTimeout(() => ws.ongoingChanged(), 0)));
  // D422: an app's state has one truth each. Kept current: the Ongoing card of the task that keeps
  // it (running, resting until its next time, paused, its last round failed). Being changed: the
  // person's words about it are in and the partner hasn't answered yet.
  apps.keptBy((taskId) => {
    const it = ongoing.list(persona.id).find((i) => i.id === taskId || i.taskId === taskId);
    if (!it) {
      // D612: the task it followed ended: the app says 已停止更新, 截至 {last}, never a promise.
      const c = tasks.get(taskId);
      if (!c) return { task: taskId, title: taskId, state: "ended", of: { kind: "task", id: taskId } };
      if (!isActive(c.attention)) return { task: taskId, title: c.title, state: "ended", last: c.updatedAt, of: { kind: "task", id: taskId } };
      return undefined;
    }
    const runs = [...it.runs].reverse();
    const lastRun = runs.find((r) => r.state !== "running" && r.state !== "skipped");
    const lastGood = runs.find((r) => r.state === "done" || r.state === "met" || r.state === "looked");
    const state = it.state === "running" ? "running" : it.state === "paused" ? "paused" : lastRun?.state === "failed" ? "failed" : "resting";
    const why = state === "failed" ? lastRun?.line : state === "paused" ? it.pauseWhy : undefined;
    return { task: taskId, title: it.title, state, of: { kind: it.kind, id: it.id }, ...(lastGood ? { last: lastGood.at } : {}), ...(it.nextAt && state !== "paused" ? { next: it.nextAt } : {}), ...(why ? { why: why.slice(0, 140) } : {}) };
  });
  // D612: an app given to a Keep follows its rounds; one whose Keep ended says so.
  apps.keptKeepBy((keepId) => {
    const k = keepsRef?.get(keepId);
    if (!k) return { keep: keepId, title: keepId, state: "ended", of: { kind: "keep", id: keepId } };
    if (k.life === "done" || k.life === "stopped") return { keep: keepId, title: k.title, state: "ended", ...(k.endedAt ? { last: k.endedAt } : {}), of: { kind: "keep", id: keepId } };
    const s = keepsRef?.sheets(persona.id).find((x) => x.id === keepId);
    const state = s?.running ? "running" : k.life === "paused" ? "paused" : "resting";
    return { keep: keepId, title: k.title, state, ...(s?.line?.at ? { last: s.line.at } : {}), ...(s?.nextAt && state === "resting" ? { next: s.nextAt } : {}), of: { kind: "keep", id: keepId } };
  });
  log.subscribe((e) => {
    if (e.kind === "user_msg" && e.origin === "user") {
      const a = (e.body as Bodies["user_msg"]).app;
      if (a && !a.ask) apps.changing(a.id, true);
    } else if (e.kind === "ai_msg" && e.stream === "channel") apps.answeredAll();
  });
  // D394: a review round's card asked or answered moves its task between 等你 and 等下一次.
  const roundCards = new Set<string>();
  log.subscribe((e) => {
    const id = e.kind === "decision" && (e.body as Bodies["decision"]).src?.kind === "reviews" ? (e.body as Bodies["decision"]).decisionId : e.kind === "decision_resolved" ? (e.body as Bodies["decision_resolved"]).decisionId : undefined;
    if (!id || (e.kind === "decision" ? (roundCards.add(id), false) : !roundCards.delete(id))) return;
    setTimeout(() => ws.ongoingChanged(), 30);
  });
  // D391: 从这一步重来 / Redo from here: a new task from a step of an earlier one (its brief, its code from that commit).
  const redo = createRedo({ past, tasks, open: (i) => openYourTask(newTaskDeps, i), lang: (w) => languageOf(w, settings), ...(opts.git ? { git: opts.git } : {}) });
  const newTask = {
    // D285: 带着它开新任务 / New task from this: the brief carries what that task found.
    open: (i: NewTaskInput) => openYourTask(newTaskDeps, i.from && tasks.get(i.from) ? { ...i, brief: past.seed(i.from, i.words, languageOf(i.words, settings)) } : i),
    options: (p?: Place) => newTaskOptions(newTaskDeps, p),
    // D186: a folder becomes a project; answered as the place the card then offers.
    async addProject(path: string, device?: string) {
      const r = await projects.add(path, device);
      if (!r.ok) return { ok: false as const, reason: r.reason, message: r.message };
      const same = (p: Place) => JSON.stringify(p) === JSON.stringify(r.project.place);
      const fallback = { place: r.project.place, name: r.project.name, added: true, ...(r.info.defaultBranch ? { defaultBranch: r.info.defaultBranch } : {}), ...(r.info.branches?.length ? { branches: r.info.branches } : {}) };
      const place = (await newTaskOptions(newTaskDeps)).places.find((p) => p.added && same(p.place)) ?? fallback;
      return { ok: true as const, place };
    },
    // D203: 找一个文件夹… / Find a folder…, on the home's computer or a worker's.
    browse: (device: string | undefined, path: string | undefined) => browseFolders(newTaskDeps, device, path),
    // D204: 从 Git 地址加… / Add from a Git address…, cloned on that computer, then added there.
    clone: (device: string | undefined, address: string) => cloneProject(newTaskDeps, device, address, (path, dev) => newTask.addProject(path, dev)),
    // D272: 在 {computer} 上新建一个文件夹 / New folder on {computer}, made there, then added there.
    newFolder: (device: string | undefined, name: string) => newFolderProject(newTaskDeps, device, name, (path, dev) => newTask.addProject(path, dev)),
    // D272: 在 {computer} 上登录 GitHub / Sign in to GitHub on {computer}.
    gitLogin: (device: string | undefined, action: GitLoginAction, token?: string) => gitLoginOn(newTaskDeps, device, action, token),
    // D204 (the person's choice): move that computer's Ducter folder.
    changeFolder: async (device: string | undefined, path: string) => {
      const r = await changeDucterFolder(newTaskDeps, device, path);
      if (r.ok) devicesView?.changed(); // the devices frame carries the new path (D611)
      return r;
    },
    ghInstall: (onState: (s: GitLoginState) => void) => ghInstallHome(newTaskDeps, onState),
  };
  // D214: the workbench, and the previews of the pages tasks serve (each on a port of its own,
  // on the interface the home listens on).
  const hostname = opts.hostname ?? (process.env.DUCTER_HOST || "127.0.0.1");
  const previews = createPreviews({ hostname, route: (id) => runner?.pageRoute?.(id), loopback: loopbackOf });
  const workbench = createWbFrames({ log, runner: () => runner, previews, exclude: () => [port, ...(previewsPorts())] });
  const previewsPorts = () => previews.list().map((p) => p.previewPort);
  // D534: @ and / in the composers: plain lookups over what the home already holds.
  const mentions = createMentions({
    persona: () => persona.id,
    tasks: () => tasks.list(),
    task: (id) => tasks.get(id),
    past: (q, limit) => past.query(persona.id, { q, limit }).items,
    pastItem: (id) => past.item(id),
    pastReport: (id) => past.report(id),
    keeps: () => (keepsRef?.all() ?? []).map((k) => ({ id: k.keepId, title: k.title, life: k.life, persona: k.persona })),
    keep: (id) => {
      const k = keepsRef?.get(id);
      return k ? { id: k.keepId, title: k.title, life: k.life, say: keepsRef?.say(id) } : undefined;
    },
    partners: () => (partners.on() ? partners.list() : []),
    files: async (taskId, q) => {
      const a = await workbench.handle(taskId, { op: "find", q });
      return a.ok && a.answer.op === "find" ? a.answer.paths : [];
    },
    changes: async (taskId) => {
      const a = await workbench.handle(taskId, { op: "changes" });
      return a.ok && a.answer.op === "changes" ? a.answer.files.map((f) => ({ path: f.path, ...(f.adds != null ? { adds: f.adds } : {}), ...(f.dels != null ? { dels: f.dels } : {}) })) : undefined;
    },
    native: async (taskId) => runner?.native?.(taskId),
    // #295: the person's own skills as their tasks see them: from every agent this home really has
    // (the probe's installed list; the harnesses with a skills reader before the first probe),
    // merged by canonical name with project > user > plugin precedence and a symlink-following
    // cycle guard (mergeSkills). Closest to the old "Claude Code's, else Codex's" for a home with
    // only those two, and it finds a home that runs another agent alone.
    // D782: kept per agent, so a task's first / on that agent starts from its own group.
    skillGroups: async () => {
      const home = (await devicesView?.frame().catch(() => undefined))?.devices.find((x) => x.home);
      const installed = (home?.harnesses ?? []).filter((h) => h.installed).map((h) => h.harness);
      const ask = (installed.length ? installed : SKILL_READER_HARNESSES).map(async (h) => ({ harness: h, entries: await runner?.inventory?.(h, "skills", homedir()) }));
      return (await Promise.all(ask)).filter((g): g is { harness: string; entries: NativeEntry[] } => !!g.entries?.length);
    },
    // D782: the commands a task's live session announced when it started, at once.
    announced: (taskId) => runner?.announced?.(taskId),
    // D782: the last catalogs read, kept across restarts (a cache: rebuilt by the next read).
    store: {
      load: () => {
        try {
          return JSON.parse(readFileSync(join(dataDir, "catalogs.json"), "utf8"));
        } catch {
          return undefined;
        }
      },
      save: (data) => {
        const file = join(dataDir, "catalogs.json");
        writeFileSync(`${file}.tmp`, JSON.stringify(data), { mode: 0o600 });
        renameSync(`${file}.tmp`, file);
      },
    },
    // #295: the New task card's Where + Who: one agent's own commands or skills in a folder on
    // that computer, read there (a worker through its own inventory op).
    nativeOn: async (harness, kind, device, cwd) => runner?.nativeOn?.(harness, kind, device, cwd),
    // #386: the names a carried skill's words say where it was read.
    homeName: () => computers.homeName(),
    deviceName: (d) => computers.nameOf(d),
  });
  // #386: a skill reference's SKILL.md, readable where the task really runs (the runner's pick).
  api.skillCarry = (text, device) => mentions.carry(text, device);
  // research/244 rule 6: the update note is news, not an interruption. It is said at the first
  // quiet moment (no card open, the person not just here, not quiet hours); whatever hello asked
  // for waits here until then.
  let updateHeld: { lang: string; tz?: string } | undefined;
  const flushUpdate = () => {
    if (!updateHeld) return;
    if (!quietGap({ log, decisions, now: clock.now(), quiet: push.settings().quiet ?? null })) return;
    const o = updateHeld;
    updateHeld = undefined;
    const line = updatesRef?.told.due(o);
    if (line) log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: line } });
  };
  const sayUpdateNow = (o: { lang: string; tz?: string }) => {
    // A newer hello's language wins; the pending version is still one line.
    updateHeld = o;
    flushUpdate();
  };
  const ws = createWsHandler({
    home: {
      fp: identity.fp,
      ways: waysFrame,
      // D293: a Mac app says its computer is going to sleep: so is the worker on that computer.
      sleeping: (device) => {
        const me = devices.list().find((d) => d.id === device.id);
        const computer = me?.computer || me?.name;
        for (const w of workersRef?.online() ?? []) {
          const d = devices.list().find((x) => x.id === w.deviceId);
          if (d && computer && (d.computer || d.name) === computer) workersRef?.sleeping(w.deviceId);
        }
      },
      socketsChanged: () => reachRef?.refresh(),
    },
    partners,
    customFigures,
    removePartner: (id: string) => removeOther(id),
    core: api, move, workbench, bridgeLink, helpers: { views: () => helpers.views(helperCount), stop: (id: string) => helpers.stop(id), resume: (id: string) => helpers.resume(id) }, decisions, runner: () => runner, devices: () => devicesView, lend: () => lendRef, settings, connections, phone, rules, standing, pins, apps, loadout, models: modelCatalog, accountUsage, closing, work: workFrames, newTask, updates: () => updatesRef, sayUpdate: (o) => sayUpdateNow(o), agents: () => agentsRef, agentSetup: (device, f) => agentSetupOp(device, f), memSetup: (device, action, link) => memSetupOp(device, action, link), recordsAllow: (device, on) => recordsAllowOp(device, on), updateAll: () => updateAllRef, memPlugins: () => memPluginsRef, memHealth, anywhere: () => anywhereRef, channels, proactive: () => proactiveRef, replay: (o) => replayRef?.(o) ?? Promise.reject(new Error("not ready yet")), week: (n) => weekRef(n), keepSpecs: () => keepSpecsRef, repairs: (n) => { const weeks = Math.min(REPAIR_WEEKS_MAX, Math.max(1, Math.floor(n ?? REPAIR_WEEKS_DEFAULT))); const now = clock.now(); return repairReport(readRepairEvents(log, repairSince(now, weeks)), { now, weeks }); }, usage: (o) => usageDays(log, { ...o, now: clock.now() }), calendar: () => calendarRef, taskSources: () => taskSourcesRef, taskGroups: () => taskGroups, onHandAway, batchMs: opts.batchMs, autofill, keyCopy, ...(browser ? { browser } : {}), ...(ownPhone ? { ownPhone } : {}), ...(computer ? { computer } : {}), ownNumber, handsets, imports: (data) => importInto({ log, tasks, persona: persona.id, now: () => clock.now() }, data), importSources: () => importSources, themes: () => themeRuntime, sources, pluginDev: () => pluginDev, agentPlugins: () => pluginAgents, acpAgents: (device, f) => acpAgentsOp(device, f), ...(opts.agentWhich ? { agentWhich: opts.agentWhich } : {}), past: { ...past, marks, persona: () => persona.id, ongoing, keeps, outside, handovers, made, redo }, keys: { dataDir, ...(opts.keyFetch ? { fetch: opts.keyFetch } : {}), ...(opts.keyCanRun ? { canRun: opts.keyCanRun } : {}), prepare: (h) => keyPrepare(h), ...(opts.keyTz ? { tz: opts.keyTz } : {}) }, ...(firstWordsDeps ? { firstWords: firstWordsDeps } : {}), did, ownAgents, mentions });
  handsets.onChange(() => (devicesView?.changed(), ws.onHandChanged()));
  onHandChanged = ws.onHandChanged;
  wsUp = true;
  keeps.sync(); // D511: the migration, on every start (what is already a Keep is left as it is)
  // D156: a partner turn in flight keeps an update of the agent it thinks with waiting.
  let partnerTurn = false;
  api.activity = {
    set: (a) => {
      partnerTurn = !!a;
      if (!a) channels.turnEnded();
      ws.setActivity(a);
    },
  };
  const devices = openDeviceAuth(dataDir);
  deviceAuthRef = devices;
  // A device that pairs changes Your devices and abilities (远程打开 / Reach from outside).
  const gateAuth = {
    ...devices,
    redeem: (...a: Parameters<typeof devices.redeem>) => {
      const r = devices.redeem(...a);
      if (!("error" in r)) devicesView?.changed();
      return r;
    },
  };
  const gate = createGate({ auth: gateAuth, personaName: () => persona.name, pairExtra: () => ({ fp: identity.fp, key: identity.key, ways: reachRef?.ways() ?? [] }), onRedeemed: (code, d) => lendRef?.redeemed(code, d) });
  let lendRef: import("./lend.ts").Lend | undefined;
  let updatesRef: Updates | undefined;
  let agentsRef: AgentUpdates | undefined;
  let keyPrepare: (h: HarnessId) => Promise<boolean> = async () => false;
  let acpAgentsOp: NonNullable<import("./ws.ts").WsDeps["acpAgents"]> = async () => ({ agents: [], cant: "away" });
  let agentSetupOp: (device: string, f: { action: import("@ducter/protocol").AgentSetupAction; harnesses?: string[]; harness?: string; code?: string; slot?: number | "new" }) => Promise<{ ok: boolean; reason?: "away" | "unknown" | "failed" }> = async () => ({ ok: false, reason: "failed" });
  let updateAllRef: UpdateAll | undefined;
  let memPluginsRef: MemPlugins | undefined;
  // D366: memory on and the home's Mem connected (D169's gate), set once memPlugins is made.
  let memOnRef: (() => boolean) | undefined;
  /** D538: the Mem client computer rules are mirrored through (main.ts sets it; none in tests). */
  let placementClient: PlacementMemClient | undefined;
  let memRelayRef: import("./mem-relay.ts").MemRelay | undefined;
  let memCarriedRef: (() => boolean) | undefined;
  // D366: Nowledge Mem on a computer for tasks: the worker's own mem_setup op.
  const memSetupOp = async (device: string, action: import("@ducter/protocol").DeviceMemAction, link?: string): Promise<{ ok: boolean; reason?: "away" | "unknown" | "failed" }> => {
    if (!memOnRef?.()) return { ok: false, reason: "failed" };
    const id = devices.list().find((x) => x.kind === "worker" && (x.id === device || x.name === device))?.id;
    if (!id) return { ok: false, reason: "unknown" };
    const link0 = workers.link(id);
    if (!link0) return { ok: false, reason: "away" };
    try {
      // D370: the person pastes what Mem copies (a prompt with a token in it); the computer gets the
      // link made from it, which a Ducter there from before D370 also takes. Not one: as pasted, refused there.
      const sent = link ? (connectLinkFrom(link) ?? link) : undefined;
      await link0.call("mem_setup", { action, ...(sent ? { link: sent } : {}) }, 30_000);
      return { ok: true };
    } catch {
      // A Ducter there from before D366 doesn't know the op.
      return { ok: false, reason: "failed" };
    }
  };
  // D377: the person's yes for their own agents' records on a computer for tasks, saved there.
  const recordsAllowOp = async (device: string, on: boolean): Promise<{ ok: boolean; reason?: "away" | "unknown" | "failed" }> => {
    const id = devices.list().find((x) => x.kind === "worker" && (x.id === device || x.name === device))?.id;
    if (!id) return { ok: false, reason: "unknown" };
    const link0 = workers.link(id);
    if (!link0?.online()) return { ok: false, reason: "away" };
    try {
      await link0.call("records_allow", { on }, 15_000);
      return { ok: true };
    } catch {
      // A Ducter there from before D377 doesn't know the op.
      return { ok: false, reason: "failed" };
    }
  };
  let anywhereRef: AnywhereCtl | undefined;
  const workers = createWorkers({
    personaName: () => persona.name,
    welcome: () => ({ ways: reachRef?.ways() ?? [], key: identity.key, fp: identity.fp }),
    onUpdate: (id, name, f) => updatesRef?.fromWorker(id, name, f),
    onAgentUpdate: (id, name, f) => agentsRef?.fromWorker(id, name, f),
    // D809: the conversations handed to Ducter on that computer, as it sees them.
    onHandovers: (id, items) => void handovers.fromWorker(id, items).catch(() => undefined),
    // D227: a worker back after its Ducter restarted: an agent update it no longer runs died with it.
    onHello: (id, name, hello, o) => (lendRef?.hello(id), agentsRef?.reconnected(id, name, { restarted: o.restarted, running: Array.isArray(hello.agentUpdates) ? hello.agentUpdates : [], harnesses: (hello.harnesses ?? []).map((h) => ({ id: h.id, ...(h.version ? { version: h.version } : {}) })) })),
    // A disconnected (revoked) worker still resolves, as a link that is never online: its tasks
    // show 连不上 / Can't reach and new ones are refused, instead of silently running here.
    find: (d) => {
      const hit = (x: { id: string; name: string; kind: string }) => x.kind === "worker" && (x.id === d || x.name === d);
      // A renamed worker still answers to its old name (tasks placed before the rename, D84).
      const was = devices.formerly(d);
      // D310: a computer named by another of its names (its Computer Name, or its host name with or
      // without the network's domain) is still that computer, when exactly one live worker is.
      const alias = (x: { kind: string; name: string; computer?: string }) => x.kind === "worker" && (sameComputer(x.name, d) || sameComputer(x.computer, d));
      const aliased = () => {
        const all = devices.list().filter(alias);
        return all.length === 1 ? all[0] : undefined;
      };
      return devices.list().find(hit) ?? (was?.kind === "worker" ? was : undefined) ?? aliased() ?? devices.list({ all: true }).reverse().find(hit);
    },
  });
  workersRef = workers;
  api.workers = workers; // the runner places tasks on workers through this (runner/src/remote.ts)
  // D148: the newest release (no network in tests unless a feed is given) and updating in place.
  const u = opts.update ?? {};
  const testing = process.env.NODE_ENV === "test" && !u.fetch;
  const release = createReleaseWatch({ dataDir, fetch: u.fetch, timer: !testing, env: testing ? { ...process.env, DUCTER_UPDATE_CHECK: "off" } : process.env });
  const compiled = import.meta.url.includes("$bunfs") || import.meta.path.includes("$bunfs");
  const selfHow = u.how ?? updateHow({ compiled, platform: process.platform, execPath: u.execPath ?? process.execPath });
  const version = u.version ?? DUCTER_VERSION;
  const updates = createUpdates({
    dataDir,
    log,
    release,
    sys: u.sys ?? realSys,
    self: { execPath: u.execPath ?? process.execPath, how: selfHow, arch: process.arch, port: opts.port ?? Number(process.env.DUCTER_PORT || 7777), env: process.env },
    name: () => thisComputer(u.homeName),
    version,
    workers: () => ({
      online: () =>
        workers.online().map((w) => ({ id: w.deviceId, name: w.name, ...(w.hello?.version ? { version: w.hello.version } : {}), how: (w.hello?.how === "self" || w.hello?.how === "app" || w.hello?.how === "source" ? w.hello.how : "manual") as import("@ducter/protocol").UpdateHow, ...(w.hello?.asksApp ? { asksApp: true } : {}) })),
      update: async (id, args) => {
        const link = workers.link(id);
        if (!link) return { ok: false, reason: "offline" };
        return link.call<{ ok: boolean; reason?: import("@ducter/protocol").UpdateReason; detail?: string }>("update", args, 30_000);
      },
    }),
    // D227: the home's own restart also waits for an AI agent updating here (it would cut it off).
    critical: () => [...(runner?.critical?.() ?? []), ...(agentsRef?.updating("local") ?? []).map((h) => `updating ${h}`)],
    holdCritical: (why) => runner?.holdCritical?.(why),
    working: () => tasks.list().filter((c) => c.attention === "working").length,
    settings: () => settings.get(),
    ...(u.run ? { run: u.run } : {}),
    // D224: the night runs Update all's plan (home first); this one's own night look only in tests that ask.
    autoEveryMs: u.autoEveryMs ?? 0,
    ...(u.graceMs !== undefined ? { graceMs: u.graceMs } : {}),
    ...(u.criticalWaitMs !== undefined ? { criticalWaitMs: u.criticalWaitMs } : {}),
  });
  updatesRef = updates;
  // research/244 rule 6: a held update note is said at the next quiet gap, not only at a hello.
  const updateTimer = setInterval(flushUpdate, 30_000);
  (updateTimer as { unref?: () => void }).unref?.();
  // D156: the AI agents' own versions and their updates (agents.ts). No channel is read in tests
  // unless a fetch is given.
  const a = opts.agents ?? {};
  const agentTesting = process.env.NODE_ENV === "test";
  const agentSys = a.sys ?? u.sys ?? realSys;
  const agentLatest = createAgentLatest({ dataDir, ...(a.fetch ? { fetch: a.fetch } : agentTesting ? {} : { fetch: (x, i) => fetch(x, i) }), env: process.env });
  const agentProbe = { exec: (argv: string[], ms?: number) => agentSys.run(argv, { timeoutMs: ms ?? 15_000 }), which: a.which ?? ((c: string) => whichNow(c)), env: process.env, dataDir, ...(agentTesting ? {} : { piBundled: bundledPiVersion }), dimRuntime: dimRuntimeAvailable };
  const isWorker = (dev: string) => devices.list().some((x) => x.kind === "worker" && (x.id === dev || x.name === dev));
  const agents = createAgentUpdates({
    log,
    sys: agentSys,
    latest: agentLatest,
    name: () => thisComputer(u.homeName),
    detect: a.detect ?? ((h) => detectAgent(h, agentProbe)),
    loggedIn: a.loggedIn ?? (async (h) => (await probeHarnesses({ ...agentProbe, only: [h] }))[0]?.loggedIn ?? false),
    busy: (device, h) => agentBusy(device, h),
    hold: (h, on) => runner?.holdHarness?.(h, on),
    workers: () => ({
      online: () => workers.online().map((w) => ({ id: w.deviceId, name: w.name })),
      update: async (id, args) => {
        const link = workers.link(id);
        if (!link) return { ok: false, reason: "offline" };
        return link.call<{ ok: boolean; reason?: import("@ducter/protocol").AgentReason; detail?: string }>("agent_update", args, 30_000);
      },
      // D362: 停止; an older worker doesn't know the op (no).
      stop: async (id, args) => {
        const link = workers.link(id);
        if (!link) return { ok: false };
        return link.call<{ ok: boolean }>("agent_update_stop", args, 10_000).catch(() => ({ ok: false }));
      },
    }),
    dataDir,
    settings: () => settings.get(),
    devices: async () => ((await devicesView?.frame())?.devices ?? []).map((x) => ({ id: x.id, name: x.name, awake: x.state === "awake", harnesses: x.harnesses })),
    probed: () => devicesView?.refresh(),
    ...(a.settleMs !== undefined ? { settleMs: a.settleMs } : {}),
    autoEveryMs: a.autoEveryMs ?? 0, // D224: the night is Update all's
    ...(a.exists ? { exists: a.exists } : {}),
  });
  function agentBusy(device: string, h: string): number {
    const here = (c: { place?: Place }) => {
      const dev = c.place && "device" in c.place ? c.place.device : undefined;
      return device === "local" ? !dev || dev === "local" || !isWorker(dev) : dev === device || (!!dev && devices.list().some((x) => x.id === device && x.name === dev));
    };
    const n = tasks.list().filter((c) => c.attention === "working" && c.harness === h && here(c)).length;
    const partner = device === "local" && partnerTurn && effectiveBrain(settings.get().brain, settings.brainChosen(), devicesView?.harnessesNow()).harness === h ? 1 : 0;
    return n + partner;
  }
  agentsRef = agents;
  // D363: the person's own agent folders and Ducter's tools folder on the home's PATH too.
  if (!agentTesting) widenAgentPath({ dataDir });
  // D371: and the home looks again within seconds of a change made by hand, as a worker does (an
  // app installed or signed in since: DeepSeek Harness.app's dsh, its 登录): a cheap fingerprint
  // every 5 s (no process started), a real probe only when it moved.
  if (!agentTesting) {
    let seen = agentSignature({ dataDir, which: (c) => whichNow(c) });
    const t = setInterval(() => {
      widenAgentPath({ dataDir });
      const now = agentSignature({ dataDir, which: (c) => whichNow(c) });
      if (now === seen) return;
      seen = now;
      devicesView?.refresh();
      devicesView?.changed();
    }, 5000);
    (t as any).unref?.();
  }
  // D363: putting agents on the home itself and signing them in here (a worker has its own, the
  // agent_setup op). No network or npm in tests unless a sys is given.
  const homeSetup =
    opts.agentSetup?.sys || !agentTesting
      ? createAgentSetup({
          dataDir,
          // D416: an agent's own sign-out runs through the runner's port (OAR), once a runner is set.
          // D630: Cursor's sign-in does too: OAR relays its cursor.com link, and the key stays
          // in the SDK's own store (never in Ducter's Log or a frame).
          sys: opts.agentSetup?.sys ?? {
            ...realAgentSetupSys({ platform: process.platform, arch: process.arch, which: (c) => whichNow(c) }),
            logout: async (h: string) => (await runner?.harness.logout?.(h)) ?? { ok: false },
            login: async (h: string, i: { signal: AbortSignal; onUrl: (url: string) => void }) => (await runner?.harness.login?.(h, i)) ?? { ok: false },
          },
          probe: async () => {
            widenAgentPath({ dataDir });
            devicesView?.refresh();
            devicesView?.changed();
          },
          changed: () => devicesView?.changed(),
          // D518: a sign-in is done when the agent's own check, run now, says so (never the card's
          // cached probe). Given a sys (tests, demos), only the check they give: never a real agent.
          ...(opts.agentSetup?.sys
            ? opts.agentSetup.signedIn
              ? { signedIn: opts.agentSetup.signedIn }
              : {}
            : {
                signedIn: async (h: string) => {
                  widenAgentPath({ dataDir });
                  // D820: an extra account is read in its own folder.
                  const acct = accountOfKey(h);
                  if (acct.slot) return (await probeAccount({ harness: acct.harness, slot: acct.slot, dataDir, exec: realEnvExec })).loggedIn;
                  return signedInNow(h, agentProbe);
                },
              }),
          ...(opts.agentSetup?.waitMs ? { waitMs: opts.agentSetup.waitMs } : {}),
          ...(opts.agentSetup?.checkMs ? { checkMs: opts.agentSetup.checkMs } : {}),
        })
      : undefined;
  // D440: a pasted key whose agent can't run here yet: pi goes into the home's own tools folder (no Terminal).
  keyPrepare =
    opts.keyPrepare ??
    (async (h) => {
      if (!homeSetup) return false;
      const ok = await installAndWait(homeSetup, h);
      widenAgentPath({ dataDir });
      devicesView?.refresh();
      return ok;
    });
  agentSetupOp = async (device, f) => {
    const isHome = device === "local" || device === "" || (await devicesView?.frame())?.devices.some((d) => d.home && d.id === device);
    if (isHome) {
      if (f.action === "look") {
        widenAgentPath({ dataDir });
        devicesView?.refresh();
        devicesView?.changed();
        return { ok: true };
      }
      if (!homeSetup) return { ok: false, reason: "failed" };
      // D820 (where.md §21): another account of the agent here. "new" with login makes its
      // folder and signs it in on the same card; a number names one already kept. Its sign-out
      // forgets it (the folder, with its sign-in, goes).
      let key = f.harness ?? "";
      if (f.slot !== undefined) {
        if (!moreAccounts(key)) return { ok: false, reason: "unknown" };
        if (f.slot === "new") {
          if (f.action !== "login") return { ok: false, reason: "unknown" };
          key = accountKey(key, newAccountSlot(dataDir, key));
          devicesView?.refresh();
        } else {
          if (!accountSlots(dataDir, key).includes(f.slot)) return { ok: false, reason: "unknown" };
          // A sign-in given up on an account never signed in forgets it too: nothing half-made stays.
          if (f.action === "cancel" && !(await probeAccount({ harness: key, slot: f.slot, dataDir, exec: realEnvExec })).loggedIn) f.action = "logout";
          if (f.action === "logout") {
            homeSetup.cancel(accountKey(key, f.slot));
            dropAccount(dataDir, key, f.slot);
            devicesView?.refresh();
            devicesView?.changed();
            return { ok: true };
          }
          key = accountKey(key, f.slot);
        }
      }
      if (f.action === "install") homeSetup.install(f.harnesses ?? []);
      else if (f.action === "login") homeSetup.login(key);
      else if (f.action === "code") homeSetup.code(key, f.code ?? "");
      else if (f.action === "cancel") homeSetup.cancel(key);
      else if (f.action === "logout") homeSetup.logout(key);
      return { ok: true };
    }
    const id = devices.list().find((x) => x.kind === "worker" && (x.id === device || x.name === device))?.id;
    if (!id) return { ok: false, reason: "unknown" };
    const link = workers.link(id);
    if (!link) return { ok: false, reason: "away" };
    try {
      await link.call("agent_setup", { action: f.action, ...(f.harnesses ? { harnesses: f.harnesses } : {}), ...(f.harness ? { harness: f.harness } : {}), ...(f.code ? { code: f.code } : {}) }, 30_000);
      return { ok: true };
    } catch {
      // A Ducter there from before D363 doesn't know the op.
      return { ok: false, reason: "failed" };
    }
  };
  // D772: one computer's ACP agents (Your devices › a device's agents). The home answers for
  // its own disk; a worker for its own over its socket (the worker op `acp`, cli/src/worker.ts),
  // and its next probe puts the change on its device card. A worker gone, or one from before this
  // op, says so: never the home's agents in its place.
  acpAgentsOp = async (device, f) => {
    const isHome = !device || device === "local" || (await devicesView?.frame())?.devices.some((d) => d.home && d.id === device);
    if (isHome) return acpOp(agentPlugins, f, opts.agentWhich ? { which: opts.agentWhich } : {});
    const id = devices.list().find((x) => x.kind === "worker" && (x.id === device || x.name === device))?.id;
    const link = id ? workers.link(id) : undefined;
    if (!link) return { agents: [], cant: "away" as const, ...(f.t === "agents_find" ? { found: [] } : {}) };
    try {
      return await link.call<import("./plugins/acp-ops.ts").AcpOpAnswer>("acp", { op: f }, 30_000);
    } catch (err) {
      // A Ducter there from before D772 doesn't know the op: update it there.
      const old = /unknown op/.test(String((err as Error)?.message));
      return { agents: [], cant: old ? ("old" as const) : ("away" as const), ...(f.t === "agents_find" ? { found: [] } : {}) };
    }
  };
  // D224: 全部更新 / Update all: the home's one plan, kept on disk, picked up again after its restart.
  const ua = opts.updateAll ?? {};
  const updateAll = createUpdateAll({
    dataDir,
    log,
    now: () => (u.sys ?? realSys).now(),
    updates: () => updates,
    agents: () => agents,
    devices: async () => (await devicesView?.frame())?.devices ?? [],
    busy: (device, h) => agentBusy(device, h),
    working: () => tasks.list().filter((c) => c.attention === "working").length + (runner?.critical?.() ?? []).length,
    settings: () => settings.get(),
    // D329: the home's Nowledge Mem is part of the plan when it is behind and Ducter can update it.
    mem: bridgeLink.memUpdate,
    ...(ua.tickMs !== undefined ? { tickMs: ua.tickMs } : {}),
    ...(ua.nightEveryMs !== undefined ? { nightEveryMs: ua.nightEveryMs } : testing ? { nightEveryMs: 0 } : {}),
    ...(ua.tz ? { tz: ua.tz } : {}),
  });
  updateAllRef = updateAll;
  // D228: 从外面连 / From outside: the person's own Cloudflare tunnel to their own domain, set
  // up by a task they start (its agent runs `ducter anywhere step …` against this home).
  let listening = 0;
  const homeLabel = () => savedHomeName(dataDir) ?? thisComputer(u.homeName);
  const anywhere: AnywhereCtl = createAnywhere({
    dataDir,
    port: () => listening,
    // D293: an address in the book coexists with the tunnel; only one set up by hand is "own".
    own: () => {
      const p = publicAddress(dataDir);
      return p && !bookHas(dataDir, p) ? p : undefined;
    },
    ways: { add: (u) => void addWay(dataDir, "tunnel", u), remove: (u) => void removeWay(dataDir, u) },
    ...(opts.anywhereSys ? { sys: opts.anywhereSys } : {}),
    ...(opts.anywherePollMs ? { pollMs: opts.anywherePollMs } : {}),
    ...(opts.anywhereStartMs ? { startMs: opts.anywhereStartMs } : process.env.DUCTER_ANYWHERE_START_MS ? { startMs: Number(process.env.DUCTER_ANYWHERE_START_MS) || undefined } : {}),
    ...(opts.anywhereStepWaitMs ? { stepWaitMs: opts.anywhereStepWaitMs } : {}),
    setup: {
      async openTask(brief, title) {
        const home = ((await devicesView?.frame())?.devices ?? []).find((d) => d.home);
        const body = home?.harnesses.find((h) => h.installed && h.loggedIn);
        if (!runner || !body) return console.warn(`[anywhere] no agent signed in on the home to set it up (${home ? home.harnesses.map((h) => `${h.harness}:${h.installed ? "installed" : "-"}/${h.loggedIn ? "signed in" : "-"}`).join(", ") || "none probed yet" : "no home"})`), undefined;
        const card = await runner.openTask({ persona: persona.id, title, brief, place: { kind: "none" }, harness: body.harness, language: langNow(), origin: "you" });
        return card.taskId;
      },
      open: (taskId) => {
        const a = tasks.get(taskId)?.attention;
        return !!a && !["done", "done_claimed", "failed", "dropped"].includes(a);
      },
      ask(taskId, hostname) {
        const w = words(ANYWHERE_ASK, langNow());
        const name = homeLabel();
        const decisionId = "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
        log.append({
          stream: "channel",
          origin: "system",
          kind: "decision",
          body: {
            decisionId,
            taskId,
            question: fill(w.question, { hostname, name }),
            goLabel: w.go,
            // Suggested, never applied by itself: it changes the person's own account (no timer).
            defaultOption: "go",
            reversible: false,
            anywhere: { hostname },
          },
        });
        const c = tasks.get(taskId);
        if (c) tasks.setState(taskId, "needs_you", c.residency);
        return decisionId;
      },
      cli: () => {
        const exe = compiled ? process.execPath : `${process.execPath} ${join(import.meta.dir, "../../cli/src/main.ts")}`;
        const q = (x: string) => (/^[\w./~-]+$/.test(x) ? x : `'${x.replaceAll("'", "'\\''")}'`);
        return `${exe.split(" ").map(q).join(" ")} --port ${listening}`;
      },
      homeName: homeLabel,
      lang: langNow,
      qr: qrRows,
    },
  });
  anywhereRef = anywhere;
  log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as import("@ducter/protocol").Bodies["decision_resolved"];
    if (decisions.get(r.decisionId)?.anywhere) anywhere.answered(r.decisionId, r.option === "go");
  });
  // D293: the book as this home holds it; each way checked from here (never in tests: no network).
  reachRef = createReach({
    dataDir,
    tunnelHost: () => anywhere.view()?.hostname,
    ...(opts.reachCheck ? { check: opts.reachCheck } : process.env.NODE_ENV === "test" ? {} : { check: proveHome(identity.fp) }),
    inUse: () => new Set([...[...ws.vias().values()].map((v) => v.url), ...workers.online().map((w) => w.via?.url)].filter((u): u is string => !!u)),
  });
  reachRef.onChange(() => {
    const f = waysFrame();
    ws.broadcast(f);
    workers.ways(f);
    devicesView?.changed();
  });
  workers.onChange(() => reachRef?.refresh());
  // D347: 加一台做事的电脑 / Add a computer for tasks: a code, the line to paste, and when it arrives.
  lendRef = createLend({ auth: devices, dataDir, bind: hostname, port: () => listening, broadcast: (f) => ws.broadcast(f) });
  // D514: the working copies tidied on each computer, for its card's quiet line.
  const tidiedCount = createTidied(log, () => devicesView?.changed());
  // D538: the home looks at itself every 15 s (memory, cores, disk, the kernel's stops); its card
  // hears a new look only when it moved enough to show. Tests and demos that fake the probes give
  // their own look, or none.
  const homeProbe = opts.deviceProbes ? opts.deviceProbes.resources : ((p) => () => p.look())(createResourceProbe({ dir: dataDir }));
  let homeLook: import("@ducter/protocol").DeviceResources | undefined;
  const lookHome = () =>
    homeProbe?.()
      .then((r) => {
        if (!r) return;
        const moved = resourcesMoved(homeLook, r);
        homeLook = r;
        if (moved) devicesView?.changed();
      })
      .catch(() => {});
  void lookHome();
  const homeLookTimer = homeProbe ? setInterval(lookHome, 15_000) : undefined;
  (homeLookTimer as { unref?: () => void } | undefined)?.unref?.();
  devicesView = createDevicesView({ allowance: (key) => allowanceOf(accountUsage.peek(key)?.usage), resources: () => homeLook, tidied: (id) => tidiedCount.of(id), anywhere, dataDir, auth: devices, workers, connected: () => ws.connected(), viaOf: (id) => ws.vias().get(id), ways: () => reachRef?.ways() ?? [], homeKey: identity, probes: opts.deviceProbes, ...(u.homeName ? { hostname: u.homeName } : {}), updates: () => updates, agents: () => agents, agentSetup: () => homeSetup, memOn: () => memOnRef?.() ?? false, memCarried: () => !!memRelayRef && (memOnRef?.() ?? false) && !!memCarriedRef?.(), recordsOn: () => settings.localAgents(), updateAll: () => updateAll, cuaSetup, mem: () => memPluginsRef, ...(agentTesting ? {} : { piBundled: bundledPiVersion }), self: { version, how: selfHow, platform: `${process.platform}-${process.arch}` }, ...(browser ? { browser } : {}), ...(ownPhone ? { ownPhone } : {}), ...(computer ? { computer } : {}), handsets, ...(opts.platform ? { platform: opts.platform } : {}), folderOf: (id) => { if (id === "local") { const f = homeFolderNow(); return { path: f.path, why: f.why }; } const p = settings.get().folderPaths?.[id]; return p ? { path: p, why: "chosen" as const } : undefined; }, call: () => callAbility(phone.available(), connections.view()), onDisconnect: (id) => {
    for (const s of push.forget(id)) void apns.revoke?.(s);
  } });
  updates.onChange(() => devicesView?.changed());
  updateAll.onChange(() => devicesView?.changed());
  connections.onChange(() => devicesView?.changed()); // D199: 打电话 signed in, signed out, removed
  agents.onChange(() => devicesView?.changed());
  // D440: a home that couldn't think and now can (a key, a sign-in): what the person said meanwhile is answered.
  devicesView.onChange(() => brainHold.seen());
  // D169: Nowledge Mem in the user's own agents, per device. Checked at start, each day, when a
  // computer comes online, and after a sign-in or an agent update (both refresh the devices).
  const mp = opts.memPlugins ?? {};
  // D169: only for someone who already has Mem connected (its identity bound, D141, and Mem not
  // answering "missing"); without Mem, nothing about its plugin shows, anywhere.
  const memConnected = mp.connected ?? (() => !!persona.mem && !settings.memMissing());
  const memOn = () => settings.get().memory && process.env.DUCTER_MEMORY !== "off" && memConnected();
  memOnRef = memOn;
  // D375: the home's own nmem for Mem's `connect --tool` (a test passes a fake; a test without one never runs nmem).
  const connectNmem = agentTesting ? undefined : nmemCall({ env: opts.bridgeLink?.env, timeoutMs: 5 * 60_000 });
  const connectLocal = mp.connectLocal ?? (connectNmem ? (args: string[]) => connectNmem(["connect", ...args]) : undefined);
  const memPlugins = createMemPlugins({
    dataDir,
    log,
    tasks,
    persona,
    runner: () => runner,
    on: memOn,
    lang: langNow,
    inspectLocal:
      mp.inspectLocal ??
      (agentTesting ? async () => undefined : () => inspectMemPlugins(nmemInspectExec(process.env))),
    // D466: the newest plugin versions out, from Mem's own `plugins check` on the home (never in a test without a fake).
    ...(mp.checkUpdates || !agentTesting ? { checkUpdates: mp.checkUpdates ?? (() => checkMemPluginUpdates(nmemInspectExec(process.env))) } : {}),
    // D480: an agent's mailbox, looked at where it runs (the person's own nmem there; read only).
    ...(mp.bridgeLookLocal || !agentTesting
      ? {
          bridgeLook: async (id: string, home: boolean) => {
              if (home) return (mp.bridgeLookLocal ?? (() => inspectMemBridge(nmemInspectExec(process.env))))();
              const link = workers.link(id);
              if (!link?.online()) return undefined;
              return link
                .call<import("@ducter/protocol/src/mem-plugins.ts").MemBridgeLook | null>("mem_bridge_look", {}, 60_000)
                .then((r) => r ?? undefined)
                .catch((err: unknown) => (/unknown op/.test(String((err as Error)?.message ?? err)) ? ("old" as const) : undefined));
            },
        }
      : {}),
    inspectWorker: async (id) => {
      const link = workers.link(id);
      if (!link?.online()) return undefined;
      return link.call<Record<string, import("@ducter/protocol").MemPluginView> | null>("mem_plugins", {}, 30_000).then((r) => r ?? undefined).catch(() => undefined);
    },
    devices: async () => ((await devicesView?.frame())?.devices ?? []).map((x) => ({ id: x.id, name: x.name, home: x.home, awake: x.state === "awake", harnesses: x.harnesses })),
    // D375: Mem's own `nmem connect --tool` (on the home here; on a worker its mem_connect op).
    ...(connectLocal || !agentTesting
      ? {
          connectTools: async (id: string, home: boolean, hs: string[]) => {
            if (home) {
              const tools = hs.flatMap((h) => (MEM_CONNECT_TOOLS[h] ? ["--tool", MEM_CONNECT_TOOLS[h]!] : []));
              if (!tools.length || !connectLocal) return undefined;
              const r = await connectLocal([...tools, "--on-conflict", "abort"]);
              void memHealth.refresh();
              if (!r) return undefined;
              const last = scrubMem(`${r.out}\n${r.err}`).split("\n").map((l) => l.trim()).filter(Boolean).pop();
              return { ok: r.code === 0, ...(r.code !== 0 && last ? { detail: last.slice(0, 160) } : {}) };
            }
            const link = workers.link(id);
            if (!link?.online()) return undefined;
            return link.call<{ ok: boolean; detail?: string }>("mem_connect", { harnesses: hs }, 6 * 60_000).catch(() => undefined);
          },
        }
      : {}),
    // D597: the agent's own plugin update commands, run there by Ducter (on a worker its mem_plugin_update op).
    ...(mp.updateLocal || !agentTesting
      ? {
          updateDirect: async (id: string, home: boolean, harness: string) => {
            if (home) return (mp.updateLocal ?? ((h: string) => runMemPluginUpdate(h, realMemUpdateSys())))(harness);
            const link = workers.link(id);
            if (!link?.online()) return undefined;
            return link
              .call<import("@ducter/protocol/src/mem-plugins.ts").MemUpdateRun | null>("mem_plugin_update", { harness }, 10 * 60_000)
              .then((r) => r ?? undefined)
              .catch((err: unknown) => (/unknown op/.test(String((err as Error)?.message ?? err)) ? ("old" as const) : undefined));
          },
        }
      : {}),
    ...(mp.everyMs !== undefined ? { everyMs: mp.everyMs } : agentTesting ? { everyMs: 0 } : {}),
    ...(mp.now ? { now: mp.now } : {}),
  });
  memPluginsRef = memPlugins;
  api.memPluginIn = (device, harness) => memPlugins.present(device, harness); // D168: a task there has it, in any form (research/48 M1)
  // D393: Mem carried to every task from this one connection: a relay for the task's nmem and Mem's
  // plugin as the home runs it, so a computer (or a sandbox on it) needs nothing of Mem's set up.
  // A test reaches the person's real Mem never: without a seam it carries nothing.
  const mr = opts.memRelay;
  const memCred = mr?.credential ?? (agentTesting ? () => undefined : () => readMemCredential());
  const memRelay = createMemRelay({
    secret: mcpSecret,
    credential: memCred,
    on: memOn,
    taskLive: (id) => {
      const c = tasks.get(id);
      return !!c && c.residency !== "archived" && c.attention !== "dropped";
    },
    kitDir: mr?.kitDir ?? (agentTesting ? () => undefined : (h) => (h === "claude-code" ? homeClaudeMemPlugin() : undefined)),
    ...(mr?.fetch ? { fetch: mr.fetch } : {}),
    used: (id) => {
      const c = tasks.get(id);
      if (c) log.append({ persona: c.persona, stream: `task:${id}`, origin: "task", kind: "task_event", body: { taskId: id, role: "system", from: "runner", text: "Nowledge Mem reached through the home", raw: { memory: "relay" } } });
    },
  });
  memRelayRef = memRelay;
  memCarriedRef = () => !!memCred();
  api.memCarry = {
    envFor: (id, base) => memRelay.envFor(id, base),
    kitFor: (id, h, base) => memRelay.kitFor(id, h, base),
    nmemIn: (device) => {
      if (!device || device === "local") return true;
      const w = workers.online().find((x) => x.deviceId === device || x.name === device);
      const st = w?.hello?.mem?.state;
      return !!st && st !== "absent";
    },
  };
  memPlugins.onChange(() => devicesView?.changed());
  {
    // A sign-in, a sign-out or an agent update refreshes the devices: read the check again.
    const v = devicesView;
    const refresh = v.refresh.bind(v);
    let soon: ReturnType<typeof setTimeout> | undefined;
    v.refresh = () => {
      refresh();
      if (soon) clearTimeout(soon);
      soon = setTimeout(() => void memPlugins.check(), 1_500);
    };
    // A computer that comes online is checked once it said hello.
    let up = new Set(workers.online().map((w) => w.deviceId));
    // D366: and once Nowledge Mem there turns ready (signed in, its agents connected), so the
    // agents' own Mem lines and a task's plugin there follow at once.
    const memReady = new Map<string, boolean>();
    workers.onChange(() => {
      const now = new Set(workers.online().filter((w) => w.hello).map((w) => w.deviceId));
      for (const id of now) if (!up.has(id)) void memPlugins.check(id);
      up = now;
      for (const w of workers.online()) {
        const ready = w.hello?.mem?.state === "ready";
        if (ready && memReady.get(w.deviceId) === false) void memPlugins.check(w.deviceId);
        memReady.set(w.deviceId, ready);
      }
    });
    // Memory switched back on: check everything again.
    let wasOn = memOn();
    settings.onChange(() => {
      const on = memOn();
      if (on && !wasOn) void memPlugins.check();
      wasOn = on;
    });
    void memPlugins.check();
  }
  devicesView.harnessesNow(); // probe once at start, so the partner's first turn knows who is signed in
  const sockets = splitSockets(ws.websocket, workers, { isLive: (id) => devices.isLive(id), nameOf: (id) => devices.list().find((d) => d.id === id)?.name, sweepMs: opts.sweepMs });
  // The iPhone app: this home's own Apple key if it has one, else the notification relay (D159).
  const relayAt = relayUrl();
  const apns = opts.apns ?? createAppPushSender(createApnsSender(loadApnsConfig(dataDir)), relayAt ? createRelayClient(relayAt, opts.relayFetch) : undefined);
  const pusher = createPusher({
    log,
    decisionOf: (id) => decisions.get(id),
    store: push,
    clock,
    personaName: () => persona.name,
    // D309: with more than one partner, each notification names whose it is.
    partnerOf: (e) => (partners.on() && partners.list().length > 1 ? partners.nameOf(e.stream.startsWith("channel:") ? e.stream.slice(8) : e.stream.startsWith("task:") ? tasks.get(e.stream.slice(5))?.persona : e.persona) : undefined),
    taskTitle: (id) => tasks.get(id)?.title,
    lastSummary: (id) => tasks.get(id)?.lastReport?.summary,
    holdMs: opts.pushHoldMs ?? (Number(process.env.DUCTER_PUSH_HOLD_MS) || undefined),
    enabled: opts.push ?? process.env.DUCTER_PUSH !== "off",
    fetcher: opts.pushFetch,
    apns,
    alive: (s) => s.deviceId === "local" || devices.isLive(s.deviceId),
    channelUp: (via) => ws.channelUp(via), // D277
    claimed: (k) => channels.claimed(k),
    // #407: a task's item is seen in its owner partner's conversation (each keeps its own read position).
    conversationOf: (e) => (e.stream.startsWith("task:") ? conversationOfTask(e.stream.slice(5)) : undefined),
  });
  // D306: the iPhone's Live Activities follow the Log, through the same key or relay as alerts.
  const ambient = createAmbient({
    log,
    store: openAmbientStore(dataDir),
    clock,
    sender: createActivitySender({ config: loadApnsConfig(dataDir), transport: opts.ambientTransport ?? http2Transport(), relayUrl: relayAt, relayFetch: opts.relayFetch }),
    alive: (d) => d === "local" || devices.isLive(d),
  });
  // D165/D243/D658: the person's zone. Where they are now is what their newest app said in
  // its hello; the quiet-hours zone is where the night was set (often the home's install zone, and
  // stale after travel), so it is only the fallback; then the home's default, then the server's.
  const zone = () => personalZoneNow() ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  // D222: every calendar account's calendars, merged (Accounts, the partner's calendar tool, the watcher).
  const calendar = createCalendar({ dataDir, connections, zone, log });
  calendarRef = calendar;
  // D341: 待办来源 / To-do sources. Tests never reach the real gh or the person's vaults.
  const srcTesting = process.env.NODE_ENV === "test";
  const taskSources = createTaskSources({
    dataDir,
    log,
    tasks,
    platform: opts.platform ?? process.platform,
    computer: () => savedHomeName(dataDir) ?? thisComputer(opts.update?.homeName),
    tell: (taskId, text) => void runner?.send(taskId, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${taskId} its to-do changed:`, (e as Error).message)),
    standing: { allows: (ref) => standing.allows("pr_review", ref), firstUse: (id) => standing.firstUse(id), allowsComment: (ref) => standing.allows("issue_comment", ref), dress: (b) => alwaysRef?.dress(b).always },
    stop: async (taskId) => {
      await runner?.drop(taskId).catch(() => {});
      const c = tasks.get(taskId);
      if (c && c.attention !== "dropped") tasks.setState(taskId, "dropped", c.residency, "its to-do was closed");
    },
    // D359: the pile counts its days in the person's zone and speaks their language.
    dayOf: (ms) => dayKey(ms, zone()),
    lang: () => (langNow().startsWith("zh") ? "zh" : "en"),
    name: () => persona.name,
    // research/244 rule 6: new to-dos wait for a quiet moment (no card open, the person not just
    // here, not quiet hours) and become one card then.
    quietGap: () => quietGap({ log, decisions, now: clock.now(), quiet: push.settings().quiet ?? null }),
    // D781 (offers-batch): and only when no offer card is open, the last was a while ago, and
    // the day's few are not used up; what arrives meanwhile joins the one held batch.
    offerRoom: () => offerRoom({ log, decisions, now: clock.now() }),
    // D806: a review request a live review Keep covers (its rounds review that owner's PRs) is never offered.
    reviewCover: createReviewCover({ log, keeps: () => keepsRef?.all() }),
    now: () => clock.now(),
    // D359: a handed-over to-do opens like 交给{name} on On hand: its repository's folder, its words as the brief.
    openTask: async (item, extra) => {
      // D395: the one resolver task_open uses: the computer with its code (or a clone first).
      const where = item.kind === "github" && item.where ? await repoWhere.resolve({ remote: item.where, texts: [item.title] }).catch(() => undefined) : undefined;
      const place = where?.ok ? where.place : item.kind === "github" ? placeForRepo((await newTask.options().catch(() => ({ places: [] }))).places, item.where)?.place : undefined;
      // D508: the to-do's whole title, and the person's language (never the issue's).
      // D522: its number starts the branch (`ducter/11028-<slug>`).
      // D806: a review request's task reviews (needs.reviews, D612): no branch of its own.
      const todo = item.kind === "github" && !item.review && /^#\d+$/.test(item.label) ? item.label.slice(1) : undefined;
      const r = await newTask.open({ words: item.title, title: item.title, language: langNow(), ...(place ? { place } : {}), ...(todo ? { todo } : {}), ...(item.review ? { needs: { reviews: true } } : {}), brief: `${item.title}\n\n${briefOf(item)}${extra ? `\n${extra}` : ""}` });
      if (!r.ok) return { ok: false, error: r.message ?? r.reason };
      return "card" in r ? { ok: true, taskId: r.card.taskId } : { ok: false, error: "it became a routine" };
    },
    // D359: the repository's own review guide, read from its folder on this computer when there is one.
    reviewGuide: async (repo) => {
      const p = placeForRepo((await newTask.options().catch(() => ({ places: [] }))).places, repo);
      const root = p && p.place.kind === "repo" && (!p.place.device || p.place.device === "local") ? p.place.repoPath.replace(/^~(?=\/)/, homedir()) : undefined;
      if (!root) return undefined;
      for (const f of [".claude/skills/review/SKILL.md", ".claude/commands/review.md", ".agents/skills/review/SKILL.md", "REVIEW.md", ".github/REVIEW.md"]) {
        try {
          const t = readFileSync(join(root, f), "utf8");
          if (t.trim()) return t.slice(0, 4000);
        } catch {
          // not there: the next
        }
      }
      return undefined;
    },
    // D385: handing several over: groups, New task's places and agents, the computers by name, the rules.
    handover: {
      persona: () => persona.id,
      groups: () => taskGroups,
      places: async () => {
        const o = await newTask.options().catch(() => ({ places: [], candidates: [] }) as { places: import("@ducter/protocol").PlaceChoice[]; candidates: { harness: string }[] });
        return { places: o.places, harnesses: (o.candidates ?? []).map((c) => c.harness) };
      },
      computers: () => [{ device: "local", name: computers.homeName() ?? "" }, ...(computers.workers?.() ?? []).map((w) => ({ device: w.id, name: w.name }))],
      rules: () => rules.list(),
      newTasks: () => settings.get().newTasks,
      // D395: the one resolver task_open uses, so the sheet's Where and the tasks it opens agree with it.
      repoWhere: (a) => repoWhere.resolve(a) as Promise<import("./task-sources/handover.ts").RepoWhereAnswer>,
      // D633's reader: a review's "fixed" comment is only made for a PR GitHub says merged.
      prState: (ref) => opts.taskSources?.prState?.(ref) ?? holdings.readPr(ref),
      addRule: (r) => void rules.add(r),
      open: async (input) => {
        if (!runner) throw new Error("Tasks can't run right now.");
        return runner.openTask(input);
      },
      // D638: the New task composer's early open (D120): the card stands at once (queued,
      // provisioning) and its brief reaches the agent when the to-dos have been read.
      ...(runner?.openTaskEarly ? { openEarly: (input, brief) => runner!.openTaskEarly!(input, brief) } : {}),
      tell: (taskId, text) => void runner?.send(taskId, text, undefined, "ducter").catch((e) => console.warn(`[core] couldn't tell ${taskId} about its hand-over:`, (e as Error).message)),
    },
    ...(srcTesting ? { ghRun: async () => ({ code: 127, out: "", err: "", missing: true as const }), home: join(dataDir, "no-home") } : {}),
    ...(opts.taskSources ?? {}),
  });
  // D385: plan first's lead part reports its plan here (only that task sees the tool).
  mcp.registerWhen(
    "task",
    "plan_report",
    "Only for a task whose brief says it plans a hand-over: the plan, every to-do in exactly one place (fixed, one, line, side, later), and the person's limits. Call once (again after the person replies), then report_to_main done.",
    PLAN_SCHEMA,
    async (args, ctx) => {
      if (!ctx.taskId) throw new Error("plan_report requires a task token");
      const r = taskSources.handover?.planReport(ctx.taskId, args) ?? { ok: false, error: "No hand-over here." };
      if (!r.ok) return r.error ?? "Not kept.";
      return "Plan kept. Now call report_to_main with state done and one plain line; the person sees the plan as a card.";
    },
    (ctx) => !!ctx.taskId && !!taskSourcesRef?.handover?.isPlanTask(ctx.taskId),
  );
  // D612: a task is a review task only when the partner said so once at task_open (needs.reviews,
  // judged from the brief), never by counting review_report calls or matching words in the brief. Code
  // guards it: a task that opens its own PR is never a review task. The tools read this one flag.
  const reviewTasks = new Map<string, boolean>();
  /** Tasks seen opening a PR of their own (`gh pr create`, read by its grammar, never by words). */
  const ownPr = new Set<string>();
  const noteOwnPr = (e: LogEvent) => {
    if (e.kind !== "task_event") return;
    const b = e.body as Bodies["task_event"];
    if (b.role !== "tool" || !b.tool) return;
    const input = b.tool.input as { command?: unknown; cmd?: unknown; argv?: unknown; script?: unknown } | undefined;
    const cmds = [input?.command, input?.cmd, input?.script, Array.isArray(input?.argv) ? input.argv.join(" ") : undefined].filter((x): x is string => typeof x === "string" && !!x.trim());
    if (cmds.some((cmd) => outwardOf(cmd).some((a) => a.kind === "pr_create"))) ownPr.add(b.taskId);
  };
  log.subscribe(noteOwnPr);
  const isReviewTask = (taskId: string) => {
    if (ownPr.has(taskId) || work.owned.of(taskId).length > 0) return false;
    const known = reviewTasks.get(taskId);
    if (known !== undefined) return known;
    const opens = log.read({ stream: `task:${taskId}`, kinds: ["task_open"], limit: 20 });
    // The partner's judgment at open stands on its own; without it, only a home with GitHub can
    // have review work from before the field (the legacy case below).
    if (opens.some((e) => (e.body as Bodies["task_open"]).needs?.reviews === true)) return reviewTasks.set(taskId, true), true;
    if (!taskSourcesRef?.view().sources.some((x) => x.kind === "github")) return false;
    // D612: the partner's one judgment at open, recorded on the task; never what its words look like.
    // A task in rounds that already has one of the old review boards keeps its review work from
    // before this field existed (its Keep would otherwise lose review_report mid-life); no words are read for it.
    const legacy =
      !opens.some((e) => (e.body as Bodies["task_open"]).needs !== undefined) &&
      log.read({ stream: `task:${taskId}`, kinds: ["task_loop"], limit: 1 }).length > 0 &&
      apps.list(persona.id).some((a) => a.kind === "reviews" && appTasks(a).some((t) => t.id === taskId));
    const yes = opens.some((e) => (e.body as Bodies["task_open"]).needs?.reviews === true) || legacy;
    reviewTasks.set(taskId, yes);
    return yes;
  };
  isReview = isReviewTask;
  // D528: the round a review_report belongs to: the task's own timer (or condition) that last woke
  // it. Two reports under the same wake are one round; the later is its final look.
  const roundOf = (taskId: string): string | undefined => {
    const ws = log.read({ stream: "channel", kinds: ["waiter"], limit: 2000 });
    for (let i = ws.length - 1; i >= 0; i--) {
      const w = ws[i]!.body as Bodies["waiter"];
      if (w.taskId === taskId && w.wakes === "task" && w.state === "fired" && !w.limit) return w.waiterId;
    }
    return undefined;
  };
  mcp.registerWhen(
    "task",
    "review_report",
    "For a task that reviews pull requests every so often, from your round's final look (the end-of-round check for new requests included): every PR waiting on the person (ref owner/repo#number, its title, the head commit you looked at, its ci state there, changed true when you reviewed it this round), and for each one reviewed its review: body (your conclusion, in the PR's own language; alone when there is nothing to change) and drafted comments (kind problem or suggestion, path, line, text). Ducter posts at once what the person said may go without asking, and puts the rest on one card at once; never post reviews yourself and never leave a draft in a report. Whenever a later look finds more (or the person asks about one PR between rounds), call it again with the whole list: the later call replaces the earlier one for this round. Then wait_for the next round; a round that only calls this needs no report_to_main.",
    REVIEW_ROUND_SCHEMA,
    async (args, ctx) => {
      if (!ctx.taskId) throw new Error("review_report requires a task token");
      const r = await taskSources.pile.round(ctx.taskId, args, { ...((k) => (k ? { round: k } : {}))(roundOf(ctx.taskId)) });
      if (!r.ok) return r.error ?? "Not kept.";
      // D650 (B10): the PRs it reviewed are never its own (hel: #419 was counted as the 403 task's PR).
      work.owned.reviewed(ctx.taskId, (Array.isArray(args?.prs) ? args.prs : []).map((x: { ref?: unknown }) => String(x?.ref ?? "")).filter(Boolean));
      // D413: what the person said may go without asking went now; only the rest is on the card.
      const went = r.posted?.length ? `${r.posted.length} review${r.posted.length === 1 ? "" : "s"} went to GitHub without asking, as the person said (${r.posted.map((p) => p.ref).join(", ")}). ` : "";
      const asks = r.asking && (went || r.drafted) ? `${r.asking} unsent draft${r.asking === 1 ? "" : "s"} wait on one card; Ducter posts them on Go. ` : "";
      // D528: a later call in the same round replaced the earlier one; a new request was said to the person once.
      const again = r.replaced ? "It replaces this round's earlier review_report. " : "";
      const told = r.told?.length ? `The person was told once of the new request${r.told.length === 1 ? "" : "s"} (${r.told.join(", ")}); don't report ${r.told.length === 1 ? "it" : "them"} for that alone. ` : "";
      return went || r.drafted
        ? `Kept. ${again}${told}${went}${asks}Don't post or ask yourself. Now wait_for the next round and end your turn.`
        : `Kept: nothing new to ask the person. ${again}${told}Now wait_for the next round and end your turn.`;
    },
    (ctx) => !!ctx.taskId && isReviewTask(ctx.taskId),
  );
  // D596: 开好 PR 交给帮手 / the dev flow the person allowed once: on work they asked for, once it is
  // verified, the task asks Ducter to push its branch and open its PR (the same write as the opened
  // task's Open PR, ready for review), then hands the PR to the helper they named. The task judges
  // "verified" (the model judges); code guards the rest: a kept pr_open go covers this task, its own
  // branch (never the base or the default branch, never --force), one PR a task, never a merge.
  const prOpenGo = (taskId: string) => standing.covers("pr_open", { taskId, ...whereOf(taskId) });
  /** D598: what a PR handed to a helper on this home says (D292: a table per language). */
  const HAND_WORDS = {
    zh: { ask: "请接手 {pr}：这个任务的改动已验证，按你自己的要求跟到底（独立评审，需要就修或请原任务返工，通过后按仓库流程批准）。", head: "{name} 的任务「{title}」：" },
    en: { ask: "Please take {pr}: this task's work is verified; own it to the end by your own rules (an independent review, fix or send rework back to the task, then approve the way the repository does).", head: '{name}\'s task "{title}":' },
  };
  /**
   * D596's one seam for handing an opened PR to the person's helper (a Keep of theirs), D598's
   * mechanism: the PR is written at the helper's address on this home (`bridge_msg` in, `local`,
   * `fromTask`: never through Mem, never a card), which wakes the partner at once to open the helper's
   * task for it (or a Keep in rounds takes it as its next round's ask, started now). `taken` is true
   * only once a task of the helper's has it (its claim logged): never at the moment it is handed, so
   * the task and the partner say 交给了，等它接手 until the claim comes into the task.
   */
  const handToKeep = (keepId: string, item: { taskId: string; pr: string; said: string }): { taken: boolean; handed: boolean } => {
    const k = keepsRef?.get(keepId);
    if (!k || k.life !== "on") return { taken: false, handed: false };
    const w = words(HAND_WORDS, langNow());
    const title = tasks.get(item.taskId)?.title ?? "";
    const text = fill(w.ask, { pr: item.pr });
    if (k.from.kind === "helper") {
      const helper = helpersRef?.get(k.from.helperId);
      if (!helper) return { taken: false, handed: false };
      const head = fill(w.head, { name: persona.name, title });
      const r = handoffs.giveLocal({ helper, text, fromTask: item.taskId, fromTaskTitle: title, fromName: title || persona.name, head, item: { kind: "pr", ref: item.pr, title: item.pr }, ...(k.persona ? { persona: k.persona } : {}) });
      const taken = r.handoff.state === "taken" || r.handoff.state === "done";
      return { taken, handed: true };
    }
    if (k.from.kind === "loop") {
      void keepsRef!.change(keepId, { next: `${text}（${item.pr}）`, act: { action: "look_now" } }, { by: "partner" }).catch(() => {});
      return { taken: false, handed: true };
    }
    return { taken: false, handed: false };
  };
  /** The person's Keep the task's hand_to names (as they called it), if this home has one. */
  const keepNamed = (persona: string, name: string) => {
    const norm = (x: string) => x.toLowerCase().replace(/[\s_-]+/g, "");
    const n = norm(name);
    return n ? keepsRef?.sheets(persona).find((k) => norm(k.title).includes(n) || n.includes(norm(k.title))) : undefined;
  };
  mcp.registerWhen(
    "task",
    "open_pr",
    "The user let your verified work go to a PR without asking (What you may do without asking). Once it is verified to their standard: the tests and checks the work needs ran and passed (a build, a device or browser check where it touches one); list them in checks. Ducter pushes your branch and opens the PR for review. Then hand the PR to the helper or person they named, with its link. Not verified yet: don't call it; keep working, or report what is left. Never merge.",
    {
      type: "object",
      properties: {
        title: { type: "string", description: "The PR's title, in the repo's language" },
        body: { type: "string", description: "What changed and how it was verified" },
        checks: { type: "array", items: { type: "string" }, description: "What you ran that verified it, each with its result" },
        hand_to: { type: "string", description: "Who it goes to next, as the user named them (a helper or person)" },
      },
      required: ["title", "checks"],
    },
    async (args: { title?: unknown; body?: unknown; checks?: unknown; hand_to?: unknown }, ctx) => {
      const taskId = ctx.taskId;
      if (!taskId) throw new Error("open_pr requires a task token");
      const card = tasks.get(taskId);
      if (!card || card.place.kind !== "repo") return { ok: false, error: "This task has no branch of its own to open a PR from." };
      // D780: a task that started from untrusted content opens no PR under a standing go: it asks.
      if (card.untrusted) return { ok: false, error: "This task started from content that isn't the user's own words, so its PR goes only on the user's own Go. Nothing was pushed. Ask with report_to_main: needs_input, a blocking question with step pr_open." };
      const s = prOpenGo(taskId);
      if (!s) return { ok: false, error: "The user hasn't said this may go without asking here. Nothing was pushed; offer it in your report." };
      const checks = Array.isArray(args?.checks) ? args.checks.map((x) => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 12) : [];
      if (!checks.length) return { ok: false, error: "Say what you ran that verified it (checks). Not verified yet: don't open it; keep working, or say in your report what is left." };
      const opened = log.read({ stream: "channel", kinds: ["job_status"], limit: 2000 }).map((e) => e.body as Bodies["job_status"]).find((b) => b.taskId === taskId && b.act === "open_pr" && b.state === "done")?.ref;
      const had = work.owned.of(taskId)[0] ?? opened;
      if (had) return { ok: false, error: `This task already has its PR (${had}). Push updates to your branch (allowed); hand it over if you haven't.` };
      if (!runner?.openPr) return { ok: false, error: "Opening a PR isn't available right now. Say so in your report." };
      const title = String(args?.title ?? "").trim().slice(0, 200);
      if (!title) return { ok: false, error: "open_pr needs a title." };
      const body = typeof args?.body === "string" ? args.body : "";
      const r = await runner.openPr(taskId, { title, body, ready: true });
      if (!r.ok || !r.ref) return { ok: false, error: `${r.message} Nothing more was done; say it in your report.` };
      const handTo = typeof args?.hand_to === "string" ? args.hand_to.trim().slice(0, 80) : "";
      log.append({ stream: "channel", origin: "system", kind: "job_status", body: { jobId: `pr_${taskId}`, taskId, state: "done", text: `Ducter opened this task's PR under the user's word: ${r.ref}`, act: "open_pr", ref: r.ref, by: "rule", standing: s.id, said: s.text, checks } });
      const keep = handTo ? keepNamed(card.persona ?? persona.id, handTo) : undefined;
      const hand = keep ? handToKeep(keep.id, { taskId, pr: r.ref, said: s.text }) : { taken: false, handed: false };
      const handed = hand.taken;
      if (standing.firstUse(s.id)) {
        const n = r.ref.match(/\/pull\/(\d+)/)?.[1];
        // D667 (research/247 Brief A): the first-use fact joins the task's own card, never a
        // line of the partner's; the markdown link is the card's own plain words.
        const text = prFirstLine(langNow(), { title: card.title, link: `[${n ? `#${n}` : r.ref}](${r.ref})`, ...(handTo ? { who: handTo } : {}) }).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
        log.append({ stream: `task:${taskId}`, origin: "system", kind: "subject_info", body: { taskId, text } });
      }
      return {
        ok: true,
        pr: r.ref,
        note: handed
          ? `${r.message} It is in Done for you with the user's words, and ${keep!.title} has taken it. Report done with the PR in evidence. Never merge it.`
          : hand.handed
            ? `${r.message} It is in Done for you with the user's words. Ducter handed it to ${keep!.title} on this home: it is handed, not taken, until ${keep!.title}'s answer comes here saying one of its tasks took it; if nothing takes it in ten minutes the user hears so once, with the offer to do it directly. Don't message it again and never say it is taken over before. Report done with the PR in evidence (say it is handed over and waiting to be taken). Never merge it.`
            : `${r.message} It is in Done for you with the user's words. Now hand it to ${handTo || "the helper or person the user named"} with its link and what it is (agent_message, or your own Bridge tool): it goes without a card. Don't say it is handed over until it answers. Then report done with the PR in evidence. Never merge it.`,
      };
    },
    (ctx) => !!ctx.taskId && tasks.get(ctx.taskId)?.place.kind === "repo" && !!prOpenGo(ctx.taskId),
  );
  taskSourcesRef = taskSources;
  // D413: a standing permission kept: every draft that waits inside it goes now (its card shrinks or
  // settles), and the review task hears that Ducter posts from now on.
  standing.onGrant(() => {
    void taskSources.pile
      .postWaiting()
      .then((went) => {
        for (const w of went)
          runner
            ?.send(w.taskId, `[Ducter] The person said reviews go to GitHub without asking: ${w.posted.length} of your drafts went now. From now on Ducter posts what your review_report drafts inside that, and asks only for the rest; don't post them yourself and don't ask about them.`, undefined, "ducter")
            .catch(() => {});
      })
      .catch((err) => console.warn("[standing] couldn't post what waits:", (err as Error).message));
  });
  if (opts.taskSources?.ask) taskSources.setAsk(opts.taskSources.ask);
  const proactive = createProactive({
    calendarIds: (a) => calendar.seenIds(a),
    dataDir,
    log,
    clock,
    persona,
    connections,
    settings,
    push,
    pusher,
    claimed: (k) => channels.claimed(k),
    // D359: the to-dos it can clear today, inside the morning note with their own Go.
    morningFinds: (noteId) => {
      const findId = `find_${randomBytes(6).toString("hex")}`;
      const m = taskSources.pile.morning(noteId, findId);
      return m ? [{ findId, kind: "todos" as const, text: m.text, how: m.how, decisionId: m.decisionId, goLabel: m.goLabel }] : [];
    },
    rules,
    decisions,
    runner: () => runner,
    ...(opts.proactive?.triage ? { triage: opts.proactive.triage } : {}),
    ...(opts.proactive?.judge ? { judge: opts.proactive.judge } : {}),
    ...(opts.proactive?.drafter ? { drafter: opts.proactive.drafter } : {}),
    ...(opts.proactive?.monthTokens ? { monthTokens: opts.proactive.monthTokens } : {}),
    present: () => ws.present(),
    zone,
    agentName: () => HARNESSES[brainInUse().harness]?.name,
    // D368: what the person is focused on (Mem's Working Memory) ranks the morning's finds.
    workingMemory,
    // D388: a question a said find left open (a public plan's day or time) may be looked up on the web.
    webLook: () => api.webLook,
    // D623: the day after the first run: code's true facts; the partner says them.
    dayAfter: {
      facts: ({ now, tz }) =>
        dayAfterFacts(
          {
            log,
            task: (id) => tasks.get(id),
            keeps: keeps.all(),
            connections: connections.view(),
            channels: channels.view(),
            apps: apps.list(persona.id),
            persona: persona.id,
          },
          now,
          tz,
        ),
      canSpeak: () => {
        const hs = devicesView?.harnessesNow();
        return !hs || hs.some((x) => x.loggedIn && x.installed !== false && !!(HARNESSES as Record<string, { partner?: boolean } | undefined>)[x.harness]?.partner);
      },
    },
    // D713 (persoffer): with several partners, each gathers its own offers from its own
    // material: its tasks (a Keep's rounds are among them), its conversation. The home's to-do pile
    // and the Mem reads stay the default partner's.
    ...(partners.on() ? { partners: () => partners.list().filter((p) => isOther(p.id)).map((p) => ({ id: p.id, name: p.name })) } : {}),
    // D458: offers from past the accounts: the default partner's finished tasks, what it was told, Mem.
    wider: (c, who) => {
      const owner = who?.id;
      const mine = tasks.list().filter((t) => (owner ? t.persona === owner : !isOther(t.persona)));
      // #357: each line with what the Log says came of it (the task it started, the partner's answer).
      const talk = talkFromLog(log, channelOf(owner), (e) => e.origin === "user" && (!!owner || !isOther(e.persona)) && !(e.body as { forwarded?: unknown }).forwarded);
      const refs = owner
        ? []
        : [...taskSources.pile.all(), ...taskSources.pile.handedOver()].map((p) => ({ ref: p.item.ref, label: p.item.label, title: p.item.title, state: p.item.state, ...(p.item.url ? { url: p.item.url } : {}), ...(p.item.updatedAt ? { updatedAt: p.item.updatedAt } : {}) }));
      return gatherLeads({ ...c, tasks: mine, talk, refs, briefOf: briefReader(log), ...(!owner && memLookRef && settings.get().memory ? { mem: memLookRef } : {}) });
    },
    ...(opts.proactive?.spotter ? { spotter: opts.proactive.spotter } : {}),
    ...(opts.proactive?.cross ? { cross: opts.proactive.cross } : {}),
  });
  proactiveRef = proactive;
  // D805: a zone kept across the restart (the person's last app, from disk) arms a personal
  // routine that waited at start; without this it would wait for a client that may not connect.
  const keptZone = proactive.clientZone();
  if (keptZone) work.routines.setUserZone(keptZone);
  // D623: the day after's one offer of a cadence. It appears only once the partner's recap is
  // in the Log (so it stands under those words, never before them), and it is a quiet `finds` note
  // with two chips: no decision, no needs count, no default, no timer. Taken turns the morning note
  // on (and the partner says one short line); declined or ignored changes nothing. Ignored settles
  // on the person's next message (the engine's `answer`/`onEvent`), so it is never asked again.
  const ensureDayAfterOffer = () => {
    const said = log.read({ stream: "channel", kinds: ["ai_msg"], limit: 500 }).some((e) => !!(e.body as Bodies["ai_msg"]).dayAfter);
    if (!said) return;
    const asked = log.read({ stream: "channel", kinds: ["finds"], limit: 500 }).some((e) => (e.body as Bodies["finds"]).ask === "day_after");
    if (asked) return;
    log.append({
      stream: "channel",
      origin: "partner",
      kind: "finds",
      body: { noteId: `n_${crypto.randomUUID().replaceAll("-", "").slice(0, 10)}`, rung: "day_after", opening: W.dayAfterAsk(langNow()), finds: [], ask: "day_after" },
    });
  };
  ensureDayAfterOffer();
  log.subscribe((e) => {
    if (e.kind === "ai_msg" && (e.body as Bodies["ai_msg"]).dayAfter) ensureDayAfterOffer();
  });
  // D388: the dry replay: a second engine on a scratch folder, the same sources and agent, nothing sent.
  let replaying = false;
  replayRef = async (o) => {
    if (replaying) throw new Error("a replay is already running");
    replaying = true;
    try {
      return await replayProactive({ connections, settings, rules, log, persona, zone, harness: () => runner?.harness, pick: brainInUse, webLook: () => api.webLook, calendarIds: (a) => calendar.seenIds(a) }, o);
    } finally {
      replaying = false;
    }
  };
  // D464: `ducter proactive week`: the offers of the last weeks, counted from the Log (read-only).
  weekRef = (n) => {
    const weeks = Math.min(WEEKS_MAX, Math.max(1, Math.floor(n ?? WEEKS_DEFAULT)));
    const now = clock.now();
    const z = zone();
    const since = weeksSince(now, z, weeks);
    // D674: the shadow's labels (any age) and its gate now, from the Log alone.
    return weekReport(readWeekEvents(log, since), { now, zone: z, weeks, mode: settings.get().proactive ?? "off", weights: proactive.weights(), shadow: readShadowEvents(log, since), labels: readShadowLog(log, since).labels, gate: proactive.shadowReview().gate });
  };
  // D368: read once at the start, so the partner's first turn already has the day's focus (never awaited).
  void workingMemory.refresh().catch(() => undefined);
  registerProactiveTools(mcp, rules, proactive, (links, whys) => void Object.assign(noticedSources, { links, whys }));

  const server = Bun.serve<WsData | WorkerSocketData>({
    hostname,
    port: opts.port ?? Number(process.env.DUCTER_PORT || 7777),
    idleTimeout: 120,
    async fetch(req, srv) {
      const url = new URL(req.url);
      // D228: the tunnel's self-check (does this address still lead here, also as a WebSocket?).
      // A random per-home string; nothing else.
      if (url.pathname === CHECK_PATH) {
        if (req.headers.get("upgrade")?.toLowerCase() === "websocket") return srv.upgrade(req, { data: { anywhereCheck: true } as unknown as WsData }) ? undefined : new Response("upgrade failed", { status: 400 });
        return new Response(anywhere.checkToken(), { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
      }
      // D293: the home proves it is itself (its key signs the device's nonce), before the gate:
      // a device asks this of a way it hasn't used yet, before it shows that way its token.
      if (url.pathname === CHALLENGE_PATH) {
        const n = url.searchParams.get("n");
        if (!okNonce(n)) return new Response("bad nonce", { status: 400 });
        return Response.json(identity.prove(n), { headers: { "cache-control": "no-store" } });
      }
      // D520: a device whose socket was refused asks whether its credential still stands here.
      // Only this signed answer may send it back to pairing; a refused upgrade alone never does
      // (a proxy says 502 while the home restarts).
      if (url.pathname === STANDING_PATH) {
        const n = url.searchParams.get("n");
        if (!okNonce(n)) return new Response("bad nonce", { status: 400 });
        const a = req.headers.get("authorization") ?? "";
        const token = req.headers.get("x-ducter-device") ?? (a.startsWith("Bearer ") ? a.slice(7).trim() : "");
        if (!token) return new Response("no credential", { status: 400 });
        const s = devices.standing(token);
        return Response.json(identity.attest(s.standing, s.device, n), { headers: { "cache-control": "no-store" } });
      }
      // #374: validated local custom clay figures under <dataDir>/figures/<slug>/ (checked before webStatic's /app/ 404).
      const customFig = /^\/app\/art\/custom-fig\/([a-z][a-z0-9-]{1,31})\/([a-z_]{1,20})\.(webp|png)$/.exec(url.pathname);
      if (customFig && (req.method === "GET" || req.method === "HEAD")) {
        // D808: a drawn partner's frames while it is a draft (its card shows them), under a draft- slug.
        const asset = partnerDrafts.resolveAsset(customFig[1]!, customFig[2]!) ?? customFigures.resolveAsset(customFig[1]!, customFig[2]!);
        if (!asset) return new Response("not found", { status: 404, headers: { "cache-control": "no-store" } });
        // no-cache with an ETag: a changed folder shows at once, an unchanged frame is a 304.
        const res = await serveFile(req, asset.path, asset.type, "no-cache");
        return req.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      // The phone/web client's own files are public (web.ts); everything it talks to is not.
      const page = await webStatic(req);
      if (page) return page;
      // D405: an app's frame for the web: by its one-app token, under the app's own policy and a
      // sandbox (an opaque origin: no cookies, no storage, no network but what the policy allows).
      const frame = /^\/app-frame\/([A-Za-z0-9_-]{16,64})$/.exec(url.pathname);
      if (frame && req.method === "GET") {
        const doc = apps.frameDoc(frame[1]!);
        if (!doc) return new Response("gone", { status: 404, headers: { "cache-control": "no-store" } });
        return new Response(doc, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": `${appCsp("message")}; sandbox ${APP_SANDBOX}`, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } });
      }
      // D562: an app's own icon and Home Screen manifest, by its key (a Home Screen, a manifest
      // fetch and the Mac's Dock send no token). Only its name, mark and clay: nothing it keeps.
      const icon = /^\/app-icon\/(a[0-9a-f]{1,15})\/([A-Za-z0-9_-]{22})\/(?:(icon)-(\d{2,4})\.png|manifest\.webmanifest)$/.exec(url.pathname);
      if (icon && (req.method === "GET" || req.method === "HEAD")) {
        const m = apps.byIconKey(icon[1]!, icon[2]!);
        if (!m) return new Response("gone", { status: 404, headers: { "cache-control": "no-store" } });
        const res = appIconResponse(m, !!icon[3], Number(icon[4] ?? 0), url.pathname.replace(/[^/]*$/, ""));
        return req.method === "HEAD" ? new Response(null, { status: res.status, headers: res.headers }) : res;
      }
      // D206: a picture's bytes, by its key (an <img> sends no token); everything else about it is behind the gate.
      const pic = await media.serve(req);
      if (pic) return pic;
      // D393: the Mem relay carries its own per-task key (a sandbox holds no device token).
      if (url.pathname === "/mem" || url.pathname.startsWith("/mem/")) return (await memRelayRef?.handle(req)) ?? new Response("not found", { status: 404 });
      // D620: a Keep's doorbell (a secret URL; a body it never reads) is before the gate, like
      // a picture's bytes: the caller is a CI job or a script with no device token.
      const bell = await handleDoorbell(req, keeps);
      if (bell) return bell;
      // Off-machine callers need a paired device token (auth.ts); /pair is answered here.
      const g = await gate.check(req, srv.requestIP(req)?.address);
      if (!g.pass) return g.response;
      // D293: which way this request came in by, for the socket it may open.
      const via = () => viaOf(req, srv.requestIP(req)?.address, reachRef?.ways() ?? []);
      const d = deviceRoutes(req, g, srv, workers, via);
      if (d) return d === "upgraded" ? undefined : d;
      const api = await webApi(req, g, { decisions, push, pusher, apns, personaName: () => persona.name, version, media, handsets, ambient, deviceOf: (r) => gate.deviceOf(r), share: (b) => ws.share(b), partners: () => ws.partnerList() });
      if (api) return api;
      if (url.pathname === "/ws") {
        // Block cross-site WebSocket hijacking from browser pages; native clients send no Origin
        // (the desktop sends its own address). Only this server's own origin counts: a page from
        // another local port (a dev server, another app) is another site. Through an SSH tunnel
        // the Host is the tunnel's, and so is the page's origin.
        // A device token can't ride along ambiently (no cookies), so it needs no origin check.
        if (g.via === "local" && !sameOriginWs(req)) return new Response("forbidden", { status: 403 });
        // The device rides along so a revoked device's live socket can be closed (workers.ts).
        // D238: a paired app that dials in over loopback (an SSH tunnel) is still that device when
        // it offers its token: its phone's 用这台手机 is spoken for by it alone.
        const own = g.via === "device" ? g.device : gate.deviceOf(req);
        const data = { ...ws.newData(), ...(own ? { device: own } : {}), via: via(), ...(g.via === "local" ? { local: true } : {}) };
        // A browser that offered ["ducter", <token>] gets "ducter" back: Bun echoes the first
        // offered subprotocol by itself (adding the header again would send it twice).
        return srv.upgrade(req, { data }) ? undefined : new Response("upgrade failed", { status: 400 });
      }
      if (url.pathname === "/mcp") return mcp.handle(req);
      if (url.pathname === "/health") return Response.json({ ok: true, headSeq: log.head(), build: BUILD, version });
      return new Response("not found", { status: 404 });
    },
    // D228: the self-check's socket says the check string and closes; every other socket is Ducter's.
    websocket: {
      ...sockets,
      open: (w) => ((w.data as { anywhereCheck?: boolean })?.anywhereCheck ? (w.send(anywhere.checkToken()), w.close(1000, "ok")) : sockets.open!(w)),
      message: (w, m) => ((w.data as { anywhereCheck?: boolean })?.anywhereCheck ? undefined : sockets.message(w, m)),
      close: (w, code, reason) => ((w.data as { anywhereCheck?: boolean })?.anywhereCheck ? undefined : sockets.close!(w, code, reason)),
    },
  });
  const port = server.port!;
  listening = port;
  void anywhere.resume().catch((e) => console.warn("[anywhere]", e));
  // D276: the chat apps connected before (their sockets and long polls) start once the home listens.
  // D627: a home frozen for a move stays frozen across a restart; --unfreeze is still the way back.
  if (existsSync(join(dataDir, "move-frozen.json"))) {
    move.freeze();
    console.log("[ducter] frozen for a move; run: ducter move --unfreeze");
  } else {
    void channels.start();
  }
  // Up and listening: an update's helper waiting on this restart knows it's this version (update.ts
  // waitHealthy), also when /health doesn't name the version to it.
  try {
    writeAlive(dataDir, version);
  } catch {}
  mcp.setPort(port);

  return {
    ...api,
    move,
    newTask,
    holdings,
    keepSpecs,
    handoffs,
    channelUp: (via: string) => ws.channelUp(via),
    log,
    tasks,
    mcp,
    decisions,
    living,
    subjects,
    devices,
    workers,
    devicesView,
    waiters,
    work,
    deviceSignIn,
    ongoing,
    push,
    pusher,
    partners,
    customFigures,
    partnerDrafts,
    settingTalk,
    channels,
    settings,
    bridgeLink,
    rules,
    pins,
    apps,
    said,
    standing,
    loadout,
    connections,
    sources,
    phone,
    ownNumber,
    proactive,
    brainInUse,
    calendar,
    taskSources,
    taskGroups,
    asks,
    outside,
    handovers,
    made,
    memFiles,
    past,
    marks,
    redo,
    changes,
    updates,
    release,
    agents,
    updateAll,
    memPlugins,
    ...(browser ? { ducterBrowser: browser } : {}),
    ...(ownPhone ? { ducterPhone: ownPhone } : {}),
    handsets,
    ...(computer ? { computer } : {}),
    autofill,
    keyCopy,
    port,
    url: `ws://127.0.0.1:${port}/ws`,
    themes: themeRuntime,
    pluginAgents,
    anywhere,
    setRunner(r) {
      runner = r;
      // D360: what was held in line before a restart opens now if its turn came meanwhile.
      void taskGroups.pump().catch((err) => console.warn("[core] the groups' line couldn't move:", (err as Error).message));
      // The cheap judge (D112, D113) runs on the harness the partner thinks with, on its small model.
      if (!opts.work?.judge)
        work.setJudge(createHarnessJudge({ onUsed: lookUsed, harness: () => runner?.harness, pick: brainInUse, dataDir }));
      // D511: a Keep's end, read once from the person's words on the cheapest model (tool-less, its own folder).
      if (!opts.keeps?.endAsk)
        keepsRef?.setEndAsk(keepEndAsk(createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: brainInUse, dataDir, cheap: true, dir: "keep-end", timeoutMs: 60_000, system: "You answer with one JSON object and nothing else. You never use tools." })));
      // D661 (private research, 2026-11-27 §3.3 rule 4): each report in one line to the person, on the same
      // cheap model as a Keep's round. Not in tests (a fake agent would take it for a task's session).
      if (!opts.gists?.ask && process.env.NODE_ENV !== "test")
        gists.setAsk(taskGistAsk(createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: brainInUse, dataDir, cheap: true, dir: "task-gist", timeoutMs: 60_000, system: "You answer with one JSON object and nothing else. You never use tools." })));
      // D519: each round of a Keep in one line to the person, read once from its report on the same cheap model.
      // Not in tests (a fake agent would take it for a task's session): they pass a fake.
      if (!opts.keeps?.roundAsk && process.env.NODE_ENV !== "test")
        keepsRef?.setRoundAsk(keepRoundAsk(createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: brainInUse, dataDir, cheap: true, dir: "keep-round", timeoutMs: 60_000, system: "You answer with one JSON object and nothing else. You never use tools." })));
      // D533: the person's edited words read once into the rules they change, shown as a diff before one Go.
      if (!opts.keeps?.rulesAsk)
        keepsRef?.setRulesAsk(keepRulesAsk(createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: brainInUse, dataDir, cheap: true, dir: "keep-rules", timeoutMs: 60_000, system: "You answer with one JSON object and nothing else. You never use tools." })));
      // D522: a new task's branch words, once per task, on the cheapest model (tool-less, its own folder).
      // Not in tests (a fake agent would take it for a task's session): they pass a fake or get the fallback.
      if (!opts.branchAsk && process.env.NODE_ENV !== "test") {
        const ask = createHarnessAsk({ onUsed: lookUsed, harness: () => runner?.harness, pick: brainInUse, dataDir, cheap: true, dir: "branch-name", timeoutMs: 20_000, system: "You answer with one line of JSON and nothing else. You never use tools." });
        api.branchAsk = async (prompt: string) => (await ask(prompt)).text;
      }
      // D165: triage on the cheapest model of the harness the partner thinks with; the bar on its own model.
      // D226: the harness it really thinks with (D150's fallback included), never the unset default:
      // a Codex-only home once triaged every mail on a Claude Code that wasn't there, and said nothing.
      const port = () => runner?.harness;
      const pick = brainInUse;
      proactive.setModels({
        ...(opts.proactive?.triage ? {} : { triage: modelTriage(createHarnessAsk({ onUsed: lookUsed, harness: port, pick, dataDir, cheap: true, dir: "triage" })) }),
        ...(opts.proactive?.judge ? {} : { judge: modelJudge(createHarnessAsk({ onUsed: lookUsed, harness: port, pick, dataDir, cheap: false, dir: "judge" })) }),
        // D403: a waiting-on-you find's reply, on the cheapest capable model (tool-less, its own folder).
        ...(opts.proactive?.drafter ? {} : { drafter: modelDrafter(createHarnessAsk({ onUsed: lookUsed, harness: port, pick, dataDir, cheap: true, dir: "drafts", timeoutMs: 60_000, system: "You answer with one JSON object and nothing else. You never use tools." })) }),
        // D458: the leads past the accounts, picked once a morning on the cheapest model (tool-less, its own folder).
        ...(opts.proactive?.spotter ? {} : { spotter: modelSpotter(createHarnessAsk({ onUsed: lookUsed, harness: port, pick, dataDir, cheap: true, dir: "spot", timeoutMs: 90_000, system: "You answer with one JSON array and nothing else. You never use tools." })) }),
        // D502: cross-source findings in shadow, once a day on the cheapest model (tool-less, its own folder).
        ...(opts.proactive?.cross ? {} : { cross: modelCross(createHarnessAsk({ onUsed: lookUsed, harness: port, pick, dataDir, cheap: true, dir: "cross", timeoutMs: 120_000, system: "You answer with one JSON array and nothing else. You never use tools." })) }),
      });
      // D359: the pile is sorted and PRs pre-read on the cheapest model of the harness the partner thinks with.
      if (!opts.taskSources?.ask) taskSources.setAsk(createHarnessAsk({ onUsed: lookUsed, harness: port, pick, dataDir, cheap: true, dir: "pile", timeoutMs: 120_000 }));
      // Answers that were resolved but never handed to their task before a restart (decisions.ts).
      for (const u of decisions.takeUnforwarded()) {
        console.warn(`[core] re-sending the answer to ${u.decisionId} that ${u.taskId} never got (restart)`);
        void Promise.resolve()
          .then(() => r.send(u.taskId, u.text, undefined, u.from, undefined, undefined, { answer: true, ...(u.logged !== undefined ? { logged: u.logged } : {}) }))
          .catch((err) => console.error(`[core] re-sending ${u.decisionId} to ${u.taskId} failed:`, (err as Error).message));
      }
    },
    setPartner(p) {
      partner = p;
      early.splice(0).forEach(trigger);
    },
    setPartnerFactory(make) {
      factory = make;
      // One that ran before starts now (its session stays parked until it has something to do),
      // so what it was in the middle of when Ducter stopped is picked up.
      if (partners.on()) for (const p of partners.list()) if (isOther(p.id) && existsSync(partnerDir(p.id))) startOther(p.id, true);
    },
    partnerView: (id) => viewOf(id),
    partnerDir,
    setPartnerMem(id, mem) {
      memOf.set(id, mem);
    },
    setPartnerBundle(id, text) {
      if (text?.trim()) bundleOf.set(id, text.trim());
      else bundleOf.delete(id);
    },
    setPlacementMem(c) {
      placementClient = c;
      void placementMem.sync().then(() => placementMem.refreshHints(true));
    },
    removePartner: (id) => removeOther(id),
    partnerSessions: () => sessions,
    shedCaches() {
      firstReader.forget();
      outsideReader.forget();
    },
    async stop() {
      handovers.stop(); // D809: the look at handed-over conversations here
      keepsRef?.stop(); // D519: its rounds' reading stops with the home
      keepSpecsRef?.stop();
      pluginDev.close(); // D741: its folder watch ends with the home
      clearInterval(homeLookTimer);
      clearInterval(hintsTimer);
      ws.stop();
      agentLimits.stop();
      loadout.stop();
      previews.close();
      await browser?.stop().catch(() => {});
      await ownPhone?.stop().catch(() => {});
      handsets.stopAll();
      computer?.close();
      autofill.stop();
      partnerDrafts.stop();
      settingTalk.stop();
      keys.stop();
      keyCopy.stop();
      deviceSignIn.stop();
      devicesView?.stop();
      anywhere.close(); // the tunnel itself keeps running: the next Ducter adopts it (same address)
      workers.stop();
      reachRef?.stop();
      sockets.stop();
      unsubscribePartner();
      mender.stop();
      for (const p of sessions.values()) await (p as { close?(): Promise<void> }).close?.().catch(() => {});
      phone.stop();
      ownNumber.stop();
      decisions.stop();
      living.stop();
      holdings.stop();
      closeLoopRepair.stop();
      work.stop();
      limitWaits.stop();
      brainHold.stop();
      freeBudget.stop();
      freshLook.stop();
      takeBack.stop();
      proactive.stop();
      calendar.stop();
      taskSources.stop();
      clearInterval(updateTimer);
      changes.stop();
      pusher.stop();
      channels.stop();
      updates.stop();
      agents.stop();
      updateAll.stop_();
      memPlugins.stop();
      gists.stop();
      release.stop();
      void server.stop(true); // awaiting hangs in Bun 1.3 when a WebSocket was open
      log.close();
      devices.close();
    },
  };
}
