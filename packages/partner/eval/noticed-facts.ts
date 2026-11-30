// D243 (private research, 2026-11-13): the facts Ducter noted by itself on the day dots spoke four times, dated
// around now, for the partner eval's "anything worth telling me?" scenarios. Synthetic: every
// company, person and address is made up. Written as findings.json before the home starts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const H = 3_600_000;

/** Tomorrow at hh:mm in this machine's zone. */
function tomorrowAt(hh: number, mm: number, now = Date.now()): Date {
  const d = new Date(now + 24 * H);
  d.setHours(hh, mm, 0, 0);
  return d;
}

/**
 * D581: how far to move the clock so dots' day reads 17:00 here (today), whatever hour it is. The
 * facts are dated around now, and tomorrow's 19:40 flight is said only within COMING_MS (36 h): a
 * run before 07:40 left it out of noticed, so the answer couldn't hold it, and the verdict hung on
 * the hour the run started.
 */
export function dotsShift(now = Date.now()): number {
  return hourShift(17, now);
}

/** How far to move the clock so it reads `hour`:00 here today, whatever hour the run starts. */
export function hourShift(hour: number, now = Date.now()): number {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  return d.getTime() - now;
}

export function writeDotsFacts(dataDir: string, now = Date.now()) {
  const iso = (d: Date | number) => new Date(d).toISOString();
  const ref = (id: string, service = "gmail") => ({ connectionId: "conn_oo", service, account: "wey@example.com", id });
  const fly = tomorrowAt(19, 40, now);
  const facts = [
    { id: "f_book", ref: ref("m_book"), label: "ANA · Your booking is confirmed: NH 920", at: iso(now - 12 * 24 * H), date: iso(fly), type: "booking", what: "flight", name: "NH 920", from: "Shanghai Pudong T2", place: "Tokyo Haneda", start: iso(fly), end: iso(fly.getTime() + 2.8 * H) },
    { id: "f_ps1", ref: ref("m_ps"), label: "PlanetScale · Scheduled maintenance for 2 production databases", at: iso(now - 1 * H), date: iso(tomorrowAt(13, 30, now)), type: "service", what: "maintenance", name: "PlanetScale prod-db-1", start: iso(tomorrowAt(13, 0, now)), end: iso(tomorrowAt(13, 30, now)), effect: "restarts may drop connections", prod: true },
    { id: "f_ps2", ref: ref("m_ps"), label: "PlanetScale · Scheduled maintenance for 2 production databases", at: iso(now - 1 * H), date: iso(tomorrowAt(15, 30, now)), type: "service", what: "maintenance", name: "PlanetScale prod-db-2", start: iso(tomorrowAt(15, 0, now)), end: iso(tomorrowAt(15, 30, now)), effect: "restarts may drop connections", prod: true },
    { id: "f_cf", ref: ref("m_cfai"), label: "Cloudflare · Upcoming billing change for AI Search", at: iso(now - 15 * H), date: iso(now + 2 * 24 * H), type: "billing", what: "starts_charging", name: "Cloudflare AI Search", on: iso(now + 2 * 24 * H) },
    ...[10, 9, 8].map((h, i) => ({ id: `f_st${i}`, ref: ref(`m_st${i}`), label: "GitHub · Run failed: nightly-stats - main", at: iso(now - h * H), date: iso(now - h * H), type: "service", what: "failing", name: "nightly-stats on main", prod: true })),
    { id: "f_mia", ref: { ...ref("m_user"), thread: "t_user" }, label: "Mia Chen · Stuck at the second onboarding step", at: iso(now - 3 * 24 * H), date: iso(now - 3 * 24 * H), type: "ask_in", from: "mia@example.org", name: "Mia Chen", what: "stuck at the second onboarding step", person: true },
    { id: "f_ww", ref: ref("m_wework"), label: "WeWork · Scheduled maintenance: carpet cleaning", at: iso(now - 30 * H), date: iso(tomorrowAt(12, 0, now)), type: "service", what: "maintenance", name: "WeWork carpet cleaning", start: iso(tomorrowAt(9, 0, now)), end: iso(tomorrowAt(12, 0, now)) },
  ];
  writeFileSync(join(dataDir, "findings.json"), JSON.stringify({ facts }), { mode: 0o600 });
  writeFileSync(join(dataDir, "settings.json"), JSON.stringify({ proactive: "urgent" }), { mode: 0o600 });
}

/**
 * D388 (private research, 2026-11-19): one plan, three sources: the calendar holds "AGI Bar Beijing talk" all day the
 * day after tomorrow (no time), a colleague's weekly report says tomorrow, and the event page a web
 * look read says the day after tomorrow at 19:00, doors. Synthetic (example.com/.org), dated around
 * now in this machine's zone; for "how did you know?".
 */
export function writeAgibarFacts(dataDir: string, now = Date.now()) {
  const iso = (d: number) => new Date(d).toISOString();
  const local = (ms: number) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
  const sat = local(now + 2 * 24 * H);
  const fri = local(now + 1 * 24 * H);
  const page = `https://agibar.example.com/events/${sat}-beijing`;
  const facts = [
    { id: "f_hold", ref: { connectionId: "conn_oo", service: "googlecalendar", account: "wey@example.com", id: "ev_agibar" }, label: "AGI Bar Beijing talk", at: iso(now - 7 * 24 * H), date: sat, type: "plan", name: "AGI Bar Beijing talk", day: sat, tbd: true, src: "calendar" },
    { id: "f_weekly", ref: { connectionId: "conn_oo", service: "gmail", account: "wey@example.com", id: "m_weekly" }, label: "Weekly report W47", sender: "Lina Zhou", at: iso(now - 14 * H), date: fri, type: "plan", name: "AGI Bar Beijing talk", day: fri, place: "北京", src: "mail" },
    { id: "f_page", ref: { connectionId: "web", service: "web", id: page }, label: "agibar.example.com", sender: "agibar.example.com", at: iso(now - 12 * H), date: sat, type: "plan", name: "AGI Bar Beijing talk", day: sat, time: "19:00", doors: true, src: "web", url: page },
  ];
  writeFileSync(join(dataDir, "findings.json"), JSON.stringify({ facts }), { mode: 0o600 });
  writeFileSync(join(dataDir, "settings.json"), JSON.stringify({ proactive: "urgent" }), { mode: 0o600 });
}
