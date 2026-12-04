import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useEffect } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { VehicleAvatar } from '@/components/VehicleIcon';
import { BatteryIcon, MemberAvatar } from '@/features/family/MapFamily';
import {
  isLowBattery,
  isMemberOffline,
  memberStatus,
  RELATION_LABEL,
  sortMembers,
  zoneAt,
} from '@/lib/family';
import { formatPlate, shortStateLabel, vehicleState } from '@/lib/format';
import { bodyOf } from '@/lib/vehicles';
import type { FamilyMember, MemberPosition, SafeZone, Vehicle } from '@/services/api';
import { usePosition } from '@/services/queries';
import { radius, shadow, space, useTheme } from '@/theme';

export const DESKTOP_PANEL_W = 320;
const TOGGLE_W = 24;
const TOGGLE_H = 56;

function VehicleRow({
  v,
  selected,
  now,
  onPress,
}: {
  v: Vehicle;
  selected: boolean;
  now: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const { data: p } = usePosition(v.id);
  const state = vehicleState(p, now);
  const dot = {
    moving: colors.success,
    stopped: colors.textMuted,
    offline: colors.offline,
    alert: colors.danger,
  }[state];
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.99}
      accessibilityLabel={`${v.alias ?? formatPlate(v.plate)}. ${shortStateLabel(p, state, now, v.type === 'portable')}`}
      accessibilityState={{ selected }}
      style={[styles.row, selected && { backgroundColor: colors.surfaceAlt }]}
    >
      <VehicleAvatar body={bodyOf(v)} color={v.color} size={40} photoUrl={v.photoUrl} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" numberOfLines={1}>
          {v.alias ?? 'Vehículo'}{' '}
          <AppText variant="caption" color="textMuted">
            {formatPlate(v.plate)}
          </AppText>
        </AppText>
        <View style={styles.meta}>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {shortStateLabel(p, state, now, v.type === 'portable')}
          </AppText>
        </View>
      </View>
    </PressableScale>
  );
}

function MeRow({
  me,
  zones,
  onPress,
}: {
  me: { name: string; lat: number; lng: number };
  zones: SafeZone[];
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const zone = zoneAt(me.lat, me.lng, zones);
  const status = zone ? `En ${zone.name}` : 'Tu ubicación';
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.99}
      accessibilityLabel={`${me.name}, tú. ${status}`}
      style={styles.row}
    >
      <MemberAvatar member={{ name: me.name, color: colors.primary }} size={40} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" numberOfLines={1}>
          {me.name}{' '}
          <AppText variant="caption" color="textMuted">
            Tú
          </AppText>
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {status}
        </AppText>
      </View>
    </PressableScale>
  );
}

/**
 * Panel izquierdo del mapa en escritorio: vehículos y familia en una lista siempre visible.
 * Al tocar una fila, el mapa vuela hacia ese vehículo o integrante.
 */
export function DesktopPanel({
  vehicles,
  members,
  positions,
  zones,
  showVehicles,
  showFamily,
  selectedVehicleId,
  selectedMemberId,
  sosMembers,
  now,
  onSelectVehicle,
  onSelectMember,
  me,
  onSelectMe,
}: {
  vehicles: Vehicle[];
  members: FamilyMember[];
  positions: MemberPosition[];
  zones: SafeZone[];
  showVehicles: boolean;
  showFamily: boolean;
  selectedVehicleId?: string;
  selectedMemberId?: string;
  sosMembers: Set<string>;
  now: number;
  onSelectVehicle: (id: string) => void;
  onSelectMember: (id: string) => void;
  /** Quien usa la app (administra la familia): primera fila de la familia. */
  me?: { name: string; lat: number; lng: number };
  onSelectMe?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.border },
        shadow.soft,
      ]}
    >
      <ScrollView contentContainerStyle={{ padding: space.md, paddingTop: space.xs }}>
        {showVehicles && (
          <>
            <SectionTitle>{`Vehículos (${vehicles.length})`}</SectionTitle>
            {vehicles.map((v) => (
              <VehicleRow
                key={v.id}
                v={v}
                selected={v.id === selectedVehicleId && !selectedMemberId}
                now={now}
                onPress={() => onSelectVehicle(v.id)}
              />
            ))}
          </>
        )}
        {showFamily && (
          <>
            <SectionTitle>{`Familia (${members.length + (me ? 1 : 0)})`}</SectionTitle>
            {me && <MeRow me={me} zones={zones} onPress={onSelectMe} />}
            {sortMembers(members).map((m) => {
              const p = positions.find((x) => x.memberId === m.id);
              const sos = sosMembers.has(m.id);
              const status = memberStatus(p, zones, vehicles, now, sos);
              return (
                <PressableScale
                  key={m.id}
                  onPress={() => onSelectMember(m.id)}
                  scaleTo={0.99}
                  accessibilityLabel={`${m.name}, ${RELATION_LABEL[m.relation]}. ${status.label}`}
                  accessibilityState={{ selected: m.id === selectedMemberId }}
                  style={[
                    styles.row,
                    m.id === selectedMemberId && { backgroundColor: colors.surfaceAlt },
                    sos && { borderColor: colors.primary, borderWidth: 1 },
                  ]}
                >
                  <MemberAvatar member={m} size={40} offline={isMemberOffline(p, now)} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="label" numberOfLines={1}>
                      {m.name}{' '}
                      <AppText variant="caption" color="textMuted">
                        {RELATION_LABEL[m.relation]}
                      </AppText>
                    </AppText>
                    <AppText
                      variant="caption"
                      color={sos ? 'primaryText' : 'textMuted'}
                      numberOfLines={1}
                    >
                      {status.label}
                    </AppText>
                  </View>
                  {p?.batteryPct != null && (
                    <View style={styles.meta}>
                      <BatteryIcon
                        p={p}
                        size={14}
                        color={isLowBattery(p) ? colors.warningText : colors.textMuted}
                      />
                      <AppText
                        variant="caption"
                        color={isLowBattery(p) ? 'warningText' : 'textMuted'}
                        tabular
                      >
                        {p.batteryPct}%
                      </AppText>
                    </View>
                  )}
                </PressableScale>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.sm,
    borderRadius: radius.sm,
    minHeight: 56,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  toggle: {
    position: 'absolute',
    top: '50%',
    marginTop: -TOGGLE_H / 2,
    width: TOGGLE_W,
    height: TOGGLE_H,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});

/* ---------- Ocultar / mostrar paneles ---------- */

/**
 * Pestaña con flecha pegada al borde interior de un panel de escritorio. Al ocultarlo, el panel se
 * desliza fuera de la pantalla y la pestaña queda visible en el borde para volver a mostrarlo.
 * `edge`: lado del panel donde va la pestaña ('right' para el panel izquierdo y viceversa).
 */
export function PanelToggle({
  edge,
  open,
  label,
  onPress,
}: {
  edge: 'left' | 'right';
  open: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  // La flecha apunta hacia donde se moverá el panel.
  const pointsLeft = edge === 'right' ? open : !open;
  const Icon = pointsLeft ? ChevronLeft : ChevronRight;
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={`${open ? 'Ocultar' : 'Mostrar'} ${label}`}
      accessibilityState={{ expanded: open }}
      style={[
        styles.toggle,
        edge === 'right'
          ? {
              right: -TOGGLE_W,
              borderTopRightRadius: radius.sm,
              borderBottomRightRadius: radius.sm,
              borderLeftWidth: 0,
            }
          : {
              left: -TOGGLE_W,
              borderTopLeftRadius: radius.sm,
              borderBottomLeftRadius: radius.sm,
              borderRightWidth: 0,
            },
        { backgroundColor: colors.surface, borderColor: colors.border },
        shadow.soft,
      ]}
    >
      <Icon size={18} color={colors.text} />
    </PressableScale>
  );
}

/** Desliza un panel `distance` puntos hacia su lado (negativo = izquierda) cuando se oculta. */
export function useSlide(open: boolean, distance: number) {
  const reduce = useReducedMotion();
  const x = useSharedValue(open ? 0 : distance);
  useEffect(() => {
    x.set(withTiming(open ? 0 : distance, { duration: reduce ? 0 : 260 }));
  }, [open, distance, reduce, x]);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
}
