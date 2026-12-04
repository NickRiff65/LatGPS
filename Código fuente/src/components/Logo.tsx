import Svg, { Path, Polygon } from 'react-native-svg';

import { palette } from '@/theme';

/**
 * Logotipo e isotipo oficiales (SVG del Manual de marca). Nunca se escriben con una fuente.
 * Variantes: principal (rojo + negro) · negativa (LAT rojo, GPS blanco, sobre negro) · blanca (sobre rojo o foto).
 */
export type LogoVariant = 'principal' | 'negativa' | 'blanca' | 'negra';

const colorsFor = (v: LogoVariant) => {
  const red = palette.red[500];
  const ink = palette.neutral[900];
  const white = '#FFFFFF';
  switch (v) {
    case 'negativa':
      return { lat: red, gps: white, arrow: white };
    case 'blanca':
      return { lat: white, gps: white, arrow: white };
    case 'negra':
      return { lat: ink, gps: ink, arrow: ink };
    default:
      return { lat: red, gps: ink, arrow: ink };
  }
};

export const ISO_OUTER = '0 88 56.32 0 75.68 0 132 88 98.56 88 66 34.32 33.44 88 0 88';
export const ISO_ARROW = '66 47.52 85.64 81.89 66 72.89 46.36 81.89 66 47.52';

const LOGO_VIEWBOX = '0 0 723.78 102.52';
const LOGO_RATIO = 102.52 / 723.78;

/** Figuras del logotipo: `part` dice qué color lleva (LAT, GPS o la flecha). */
const LOGO_SHAPES: { kind: 'polygon' | 'path'; part: 'lat' | 'gps' | 'arrow'; data: string }[] = [
  { kind: 'polygon', part: 'lat', data: '0 0 34.86 0 34.86 71.76 96.37 71.76 148.65 0 170.18 0 235.79 102.52 194.78 102.52 158.9 43.06 122 102.52 0 102.52 0 0' },
  { kind: 'polygon', part: 'lat', data: '210.16 0 332.16 0 332.16 28.71 289.1 28.71 289.1 102.52 254.25 102.52 254.25 28.71 210.16 28.71 210.16 0' },
  { kind: 'path', part: 'gps', data: 'M465.43,0h-76.89c-30.76,0-48.18,20.5-48.18,51.26s17.43,51.26,48.18,51.26h24.6v-26.65h-23.58c-14.35,0-21.530-8.2-21.53-24.6s7.18-24.6,21.53-24.6h75.86V0Z' },
  { kind: 'path', part: 'gps', data: 'M503.37,26.65v22.55h45.11c8.2,0,13.33-4.1,13.33-11.28s-5.130-11.28-13.33-11.28h-45.11ZM475.69,0h75.86c24.6,0,39.98,14.35,39.98,37.930s-15.38,36.91-39.98,36.91h-48.18v27.68h-27.68V0Z' },
  { kind: 'path', part: 'gps', data: 'M717.63,0h-79.96c-25.63,0-37.93,13.33-37.930,34.86,0,19.48,12.3,27.68,32.81,27.68h50.23c7.18,0,10.25,3.08,10.25,9.23,0,5.13-3.08,7.18-10.25,7.18h-79.96v23.58h83.04c24.6,0,37.93-12.3,37.93-33.83,0-19.48-12.3-29.73-32.81-29.73h-50.23c-7.18,0-11.28-2.05-11.28-7.18,0-4.1,4.1-6.15,11.28-6.15h76.89V0Z' },
  { kind: 'polygon', part: 'arrow', data: '158.96 58.46 180.31 95.82 158.96 86.03 137.61 95.82 158.96 58.46' },
  { kind: 'polygon', part: 'lat', data: '417.61 39.27 417.39 39.59 412.2 46.92 401.3 62.29 442.86 62.29 445.2 62.29 445.2 75.77 421.02 75.77 421.02 102.52 464.26 102.52 464.26 102.42 465.45 102.42 465.45 85.71 465.45 39.59 465.45 39.27 417.61 39.27' },
];

export function Isotipo({ size = 40, variant = 'principal' }: { size?: number; variant?: LogoVariant }) {
  const c = colorsFor(variant);
  return (
    <Svg width={size} height={(size * 88) / 132} viewBox="0 0 132 88" accessibilityLabel="LATGPS">
      <Polygon points={ISO_OUTER} fill={c.lat} fillRule="evenodd" />
      <Polygon points={ISO_ARROW} fill={c.arrow} fillRule="evenodd" />
    </Svg>
  );
}

export function Logotipo({ width = 140, variant = 'principal' }: { width?: number; variant?: LogoVariant }) {
  const c = colorsFor(variant);
  return (
    <Svg width={width} height={width * LOGO_RATIO} viewBox={LOGO_VIEWBOX} accessibilityLabel="LATGPS">
      {LOGO_SHAPES.map((s, i) =>
        s.kind === 'path' ? (
          <Path key={i} fill={c[s.part]} fillRule="evenodd" d={s.data} />
        ) : (
          <Polygon key={i} fill={c[s.part]} fillRule="evenodd" points={s.data} />
        ),
      )}
    </Svg>
  );
}

/** Logotipo como texto SVG, para documentos HTML (PDF de la ficha de emergencia). */
export function logotipoSvg(width: number, variant: LogoVariant = 'principal') {
  const c = colorsFor(variant);
  const shapes = LOGO_SHAPES.map((s) =>
    s.kind === 'path'
      ? `<path fill="${c[s.part]}" fill-rule="evenodd" d="${s.data}"/>`
      : `<polygon fill="${c[s.part]}" fill-rule="evenodd" points="${s.data}"/>`,
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${(width * LOGO_RATIO).toFixed(1)}" viewBox="${LOGO_VIEWBOX}" role="img" aria-label="LATGPS">${shapes}</svg>`;
}

/** Isotipo como texto SVG, para documentos HTML. */
export function isotipoSvg(size: number, variant: LogoVariant = 'principal') {
  const c = colorsFor(variant);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${((size * 88) / 132).toFixed(1)}" viewBox="0 0 132 88" aria-hidden="true"><polygon points="${ISO_OUTER}" fill="${c.lat}" fill-rule="evenodd"/><polygon points="${ISO_ARROW}" fill="${c.arrow}" fill-rule="evenodd"/></svg>`;
}
