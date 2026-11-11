import kit from '../../design/trackfit/tokens.json';
import { darkTheme, lightTheme, type ThemeColors } from './themes';

/**
 * The app's themes against the TrackFit kit's own token table (written from the kit file by
 * tools/wireframes/tokens.js). Every token that is not the brand colour must equal the kit's, in
 * both modes; the departures are listed, each with its reason in themes.ts.
 */
const KIT_SOURCE: Partial<Record<keyof ThemeColors, string>> = {
  bg: 'Surface/Light & Dark/Light Background',
  bgPlain: 'Surface/Light & Dark/Light 1',
  surface: 'Surface/Light & Dark/Light 3',
  surface2: 'Surface/Light & Dark/Light 4',
  track: 'Surface/Light & Dark/Light 8',
  border: 'Stroke Colors/Border/Single Stroke Divider Light',
  borderStrong: 'Stroke Colors/Light & Dark/Light 8',
  text: 'Text/General/Text Light',
  textDim: 'Text/Greyscale/700',
  placeholder: 'Text/Components/Text Form Default 500',
  menuBar: 'Surface/Components/Menu Bar Surface Light',
  actionBar: 'Surface/Components/Buttom Bar Action Light',
  modal: 'Surface/Components/Modal Light',
};

/** Token and mode where the app deliberately differs from the kit (see the comments in themes.ts). */
const DEPARTURES = new Set(['surface2:dark']);

/** '#RRGGBB', '#RRGGBBAA' or 'rgba(r, g, b, a)' → '#RRGGBBAA', so the two notations compare. */
function hex8(color: string): string {
  const rgba = color.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/);
  if (rgba) {
    const [r, g, b] = [rgba[1], rgba[2], rgba[3]].map((v) => Number(v).toString(16).padStart(2, '0'));
    const a = Math.round(Number(rgba[4] ?? 1) * 255).toString(16).padStart(2, '0');
    return `#${r}${g}${b}${a}`.toUpperCase();
  }
  const h = color.toUpperCase();
  return h.length === 7 ? `${h}FF` : h;
}

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex8(color).slice(i, i + 2), 16) / 255).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG 2 contrast ratio between two opaque colours. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const THEMES = { light: lightTheme, dark: darkTheme } as const;
const tokens = kit.tokens as Record<string, { light: string; dark: string }>;

describe('themes match the kit', () => {
  for (const [token, variable] of Object.entries(KIT_SOURCE)) {
    for (const mode of ['light', 'dark'] as const) {
      if (DEPARTURES.has(`${token}:${mode}`)) continue;
      it(`${token} (${mode}) is the kit's ${variable}`, () => {
        expect(tokens[variable]).toBeDefined();
        expect(hex8(THEMES[mode][token as keyof ThemeColors])).toBe(hex8(tokens[variable]![mode]));
      });
    }
  }

  it('has the same keys in both themes', () => {
    expect(Object.keys(darkTheme).sort()).toEqual(Object.keys(lightTheme).sort());
  });

  it('uses ALLI green where the kit uses its purple brand', () => {
    expect(tokens['Surface/General/Brand']).toEqual({ light: '#7F27FF', dark: '#7F27FF' });
    expect(lightTheme.primary).toBe('#3FBE7A');
    expect(darkTheme.primary).toBe('#3FBE7A');
  });
});

describe('text is readable in both themes', () => {
  /** Colours that carry words, and the surfaces they sit on. */
  const TEXT = ['text', 'textDim', 'textFaint', 'accent', 'ok', 'warn', 'danger'] as const;
  const GROUNDS = ['bg', 'surface', 'bgPlain', 'modal'] as const;

  for (const [mode, theme] of Object.entries(THEMES)) {
    for (const fg of TEXT) {
      for (const ground of GROUNDS) {
        it(`${fg} on ${ground} (${mode}) is at least 4.5:1`, () => {
          expect(contrast(theme[fg], theme[ground])).toBeGreaterThanOrEqual(4.5);
        });
      }
    }

    it(`labels on the brand fill (${mode}) are at least 4.5:1`, () => {
      expect(contrast(theme.onPrimary, theme.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.secondaryText, theme.secondaryFill)).toBeGreaterThanOrEqual(4.5);
    });

    it(`tab labels (${mode}) are at least 4.5:1 on the menu bar's colour`, () => {
      // The dark bar is translucent; it is measured as the page colour it shows through to.
      const bar = mode === 'dark' ? theme.bg : theme.menuBar;
      expect(contrast(theme.tabActive, bar)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.textFaint, bar)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('would fail with the kit’s white-on-brand labels, which is why onPrimary is dark', () => {
    expect(contrast('#FFFFFF', lightTheme.primary)).toBeLessThan(3);
  });
});
