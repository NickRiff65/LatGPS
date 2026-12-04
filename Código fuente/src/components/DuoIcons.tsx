import type { ComponentType } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

/**
 * Íconos bicolor de las acciones (trazo principal + detalle de acento), en el mismo lenguaje que
 * lucide: grilla de 24, trazo redondeado. Se dibujan en vector para verse nítidos y adaptarse al
 * modo oscuro. `bg` es el color de la insignia de fondo: se usa para "perforar" el centro de los pines.
 */
export type DuoIconProps = { size?: number; color: string; accent: string; bg?: string };
export type DuoIcon = ComponentType<DuoIconProps>;

const STROKE = 2;
const base = {
  fill: 'none',
  strokeWidth: STROKE,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Recorrido: camino en S con punto de partida y pin de llegada. */
export function RouteDuo({ size = 24, color, accent, bg }: DuoIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7.5 18.5H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h4" stroke={color} {...base} />
      <Circle cx={5} cy={18.5} r={2} stroke={accent} {...base} />
      <Path d="M18.5 10.5s-3-2.7-3-5a3 3 0 0 1 6 0c0 2.3-3 5-3 5z" fill={accent} />
      {bg && <Circle cx={18.5} cy={5.5} r={1.1} fill={bg} />}
    </Svg>
  );
}

/** Bloqueo seguro: escudo con check. */
export function ShieldDuo({ size = 24, color, accent }: DuoIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
        stroke={color}
        {...base}
      />
      <Path d="m8.5 12 2.5 2.5 4.5-4.5" stroke={accent} {...base} strokeWidth={2.25} />
    </Svg>
  );
}

/** Geocercas: zona punteada con un pin dentro. */
export function GeofenceDuo({ size = 24, color, accent, bg }: DuoIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M3.5 14.5 5.5 9l5-1.5 8 2.5 1.5 5.5-5.5 3.5-8.5-1z"
        fill={accent}
        fillOpacity={0.14}
        stroke={accent}
        strokeDasharray="2.6 2.4"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M12 15.5s-3.5-3.2-3.5-6a3.5 3.5 0 0 1 7 0c0 2.8-3.5 6-3.5 6z" fill={color} />
      <Circle cx={12} cy={9.5} r={1.3} fill={bg ?? accent} />
    </Svg>
  );
}

/** Vista calle: binoculares con brillos en los lentes. */
export function BinocularsDuo({ size = 24, color, accent }: DuoIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M3.6 15.5 5 7.5a2 2 0 0 1 4 .2V12m11.4 3.5L19 7.5a2 2 0 0 0-4 .2V12M10 13h4"
        stroke={color}
        {...base}
      />
      <Circle cx={6.5} cy={16} r={3.5} stroke={color} {...base} />
      <Circle cx={17.5} cy={16} r={3.5} stroke={color} {...base} />
      <Path
        d="M5 15.3a1.8 1.8 0 0 1 1.3-1.1M16 15.3a1.8 1.8 0 0 1 1.3-1.1"
        stroke={accent}
        {...base}
      />
    </Svg>
  );
}
