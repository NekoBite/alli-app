import type { StandInStatus } from './types';

/**
 * Stand-ins: people from the member's old AURA RUN team who are not in their ALLI APP team yet. They are drawn in the
 * downline so the member sees their whole old team, with where each person is now.
 */

/** Where an old team member is now, in a few words: the status line in the tree and the list. */
export function standInStatus(status: StandInStatus, active: boolean): string {
  if (status === 'not_joined') return 'Not on ALLI APP yet';
  const membership = active ? 'membership active' : 'no membership yet';
  return status === 'joined' ? `Signed up · ${membership} · old account not moved yet` : `Signed up · ${membership} · in another team`;
}

/** What it means for the member, for the details sheet. */
export function standInDetail(status: StandInStatus): string {
  if (status === 'not_joined') return 'From your old AURA RUN team. When they sign up and move their old account, they come back under you.';
  if (status === 'joined')
    return 'From your old AURA RUN team. They signed up but have not moved their old account yet. When they do, they come back under you.';
  return 'From your old AURA RUN team. They joined ALLI APP with someone else’s invite link, so they stay in that team.';
}

export const STAND_IN_LEGEND = 'Old AURA RUN team, not here yet';
