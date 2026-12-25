/**
 * MinNabo design 2027 «Stille» – tokens for React Native.
 * Source of truth: design/2027/screens/mn27.css. Merge into src/theme/theme.ts (keep the existing export shape
 * so screens keep compiling) – never hard-code these values in a screen.
 */
import { Platform } from 'react-native';

export const color = {
  ink: '#0A1740',
  ink2: '#2E3448',
  mute: '#63687A',
  soft: '#9095A3', // decoration only, never text
  line: '#E9E9E6',
  line2: '#F0F0EE',
  bg: '#F6F6F3',
  card: '#FFFFFF',
  fill: '#F0F0EC',
  fill2: '#E8E8E3',
  stagePaper: '#ECEDE7',
  lime: '#B8EE3C',
  limeD: '#3B7300',
  limeT: '#EEF6DF',
  blue: '#0A74B4',
  blueD: '#065C8F',
  blueT: '#E6F1F8',
  red: '#D92D20',
  danger: '#B42318',
  dangerT: '#FBEDEB',
  warn: '#8A5300',
  warnT: '#FBF1DE',
  ok: '#1F7A44',
  okT: '#E5F2E9',
  tagNeed: '#66A80F',
  tagWarn: '#D08700',
  vipps: '#FF5B24',
  scrim: 'rgba(10,23,64,0.36)',
  toggleOff: '#D9D9D4',
  white: '#FFFFFF',
} as const;

/** Avatar and partner-logo tones: [background, text] */
export const tones = {
  a: ['#E3EAD9', '#33461F'],
  b: ['#DCE6EE', '#1F3C55'],
  c: ['#EEE3DA', '#5A3A24'],
  d: ['#E3E1EC', '#37325A'],
  e: ['#EDE7D6', '#4F4320'],
  f: ['#DBE8E4', '#1E463D'],
  g: ['#EDDFE3', '#5A2B39'],
  me: [color.ink, color.lime],
} as const;

export const font = {
  display: 'BricolageGrotesque_700Bold',
  display600: 'BricolageGrotesque_600SemiBold',
  body: 'Figtree_400Regular',
  body500: 'Figtree_500Medium',
  body600: 'Figtree_600SemiBold',
  body700: 'Figtree_700Bold',
} as const;

/** letterSpacing in RN is in px: em × fontSize */
const ls = (em: number, size: number) => Math.round(em * size * 100) / 100;

export const type = {
  hero: { fontFamily: font.display, fontSize: 35, lineHeight: 36, letterSpacing: ls(-0.04, 35) },
  h1: { fontFamily: font.display, fontSize: 32, lineHeight: 34, letterSpacing: ls(-0.035, 32) },
  h2: { fontFamily: font.display, fontSize: 24, lineHeight: 27, letterSpacing: ls(-0.03, 24) },
  h3: { fontFamily: font.body600, fontSize: 18, lineHeight: 22.5, letterSpacing: ls(-0.015, 18) },
  section: { fontFamily: font.body600, fontSize: 19, lineHeight: 23, letterSpacing: ls(-0.02, 19) },
  title: { fontFamily: font.body600, fontSize: 16, lineHeight: 21, letterSpacing: ls(-0.01, 16) },
  body: { fontFamily: font.body, fontSize: 15.5, lineHeight: 23, letterSpacing: ls(-0.005, 15.5) },
  small: { fontFamily: font.body, fontSize: 14, lineHeight: 19.5 },
  meta: { fontFamily: font.body, fontSize: 13.5, lineHeight: 18 },
  cap: { fontFamily: font.body500, fontSize: 12.5, lineHeight: 17 },
  button: { fontFamily: font.body600, fontSize: 16, letterSpacing: ls(-0.01, 16) },
  buttonLg: { fontFamily: font.body600, fontSize: 16.5 },
  buttonSm: { fontFamily: font.body600, fontSize: 14.5 },
  tab: { fontFamily: font.body500, fontSize: 11 },
  num: { fontFamily: font.display, letterSpacing: ls(-0.035, 20), fontVariant: ['tabular-nums'] as const },
} as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, side: 20, section: 30 } as const;
export const radius = { s: 12, m: 16, l: 22, xl: 28, sheet: 32, stage: 32, pill: 999, tile: 14 } as const;
export const size = {
  button: 52, buttonLg: 56, buttonSm: 44, iconButton: 44, chip: 40, row: 56, input: 56,
  tile: 48, tileRow: 40, avatar: 40, tabBar: 70, tabPlus: 48, toggleW: 52, toggleH: 32, touch: 44,
} as const;

const shadow = (y: number, blur: number, opacity: number, elevation: number) =>
  Platform.select({
    ios: { shadowColor: color.ink, shadowOffset: { width: 0, height: y }, shadowRadius: blur / 2, shadowOpacity: opacity },
    android: { elevation },
    default: {},
  });

export const shadows = {
  sh1: shadow(1, 2, 0.05, 1),
  sh2: shadow(8, 24, 0.1, 4),
  sh3: shadow(24, 48, 0.22, 12),
  tabBar: shadow(12, 32, 0.2, 10),
} as const;

export const motion = {
  ease: [0.2, 0.8, 0.2, 1] as const, // Easing.bezier(...)
  spring: [0.3, 1.35, 0.5, 1] as const,
  fadeUp: { distance: 16, duration: 450 },
  stepSlide: 400,
  sheet: 380,
  scrim: 250,
  toastIn: 350,
  toastHide: 2500,
  storyPage: 6500,
  storyTrack: 550,
} as const;

export const paymentNote = 'Pris og betaling avtales direkte mellom dere. MinNabo håndterer ikke betaling.';

export const theme2027 = { color, tones, font, type, space, radius, size, shadows, motion, paymentNote };
export default theme2027;
