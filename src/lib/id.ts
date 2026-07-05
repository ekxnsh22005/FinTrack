/** Generate a globally-unique id. crypto.randomUUID is available in all
 *  modern browsers and required for offline-created rows to never collide. */
export function newId(): string {
  return crypto.randomUUID();
}

/** Current instant as an ISO-8601 string — our last-write-wins clock. */
export function nowIso(): string {
  return new Date().toISOString();
}

/** Today as a YYYY-MM-DD string in the user's local timezone. */
export function todayLocal(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 10);
}
