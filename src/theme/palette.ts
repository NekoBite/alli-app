/**
 * Raw colours. Everything except the green scale is the TrackFit kit's `Colors` collection
 * (design/trackfit/tokens.json → primitives); the kit's purple brand scale is replaced by ALLI
 * green, built the way the kit builds its own: 900 is the brand colour and each step down mixes in
 * another 10% white (100 is 80%, 50 is 90%).
 *
 * Screens do not read this file. They read the semantic tokens in `themes.ts`.
 */
export const palette = {
  green: {
    900: '#3FBE7A',
    800: '#52C587',
    700: '#65CB95',
    600: '#79D2A2',
    500: '#8CD8AF',
    400: '#9FDFBD',
    300: '#B2E5CA',
    200: '#C5ECD7',
    100: '#D9F2E4',
    50: '#ECF9F2',
    /** The kit's "Button Disabled": the brand colour at 80% brightness. */
    pressed: '#329862',
    /**
     * Green as text or as an icon on a light surface. The brand green is 2.4:1 on white; this is
     * the same hue at 62% brightness, 5.5:1.
     */
    deep: '#27764C',
  },
  grey: {
    900: '#212121',
    800: '#424242',
    700: '#616161',
    600: '#757575',
    500: '#9E9E9E',
    400: '#BDBDBD',
    300: '#E0E0E0',
    200: '#EEEEEE',
    100: '#F5F5F5',
    50: '#FAFAFA',
  },
  dark: { 1: '#181A20', 2: '#1E2025', 3: '#1F222A', 4: '#262A35', 5: '#35383F' },
  white: '#FFFFFF',
  black: '#000000',
  success: '#12D18E',
  info: '#235DFF',
  warning: '#FACC15',
  error: '#F75555',
  /** The kit's "Others": the colours its metric icons carry. */
  orange: '#FF981F',
  deepOrange: '#FF5726',
  red: '#F54336',
  leaf: '#4AAF57',
  blue: '#1A96F0',
  amber: '#FFC02D',
} as const;
