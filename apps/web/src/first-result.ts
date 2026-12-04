// The first hour (research/264): the first-result line is said once ever on a device, as the Mac's
// (views/welcome.go noteFirstResult, hints.FirstResultSeen). Kept in localStorage.
const FIRST_RESULT = "ducter.firstresult.seen";

/** Whether this device already said the first-result line. */
export function firstResultSeen(): boolean {
  try {
    return localStorage.getItem(FIRST_RESULT) !== null;
  } catch {
    return true; // nowhere to keep it: never say it twice
  }
}

export function markFirstResultSeen() {
  try {
    localStorage.setItem(FIRST_RESULT, new Date().toISOString());
  } catch {}
}

/** How long the line stays (the Mac's FirstResultFor). */
export const FIRST_RESULT_MS = 14_000;
