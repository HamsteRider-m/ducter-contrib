// D-PENDING: 说一声就改 / a setting changed by saying it. The quiet line under the partner's reply
// that says what the partner did with a setting (core setting-talk.ts), in the Noted line's look
// (D329, D444: `proof noted-line`, one `qlink` action), shown while the person hasn't spoken since:
//   set     改好了「免打扰」 , 23:00 到 08:00, 撤销 (each its own element; Undo goes back through Settings' write)
//   undone  改回去了「免打扰」
//   device  「浅色和深色」每台设备各自设, 这台换成深色 (this device's own choice, on the tap)
//   where   「Telegram」要你自己在设置里弄, 在设置里打开 (D663's jump, landed on its row)
// The words name the setting as its pane draws it (setfind.ts's index), never words from the home.
import type { Bodies } from "@ducter/protocol";
import { A } from "./app.ts";
import type { Entry } from "./store.ts";
import { spoken } from "./format.ts";
import { entryTitle, jumpTo, SET_INDEX } from "./setfind.ts";
import { savedPaper, setPaper } from "./settings-more.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
type Line = Bodies["setting_said"] & { seq: number };

/** The setting lines answering the same message as e, under the last partner message that answers it, while fresh. */
export function setLinesFor(e: Entry): Line[] {
  const replyTo = e.ai?.replyTo ?? e.job?.ack?.replyTo;
  if (replyTo == null) return [];
  const S = A.S;
  const last = [...S.channel].reverse().find((x) => (x.ai?.replyTo ?? x.job?.ack?.replyTo) === replyTo);
  if (last !== e) return [];
  return S.setLines.filter((n) => n.replyTo === replyTo && n.did !== "undone" && S.lastUserSeq < n.seq && SET_INDEX.some((x) => x.id === n.id));
}

const undoneOf = (seq: number) => A.S.setLines.some((n) => n.did === "undone" && n.of === seq);

export function SetLine({ n }: { n: Line }) {
  const e = SET_INDEX.find((x) => x.id === n.id)!;
  const title = entryTitle(e);
  if (n.did === "set") {
    if (undoneOf(n.seq))
      return (
        <div class="proof noted-line undone set-said">
          <span class="mk">{t("setsaid.undone", title)}</span>
        </div>
      );
    const value = e.value?.() ?? "";
    return (
      <div class="proof noted-line set-said">
        <span class="mk">{t("setsaid.set", title)}</span>
        {value && <span class="nq">{value}</span>}
        <button class="qlink" aria-label={spoken(A.L, t("setsaid.undo"), title)} onClick={() => A.send({ t: "setting_undo", seq: n.seq })}>
          {t("setsaid.undo")}
        </button>
      </div>
    );
  }
  if (n.did === "device") {
    const to = n.to === "light" || n.to === "dark" ? n.to : "system";
    const here = savedPaper() === to;
    return (
      <div class="proof noted-line set-said">
        <span class="mk">{t("setsaid.device", title)}</span>
        {here ? (
          <span class="nq">{t("setsaid.device.now", t(`settings.look.mode.${to}`))}</span>
        ) : (
          <button class="qlink" onClick={() => setPaper(to)}>
            {t(`setsaid.device.go.${to}`)}
          </button>
        )}
      </div>
    );
  }
  return (
    <div class="proof noted-line set-said">
      <span class="mk">{t("setsaid.where", title)}</span>
      <button class="qlink" aria-label={spoken(A.L, t("setsaid.where.go"), title)} onClick={() => jumpTo(e)}>
        {t("setsaid.where.go")}
      </button>
    </div>
  );
}

/** The fresh setting lines under one reply. */
export function SetLines({ e }: { e: Entry }) {
  const ls = setLinesFor(e);
  if (!ls.length) return null;
  return (
    <>
      {ls.map((n) => (
        <SetLine key={n.seq} n={n} />
      ))}
    </>
  );
}
