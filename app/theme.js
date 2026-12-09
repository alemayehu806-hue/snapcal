// LOCK IN theme: near-black canvas, one neon-lime accent, poster-style Anton headings,
// Nunito body. Layout patterns (cards, ring, macro trio) follow OpenNutriTracker.
// Supersedes the palette/fonts in design-system/snapcal/MASTER.md.
export const C = {
  canvas: '#0A0A0A',
  surface: '#161616',
  surfaceMuted: '#262626',
  border: '#2A2A2A',
  accent: '#C6FF00', // the only loud color
  onAccent: '#0A0A0A',
  accentSoft: '#1E2600',
  text: '#FFFFFF',
  muted: '#A3A3A3',
  danger: '#FF5A5A',
  protein: '#2DD4BF',
  carbs: '#FBBF24',
  fat: '#FB7185',
  proteinSoft: '#0F2E2A',
  carbsSoft: '#2E2410',
  spotify: '#1DB954',
};

export const F = {
  display: 'Anton_400Regular', // headings and big numbers, always uppercase-friendly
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
