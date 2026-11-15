/**
 * Invite sharing: the absolute invite URL, the message that goes with it, and where each platform
 * takes it. Pure, so every link is tested (share.test.ts).
 */

export type ShareTarget = 'line' | 'whatsapp' | 'telegram' | 'facebook' | 'messenger' | 'x' | 'sms' | 'email';

/**
 * The live site sends a full URL (https://allirun.allicoin.io/r/somchai); the app's own server and
 * the mock send it without the scheme (alli.app/r/RUN-7KQ2XA). Either way, one absolute URL.
 */
export function absoluteInviteUrl(link: string | null | undefined): string | null {
  const trimmed = (link ?? '').trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** The URL without its scheme, for showing under the QR code. */
export function displayInviteUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

export function inviteMessage(url: string, pitch: string): string {
  return `${pitch} ${url}`;
}

/** Where a platform's share page lives, with the invite filled in. */
export function shareUrl(target: ShareTarget, url: string, message: string): string {
  const u = encodeURIComponent(url);
  const m = encodeURIComponent(message);
  switch (target) {
    case 'line':
      return `https://line.me/R/share?text=${m}`;
    case 'whatsapp':
      return `https://wa.me/?text=${m}`;
    case 'telegram':
      // Telegram adds the URL itself; the text is the message without it, so it is not shown twice.
      return `https://t.me/share/url?url=${u}&text=${encodeURIComponent(message.replace(url, '').trim())}`;
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case 'messenger':
      // Opens the Messenger app on a phone; there is no web share page without a Facebook app id.
      return `fb-messenger://share/?link=${u}`;
    case 'x':
      return `https://x.com/intent/post?text=${m}`;
    case 'sms':
      // "?&body=" is the form both iOS and Android accept.
      return `sms:?&body=${m}`;
    case 'email':
      return `mailto:?subject=${encodeURIComponent('Join my ALLI RUN team')}&body=${m}`;
  }
}

export const SHARE_TARGETS: { target: ShareTarget; label: string; glyph: string; color: string }[] = [
  { target: 'line', label: 'LINE', glyph: 'L', color: '#06C755' },
  { target: 'whatsapp', label: 'WhatsApp', glyph: 'W', color: '#25D366' },
  { target: 'telegram', label: 'Telegram', glyph: 'T', color: '#229ED9' },
  { target: 'facebook', label: 'Facebook', glyph: 'f', color: '#1877F2' },
  { target: 'messenger', label: 'Messenger', glyph: 'M', color: '#0084FF' },
  { target: 'x', label: 'X', glyph: 'X', color: '#111111' },
  { target: 'sms', label: 'SMS', glyph: 'S', color: '#34C759' },
  { target: 'email', label: 'Email', glyph: '@', color: '#6B7280' },
];
