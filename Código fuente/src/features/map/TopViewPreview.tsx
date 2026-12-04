import Svg, { Polygon, Polyline } from 'react-native-svg';

import { SVG_HIDDEN } from '@/lib/a11y';
import { DEFAULT_VEHICLE_COLOR, MARKER_OF } from '@/lib/vehicles';
import type { VehicleBody, VehicleMarkerStyle } from '@/services/api/types';
import { paintOf, shadowOf } from './markerPaint';
import { MinimalPreview } from './MinimalMarker';
import { ARROW_MARKERS, VEHICLE_MARKERS, type MarkerPart } from './markerShapes';

const pts = (flat: readonly number[]) => {
  const out: string[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push(`${flat[i]},${flat[i + 1]}`);
  return out.join(' ');
};

function Parts({ parts, color }: { parts: readonly MarkerPart[]; color: string }) {
  return (
    <>
      {/* Misma sombra que en el mapa (y que el feDropShadow del SVG original). */}
      <Polygon points={pts(shadowOf(parts).points)} fill="rgba(0,0,0,0.28)" transform="translate(0,1.5) scale(1.08)" />
      {parts.map((p, i) =>
        p.line ? (
          <Polyline key={i} points={pts(p.points)} fill="none" stroke={paintOf(p.stroke, color)} strokeWidth={p.strokeWidth ?? 1} />
        ) : (
          <Polygon
            key={i}
            points={pts(p.points)}
            fill={paintOf(p.fill, color) ?? 'none'}
            stroke={p.stroke ?? 'none'}
            strokeWidth={p.strokeWidth ?? 0}
            strokeLinejoin="round"
          />
        ),
      )}
    </>
  );
}

/** Vista superior de una carrocería (la misma del mapa), para elegirla al editar el vehículo. */
export function TopViewPreview({ body, color, size = 56 }: { body: VehicleBody; color?: string; size?: number }) {
  return (
    <Svg width={(size * 40) / 64} height={size} viewBox="-21 -33 42 67" {...SVG_HIDDEN}>
      <Parts parts={VEHICLE_MARKERS[MARKER_OF[body]]} color={color ?? DEFAULT_VEHICLE_COLOR} />
    </Svg>
  );
}

/** Vista previa de un estilo de marcador: el vehículo o una de las flechas / isotipo. */
export function MarkerPreview({ style, body, color, size = 56 }: { style: VehicleMarkerStyle; body?: VehicleBody; color?: string; size?: number }) {
  if (style === 'minimal') return <MinimalPreview color={color ?? DEFAULT_VEHICLE_COLOR} size={size} />;
  if (style === 'vehicle' && body) return <TopViewPreview body={body} color={color} size={size} />;
  const parts = ARROW_MARKERS[style === 'vehicle' ? 'isotipo_circulo' : style];
  return (
    <Svg width={size} height={size} viewBox="-33 -33 66 67" {...SVG_HIDDEN}>
      <Parts parts={parts} color={color ?? DEFAULT_VEHICLE_COLOR} />
    </Svg>
  );
}
