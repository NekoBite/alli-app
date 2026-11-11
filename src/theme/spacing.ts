/** 4pt spacing scale. Use tokens, not raw numbers, in screens. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  /** The kit's screen gutter. */
  gutter: 24,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/**
 * Corner radii, from the kit's components: tab tracks 6, cards 8, inputs and plan cards 12,
 * dialogs and sheets 16. Buttons and chips are pills.
 */
export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

export type Spacing = keyof typeof spacing;
