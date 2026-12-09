// LOCK IN theme: deep midnight-indigo canvas, hot-pink accent, bright macro colors,
// poster-style Anton headings, Nunito body. Layout patterns (cards, ring, macro trio) follow OpenNutriTracker.
// Supersedes the palette/fonts in design-system/snapcal/MASTER.md.
export const C = {
  canvas: '#120F24',
  surface: '#1C1838',
  surfaceMuted: '#2A2550',
  border: '#352E66',
  accent: '#FF3D8B', // the loudest color
  onAccent: '#120F24',
  accentSoft: '#3D1230',
  text: '#FFFFFF',
  muted: '#B4AED6',
  danger: '#FF6B4A',
  protein: '#22D3EE',
  carbs: '#FACC15',
  fat: '#A78BFA',
  proteinSoft: '#0C2F3A',
  carbsSoft: '#33290A',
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
