import { badgeLabel, isAppPath, noticeIcon, timeAgo } from './labels';

describe('notification labels', () => {
  it('gives each kind an icon, and warnings the amber well', () => {
    expect(noticeIcon('commission')).toEqual({ icon: 'coins', tone: 'outline' });
    expect(noticeIcon('missed_commission').tone).toBe('warn');
    expect(noticeIcon('membership_expiring').tone).toBe('warn');
    expect(noticeIcon('something_new').icon).toBe('notification');
  });

  it('points member transfers the way the money went', () => {
    expect(noticeIcon('transfer_in')).toEqual({ icon: 'arrowDownLeft', tone: 'outline' });
    expect(noticeIcon('transfer_out')).toEqual({ icon: 'arrowUpRight', tone: 'outline' });
  });

  it('says how long ago, then the date', () => {
    const now = Date.parse('2026-11-20T12:00:00Z');
    expect(timeAgo('2026-11-20T11:59:40Z', now)).toBe('now');
    expect(timeAgo('2026-11-20T11:48:00Z', now)).toBe('12m');
    expect(timeAgo('2026-11-20T07:00:00Z', now)).toBe('5h');
    expect(timeAgo('2026-11-19T10:00:00Z', now)).toBe('Yesterday');
    expect(timeAgo('2026-11-17T10:00:00Z', now)).toBe('3d');
    expect(timeAgo('2026-11-01T10:00:00Z', now)).toBe('1 Nov');
    expect(timeAgo('not a date', now)).toBe('');
  });

  it('caps the badge and only opens app screens in the app', () => {
    expect(badgeLabel(7)).toBe('7');
    expect(badgeLabel(140)).toBe('99+');
    expect(isAppPath('/referrals/run')).toBe(true);
    expect(isAppPath('https://example.com')).toBe(false);
    expect(isAppPath('javascript:alert(1)')).toBe(false);
    expect(isAppPath(null)).toBe(false);
  });
});
