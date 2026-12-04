import { useEffect, useState, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import type MapView from 'react-native-maps';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { Plate } from '@/components/Plate';
import { PressableScale } from '@/components/PressableScale';
import { useStateColor } from '@/components/VehicleMarker';
import type { VehicleState } from '@/lib/format';
import { radius, shadow, space, useTheme } from '@/theme';

/**
 * Capa sobre el mapa (no dentro: las vistas dentro de un Marker cierran la app en iOS) que sigue al
 * vehículo seleccionado: etiqueta con la patente y el estado justo encima de él, o una flecha en el
 * borde que apunta hacia donde quedó si salió de la pantalla.
 */

type Coord = { latitude: number; longitude: number };
type Area = { top: number; bottom: number; width: number };

/** Cada cuánto se reubica la etiqueta: igual que el vehículo (~8 fps). */
const TRACK_MS = 125;
/** Mitad del alto del marcador seleccionado (76 pt) + aire: la etiqueta va sobre él. */
const ABOVE_MARKER = 46;
const EDGE_INSET = 28;
const ARROW = 44;

export function SelectedOverlay({
  map,
  getCoordinate,
  plate,
  state,
  status,
  area,
  hidden,
  onCenter,
}: {
  map: RefObject<MapView | null>;
  /** Posición actual (interpolada) del vehículo seleccionado. */
  getCoordinate: () => Coord | undefined;
  plate: string;
  state: VehicleState;
  /** "Detenido · 6 min", "En movimiento · 52 km/h". */
  status: string;
  /** Zona visible del mapa en pantalla (sin header ni hoja). */
  area: Area;
  hidden?: boolean;
  onCenter: () => void;
}) {
  const { colors } = useTheme();
  const tint = useStateColor(state);
  const [pt, setPt] = useState<{ x: number; y: number } | null>(null);
  const [chipW, setChipW] = useState(0);

  useEffect(() => {
    if (hidden) return;
    let alive = true;
    const id = setInterval(() => {
      const c = getCoordinate();
      if (!c || !map.current) return;
      map.current
        .pointForCoordinate(c)
        .then((p) => {
          if (!alive) return;
          const x = Math.round(p.x);
          const y = Math.round(p.y);
          setPt((prev) => (prev && prev.x === x && prev.y === y ? prev : { x, y }));
        })
        .catch(() => undefined);
    }, TRACK_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [hidden, getCoordinate, map]);

  if (hidden || !pt) return null;

  const inside = pt.x >= 0 && pt.x <= area.width && pt.y >= area.top && pt.y <= area.bottom;

  if (inside) {
    return (
      <View
        pointerEvents="none"
        onLayout={(e) => setChipW(e.nativeEvent.layout.width)}
        style={[
          styles.chip,
          { left: pt.x - chipW / 2, top: pt.y - ABOVE_MARKER - 44, backgroundColor: colors.surface, borderColor: colors.border, opacity: chipW ? 1 : 0 },
          shadow.soft,
        ]}
      >
        <Plate plate={plate} size="sm" />
        <View style={[styles.dot, { backgroundColor: tint }]} />
        <AppText variant="caption" numberOfLines={1}>
          {status}
        </AppText>
      </View>
    );
  }

  // Fuera de pantalla: flecha en el borde, en la línea entre el centro de la zona visible y el vehículo.
  const cx = area.width / 2;
  const cy = (area.top + area.bottom) / 2;
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  const hw = cx - EDGE_INSET;
  const hh = (area.bottom - area.top) / 2 - EDGE_INSET;
  const k = Math.min(hw / Math.abs(dx || 1e-6), hh / Math.abs(dy || 1e-6));
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;

  return (
    <PressableScale
      onPress={onCenter}
      accessibilityLabel={`Vehículo fuera de la pantalla. Centrar en ${plate}`}
      style={[
        styles.edge,
        { left: cx + dx * k - ARROW / 2, top: cy + dy * k - ARROW / 2, backgroundColor: colors.surface, borderColor: colors.border },
        shadow.soft,
      ]}
    >
      <Svg width={22} height={22} viewBox="0 0 24 24" style={{ transform: [{ rotate: `${angle}deg` }] }}>
        <Path d="M12 3 L20 20 L12 15.5 L4 20 Z" fill={tint} stroke="#FFFFFF" strokeWidth={1.5} strokeLinejoin="round" />
      </Svg>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: 6,
    paddingRight: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 280,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  edge: {
    position: 'absolute',
    width: ARROW,
    height: ARROW,
    borderRadius: ARROW / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
