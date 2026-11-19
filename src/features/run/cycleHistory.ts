/**
 * Run-cycle history: every change to a member's run cycles that was not a purchase (purchases are
 * in the USDT balance history). The live back end records five kinds; this says what each one
 * means to the member. Pure, tested in cycleHistory.test.ts.
 */
export type RunCycleKind = 'signup' | 'trial_topup' | 'run' | 'reward' | 'admin_adjustment';

export type RunCycleEntry = {
  id: string;
  kind: RunCycleKind | string;
  /** Signed: +5 given, -1 used by a run. */
  amount: number;
  /** The member's run cycles after this change. */
  balanceAfter: number;
  /** The team's note to the member, when they wrote one. Never the internal reason. */
  note: string | null;
  createdAt: string;
  /** A run started without a membership (a test run). */
  test?: boolean;
};

export function cycleEntryTitle(e: Pick<RunCycleEntry, 'kind' | 'amount' | 'test'>): string {
  switch (e.kind) {
    case 'signup':
      return 'Free run cycle for joining';
    case 'trial_topup':
      return 'Free test run cycle';
    case 'run':
      return e.test ? 'Test run started' : 'Run started';
    case 'reward':
      return `Stars from a run (${Math.abs(e.amount)} star${Math.abs(e.amount) === 1 ? '' : 's'} earned)`;
    case 'admin_adjustment':
      return e.amount >= 0 ? 'Added by the ALLI Run team' : 'Removed by the ALLI Run team';
    default:
      return e.amount >= 0 ? 'Run cycles added' : 'Run cycles removed';
  }
}

/** "+5", "−1": a real minus sign, so the column lines up. */
export function cycleAmount(amount: number): string {
  return amount >= 0 ? `+${amount}` : `−${Math.abs(amount)}`;
}

/** Given by the team: the entry the member most wants to notice. */
export const isTeamGift = (e: Pick<RunCycleEntry, 'kind' | 'amount'>) => e.kind === 'admin_adjustment' && e.amount > 0;
