/**
 * The last few things that failed in this launch, kept in memory. A problem report sends them along, so staff see what
 * the member saw next to what actually went wrong.
 */
export type RecentError = { at: string; what: string };

const KEEP = 10;
const recent: RecentError[] = [];

export function noteError(what: string): void {
  recent.push({ at: new Date().toISOString(), what: what.slice(0, 300) });
  if (recent.length > KEEP) recent.shift();
}

export const recentErrors = (): RecentError[] => [...recent];
