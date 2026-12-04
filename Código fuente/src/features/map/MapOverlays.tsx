import { Check, ChevronDown, Maximize, Search, Signpost, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  Keyframe,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { Logotipo } from '@/components/Logo';
import { PressableScale } from '@/components/PressableScale';
import { Toggle } from '@/components/Toggle';
import { VehicleAvatar } from '@/components/VehicleIcon';
import { useStateColor } from '@/components/VehicleMarker';
import { formatPlate, stateLabel, vehicleState } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { openStreetView } from '@/lib/links';
import { bodyOf } from '@/lib/vehicles';
import { usePosition } from '@/services/queries';
import type { Vehicle } from '@/services/api';
import type { MapLayer } from '@/store/ui';
import { radius, shadow, space, useTheme } from '@/theme';

/* ---------- Header flotante con selector de vehículo ---------- */

export function MapHeader({
  vehicle,
  multiple,
  open,
  onToggle,
  top,
}: {
  vehicle?: Vehicle;
  multiple: boolean;
  open: boolean;
  onToggle: () => void;
  top: number;
}) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[styles.header, { top }]} pointerEvents="box-none">
      <View
        style={[
          styles.logoPill,
          { backgroundColor: colors.glass, borderColor: colors.border },
          shadow.soft,
        ]}
      >
        <Logotipo width={92} variant={scheme === 'dark' ? 'negativa' : 'principal'} />
      </View>
      {vehicle && multiple && (
        <PressableScale
          onPress={onToggle}
          accessibilityLabel={`Vehículo seleccionado: ${vehicle.alias ?? formatPlate(vehicle.plate)}. Cambiar vehículo`}
          accessibilityState={{ expanded: open }}
          style={[
            styles.selector,
            { backgroundColor: colors.glass, borderColor: colors.border },
            shadow.soft,
          ]}
        >
          <AppText variant="label" numberOfLines={1} style={{ maxWidth: 140 }}>
            {vehicle.alias ?? formatPlate(vehicle.plate)}
          </AppText>
          {open ? (
            <X size={18} color={colors.text} />
          ) : (
            <ChevronDown size={18} color={colors.text} />
          )}
        </PressableScale>
      )}
    </View>
  );
}

/* ---------- Barra "¿A dónde vas?" ---------- */

export const SEARCH_PILL_H = 48;

/** Teléfono: abre "Cómo llegar" con el buscador listo para escribir el destino. */
export function MapSearchPill({ top, onPress }: { top: number; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={DROP_IN} style={[styles.searchPill, { top }]} pointerEvents="box-none">
      <PressableScale
        onPress={onPress}
        scaleTo={0.98}
        accessibilityRole="search"
        accessibilityLabel="¿A dónde vas? Busca un destino y te guiamos"
        style={[
          styles.searchInner,
          { backgroundColor: colors.surface, borderColor: colors.border },
          shadow.soft,
        ]}
      >
        <Search size={18} color={colors.textMuted} />
        <AppText color="textMuted" style={{ flex: 1 }} numberOfLines={1}>
          ¿A dónde vas?
        </AppText>
        <Signpost size={18} color={colors.primary} />
      </PressableScale>
    </Animated.View>
  );
}

/* ---------- Lista desplegable de vehículos ---------- */

/**
 * La lista baja desde el selector del encabezado: un fundido corto con un leve desplazamiento hacia
 * abajo, sin rebote, como el panel de capas.
 */
const DROP_IN = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -8 }, { scale: 0.98 }] },
  100: {
    opacity: 1,
    transform: [{ translateY: 0 }, { scale: 1 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(180);
const DROP_OUT = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }] },
  100: { opacity: 0, transform: [{ translateY: -6 }], easing: Easing.in(Easing.cubic) },
}).duration(130);

function VehicleRow({
  v,
  selected,
  onPress,
}: {
  v: Vehicle;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { data: p } = usePosition(v.id);
  const state = vehicleState(p);
  const tint = useStateColor(state);
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityLabel={`${v.alias ?? ''} ${formatPlate(v.plate)}. ${stateLabel(p, state, undefined, v.type === 'portable')}`}
      accessibilityState={{ selected }}
      style={[styles.row, selected && { backgroundColor: colors.primarySoft }]}
    >
      <View>
        <VehicleAvatar body={bodyOf(v)} color={v.color} size={44} photoUrl={v.photoUrl} />
        <View style={[styles.cardDot, { backgroundColor: tint, borderColor: colors.surface }]} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="label" numberOfLines={1}>
          {v.alias ?? formatPlate(v.plate)}
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {formatPlate(v.plate)} · {stateLabel(p, state, undefined, v.type === 'portable')}
        </AppText>
      </View>
      {selected && <Check size={20} color={colors.primary} strokeWidth={2.5} />}
    </PressableScale>
  );
}

export function VehicleCarousel({
  vehicles,
  selectedId,
  onSelect,
  onShowAll,
  onClose,
  top,
}: {
  vehicles: Vehicle[];
  selectedId?: string;
  onSelect: (id: string) => void;
  /** "Ver todos": encuadra todos los vehículos en el mapa. */
  onShowAll?: () => void;
  /** Tocar fuera de la lista la cierra. */
  onClose?: () => void;
  top: number;
}) {
  const { colors } = useTheme();
  const { width: screenW } = useWindowDimensions();
  return (
    <>
      {onClose && (
        <Pressable
          style={[StyleSheet.absoluteFill, { zIndex: 29 }]}
          onPress={onClose}
          accessibilityLabel="Cerrar la lista de vehículos"
          accessibilityRole="button"
        />
      )}
      <Animated.View
        entering={DROP_IN}
        exiting={DROP_OUT}
        style={[
          styles.dropdown,
          {
            top,
            width: Math.min(420, screenW - space.lg * 2),
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          shadow.soft,
        ]}
      >
        <ScrollView
          style={{ maxHeight: 360 }}
          contentContainerStyle={{ padding: space.xs }}
          bounces={false}
        >
          {vehicles.map((v, i) => (
            <View key={v.id}>
              {i > 0 && <View style={[styles.sep, { backgroundColor: colors.border }]} />}
              <VehicleRow v={v} selected={v.id === selectedId} onPress={() => onSelect(v.id)} />
            </View>
          ))}
        </ScrollView>
        {onShowAll && vehicles.length > 1 && (
          <PressableScale
            onPress={onShowAll}
            scaleTo={0.98}
            accessibilityLabel="Ver todos los vehículos en el mapa"
            style={[styles.showAll, { borderTopColor: colors.border }]}
          >
            <Maximize size={18} color={colors.text} />
            <AppText variant="label">Ver todos en el mapa</AppText>
          </PressableScale>
        )}
      </Animated.View>
    </>
  );
}

/* ---------- Selector de capa con miniaturas ---------- */

function Thumb({ kind }: { kind: 'standard' | 'satellite' | 'street' }) {
  const { colors } = useTheme();
  if (kind === 'satellite')
    return (
      <Svg width={72} height={56}>
        <Rect width={72} height={56} fill="#3F4A36" />
        <Path d="M0 40 C20 30 40 48 72 30 L72 56 L0 56Z" fill="#2E3A2A" />
        <Path d="M0 18 L72 34" stroke="#BDB7A6" strokeWidth={3} />
        <Rect x={44} y={8} width={14} height={10} fill="#8A8170" />
      </Svg>
    );
  if (kind === 'street')
    return (
      <Svg width={72} height={56}>
        <Rect width={72} height={56} fill="#B9CADB" />
        <Path d="M0 56 L30 30 L42 30 L72 56Z" fill="#6E6D68" />
        <Rect x={0} y={20} width={22} height={24} fill="#D2D1CC" />
        <Rect x={50} y={14} width={22} height={30} fill="#E6E5E1" />
        <Path d="M35 56 L36 34" stroke="#F4F3F0" strokeWidth={2} strokeDasharray="4 4" />
      </Svg>
    );
  return (
    <Svg width={72} height={56}>
      <Rect width={72} height={56} fill={colors.surfaceAlt} />
      <Path d="M0 36 L72 20" stroke={colors.surface} strokeWidth={6} />
      <Path d="M28 0 L40 56" stroke={colors.surface} strokeWidth={4} />
      <Circle cx={36} cy={28} r={6} fill={colors.primary} />
    </Svg>
  );
}

/**
 * El panel de capas sale del botón "Capas" (esquina superior derecha): aparece con un fundido corto
 * y una leve escala desde ese punto, sin rebote. Antes usaba ZoomIn con resorte desde su centro y
 * se sentía como si "explotara". Respetan "Reducir movimiento" (comportamiento por defecto).
 */
const PANEL_IN = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }, { translateY: -8 }] },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }, { translateY: 0 }],
    easing: Easing.out(Easing.cubic),
  },
}).duration(180);
const PANEL_OUT = new Keyframe({
  0: { opacity: 1, transform: [{ scale: 1 }, { translateY: 0 }] },
  100: {
    opacity: 0,
    transform: [{ scale: 0.95 }, { translateY: -4 }],
    easing: Easing.in(Easing.cubic),
  },
}).duration(140);
/** Tiempo para ver el marco moverse a la capa elegida antes de cerrar el panel. */
const CLOSE_AFTER_SELECT_MS = 200;
const FRAME_MS = 180;

/** Miniatura con marco de selección que cambia de color con transición (no salta). */
function LayerThumb({
  kind,
  selected,
}: {
  kind: 'standard' | 'satellite' | 'street';
  selected: boolean;
}) {
  const { colors } = useTheme();
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.set(withTiming(selected ? 1 : 0, { duration: FRAME_MS, easing: Easing.out(Easing.quad) }));
  }, [selected, on]);
  const frame = useAnimatedStyle(() => ({
    borderColor: interpolateColor(on.value, [0, 1], ['rgba(0,0,0,0)', colors.primary]),
    transform: [{ scale: 1 + on.value * 0.04 }],
  }));
  return (
    <Animated.View style={[styles.thumb, frame]}>
      <Thumb kind={kind} />
    </Animated.View>
  );
}

export function LayerPicker({
  value,
  onChange,
  onClose,
  traffic,
  onToggleTraffic,
  focus,
  right,
  top,
}: {
  value: MapLayer;
  onChange: (l: MapLayer) => void;
  onClose: () => void;
  /** El tráfico vive aquí (antes era un botón con un cono que no se entendía). */
  traffic: boolean;
  onToggleTraffic: () => void;
  focus?: { lat: number; lng: number };
  right: number;
  top: number;
}) {
  const { colors } = useTheme();
  // Selección local inmediata: el marco se mueve al instante y el panel se cierra un momento después.
  const current = value === 'standard' ? 'standard' : 'satellite';
  const [picked, setPicked] = useState<'standard' | 'satellite'>(current);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(closing.current), []);
  const options: { key: 'standard' | 'satellite' | 'street'; label: string }[] = [
    { key: 'standard', label: 'Mapa' },
    { key: 'satellite', label: 'Satélite' },
    { key: 'street', label: 'Vista calle' },
  ];
  return (
    <Animated.View
      entering={PANEL_IN}
      exiting={PANEL_OUT}
      style={[
        styles.layersBox,
        { right, top, backgroundColor: colors.surface, borderColor: colors.border },
        shadow.lifted,
      ]}
    >
      <View style={styles.layers}>
        {options.map((o) => {
          const selected = o.key === picked;
          return (
            <PressableScale
              key={o.key}
              accessibilityLabel={o.label}
              accessibilityState={{ selected }}
              haptic={false}
              onPress={() => {
                if (o.key === 'street') {
                  if (focus) void openStreetView(focus.lat, focus.lng);
                  onClose();
                  return;
                }
                haptics.tap();
                setPicked(o.key);
                if (o.key !== current) onChange(o.key === 'satellite' ? 'hybrid' : 'standard');
                clearTimeout(closing.current);
                closing.current = setTimeout(onClose, CLOSE_AFTER_SELECT_MS);
              }}
              style={{ alignItems: 'center', gap: 6 }}
            >
              <LayerThumb kind={o.key} selected={selected} />
              <AppText variant="caption" color={selected ? 'text' : 'textMuted'}>
                {o.label}
              </AppText>
            </PressableScale>
          );
        })}
      </View>
      <View style={[styles.trafficRow, { borderColor: colors.border }]}>
        <AppText variant="label" style={{ flex: 1 }}>
          Tráfico
        </AppText>
        <Toggle value={traffic} onChange={onToggleTraffic} label="Mostrar tráfico" />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logoPill: {
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  selector: {
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchPill: { position: 'absolute', left: space.lg, right: space.lg },
  searchInner: {
    height: SEARCH_PILL_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  // Por encima de los botones flotantes del mapa.
  dropdown: {
    position: 'absolute',
    zIndex: 30,
    elevation: 12,
    right: space.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    transformOrigin: 'top right',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
  },
  sep: { height: StyleSheet.hairlineWidth, marginHorizontal: space.md },
  showAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 52,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cardDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  // transformOrigin arriba a la derecha: el panel crece desde el botón "Capas".
  layersBox: {
    position: 'absolute',
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space.md,
    transformOrigin: 'top right',
  },
  trafficRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  layers: { flexDirection: 'row', gap: space.md },
  thumb: { borderRadius: 12, overflow: 'hidden', borderWidth: 2.5 },
});
