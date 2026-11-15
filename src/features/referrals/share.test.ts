import { absoluteInviteUrl, displayInviteUrl, inviteMessage, shareUrl, SHARE_TARGETS } from './share';

const URL_ = 'https://allirun.allicoin.io/r/somchai';
const MSG = inviteMessage(URL_, 'Join my ALLI RUN team:');

describe('invite sharing', () => {
  it('makes one absolute URL whatever form the server sends', () => {
    expect(absoluteInviteUrl('https://allirun.allicoin.io/r/somchai')).toBe(URL_);
    expect(absoluteInviteUrl('alli.app/r/RUN-7KQ2XA')).toBe('https://alli.app/r/RUN-7KQ2XA');
    // The bug this replaces: a full URL got a second scheme.
    expect(absoluteInviteUrl(URL_)).not.toMatch(/https:\/\/https/);
  });

  it('has no link at all until there is one (no username yet)', () => {
    expect(absoluteInviteUrl(null)).toBeNull();
    expect(absoluteInviteUrl('')).toBeNull();
    expect(absoluteInviteUrl('  ')).toBeNull();
  });

  it('shows the link without its scheme under the QR', () => {
    expect(displayInviteUrl(URL_)).toBe('allirun.allicoin.io/r/somchai');
  });

  it('puts the whole invite, link included, into every platform', () => {
    for (const { target } of SHARE_TARGETS) {
      const link = shareUrl(target, URL_, MSG);
      expect(decodeURIComponent(link)).toContain(URL_);
    }
  });

  it('uses each platform’s own share address', () => {
    expect(shareUrl('line', URL_, MSG)).toMatch(/^https:\/\/line\.me\/R\/share\?text=/);
    expect(shareUrl('whatsapp', URL_, MSG)).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(shareUrl('telegram', URL_, MSG)).toMatch(/^https:\/\/t\.me\/share\/url\?url=/);
    expect(shareUrl('facebook', URL_, MSG)).toBe(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(URL_)}`);
    expect(shareUrl('x', URL_, MSG)).toMatch(/^https:\/\/x\.com\/intent\/post\?text=/);
    expect(shareUrl('sms', URL_, MSG)).toMatch(/^sms:\?&body=/);
    expect(shareUrl('email', URL_, MSG)).toMatch(/^mailto:\?subject=/);
  });

  it('does not repeat the link in Telegram’s text (Telegram shows the URL itself)', () => {
    const text = new URL(shareUrl('telegram', URL_, MSG)).searchParams.get('text');
    expect(text).toBe('Join my ALLI RUN team:');
  });
});
