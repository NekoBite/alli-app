import { darkTheme, lightTheme } from '@/theme/themes';

import { PICTURES, SPRITES } from './scenes';
import { SEASON_IDS } from './season';
import { linesFor, SEASON_TEXT, SHOE, themeFor } from './themes';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe('seasonal themes', () => {
  it('has nothing to say or show outside a theme', () => {
    expect(themeFor('none')).toBeNull();
    expect(linesFor(null)).toHaveLength(3);
  });

  it.each(SEASON_IDS)('%s has its words, a complete picture and a readable accent', (id) => {
    const theme = themeFor(id)!;
    expect(theme.text).toEqual(SEASON_TEXT[id]);
    expect(linesFor(theme)).toContain(theme.text.line);
    // The server's limits; and a theme never promises what the system does not pay.
    const { greeting, headline, line, message } = theme.text;
    expect([greeting.length <= 40, headline.length <= 40, line.length <= 60, message.length <= 140]).toEqual([true, true, true, true]);
    expect(Object.values(theme.text).join(' ')).not.toMatch(/bonus|discount|reward|free|double|%|\d+x/i);
    const picture = PICTURES[id];
    for (const name of [...picture.particles.sprites, ...picture.actors.map((a) => a.s)]) expect(SPRITES[name]).toBeDefined();
    for (const page of [darkTheme.bg, darkTheme.surface]) expect(contrast(picture.accent.dark, page)).toBeGreaterThanOrEqual(4.5);
    for (const page of [lightTheme.bg, lightTheme.surface]) expect(contrast(picture.accent.light, page)).toBeGreaterThanOrEqual(4.5);
  });

  it('uses the texts the back office edited, and the standard ones for the rest', () => {
    const text = themeFor('spring', { spring: { greeting: 'Sawasdee Spring', message: '  ' }, winter: { greeting: 'Brr' } })!.text;
    expect(text).toEqual({ ...SEASON_TEXT.spring, greeting: 'Sawasdee Spring' });
  });
});

it('the shoe on the step counter exists for every theme', () => {
  for (const name of Object.values(SHOE)) expect([name, SPRITES[name] !== undefined]).toEqual([name, true]);
});
