import type { PublicInfo } from '../../src/services/api/allirun';

export type { PublicInfo };

/** Stands in for the member app's server call in shared code. ALLI Walk has no server, so the calendar picks the theme. */
export function publicInfo(): Promise<PublicInfo> {
  return Promise.reject(new Error('ALLI Walk has no server'));
}
