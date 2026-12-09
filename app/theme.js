// Dashboard theme: navy canvas, electric-blue accent, stat cards with a colored icon tile and a thin
// matching border (blue / green / orange / pink). Clean Nunito type throughout.
// Supersedes the palette/fonts in design-system/snapcal/MASTER.md.
export const C = {
  canvas: '#0E1220',
  surface: '#161B2E',
  surfaceMuted: '#222A44',
  border: '#28304C',
  accent: '#3B6CF6', // electric blue: buttons, ring, selected states
  onAccent: '#FFFFFF',
  accentSoft: '#18244A',
  text: '#FFFFFF',
  muted: '#9AA3C0',
  danger: '#F43F5E',
  good: '#22C55E',
  protein: '#22C55E',
  carbs: '#F59E0B',
  fat: '#EC4899',
  proteinSoft: '#0F2A1C',
  carbsSoft: '#2E220A',
  spotify: '#1DB954',
};

export const F = {
  display: 'Nunito_900Black', // headings and big numbers
  medium: 'Nunito_500Medium',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  heavy: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
};

export const R = { s: 14, m: 20, l: 26, xl: 32 };
export const ICON = { sm: 16, md: 20, lg: 28 };

// Dark UI: depth from a hairline border, not shadows.
export const CARD = {
  backgroundColor: C.surface,
  borderWidth: 1,
  borderColor: C.border,
  borderRadius: R.l,
};
