import { buildForest } from './genealogy';
import { standInDetail, standInStatus, teamCounts, visibleTeam } from './standIn';
import type { DownlineMember } from './types';

const member = (id: string, sponsorId: string | null, extra: Partial<DownlineMember> = {}): DownlineMember => ({
  id, handle: id, generation: sponsorId ? 2 : 1, sponsorId, tier: 'leather', qualified: true, note: '', ...extra,
});

describe('old AURA RUN team stand-ins', () => {
  it('says where each old team member is now, membership included', () => {
    expect(standInStatus('not_joined', false)).toBe('Not on ALLI APP yet');
    expect(standInStatus('joined', false)).toBe('Signed up · no membership yet · old account not moved yet');
    expect(standInStatus('joined', true)).toBe('Signed up · membership active · old account not moved yet');
    expect(standInStatus('other_team', true)).toBe('Signed up · membership active · in another team');
    expect(standInDetail('not_joined')).toMatch(/come back under you/);
    expect(standInDetail('other_team')).toMatch(/stay in that team/);
  });

  it('places stand-ins in the tree under real members and under each other', () => {
    const forest = buildForest([
      member('m1', null),
      member('o1', 'm1', { standIn: 'not_joined', qualified: false }),
      member('o2', null, { standIn: 'joined', qualified: false }),
      member('o3', 'o2', { standIn: 'not_joined', qualified: false }),
    ]);
    expect(forest.map((n) => n.member.id)).toEqual(['m1', 'o2']);
    expect(forest[0]!.children.map((n) => n.member.id)).toEqual(['o1']);
    expect(forest[1]!.children.map((n) => n.member.id)).toEqual(['o3']);
  });

  it('counts the current team and the old AURA RUN team apart', () => {
    const team = [member('m1', null), member('m2', 'm1'), member('o1', 'm1', { standIn: 'not_joined' }), member('o2', null, { standIn: 'joined' })];
    expect(teamCounts(team, 2)).toEqual({ current: 2, old: 2, withOld: 4 });
    expect(teamCounts([member('m1', null)], 1)).toEqual({ current: 1, old: 0, withOld: 1 });
  });

  it('draws the old AURA RUN team only when asked to', () => {
    const team = [member('m1', null), member('o1', 'm1', { standIn: 'not_joined' })];
    expect(visibleTeam(team, false).map((m) => m.id)).toEqual(['m1']);
    expect(visibleTeam(team, true).map((m) => m.id)).toEqual(['m1', 'o1']);
  });
});
