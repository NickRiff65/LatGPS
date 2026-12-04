import { memo, useEffect, useMemo, useState } from 'react';
import { Circle, Polygon, Polyline } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';

import { useStateColor } from '@/components/VehicleMarker';
import type { VehicleState } from '@/lib/format';
import { DEFAULT_VEHICLE_COLOR, MARKER_OF } from '@/lib/vehicles';
import type { VehicleBody, VehicleMarkerStyle } from '@/services/api/types';
import { paintOf, shadowOf } from './markerPaint';
import { MinimalVehicle } from './MinimalMarker';
import { ARROW_MARKERS, VEHICLE_MARKERS, type MarkerPart } from './markerShapes';

/**
 * Vehículo dibujado solo con figuras del mapa (Polygon / Polyline / Circle), sin vistas dentro de un
 * Marker: en iOS con Expo Go, cualquier vista propia dentro de un Marker cerraba la app.
 *
 * Las figuras salen de los SVG de "marcadores_detallados_30" (ver scripts/build-markers.mjs), en
 * unidades del SVG: se pasan a puntos de pantalla según el tamaño pedido y a metros con
 * `metersPerPx` (depende del zoom).
 */

/** Alto del marcador en puntos (vista superior 40:64): 48 × 76 el seleccionado, 36 × 58 el resto. */
const HEIGHT_SELECTED_PX = 76;
const HEIGHT_PX = 58;
/** Con el mapa lejos (zoom < 11) se usa la flecha de navegación de 36 puntos en vez del vehículo. */
export const DETAIL_MIN_ZOOM = 11;
const FAR_ARROW_PX = 36;
/** La flecha de navegación mide 48 de las 64 unidades de su SVG. */
const ARROW_UNITS = 48;
/** Círculo de contraste bajo el marcador: 56 puntos el seleccionado (proporcional en el resto). */
const CONTRAST_SELECTED_PX = 56;
/** Halo del seleccionado: escala 1 → 1.8 y opacidad 0.5 → 0 en 1.6 s, en bucle. */
const HALO_MS = 1600;
const HALO_SCALE = 1.8;
const HALO_OPACITY = 0.5;
/** ~20 fps: es un solo círculo, así que puede ir fluido sin cargar el mapa. */
const HALO_FRAME_MS = 50;
/** Los no seleccionados van al 85 % de opacidad. */
const DIMMED = 0.85;
/** Borde blanco de 3 puntos alrededor de la carrocería. */
const BORDER_PX = 3;
/**
 * Sombra (0, 2, 6, rgba(0,0,0,0.45)): el mapa no difumina, así que van dos copias del contorno,
 * desplazadas 2 puntos hacia abajo: una más ancha y tenue y otra ajustada y más oscura.
 */
const SHADOW_DY = 2;
const SHADOW_LAYERS = [
  { growPx: 6, alpha: 0.18 },
  { growPx: 2.5, alpha: 0.27 },
];

/**
 * En el mapa solo van las figuras que se ven a este tamaño (carrocería, techo, vidrios): sin espejos,
 * luces ni líneas finas, y como máximo MAX_MAP_PARTS. Cada figura es un overlay nativo que se
 * recrea al moverse; con todo el detalle (hasta 20 por vehículo) iOS cerraba la app.
 */
const MIN_PART_AREA = 20;
const MAX_MAP_PARTS = 6;
/** El isotipo en círculo es un logo: no gira con el rumbo. */
const FIXED: VehicleMarkerStyle[] = ['isotipo_circulo'];

const M_PER_DEG = 111_320;

type Coord = { latitude: number; longitude: number };

function area(flat: readonly number[]) {
  let a = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    a += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return Math.abs(a) / 2;
}

const mapParts = new Map<readonly MarkerPart[], readonly MarkerPart[]>();
function forMap(parts: readonly MarkerPart[]) {
  let out = mapParts.get(parts);
  if (!out) {
    out = parts.filter((p) => !p.line && area(p.points) >= MIN_PART_AREA).slice(0, MAX_MAP_PARTS);
    mapParts.set(parts, out);
  }
  return out;
}

/** Desplaza `c` en puntos de pantalla (x a la derecha, y hacia abajo), con el norte arriba. */
function offset(c: Coord, xPx: number, yPx: number, metersPerPx: number): Coord {
  const east = xPx * metersPerPx;
  const north = -yPx * metersPerPx;
  return {
    latitude: c.latitude + north / M_PER_DEG,
    longitude: c.longitude + east / (M_PER_DEG * Math.cos((c.latitude * Math.PI) / 180)),
  };
}

/**
 * [x0, y0, x1, y1, …] en unidades del SVG (frente arriba) → coordenadas rotadas según el rumbo.
 * El rumbo es geográfico: si el usuario gira el mapa, las figuras giran con él, así que el marcador
 * siempre apunta hacia donde va el vehículo (rumbo del vehículo menos el de la cámara).
 */
function placed(c: Coord, flat: readonly number[], headingDeg: number, metersPerPx: number, unitPx: number, dyPx = 0, growPx = 0): Coord[] {
  const t = (headingDeg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const out: Coord[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    let x = flat[i] * unitPx;
    let y = flat[i + 1] * unitPx;
    if (growPx) {
      // Agranda el contorno `growPx` puntos hacia afuera, desde el centro.
      const d = Math.hypot(x, y) || 1;
      x += (x / d) * growPx;
      y += (y / d) * growPx;
    }
    // Rotación horaria: rumbo 0 = norte (frente arriba), 90 = este. La sombra cae siempre hacia abajo en pantalla.
    out.push(offset(c, x * cos - y * sin, x * sin + y * cos + dyPx, metersPerPx));
  }
  return out;
}

/** "#RRGGBB" → "rgba(r,g,b,a)". Un "rgba(…)" multiplica su alfa. */
function withAlpha(color: string, a: number) {
  const rgba = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(color.replace(/\s/g, ''));
  if (rgba) return `rgba(${rgba[1]},${rgba[2]},${rgba[3]},${(+rgba[4] * a).toFixed(3)})`;
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}

/** Avance 0 → 1 del halo, en bucle de HALO_MS. Con "Reducir movimiento" el halo queda quieto. */
function useHaloPhase() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const start = Date.now();
    const id = setInterval(() => setPhase(((Date.now() - start) % HALO_MS) / HALO_MS), HALO_FRAME_MS);
    return () => clearInterval(id);
  }, [reduce]);
  return reduce ? 0.3 : phase;
}

/** Halo del seleccionado, aparte para que su animación no vuelva a dibujar el vehículo. */
const Halo = memo(function Halo({ center, state, radiusPx, metersPerPx }: { center: Coord; state: VehicleState; radiusPx: number; metersPerPx: number }) {
  const tint = useStateColor(state);
  const t = useHaloPhase();
  return (
    <Circle
      center={center}
      radius={radiusPx * (1 + (HALO_SCALE - 1) * t) * metersPerPx}
      fillColor={withAlpha(tint, HALO_OPACITY * (1 - t))}
      strokeWidth={0}
      strokeColor="transparent"
      zIndex={1}
    />
  );
});

const DetailedShape = memo(function DetailedShape({
  coordinate,
  heading,
  state,
  selected,
  metersPerPx,
  zoom = 15,
  mapScheme = 'light',
  body,
  color,
  marker = 'vehicle',
  onPress,
}: {
  coordinate: Coord;
  heading: number;
  state: VehicleState;
  selected?: boolean;
  metersPerPx: number;
  /** Zoom del mapa: bajo DETAIL_MIN_ZOOM se dibuja la flecha de navegación. */
  zoom?: number;
  /** Mapa claro u oscuro: define el círculo de contraste. */
  mapScheme?: 'light' | 'dark';
  /** Sin carrocería (equipo portátil suelto) se usa el isotipo en círculo. */
  body?: VehicleBody;
  /** Color de la carrocería en la vista superior. */
  color?: string;
  marker?: VehicleMarkerStyle;
  onPress?: () => void;
}) {
  const far = zoom < DETAIL_MIN_ZOOM;
  const style: Exclude<VehicleMarkerStyle, 'minimal'> =
    far || marker === 'minimal' ? 'flecha_navegacion' : marker === 'vehicle' && !body ? 'isotipo_circulo' : marker;
  const isVehicle = style === 'vehicle';
  const parts = forMap(isVehicle ? VEHICLE_MARKERS[MARKER_OF[body!]] : ARROW_MARKERS[style]);
  const rot = FIXED.includes(style) ? 0 : heading;
  const paint = color ?? DEFAULT_VEHICLE_COLOR;
  const sizePx = selected ? HEIGHT_SELECTED_PX : HEIGHT_PX;
  // Vista superior: 64 unidades de alto. Flechas: 48 unidades visibles. De lejos: flecha de 36 puntos.
  const unitPx = far ? FAR_ARROW_PX / ARROW_UNITS : isVehicle ? sizePx / 64 : sizePx / 64 / 1.2;
  const contrastPx = (CONTRAST_SELECTED_PX / 2) * (far ? FAR_ARROW_PX / 48 : sizePx / HEIGHT_SELECTED_PX);
  const alpha = selected ? 1 : DIMMED;
  // Contorno que lleva el borde blanco: la carrocería si existe, si no la primera figura opaca.
  const outline = parts.find((p) => p.fill === 'body') ?? shadowOf(parts);
  const z = selected ? 100 : 10;

  // Las coordenadas solo se recalculan si cambia la posición, el rumbo, el zoom, el tamaño o el marcador.
  const { latitude, longitude } = coordinate;
  const shapes = useMemo(() => {
    const c = { latitude, longitude };
    return {
      shadows: SHADOW_LAYERS.map((s) => placed(c, shadowOf(parts).points, rot, metersPerPx, unitPx, SHADOW_DY, s.growPx)),
      parts: parts.map((p) => placed(c, p.points, rot, metersPerPx, unitPx)),
    };
  }, [latitude, longitude, rot, metersPerPx, unitPx, parts]);

  return (
    <>
      {selected && <Halo center={coordinate} state={state} radiusPx={contrastPx} metersPerPx={metersPerPx} />}
      <Circle
        center={coordinate}
        radius={contrastPx * metersPerPx}
        fillColor={mapScheme === 'dark' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.6)'}
        strokeWidth={0}
        strokeColor="transparent"
        zIndex={z}
      />
      {shapes.shadows.map((coords, i) => (
        <Polygon key={`s${i}`} coordinates={coords} fillColor={`rgba(0,0,0,${SHADOW_LAYERS[i].alpha * alpha})`} strokeWidth={0} zIndex={z + 1} />
      ))}
      {parts.map((p, i) =>
        p.line ? (
          <Polyline
            key={i}
            coordinates={shapes.parts[i]}
            strokeColor={withAlpha(paintOf(p.stroke, paint) ?? 'transparent', alpha)}
            strokeWidth={(p.strokeWidth ?? 1) * unitPx}
            zIndex={z + 2 + i}
          />
        ) : (
          <Polygon
            key={i}
            coordinates={shapes.parts[i]}
            fillColor={withAlpha(paintOf(p.fill, paint) ?? 'transparent', alpha)}
            strokeColor={p === outline ? withAlpha('#FFFFFF', alpha) : p.stroke ? withAlpha(p.stroke, alpha) : 'transparent'}
            strokeWidth={p === outline ? BORDER_PX : p.stroke ? (p.strokeWidth ?? 1) * unitPx : 0}
            tappable={!!onPress}
            onPress={onPress}
            zIndex={z + 2 + i}
          />
        ),
      )}
    </>
  );
});

type ShapeProps = Parameters<typeof DetailedShape>[0];

/**
 * Marcador de un vehículo en el mapa. Por defecto el punto minimalista (`MinimalVehicle`);
 * con otro estilo elegido en Editar vehículo, la vista superior o las flechas de la lámina.
 */
export function VehicleShape({ marker = 'minimal', ...props }: ShapeProps) {
  if (marker === 'minimal') {
    return (
      <MinimalVehicle
        coordinate={props.coordinate}
        heading={props.heading}
        state={props.state}
        selected={props.selected}
        metersPerPx={props.metersPerPx}
        color={props.color ?? DEFAULT_VEHICLE_COLOR}
        onPress={props.onPress}
      />
    );
  }
  return <DetailedShape marker={marker} {...props} />;
}
