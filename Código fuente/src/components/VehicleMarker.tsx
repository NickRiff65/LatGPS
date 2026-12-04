import { Bike, Car, Radio, Truck, type LucideIcon } from 'lucide-react-native';
import { memo } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import Svg, { Polygon } from 'react-native-svg';

import type { VehicleState } from '@/lib/format';
import type { VehicleType } from '@/services/api/types';
import { useTheme } from '@/theme';
import { ISO_ARROW } from './Logo';

export const VEHICLE_ICONS: Record<VehicleType, LucideIcon> = {
  car: Car,
  motorcycle: Bike,
  truck: Truck,
  portable: Radio,
};

const SIZE = 84;
const BODY = 40;

export function useStateColor(state: VehicleState) {
  const { colors } = useTheme();
  return state === 'moving'
    ? colors.success
    : state === 'alert'
      ? colors.danger
      : state === 'offline'
        ? colors.offline
        : colors.textMuted;
}

// Sin halo: un halo animado con Reanimated dentro del Marker cierra la app al abrir el mapa en iOS
// (confirmado en iPhone con Expo Go, SDK 58).
export function VehicleBadge({
  type,
  state,
  heading,
  selected,
}: {
  type: VehicleType;
  state: VehicleState;
  heading: number;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  const tint = useStateColor(state);
  const Icon = VEHICLE_ICONS[type];
  return (
    <View style={styles.wrap}>
      {/* Flecha de la A orbitando según el rumbo */}
      {state === 'moving' && (
        <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${heading}deg` }] }]} pointerEvents="none">
          <Svg width={18} height={14} viewBox="44 45 44 40" style={styles.arrow}>
            <Polygon points={ISO_ARROW} fill={tint} />
          </Svg>
        </View>
      )}
      <View
        style={[
          styles.body,
          {
            backgroundColor: colors.surface,
            borderColor: selected ? colors.primary : tint,
            borderWidth: selected ? 3 : 2.5,
          },
        ]}
      >
        <Icon size={20} color={colors.text} strokeWidth={2.2} />
      </View>
    </View>
  );
}

/** Marcador del vehículo sobre el mapa (posición ya interpolada por el padre). */
export const VehicleMarker = memo(function VehicleMarker({
  coordinate,
  heading,
  type,
  state,
  selected,
  label,
  onPress,
}: {
  coordinate: { latitude: number; longitude: number };
  heading: number;
  type: VehicleType;
  state: VehicleState;
  selected?: boolean;
  label: string;
  onPress?: () => void;
}) {
  return (
    <Marker
      coordinate={coordinate}
      anchor={{ x: 0.5, y: 0.5 }}
      onPress={onPress}
      // En Android un marcador con vista propia es una "foto"; la refrescamos solo mientras se mueve.
      tracksViewChanges={Platform.OS === 'ios' || state === 'moving' || state === 'alert'}
      accessibilityLabel={label}
      zIndex={selected ? 10 : 1}
    >
      <VehicleBadge type={type} state={state} heading={heading} selected={selected} />
    </Marker>
  );
});

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  body: {
    width: BODY,
    height: BODY,
    borderRadius: BODY / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  arrow: { position: 'absolute', top: 8, left: SIZE / 2 - 9 },
});
