/**
 * Paleta LATGPS. Base del Manual de marca v1.0:
 * Rojo LATGPS #CA181A · Negro GPS #1D1D1B · Hueso #F4F3F0 · Rojo profundo #9E1214.
 * Las escalas se derivan de esos cuatro colores; los semánticos vienen del brief de la app.
 */
export const palette = {
  red: {
    50: '#FDECEC',
    100: '#FAD4D4',
    200: '#F3A9AA',
    300: '#E97A7B',
    400: '#DC4A4C',
    500: '#CA181A', // Rojo LATGPS
    600: '#B01517',
    700: '#9E1214', // Rojo profundo
    800: '#7A0E10',
    900: '#560A0B',
  },
  neutral: {
    0: '#FFFFFF',
    50: '#F4F3F0', // Hueso
    100: '#E6E5E1', // Tono
    200: '#D2D1CC',
    300: '#B4B3AD',
    400: '#8E8D87',
    500: '#6E6D68',
    600: '#5A5A56', // Muted del manual
    700: '#3A3A37', // Ink 2
    800: '#2A2A27',
    900: '#1D1D1B', // Negro GPS
    950: '#121211',
  },
  green: { 50: '#EAF7EF', 500: '#16A34A', 700: '#15803D' },
  amber: { 50: '#FEF5E6', 500: '#F59E0B', 700: '#B45309' },
} as const;

export type ColorTokens = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  glass: string;
  border: string;
  text: string;
  textMuted: string;
  textInverse: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  primarySoft: string;
  primaryText: string;
  success: string;
  successSoft: string;
  successText: string;
  warning: string;
  warningSoft: string;
  warningText: string;
  danger: string;
  dangerSoft: string;
  offline: string;
  offlineSoft: string;
  scrim: string;
  route: string;
  focus: string;
};

export const lightColors: ColorTokens = {
  bg: palette.neutral[50],
  surface: palette.neutral[0],
  surfaceAlt: palette.neutral[100],
  glass: 'rgba(255,255,255,0.82)',
  border: palette.neutral[100],
  text: palette.neutral[900],
  textMuted: palette.neutral[600],
  textInverse: palette.neutral[0],
  primary: palette.red[500],
  primaryPressed: palette.red[700],
  onPrimary: palette.neutral[0],
  primarySoft: palette.red[50],
  primaryText: palette.red[600],
  success: palette.green[500],
  successSoft: palette.green[50],
  successText: palette.green[700],
  warning: palette.amber[500],
  warningSoft: palette.amber[50],
  warningText: palette.amber[700],
  danger: palette.red[500],
  dangerSoft: palette.red[50],
  offline: palette.neutral[400],
  offlineSoft: palette.neutral[100],
  scrim: 'rgba(29,29,27,0.45)',
  route: palette.red[500],
  focus: palette.neutral[900],
};

export const darkColors: ColorTokens = {
  bg: palette.neutral[950],
  surface: palette.neutral[900],
  surfaceAlt: palette.neutral[800],
  glass: 'rgba(29,29,27,0.84)',
  border: palette.neutral[700],
  text: palette.neutral[50],
  textMuted: palette.neutral[300],
  textInverse: palette.neutral[900],
  primary: palette.red[500],
  primaryPressed: palette.red[700],
  onPrimary: palette.neutral[0],
  primarySoft: 'rgba(202,24,26,0.18)',
  primaryText: palette.red[300],
  success: palette.green[500],
  successSoft: 'rgba(22,163,74,0.18)',
  successText: '#4ADE80',
  warning: palette.amber[500],
  warningSoft: 'rgba(245,158,11,0.18)',
  warningText: '#FBBF24',
  danger: palette.red[400],
  dangerSoft: 'rgba(202,24,26,0.18)',
  offline: palette.neutral[400],
  offlineSoft: palette.neutral[800],
  scrim: 'rgba(0,0,0,0.6)',
  route: palette.red[400],
  focus: palette.neutral[0],
};
