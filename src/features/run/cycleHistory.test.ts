import { cycleAmount, cycleEntryTitle, isTeamGift } from './cycleHistory';

describe('run-cycle history', () => {
  it('names every kind the live back end records', () => {
    expect(cycleEntryTitle({ kind: 'signup', amount: 1 })).toBe('Free run cycle for joining');
    expect(cycleEntryTitle({ kind: 'trial_topup', amount: 1 })).toBe('Free test run cycle');
    expect(cycleEntryTitle({ kind: 'run', amount: -1 })).toBe('Run started');
    expect(cycleEntryTitle({ kind: 'run', amount: -1, test: true })).toBe('Test run started');
    expect(cycleEntryTitle({ kind: 'reward', amount: -3 })).toBe('Stars from a run (3 stars earned)');
    expect(cycleEntryTitle({ kind: 'reward', amount: -1 })).toBe('Stars from a run (1 star earned)');
  });

  it('says the team added or removed cycles, by the sign of the change', () => {
    expect(cycleEntryTitle({ kind: 'admin_adjustment', amount: 5 })).toBe('Added by the ALLI Run team');
    expect(cycleEntryTitle({ kind: 'admin_adjustment', amount: -2 })).toBe('Removed by the ALLI Run team');
    expect(isTeamGift({ kind: 'admin_adjustment', amount: 5 })).toBe(true);
    expect(isTeamGift({ kind: 'admin_adjustment', amount: -2 })).toBe(false);
    expect(isTeamGift({ kind: 'signup', amount: 1 })).toBe(false);
  });

  it('still says something for a kind it does not know yet', () => {
    expect(cycleEntryTitle({ kind: 'promo', amount: 3 })).toBe('Run cycles added');
  });

  it('signs the amount', () => {
    expect(cycleAmount(5)).toBe('+5');
    expect(cycleAmount(-1)).toBe('−1');
    expect(cycleAmount(0)).toBe('+0');
  });
});
