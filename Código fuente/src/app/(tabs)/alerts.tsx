import { useRouter } from 'expo-router';
import { CheckCheck, MapPin, Settings2 } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { EmptyState, ErrorState, SkeletonList } from '@/components/feedback';
import { Chip, IconButton, SectionTitle, Segmented } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Stagger } from '@/components/Screen';
import { ALERT_META, alertTitle } from '@/features/alerts/copy';
import { SOS_OVERHANG } from '@/features/navigation/TabBar';
import { FamilyAlertsList } from '@/features/family/FamilyAlertsList';
import { activeEmergencies } from '@/lib/family';
import { formatDayLabel, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import type { AlertItem, AlertType, Vehicle } from '@/services/api';
import {
  useAlerts,
  useFamilyAlerts,
  useFamilyEnabled,
  useMarkFamilyAlerts,
  useMarkRead,
  useVehicles,
} from '@/services/queries';
import { useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

type Filter = 'all' | 'security' | 'speed' | 'zones' | 'engine';

const FILTERS: { key: Filter; label: string; types: AlertType[] }[] = [
  { key: 'all', label: 'Todas', types: [] },
  {
    key: 'security',
    label: 'Seguridad',
    types: ['movement_engine_off', 'power_cut', 'curfew', 'low_battery'],
  },
  { key: 'speed', label: 'Velocidad', types: ['overspeed'] },
  { key: 'zones', label: 'Geocercas', types: ['geofence_in', 'geofence_out'] },
  { key: 'engine', label: 'Motor', types: ['ignition_on', 'ignition_off'] },
];

export default function AlertsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data, isLoading, isError, refetch, isRefetching } = useAlerts();
  const { data: vehicles } = useVehicles();
  const markRead = useMarkRead();
  const markFamily = useMarkFamilyAlerts();
  const focusOn = useUiStore((s) => s.focusOn);
  const selectVehicle = useUiStore((s) => s.selectVehicle);
  const [filter, setFilter] = useState<Filter>('all');
  const [chosen, setSection] = useState<'vehicles' | 'family'>('vehicles');
  // Sin familia en el plan, solo están las alertas del vehículo.
  const familyOn = useFamilyEnabled();
  const section = familyOn ? chosen : 'vehicles';
  const { data: familyAlerts } = useFamilyAlerts();
  const familySos = activeEmergencies(familyAlerts).length > 0;

  const groups = useMemo(() => {
    const types = FILTERS.find((f) => f.key === filter)!.types;
    const list = (data ?? []).filter((a) => !types.length || types.includes(a.type));
    const map = new Map<string, AlertItem[]>();
    for (const a of list) {
      const label = formatDayLabel(new Date(a.timestamp));
      map.set(label, [...(map.get(label) ?? []), a]);
    }
    return [...map.entries()];
  }, [data, filter]);

  const unread = (data ?? []).filter((a) => !a.read);
  const familyUnread = (familyAlerts ?? []).filter((a) => a.read === false);

  const open = (a: AlertItem) => {
    if (!a.read) markRead.mutate([a.id]);
    selectVehicle(a.vehicleId);
    focusOn(a.lat, a.lng);
    router.navigate('/');
  };

  let i = 0;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + space.sm,
        paddingBottom: SOS_OVERHANG + space.xl,
      }}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.header}>
        <AppText variant="display" accessibilityRole="header">
          Alertas
        </AppText>
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {((section === 'vehicles' && unread.length > 0) ||
            (section === 'family' && familyUnread.length > 0)) && (
            <IconButton
              icon={CheckCheck}
              label="Marcar todas como leídas"
              size={44}
              onPress={() => {
                haptics.success();
                if (section === 'family') markFamily.mutate(undefined);
                else markRead.mutate(unread.map((a) => a.id));
              }}
            />
          )}
          <IconButton
            icon={Settings2}
            label={
              section === 'vehicles'
                ? 'Configurar alertas del vehículo'
                : 'Elegir los avisos de la familia'
            }
            size={44}
            onPress={() => router.push(section === 'vehicles' ? '/alert-settings' : '/family')}
          />
        </View>
      </View>

      {/* Alertas del vehículo y de la familia, separadas. */}
      {familyOn && (
        <View style={styles.sections}>
          <Segmented
            options={[
              {
                value: 'vehicles',
                label: unread.length ? `Vehículos (${unread.length})` : 'Vehículos',
              },
              { value: 'family', label: familySos ? 'Familia · SOS' : 'Familia' },
            ]}
            value={section}
            onChange={(s) => {
              haptics.tap();
              setSection(s);
            }}
          />
        </View>
      )}

      {section === 'family' ? (
        <FamilyAlertsList />
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
          >
            {FILTERS.map((f) => (
              <Chip
                key={f.key}
                label={f.label}
                selected={filter === f.key}
                onPress={() => setFilter(f.key)}
              />
            ))}
          </ScrollView>

          <View style={{ paddingHorizontal: space.lg }}>
            {isError ? (
              <ErrorState onRetry={() => void refetch()} />
            ) : isLoading ? (
              <View style={{ marginTop: space.xl }}>
                <SkeletonList rows={5} />
              </View>
            ) : groups.length === 0 ? (
              <EmptyState
                kind="calm"
                title="Todo tranquilo"
                body="No hay alertas de este tipo. Te avisaremos al instante si pasa algo."
                actionLabel="Configurar alertas"
                onAction={() => router.push('/alert-settings')}
              />
            ) : (
              groups.map(([day, items]) => (
                <View key={day}>
                  <SectionTitle>{day}</SectionTitle>
                  <View style={{ gap: space.sm }}>
                    {items.map((a) => (
                      <Stagger key={a.id} index={i++}>
                        <AlertRow
                          alert={a}
                          vehicle={vehicles?.find((v) => v.id === a.vehicleId)}
                          onPress={() => open(a)}
                          onRead={() => markRead.mutate([a.id])}
                        />
                      </Stagger>
                    ))}
                  </View>
                </View>
              ))
            )}
            {groups.length > 0 && (
              <AppText variant="caption" color="textMuted" center style={{ marginTop: space.xl }}>
                Desliza una alerta hacia la izquierda para marcarla como leída.
              </AppText>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function AlertRow({
  alert,
  vehicle,
  onPress,
  onRead,
}: {
  alert: AlertItem;
  vehicle?: Vehicle;
  onPress: () => void;
  onRead: () => void;
}) {
  const { colors } = useTheme();
  const meta = ALERT_META[alert.type];
  const Icon = meta.icon;
  const tint =
    meta.tone === 'danger'
      ? colors.danger
      : meta.tone === 'warning'
        ? colors.warning
        : meta.tone === 'success'
          ? colors.success
          : colors.textMuted;
  const title = alertTitle(alert, vehicle);
  const swipe = useRef<SwipeableMethods>(null);

  return (
    <Swipeable
      ref={swipe}
      friction={2}
      rightThreshold={56}
      enabled={!alert.read}
      onSwipeableOpen={() => {
        haptics.light();
        onRead();
        swipe.current?.close();
      }}
      renderRightActions={() => (
        <View style={[styles.swipeAction, { backgroundColor: colors.success }]}>
          <CheckCheck size={22} color="#fff" />
          <AppText variant="caption" style={{ color: '#fff' }}>
            Leída
          </AppText>
        </View>
      )}
    >
      <PressableScale
        onPress={onPress}
        scaleTo={0.985}
        accessibilityLabel={`${alert.read ? '' : 'Sin leer. '}${title}. ${alert.address ?? ''}. ${formatTime(alert.timestamp)}. Toca para verla en el mapa`}
        accessibilityActions={alert.read ? [] : [{ name: 'magicTap', label: 'Marcar como leída' }]}
        onAccessibilityAction={onRead}
        style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={[styles.icon, { backgroundColor: tint }]}>
          <Icon size={20} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText
            variant="label"
            style={{ fontFamily: alert.read ? undefined : 'Archivo_700Bold' }}
          >
            {title}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <MapPin size={12} color={colors.textMuted} />
            <AppText variant="caption" color="textMuted" numberOfLines={1} style={{ flex: 1 }}>
              {alert.address}
            </AppText>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <AppText variant="caption" color="textMuted" tabular>
            {formatTime(alert.timestamp)}
          </AppText>
          {!alert.read && <View style={[styles.unread, { backgroundColor: colors.primary }]} />}
        </View>
      </PressableScale>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  sections: { paddingHorizontal: space.lg, paddingTop: space.md },
  filters: { paddingHorizontal: space.lg, gap: space.sm, paddingVertical: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  unread: { width: 10, height: 10, borderRadius: 5 },
  swipeAction: {
    width: 96,
    borderRadius: radius.md,
    marginLeft: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
