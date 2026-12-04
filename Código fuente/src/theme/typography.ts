import type { TextStyle } from 'react-native';

/**
 * Archivo (Manual de marca): títulos en ExtraBold condensada (ancho 75) con interletraje −2 %,
 * texto en Regular 16–18, datos en SemiBold con cifras tabulares.
 */
export const fonts = {
  display: 'ArchivoCondensed',
  regular: 'Archivo_400Regular',
  medium: 'Archivo_500Medium',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
  extrabold: 'Archivo_800ExtraBold',
} as const;

export type TypeLevel = 'display' | 'title' | 'headline' | 'body' | 'label' | 'caption';

export const typeScale: Record<TypeLevel, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 38, letterSpacing: -0.7 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, letterSpacing: -0.5 },
  headline: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
};

/** Para velocidad, hora, km: no "bailan" al cambiar. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'], fontFamily: fonts.semibold };
