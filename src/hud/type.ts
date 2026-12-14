import type { TextStyle } from 'react-native';

/**
 * Phone-first type scale. Sizes are in points and tuned for 375–430pt wide phones,
 * loosely following the iOS text styles (Body 17, Callout 16, Footnote 13, Caption 12).
 * Use these through `<T variant="…">` instead of raw font sizes.
 */
export const TYPE = {
  /** Big numbers: rank. */
  display: { fontSize: 32, lineHeight: 38 },
  /** Section headers (Anton), same size on every tab. */
  title: { fontSize: 27, lineHeight: 34 },
  /** Entry card titles (Anton, caps). */
  itemTitle: { fontSize: 21, lineHeight: 27 },
  /** Headline values: cash, net worth. */
  value: { fontSize: 24, lineHeight: 30 },
  /** Default reading text, row titles. */
  body: { fontSize: 16, lineHeight: 22 },
  /** Secondary lines: descriptions, sub-stats, history. */
  label: { fontSize: 14, lineHeight: 20 },
  /** Hints, metadata, small labels. */
  caption: { fontSize: 13, lineHeight: 18 },
  /** Fine print: attributions. */
  micro: { fontSize: 11, lineHeight: 15 },
  /** Button labels. */
  button: { fontSize: 15, lineHeight: 20 },
  /** Text inputs: 16+ keeps iOS Safari from zooming in on focus. */
  input: { fontSize: 16 },
} as const satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof TYPE;

/** Cap Dynamic Type growth so large accessibility sizes don't break rows. */
export const MAX_FONT_SCALE = 1.4;

/** Smallest comfortable tap target (Apple HIG 44pt, Material 48dp). */
export const TAP_TARGET = 44;
