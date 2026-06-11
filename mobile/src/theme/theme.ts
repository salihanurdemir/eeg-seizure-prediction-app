import { Platform, ViewStyle } from 'react-native';

/**
 * Light, clean health-app theme.
 * Calm teal primary over neutral surfaces. Semantic class colors:
 * green = inter-ictal (healthy), amber = pre-ictal, red = ictal.
 */
export const colors = {
  bg: '#F4F7FA',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF3F8',
  border: '#E6ECF2',

  text: '#16232E',
  textMuted: '#5A6B7B',
  textFaint: '#92A1AF',

  primary: '#127C8A',
  primaryDark: '#0C5E69',
  primarySoft: '#E0F0F2',

  // Class colors
  inter: '#2BA66F',
  interSoft: '#E6F6EE',
  pre: '#E8A33D',
  preSoft: '#FCF1DD',
  ictal: '#DD5145',
  ictalSoft: '#FBE7E4',

  white: '#FFFFFF',
  track: '#EAF0F5',
} as const;

export const CLASS_COLORS = [colors.inter, colors.pre, colors.ictal];
export const CLASS_SOFT = [colors.interSoft, colors.preSoft, colors.ictalSoft];
export const CLASS_LABELS = ['İnter-iktal', 'Pre-iktal', 'İktal'];
export const CLASS_LABELS_FULL = [
  'İnter-iktal (Sağlıklı)',
  'Pre-iktal (Nöbet Öncesi)',
  'İktal (Nöbet Anı)',
];

/** Return the accent color for a class id (0/1/2). */
export function classColor(c: number): string {
  return CLASS_COLORS[c] ?? colors.textFaint;
}

/** Return the soft background color for a class id (0/1/2). */
export function classSoft(c: number): string {
  return CLASS_SOFT[c] ?? colors.surfaceAlt;
}

export const radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;

/** Convert a spacing step to pixels (1 step = 4px). */
export const spacing = (n: number) => n * 4;

/** Card elevation: soft drop shadow on iOS, elevation on Android. */
export const cardShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#0B2440',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 3 },
  default: {},
}) as ViewStyle;

/** Lighter elevation for secondary surfaces. */
export const softShadow: ViewStyle = Platform.select({
  ios: {
    shadowColor: '#0B2440',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  android: { elevation: 1 },
  default: {},
}) as ViewStyle;

export const font = {
  h1: 26,
  h2: 20,
  h3: 17,
  body: 15,
  small: 13,
  tiny: 11,
} as const;
