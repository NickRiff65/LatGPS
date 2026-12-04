import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { circleToPoints } from '@/lib/zones';
import type { Geofence } from '@/services/api';
import { radius, useTheme } from '@/theme';

const SIZE = 56;
const PAD = 8;

/**
 * Miniatura de la zona: su forma real (dibujada a escala, sin mapa) y el ícono encima.
 * Así se reconoce cada geocerca en la lista sin cargar un mapa por tarjeta.
 */
export function ZoneThumb({ zone, icon: Icon }: { zone: Geofence; icon: LucideIcon }) {
  const { colors } = useTheme();
  const pts = zone.points?.length ? zone.points : circleToPoints(zone.center, zone.radiusM);
  // Longitud corregida por la latitud, para que la forma no se vea estirada.
  const k = Math.cos((zone.center[0] * Math.PI) / 180);
  const xs = pts.map((p) => p[1] * k);
  const ys = pts.map((p) => p[0]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const scale = (SIZE - PAD * 2) / span;
  const offX = (SIZE - (Math.max(...xs) - minX) * scale) / 2;
  const offY = (SIZE - (Math.max(...ys) - minY) * scale) / 2;
  const poly = pts
    .map((_, i) => `${offX + (xs[i] - minX) * scale},${SIZE - offY - (ys[i] - minY) * scale}`)
    .join(' ');

  return (
    <View
      style={[styles.box, { backgroundColor: colors.surfaceAlt }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Polygon
          points={poly}
          fill={colors.primary}
          fillOpacity={0.16}
          stroke={colors.primary}
          strokeWidth={1.75}
          strokeLinejoin="round"
        />
      </Svg>
      <View style={[styles.badge, { backgroundColor: colors.surface }]}>
        <Icon size={14} color={colors.primaryText} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
