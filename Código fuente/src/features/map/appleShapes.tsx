import { memo, useMemo } from 'react';
import { Polyline } from 'react-native-maps';

import { mixWithWhite } from '@/lib/color';
import { discPx, rotatedPx, type Coord } from './shapeGeometry';

/**
 * Marcadores para Apple Maps (iPhone en Expo Go). Ahí el relleno de los polígonos sale negro, pero los
 * trazos sí se pintan con su color. Por eso cada pieza es una línea (Polyline), sin relleno:
 * - un disco de radio R = una línea en círculo de radio R/2 con grosor R (cubre del centro al borde);
 * - un anillo = una línea en círculo con el grosor del anillo;
 * - la flecha = una línea en forma de chevron.
 * En Google Maps (Android y los builds de iPhone) se usan los polígonos normales.
 */

const OUTLINE = '#5C5C58';

/** Círculo cerrado (para una Polyline) de radio `rPx` en puntos. */
const loop = (c: Coord, rPx: number, metersPerPx: number) => {
  const pts = discPx(c, rPx, metersPerPx);
  return [...pts, pts[0]];
};

type Piece = { coords: Coord[]; color: string; width: number };

function Pieces({ pieces, z, onPress }: { pieces: Piece[]; z: number; onPress?: () => void }) {
  return (
    <>
      {pieces.map((p, i) => (
        <Polyline
          key={i}
          coordinates={p.coords}
          strokeColor={p.color}
          strokeWidth={p.width}
          lineCap="round"
          lineJoin="round"
          zIndex={z + i}
          tappable={!!onPress}
          onPress={onPress}
        />
      ))}
    </>
  );
}

/** Disco de color con borde blanco y contorno fino; opcional, un halo exterior. */
function dot(
  c: Coord,
  r: number,
  border: number,
  fill: string,
  borderColor: string,
  metersPerPx: number,
  halo?: { width: number; color: string },
): Piece[] {
  const inner = r - border;
  return [
    ...(halo
      ? [
          {
            coords: loop(c, r + 1 + halo.width / 2, metersPerPx),
            color: halo.color,
            width: halo.width,
          },
        ]
      : []),
    { coords: loop(c, r + 0.5, metersPerPx), color: OUTLINE, width: 1 },
    { coords: loop(c, r - border / 2, metersPerPx), color: borderColor, width: border },
    { coords: loop(c, inner / 2, metersPerPx), color: fill, width: inner },
  ];
}

export const AppleVehicle = memo(function AppleVehicle({
  coordinate,
  heading,
  moving,
  selected,
  alert,
  fill,
  r,
  border,
  metersPerPx,
  onPress,
}: {
  coordinate: Coord;
  heading: number;
  moving: boolean;
  selected?: boolean;
  alert?: boolean;
  fill: string;
  r: number;
  border: number;
  metersPerPx: number;
  onPress?: () => void;
}) {
  const { latitude, longitude } = coordinate;
  const pieces = useMemo(() => {
    const c = { latitude, longitude };
    const inner = r - border;
    const base = dot(
      c,
      r,
      border,
      fill,
      alert ? '#CA181A' : '#FFFFFF',
      metersPerPx,
      selected ? { width: 6, color: mixWithWhite(alert ? '#CA181A' : fill, 0.72) } : undefined,
    );
    // En marcha, un chevron blanco que apunta hacia donde va; detenido, un punto blanco.
    const s = inner * 0.5;
    const glyph: Piece = moving
      ? {
          coords: rotatedPx(
            c,
            [-s * 0.8, s * 0.55, 0, -s * 0.75, s * 0.8, s * 0.55],
            heading,
            metersPerPx,
          ),
          color: '#FFFFFF',
          width: Math.max(2.5, inner * 0.28),
        }
      : { coords: loop(c, inner * 0.15, metersPerPx), color: '#FFFFFF', width: inner * 0.3 };
    return [...base, glyph];
  }, [latitude, longitude, heading, moving, selected, alert, fill, r, border, metersPerPx]);
  return <Pieces pieces={pieces} z={selected ? 100 : 10} onPress={onPress} />;
});

export const AppleMember = memo(function AppleMember({
  coordinate,
  fill,
  r,
  border,
  selected,
  sos,
  metersPerPx,
  onPress,
}: {
  coordinate: Coord;
  fill: string;
  r: number;
  border: number;
  selected?: boolean;
  sos?: boolean;
  metersPerPx: number;
  onPress?: () => void;
}) {
  const { latitude, longitude } = coordinate;
  const pieces = useMemo(() => {
    const c = { latitude, longitude };
    const halo = sos
      ? { width: 4, color: '#CA181A' }
      : selected
        ? { width: 8, color: mixWithWhite(fill, 0.7) }
        : undefined;
    return dot(c, r, border, fill, '#FFFFFF', metersPerPx, halo);
  }, [latitude, longitude, r, border, fill, selected, sos, metersPerPx]);
  return <Pieces pieces={pieces} z={sos ? 200 : selected ? 150 : 50} onPress={onPress} />;
});
