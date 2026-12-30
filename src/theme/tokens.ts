/**
 * Older design tokens, kept so the screens that still read `tokens` keep working.
 * New code uses `colors`, `text`, `radius` … from theme.ts; nothing here has its own value.
 */
import { colors, fonts } from './theme';

// Older components still read these; they use the redesign's body font (Figtree).
const font = {
  regular: fonts.body,
  medium: fonts.bodyMedium,
  bold: fonts.bodyBold,
  extrabold: fonts.bodyHeavy,
} as const;

// Every value comes from the redesign palette (theme.ts), so a screen that still reads
// `tokens` draws the same colours as one that reads `colors`. The names stay for those screens.
const color = {
  navy: colors.ink,
  navyMuted: colors.mute,
  /** text, icons and fills that need white text on top: the redesign's deep lime */
  lime: colors.limeDeep,
  limeTint: colors.limeTint,
  cyan: colors.cyan2,
  cyanTint: colors.cyanTint,
  bg: colors.bg,
  surface: colors.surface,
  white: colors.surface,
  line: colors.line,
  star: colors.star,
  dangerText: colors.danger,
  /** unread / attention dot on the bell and inbox tab */
  alert: colors.notifDot,
  overlay: colors.scrim,
} as const;

const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
} as const;

// final 2027 radius scale (theme.ts › radius): 12 buttons/inputs · 16 notes · 20 cards · 24 hero · full pills
const radius = {
  sm: 8,
  md: 12,
  tile: 16,
  card: 20,
  hero: 24,
  pill: 999,
} as const;

const text = {
  /** Home hero only — the one place on the app with real display size. */
  display: { fontSize: 30, lineHeight: 35, fontFamily: font.extrabold },
  h1: { fontSize: 26, lineHeight: 32, fontFamily: font.extrabold },
  /** The single screen-title style. Every tab's first heading uses this. */
  question: { fontSize: 24, lineHeight: 30, fontFamily: font.bold },
  /** Section headings inside a screen ("Jobber nær deg"). */
  sectionHead: { fontSize: 21, lineHeight: 26, fontFamily: font.extrabold },
  section: { fontSize: 19, lineHeight: 25, fontFamily: font.bold },
  cardTitle: { fontSize: 17, lineHeight: 23, fontFamily: font.bold },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  meta: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
} as const;

// `--sh` / `--sh2` from mnx.css as native shadow props (Android: elevation)
const shadow = {
  card: {
    shadowColor: colors.ink,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  fab: {
    shadowColor: colors.ink,
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
} as const;

export const tokens = { color, space, radius, font, text, shadow } as const;

export type ColorToken = keyof typeof color;
export type TextVariant = keyof typeof text;
export type FontWeight = keyof typeof font;
