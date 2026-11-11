import { type TextStyle } from 'react-native';

/**
 * The kit sets everything in Urbanist. The .ttf files come from @expo-google-fonts/urbanist and are
 * loaded in app/_layout.tsx (`FONT_ASSETS`), which holds the splash until they are ready. Each
 * weight is its own family on Android, so the weight lives in the family name, not in `fontWeight`.
 *
 * JetBrains Mono stays for one job: wallet addresses and transaction hashes, where 0/O and 1/l
 * must not be confused.
 */
export const fonts = {
  regular: 'Urbanist_400Regular',
  medium: 'Urbanist_500Medium',
  semiBold: 'Urbanist_600SemiBold',
  bold: 'Urbanist_700Bold',
  address: 'JetBrainsMono_400Regular',
} as const;

/**
 * The kit's scale is H1 48 · H2 40 · H3 32 · H4 24 · H5 20 · H6 18 and body 18 · 16 · 14 · 12 · 10,
 * all at 1.6 line height. Display sizes are tightened here: at 1.6 a 48 pt figure takes 77 pt of
 * height, which the kit absorbs with negative gaps and the app would have to.
 */
export const type = {
  /** Big figures: steps in the ring, stars awarded, balances. Kit H1. */
  hero: { fontFamily: fonts.bold, fontSize: 48, lineHeight: 58 },
  /** Sign-in and success titles. Kit H3. */
  titleLarge: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 42 },
  /** Navbar titles. Kit H4. */
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 38 },
  /** Card and section headings ("Your Progress"). Kit H5. */
  heading: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 32 },
  /** Metric values under an icon. */
  figure: { fontFamily: fonts.semiBold, fontSize: 24, lineHeight: 36 },
  /** The line under a large title. Kit body XLarge. */
  subtitle: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 29 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 26 },
  bodyStrong: { fontFamily: fonts.semiBold, fontSize: 16, lineHeight: 26 },
  /** List rows and field labels. Kit H6. */
  row: { fontFamily: fonts.semiBold, fontSize: 18, lineHeight: 29 },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 26 },
  caption: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 22 },
  captionStrong: { fontFamily: fonts.semiBold, fontSize: 14, lineHeight: 20 },
  /** The small line above or beside a value: "Stars today", "Runs left". */
  label: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18, letterSpacing: 0.2 },
  /** A short coloured line over a title. */
  eyebrow: { fontFamily: fonts.semiBold, fontSize: 12, lineHeight: 18, letterSpacing: 0.2 },
  /** Small figures in lists and ledgers; tabular so columns line up. */
  data: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, fontVariant: ['tabular-nums'] },
  dataStrong: { fontFamily: fonts.semiBold, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
  /** Wallet addresses and transaction hashes. */
  address: { fontFamily: fonts.address, fontSize: 12, lineHeight: 18 },
  /** Tab labels. */
  tab: { fontFamily: fonts.medium, fontSize: 10, lineHeight: 16 },
  /** Numbers that change every tick (timer, distance) — tabular so they don't jitter. */
  metric: { fontFamily: fonts.bold, fontSize: 56, lineHeight: 64, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;
