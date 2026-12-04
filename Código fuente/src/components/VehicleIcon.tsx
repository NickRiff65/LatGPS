import { Image, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { SVG_HIDDEN } from '@/lib/a11y';
import { DEFAULT_VEHICLE_COLOR, isLightColor, LINE_ICON_OF } from '@/lib/vehicles';
import type { VehicleBody } from '@/services/api/types';
import { palette, useTheme } from '@/theme';
import { Isotipo } from './Logo';

/**
 * Íconos lineales de vehículos (lámina LATGPS): perfil mirando a la derecha, trazo redondeado y
 * maza de las ruedas en rojo de marca. Grilla de 64 × 40, suelo en y = 31.
 */
type Drawing = {
  /** Carrocería y detalles, en un solo trazo. */
  d: string;
  /** Centros x de las ruedas (y = 31). */
  wheels: number[];
  r?: number;
};

/** Los 12 íconos lineales de la lámina. Las otras carrocerías usan el más parecido (lib/vehicles → LINE_ICON_OF). */
export type LineIconId =
  | 'sedan'
  | 'hatchback'
  | 'wagon'
  | 'suv'
  | 'suv_large'
  | 'pickup'
  | 'pickup_double'
  | 'van'
  | 'minibus'
  | 'truck'
  | 'motorcycle'
  | 'trailer';

const DRAWINGS: Record<LineIconId, Drawing> = {
  sedan: {
    d: 'M5 30V24.5Q5 21 9 20.5L17 19.5L23 13.5Q24.5 12 27 12H38Q40.5 12 42 13.5L47.5 19.5L55 20.5Q59 21 59 24.5V30Z M19.5 19.5L24.5 14.5H31V19.5Z M33 14.5H38.5L43.5 19.5H33Z',
    wheels: [17, 47],
  },
  hatchback: {
    d: 'M6 30V21Q6 13 13 12H36Q38.5 12 40 13.5L46 19.5L54 20.5Q58 21 58 24.5V30Z M10 19.5L11 15.5Q11.8 14.5 14 14.5H24V19.5Z M26 14.5H36.5L41.5 19.5H26Z',
    wheels: [16, 47],
  },
  wagon: {
    d: 'M4 30V15Q4 12 7 12H38Q40.5 12 42 13.5L47.5 19.5L56 20.5Q60 21 60 24.5V30Z M7.5 15H16V19.5H7.5Z M18 15H27V19.5H18Z M29 15H38.5L43 19.5H29Z',
    wheels: [15, 48],
  },
  suv: {
    d: 'M5 30V13Q5 9 9 9H39Q41.5 9 43 11L48 18L56 19Q60 19.5 60 23V30Z M9 12.5H20V18H9Z M22 12.5H33V18H22Z M35 12.5H40.5L44 18H35Z',
    wheels: [16, 48],
    r: 6,
  },
  suv_large: {
    d: 'M3 30V12Q3 8 7 8H41Q43.5 8 45 10L50 17.5L57 18.5Q61 19 61 22.5V30Z M7 11.5H17V17.5H7Z M19 11.5H29V17.5H19Z M31 11.5H42.5L46 17.5H31Z M8 4.5H40 M12 4.5V8 M36 4.5V8',
    wheels: [15, 49],
    r: 6,
  },
  pickup: {
    d: 'M3 30V18H30V11Q30 9 32 9H41Q43 9 44.5 11L49 17.5L57 18.5Q61 19 61 22.5V30Z M33 12H41L44.5 17.5H33Z M3 21.5H30',
    wheels: [14, 49],
  },
  pickup_double: {
    d: 'M3 30V18H21V11Q21 9 23 9H41Q43 9 44.5 11L49 17.5L57 18.5Q61 19 61 22.5V30Z M24 12H31.5V17.5H24Z M33.5 12H41L44.5 17.5H33.5Z M3 21.5H21 M32.5 9V30',
    wheels: [13, 49],
  },
  van: {
    d: 'M4 30V10Q4 7 7 7H41Q43 7 44.5 9L52 18L57 19Q60 19.7 60 23V30Z M42.5 10.5L49 18H42.5Z M40 7V30',
    wheels: [16, 48],
  },
  minibus: {
    d: 'M3 30V10Q3 7 6 7H46Q48 7 49.5 9L56 17Q61 18 61 22V30Z M7 10.5H15V16H7Z M17 10.5H25V16H17Z M27 10.5H35V16H27Z M37 10.5H45V16H37Z M47.5 10.5L52.5 16.5H47.5Z',
    wheels: [15, 49],
  },
  truck: {
    d: 'M3 27V6H38V27Z M40 30V12H50Q52 12 53.5 14L58 20Q61 21 61 24V30Z M43 15H50L53.5 20H43Z M3 29.5H40',
    wheels: [13, 51],
  },
  motorcycle: {
    d: 'M12 31L22 21H35L42 13 M22 21L28 31H38L43 23 M20 18H31 M38 11L42 13L46 11 M44 8.5V13',
    wheels: [12, 51],
    r: 7,
  },
  trailer: {
    d: 'M4 24V12H38V24Z M15 12V24 M26 12V24 M38 21H54 M50 21V26 M47 26H53',
    wheels: [21],
  },
};

/**
 * Ícono lineal. `color` es el trazo; las mazas van en rojo de marca (o del mismo color si `mono`).
 * `bg` es el fondo sobre el que se dibuja: rellena las ruedas para que "corten" la carrocería.
 */
export function VehicleIcon({
  body,
  size = 64,
  color,
  bg,
  mono,
}: {
  body: VehicleBody | undefined;
  size?: number;
  color?: string;
  bg?: string;
  mono?: boolean;
}) {
  const { colors } = useTheme();
  const stroke = color ?? colors.text;
  const wheelFill = bg ?? colors.surface;
  // Sin carrocería (equipo portátil suelto): el isotipo LATGPS.
  if (!body)
    return (
      <Isotipo
        size={size * 0.7}
        variant={mono ? (isLightColor(stroke) ? 'blanca' : 'negra') : 'principal'}
      />
    );
  const icon = LINE_ICON_OF[body];
  const draw = DRAWINGS[icon];
  const r = draw.r ?? 5.5;
  return (
    <Svg width={size} height={(size * 40) / 64} viewBox="0 0 64 40" {...SVG_HIDDEN}>
      <Path
        d={draw.d}
        stroke={stroke}
        strokeWidth={2.6}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      {icon === 'trailer' && (
        <Circle cx={57} cy={21} r={2.4} stroke={stroke} strokeWidth={2.4} fill="none" />
      )}
      {draw.wheels.map((x) => (
        <Circle key={x} cx={x} cy={31} r={r} stroke={stroke} strokeWidth={2.6} fill={wheelFill} />
      ))}
      {draw.wheels.map((x) => (
        <Circle key={`h${x}`} cx={x} cy={31} r={r * 0.42} fill={mono ? stroke : palette.red[500]} />
      ))}
    </Svg>
  );
}

/** Avatar en tile: la foto del vehículo si el cliente subió una; si no, fondo de su color e ícono en blanco (o negro si el color es claro). */
export function VehicleAvatar({
  body,
  color,
  size = 48,
  photoUrl,
}: {
  body: VehicleBody | undefined;
  color?: string;
  size?: number;
  photoUrl?: string;
}) {
  const { colors } = useTheme();
  const bg = color ?? DEFAULT_VEHICLE_COLOR;
  const light = isLightColor(bg);
  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.28,
          borderWidth: 1,
          borderColor: colors.border,
        }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.28,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        // Un auto blanco sobre fondo claro necesita borde para no perderse.
        borderWidth: light ? 1 : 0,
        borderColor: colors.border,
      }}
    >
      <VehicleIcon
        body={body}
        size={size * 0.78}
        color={light ? palette.neutral[900] : '#FFFFFF'}
        bg={bg}
        mono
      />
    </View>
  );
}
