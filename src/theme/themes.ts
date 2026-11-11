import { palette } from './palette';

/**
 * The app's colours, one object per theme, with the same keys. Each token names the kit variable
 * it is taken from (collection `Themes`, modes Modern Light / Modern Dark); `themes.test.ts` checks
 * the values against the kit's own table in design/trackfit/tokens.json.
 *
 * Where a token differs from the kit, the comment says why. Nearly all of those are the same
 * reason: the kit's brand is a dark purple that carries white text, ALLI's is a mid green that
 * does not, so text on green is dark and green text on white is deepened.
 */
export type ThemeColors = {
  /** Page background behind cards. `Surface/Light & Dark/Light Background`. */
  bg: string;
  /** Page background of forms and sign-in, with no cards on it. `Surface/Light & Dark/Light 1`. */
  bgPlain: string;
  /** Cards, list groups. `Surface/Light & Dark/Light 3`. */
  surface: string;
  /**
   * A surface on a surface: inputs, tab tracks, keypad keys. `Surface/Light & Dark/Light 4`. In the
   * dark theme the kit's value equals `surface`; the app sets fields and tiles inside cards, so it
   * takes the next step up, `Dark/4`.
   */
  surface2: string;
  /** Progress tracks, idle rings, sheet handles. `Surface/Light & Dark/Light 8`. */
  track: string;
  /** Dividers and card outlines. `Stroke Colors/Border/Single Stroke Divider Light`. */
  border: string;
  /** Chip and outline-button borders. `Stroke Colors/Light & Dark/Light 8`. */
  borderStrong: string;

  /** Primary text and icons. `Text/General/Text Light`. */
  text: string;
  /** Secondary text. `Text/Greyscale/700`. */
  textDim: string;
  /**
   * Labels and captions. The kit uses Greyscale 500 (#9E9E9E) in both modes, which is 2.7:1 on
   * white; the light value is darkened to hold 4.5:1 on the grey page background too.
   */
  textFaint: string;
  /**
   * Placeholders inside a labelled field, and decoration that carries no meaning (the ring's scale).
   * `Text/Components/Text Form Default 500`. Never use it for text that has to be read: on white
   * it is 2.7:1.
   */
  placeholder: string;

  /** Brand fills: primary buttons, rings, bars, selected tabs. `Surface/General/Brand`. */
  primary: string;
  /** The light end of the brand gradient (kit: Primary 900 → 700). */
  primaryLight: string;
  /** Pressed and disabled brand fills. `Surface/Alerts & Status/Button Disabled`. */
  primaryDeep: string;
  /** Text and icons on a brand fill. The kit's is white; on green that is 2.4:1, so this is dark. */
  onPrimary: string;
  /** Brand as text or icon: links, live numbers, selected rows. Deepened on light surfaces. */
  accent: string;
  /** The selected tab. `Text/Additionals/Light Brand`: brand on light, white on dark. */
  tabActive: string;
  /** Focused inputs, selected cards, icon wells. `Surface/Transparent/Transparent Primary` (8%). */
  primarySoft: string;
  /** Secondary button fill. `Surface/Buttons/Button Light`. */
  secondaryFill: string;
  /** Secondary button label. `Text/Buttons/Brand Light`. */
  secondaryText: string;

  /** Confirmed, healthy. Readable as text in its theme; the kit's `Success` on dark. */
  ok: string;
  /** Needs attention. The kit's `Warning` on dark. */
  warn: string;
  /** Errors and destructive actions. The kit's `Error` on dark. */
  danger: string;
  okFill: string;
  warnFill: string;
  dangerFill: string;
  /** Text on a solid `palette.warning` fill. */
  onWarn: string;

  /** The tab bar. `Surface/Components/Menu Bar Surface Light`. */
  menuBar: string;
  /** Docked action bars. `Surface/Components/Buttom Bar Action Light`. */
  actionBar: string;
  /** Dialogs and sheets. `Surface/Components/Modal Light`. */
  modal: string;
  /** The scrim behind dialogs and sheets (kit: #09101D at 60%). */
  scrim: string;
};

export const lightTheme: ThemeColors = {
  bg: palette.grey[100],
  bgPlain: palette.white,
  surface: palette.white,
  surface2: palette.grey[50],
  track: palette.grey[200],
  border: palette.grey[200],
  borderStrong: palette.grey[300],

  text: palette.grey[900],
  textDim: palette.grey[700],
  textFaint: '#707070',
  placeholder: palette.grey[500],

  primary: palette.green[900],
  primaryLight: palette.green[700],
  primaryDeep: palette.green.pressed,
  onPrimary: palette.dark[1],
  accent: palette.green.deep,
  tabActive: palette.green.deep,
  primarySoft: 'rgba(63, 190, 122, 0.12)',
  secondaryFill: palette.green[100],
  secondaryText: palette.green.deep,

  // The kit's status colours are tuned for dark surfaces; these are the same hues deepened to
  // 4.5:1 on white, because the app prints them as text.
  ok: '#0B7A53',
  warn: '#8A6100',
  danger: '#D32F2F',
  okFill: 'rgba(18, 209, 142, 0.12)',
  warnFill: 'rgba(250, 204, 21, 0.16)',
  dangerFill: 'rgba(247, 85, 85, 0.10)',
  onWarn: '#1C1405',

  menuBar: palette.white,
  actionBar: palette.white,
  modal: palette.white,
  scrim: 'rgba(9, 16, 29, 0.6)',
};

export const darkTheme: ThemeColors = {
  bg: palette.dark[1],
  bgPlain: palette.dark[1],
  surface: palette.dark[3],
  surface2: palette.dark[4],
  track: palette.dark[5],
  border: palette.dark[5],
  borderStrong: palette.dark[5],

  text: palette.white,
  textDim: palette.grey[200],
  textFaint: palette.grey[500],
  placeholder: palette.grey[500],

  primary: palette.green[900],
  primaryLight: palette.green[700],
  primaryDeep: palette.green.pressed,
  onPrimary: palette.dark[1],
  accent: palette.green[900],
  tabActive: palette.white,
  primarySoft: 'rgba(63, 190, 122, 0.08)',
  secondaryFill: palette.dark[5],
  secondaryText: palette.white,

  ok: palette.success,
  warn: palette.warning,
  danger: palette.error,
  okFill: 'rgba(18, 209, 142, 0.10)',
  warnFill: 'rgba(250, 204, 21, 0.10)',
  dangerFill: 'rgba(247, 85, 85, 0.10)',
  onWarn: '#1C1405',

  menuBar: 'rgba(24, 26, 32, 0.85)',
  actionBar: palette.dark[1],
  modal: palette.dark[3],
  scrim: 'rgba(9, 16, 29, 0.6)',
};

export type Scheme = 'light' | 'dark';

export const themes: Record<Scheme, ThemeColors> = { light: lightTheme, dark: darkTheme };

export type ColorToken = keyof ThemeColors;
