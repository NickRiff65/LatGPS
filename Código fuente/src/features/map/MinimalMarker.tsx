import { memo, useMemo, type ComponentProps } from 'react';
import { Polygon } from 'react-native-maps';
import Svg, { Circle as SvgCircle, Polygon as SvgPolygon } from 'react-native-svg';

import { SVG_HIDDEN } from '@/lib/a11y';
import type { VehicleState } from '@/lib/format';
import { mixWithWhite } from '@/lib/color';
import { AppleVehicle } from './appleShapes';
import { APPLE_MAPS } from './provider';
import {
  discCutHalvesPx,
  discPx,
  dotCutRight,
  ringHalvesPx,
  rotatedPx,
  SEAM_PX,
  type Coord,
} from './shapeGeometry';

/**
 * Marcador minimalista (por defecto): un círculo del color del vehículo con borde blanco y una flecha
 * blanca que apunta hacia donde va. Detenido, un punto blanco en vez de la flecha. Pocas figuras
 * (sombra, disco con borde blanco y flecha) y sin halo animado.
 */

/** Diámetro en puntos: 28 normal, 36 el seleccionado. */
const SIZE_PX = 28;
const SIZE_SELECTED_PX = 36;
const BORDER_PX = 2.5;
const OFFLINE_FILL = '#9A9A9A';
const ALERT_RED = '#CA181A';
/** Contorno fino (opaco) para separar el marcador del mapa. */
const OUTLINE = '#5C5C58';

/** Flecha de navegación en unidades del radio interior (frente arriba). */
const ARROW = [0, -0.62, 0.46, 0.46, 0, 0.2, -0.46, 0.46] as const;

const scaled = (r: number) => ARROW.map((v) => v * r);

const PolygonVehicle = memo(function PolygonVehicle({
  coordinate,
  heading,
  state,
  selected,
  metersPerPx,
  color,
  onPress,
}: {
  coordinate: Coord;
  heading: number;
  state: VehicleState;
  selected?: boolean;
  metersPerPx: number;
  color: string;
  onPress?: () => void;
}) {
  const r = (selected ? SIZE_SELECTED_PX : SIZE_PX) / 2;
  const inner = r - BORDER_PX;
  const moving = state === 'moving';
  const { latitude, longitude } = coordinate;
  const shapes = useMemo(() => {
    const c = { latitude, longitude };
    // Piezas simples que no se enciman (ver "Figuras para Apple Maps" en shapeGeometry): contorno,
    // borde blanco, disco con la flecha recortada (dos mitades) y la flecha.
    const cutRight: [number, number][] = moving
      ? [
          [0, ARROW[5] * inner],
          [ARROW[2] * inner, ARROW[3] * inner],
          [0, ARROW[1] * inner],
        ]
      : dotCutRight(inner * 0.3);
    return {
      halo: ringHalvesPx(c, r + 7, r + 1 - SEAM_PX, metersPerPx),
      outline: ringHalvesPx(c, r + 1, r - SEAM_PX, metersPerPx),
      border: ringHalvesPx(c, r, inner - SEAM_PX, metersPerPx),
      disc: discCutHalvesPx(c, inner, cutRight, moving ? heading : 0, metersPerPx),
      glyph: moving
        ? rotatedPx(c, scaled(inner + SEAM_PX), heading, metersPerPx)
        : discPx(c, inner * 0.3 + SEAM_PX, metersPerPx),
    };
  }, [latitude, longitude, r, inner, moving, heading, metersPerPx]);

  const fill = state === 'offline' ? OFFLINE_FILL : color;
  const z = selected ? 100 : 10;
  const tap = { tappable: !!onPress, onPress };
  // Colores opacos: en Apple Maps los rellenos semitransparentes oscuros salen negros.
  const halo = mixWithWhite(state === 'alert' ? ALERT_RED : fill, 0.72);
  const border = state === 'alert' ? ALERT_RED : '#FFFFFF';
  return (
    <>
      {selected &&
        shapes.halo.map((p, i) => (
          <Polygon key={`h${i}`} coordinates={p} fillColor={halo} strokeWidth={0} zIndex={z} />
        ))}
      {shapes.outline.map((p, i) => (
        <Polygon key={`o${i}`} coordinates={p} fillColor={OUTLINE} strokeWidth={0} zIndex={z + 1} />
      ))}
      {shapes.border.map((p, i) => (
        <Polygon
          key={`b${i}`}
          coordinates={p}
          fillColor={border}
          strokeWidth={0}
          zIndex={z + 2}
          {...tap}
        />
      ))}
      {shapes.disc.map((p, i) => (
        <Polygon
          key={`d${i}`}
          coordinates={p}
          fillColor={fill}
          strokeWidth={0}
          zIndex={z + 3}
          {...tap}
        />
      ))}
      <Polygon
        coordinates={shapes.glyph}
        fillColor="#FFFFFF"
        strokeWidth={0}
        zIndex={z + 4}
        {...tap}
      />
    </>
  );
});

type VehicleProps = ComponentProps<typeof PolygonVehicle>;

/** Marcador minimalista: con trazos en Apple Maps (ahí el relleno sale negro), con polígonos en Google Maps. */
export function MinimalVehicle(props: VehicleProps) {
  if (!APPLE_MAPS) return <PolygonVehicle {...props} />;
  const r = (props.selected ? SIZE_SELECTED_PX : SIZE_PX) / 2;
  return (
    <AppleVehicle
      coordinate={props.coordinate}
      heading={props.heading}
      moving={props.state === 'moving'}
      selected={props.selected}
      alert={props.state === 'alert'}
      fill={props.state === 'offline' ? OFFLINE_FILL : props.color}
      r={r}
      border={BORDER_PX}
      metersPerPx={props.metersPerPx}
      onPress={props.onPress}
    />
  );
}

/** Vista previa del marcador minimalista para el selector del vehículo. */
export function MinimalPreview({ color, size = 48 }: { color: string; size?: number }) {
  const inner = 14 - BORDER_PX;
  return (
    <Svg width={size} height={size} viewBox="-24 -24 48 48" {...SVG_HIDDEN}>
      <SvgCircle cx={0} cy={1.5} r={15} fill="rgba(0,0,0,0.2)" />
      <SvgCircle cx={0} cy={0} r={14} fill="#FFFFFF" />
      <SvgCircle cx={0} cy={0} r={inner} fill={color} />
      <SvgPolygon points={scaled(inner).join(' ')} fill="#FFFFFF" />
    </Svg>
  );
}
