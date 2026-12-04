import BottomSheet, {
  BottomSheetScrollView,
  type BottomSheetBackgroundProps,
} from '@gorhom/bottom-sheet';
import type { SharedValue } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import {
  BatteryMedium,
  ChevronRight,
  Lock,
  MapPin,
  Navigation,
  Plug,
  Power,
  Share2,
  Signal,
  SignalZero,
  Wrench,
} from 'lucide-react-native';
import { forwardRef, useMemo } from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AnimatedNumber } from '@/components/AnimatedNumber';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import {
  BinocularsDuo,
  GeofenceDuo,
  RouteDuo,
  ShieldDuo,
  type DuoIcon,
} from '@/components/DuoIcons';
import { Skeleton } from '@/components/feedback';
import { Chip, type Tone } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { ALERT_META, alertTitle } from '@/features/alerts/copy';
import {
  formatAgo,
  formatKm,
  formatPlate,
  formatTime,
  formatWhen,
  LOW_DEVICE_BATTERY,
  stateLabel,
  toDateKey,
  type VehicleState,
} from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { openStreetView, openWhatsApp } from '@/lib/links';
import type { Position, Vehicle } from '@/services/api';
import { formatKmTotal, maintenanceHeadline, mostUrgent } from '@/lib/maintenance';
import {
  useAlerts,
  useEngineCutName,
  useMaintenance,
  useOdometer,
  useTrips,
} from '@/services/queries';
import { motion, radius, space, useTheme } from '@/theme';
import { askShareLocation } from './actions';
import { VehiclePhotoButton } from './VehiclePhotoButton';

export const SHEET_PEEK = 176;
/** Encabezado del detalle: la foto del vehículo grande; sin foto, el ícono de color más chico. */
const PHOTO_SIZE = 108;
const ICON_SIZE = 60;
/** Web: overflowY scroll deja la barra visible aunque el contenido quepa (no existe en los tipos de React Native). */
const DOCK_SCROLL = (
  Platform.OS === 'web' ? { overflowY: 'scroll' } : undefined
) as StyleProp<ViewStyle>;

const STATE_TONE: Record<VehicleState, Tone> = {
  moving: 'success',
  stopped: 'neutral',
  offline: 'offline',
  alert: 'danger',
};

const SIGNAL_LABEL = ['Sin señal', 'Débil', 'Regular', 'Buena', 'Excelente'];

function GlassBackground({ style }: BottomSheetBackgroundProps) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[style, styles.bg, { borderColor: colors.border }]}>
      <BlurView intensity={50} tint={scheme} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glass }]} />
    </View>
  );
}

type Props = {
  vehicle?: Vehicle;
  position?: Position;
  state: VehicleState;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  /** Escritorio: la hoja va en una columna a la derecha y abre completa. */
  docked?: boolean;
  /** 0 = peek, 1 = medio, 2 = completo. Se avisa al empezar a moverse hacia esa altura, no al llegar. */
  onIndexChange?: (index: number) => void;
  /** Altura de la hoja en vivo (0–2, con decimales mientras se mueve), para animar lo que hay sobre el mapa. */
  animatedIndex?: SharedValue<number>;
};

/** Hoja inferior con 3 alturas: lo esencial (peek) → detalle (medio) → acciones (completo). */
export const VehicleSheet = forwardRef<BottomSheet, Props>(function VehicleSheet(
  {
    vehicle,
    position,
    state,
    loading,
    refreshing,
    onRefresh,
    onIndexChange,
    animatedIndex,
    docked,
  },
  ref,
) {
  const { colors } = useTheme();
  const router = useRouter();
  const cutName = useEngineCutName();
  const now = useNow(1000);
  // Medio al 45 %: el vehículo sigue a la vista sobre la hoja.
  const snapPoints = useMemo(() => [SHEET_PEEK, '45%', '88%'], []);
  const { data: todayTrips } = useTrips(vehicle?.id, toDateKey(new Date()));
  const { data: alerts } = useAlerts();
  const lastAlerts = (alerts ?? []).filter((a) => a.vehicleId === vehicle?.id).slice(0, 3);
  const todayKm = (todayTrips ?? []).reduce((km, t) => km + t.distanceKm, 0);

  const label = stateLabel(position, state, now, vehicle?.type === 'portable');
  const { data: odometer } = useOdometer(vehicle?.id);
  const { data: maintenance } = useMaintenance();
  const urgent = odometer
    ? mostUrgent(
        (maintenance ?? []).filter((m) => m.vehicleId === vehicle?.id),
        odometer.km,
      )
    : undefined;

  const body = (
    <>
      {/* PEEK: ¿dónde está y está seguro? */}
      {!vehicle ? (
        loading ? (
          <View style={{ gap: 10 }}>
            <Skeleton width={120} height={14} />
            <Skeleton width={200} height={32} />
            <Skeleton width="80%" height={14} />
          </View>
        ) : (
          <AppText>No hay vehículos para mostrar. Desliza hacia abajo para reintentar.</AppText>
        )
      ) : (
        // Texto a la izquierda y la foto a la derecha, a todo el alto del encabezado (la foto se ve grande).
        <View style={styles.peekTop}>
          <View
            style={{ flex: 1 }}
            accessible
            accessibilityLabel={`${vehicle.alias ?? ''}, patente ${formatPlate(vehicle.plate)}. ${label}. ${position?.address ?? ''}`}
          >
            <AppText variant="caption" color="textMuted">
              {vehicle.alias ?? 'Mi vehículo'}
            </AppText>
            <AppText variant="display" style={{ fontSize: 34 }}>
              {formatPlate(vehicle.plate)}
            </AppText>
            <View style={styles.chipRow}>
              <Chip label={label} tone={STATE_TONE[state]} dot />
            </View>
            <View style={styles.addressRow}>
              <MapPin size={16} color={colors.textMuted} />
              <AppText color="textMuted" numberOfLines={1} style={{ flex: 1 }}>
                {state === 'offline' && position?.address
                  ? `Última ubicación: ${position.address}`
                  : (position?.address ?? 'Buscando dirección…')}
              </AppText>
            </View>
          </View>
          <VehiclePhotoButton vehicle={vehicle} size={vehicle.photoUrl ? PHOTO_SIZE : ICON_SIZE} />
        </View>
      )}

      {/* Sin señal: desde cuándo, qué significa la ubicación y qué hacer. */}
      {vehicle && state === 'offline' && (
        <View
          style={[
            styles.offlineCard,
            { backgroundColor: colors.offlineSoft, borderColor: colors.border },
          ]}
          accessible
          accessibilityRole="alert"
        >
          <SignalZero size={22} color={colors.textMuted} />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText variant="label">
              {position
                ? `Sin señal del equipo desde ${formatWhen(position.timestamp).toLowerCase()}`
                : 'El equipo todavía no ha reportado'}
            </AppText>
            <AppText variant="caption" color="textMuted">
              {position
                ? 'El mapa muestra la última ubicación que reportó. Puede estar en un subterráneo, sin cobertura o con la batería desconectada.'
                : 'Cuando se conecte, verás su ubicación aquí.'}
            </AppText>
            <PressableScale
              onPress={() =>
                void openWhatsApp(
                  `Hola, mi vehículo ${formatPlate(vehicle.plate)} aparece sin señal en la app LATGPS.`,
                )
              }
              accessibilityRole="link"
              style={styles.offlineLink}
            >
              <AppText variant="label" color="primaryText">
                Avisar a LATGPS por WhatsApp
              </AppText>
            </PressableScale>
          </View>
        </View>
      )}

      {/* Mantención por kilometraje que ya avisa ("Cambio de aceite en 480 km"). */}
      {vehicle && urgent && odometer && (
        <PressableScale
          onPress={() => router.push('/maintenance')}
          accessibilityRole="button"
          accessibilityHint="Abre el mantenimiento por kilometraje"
          style={[
            styles.maintCard,
            {
              backgroundColor: urgent.s.level === 'due' ? colors.dangerSoft : colors.warningSoft,
              borderColor: urgent.s.level === 'due' ? colors.danger : colors.warning,
            },
          ]}
        >
          <Wrench size={20} color={urgent.s.level === 'due' ? colors.danger : colors.warningText} />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{maintenanceHeadline(urgent.m, odometer.km)}</AppText>
            <AppText variant="caption" color="textMuted">
              {`Odómetro: ${formatKmTotal(odometer.km)}`}
            </AppText>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </PressableScale>
      )}

      {/* MEDIO: detalle en vivo */}
      {position && (
        <View style={styles.grid}>
          {/* La velocidad ya está en el chip de estado: aquí va el resumen del día. */}
          <Stat label="Hoy">
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
              <AnimatedNumber
                value={Math.round(todayKm)}
                size={36}
                accessibilityLabel={`${formatKm(todayKm)} hoy`}
              />
              <AppText variant="label" color="textMuted" style={{ marginBottom: 6 }}>
                km
              </AppText>
            </View>
            <AppText variant="caption" color="textMuted">
              {todayTrips?.length ?? 0} {todayTrips?.length === 1 ? 'viaje' : 'viajes'}
            </AppText>
          </Stat>
          <Stat label="Última actualización">
            <AppText variant="headline" tabular>
              {formatAgo(position.timestamp, now)}
            </AppText>
            <AppText variant="caption" color="textMuted" tabular>
              {formatTime(position.timestamp)}
            </AppText>
          </Stat>
          <Stat label="Motor">
            <View style={styles.inline}>
              <Power size={18} color={position.ignition ? colors.success : colors.textMuted} />
              <AppText variant="headline">{position.ignition ? 'Encendido' : 'Apagado'}</AppText>
            </View>
          </Stat>
          <Stat label="Equipo GPS">
            {/* La batería solo importa en equipos portátiles; los cableados van a la batería del vehículo. */}
            {vehicle?.type !== 'portable' ? (
              <View style={styles.inline}>
                <Plug size={18} color={colors.text} />
                <AppText variant="label">Alimentación: conectada</AppText>
              </View>
            ) : (
              position.deviceBattery !== undefined && (
                <View style={styles.inline}>
                  <BatteryMedium
                    size={18}
                    color={
                      position.deviceBattery < LOW_DEVICE_BATTERY ? colors.warning : colors.text
                    }
                  />
                  <AppText variant="label" tabular>
                    Batería {position.deviceBattery}%
                  </AppText>
                </View>
              )
            )}
            <View style={styles.inline}>
              <Signal size={18} color={colors.text} />
              <AppText variant="label">
                {state === 'offline'
                  ? 'Sin conexión'
                  : position.gpsFix
                    ? `Señal ${SIGNAL_LABEL[position.gsmSignal ?? 0].toLowerCase()}`
                    : 'Buscando señal'}
              </AppText>
            </View>
          </Stat>
        </View>
      )}

      {/* COMPLETO: acciones rápidas */}
      {vehicle && position && (
        <>
          <AppText variant="caption" color="textMuted" style={styles.sectionLabel}>
            ACCIONES
          </AppText>
          <View style={styles.mainActions}>
            <Button
              label="Cómo llegar"
              size="md"
              icon={<Navigation size={20} color={colors.onPrimary} />}
              onPress={() =>
                router.push({ pathname: '/route', params: { to: `vehicle:${vehicle.id}` } })
              }
              style={{ flex: 1 }}
            />
            <Button
              label="Compartir"
              variant="secondary"
              size="md"
              icon={<Share2 size={20} color={colors.text} />}
              onPress={() => askShareLocation(vehicle)}
              style={{ flex: 1 }}
              accessibilityHint="Comparte la ubicación en vivo con un enlace temporal"
            />
          </View>
          <View style={styles.actions}>
            <Action
              icon={RouteDuo}
              label="Recorrido de hoy"
              onPress={() => router.navigate('/trips')}
            />
            <Action
              icon={ShieldDuo}
              label={cutName.name}
              tone="primary"
              locked={!vehicle.features.engineCut}
              onPress={() => router.push('/engine-cut')}
            />
            <Action
              icon={GeofenceDuo}
              label="Geocercas"
              onPress={() => router.push('/geofences')}
            />
            <Action
              icon={BinocularsDuo}
              label="Vista calle"
              onPress={() => openStreetView(position.lat, position.lng)}
            />
          </View>

          {lastAlerts.length > 0 && (
            <>
              <AppText variant="caption" color="textMuted" style={styles.sectionLabel}>
                ÚLTIMAS ALERTAS
              </AppText>
              {lastAlerts.map((a) => {
                const meta = ALERT_META[a.type];
                const AlertIcon = meta.icon;
                const tint =
                  meta.tone === 'danger'
                    ? colors.danger
                    : meta.tone === 'warning'
                      ? colors.warning
                      : meta.tone === 'success'
                        ? colors.success
                        : colors.textMuted;
                return (
                  <PressableScale
                    key={a.id}
                    onPress={() => router.navigate('/alerts')}
                    style={[styles.alertRow, { borderColor: colors.border }]}
                  >
                    <AlertIcon size={20} color={tint} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="label" numberOfLines={1}>
                        {alertTitle(a, vehicle)}
                      </AppText>
                      <AppText variant="caption" color="textMuted">
                        {formatWhen(a.timestamp)}
                      </AppText>
                    </View>
                    <ChevronRight size={18} color={colors.textMuted} />
                  </PressableScale>
                );
              })}
            </>
          )}
        </>
      )}
    </>
  );

  // Escritorio: panel fijo con su propio scroll (la hoja inferior no se desplazaba con la rueda en web).
  if (docked) {
    return (
      <View
        style={[styles.dock, { backgroundColor: colors.surface, borderColor: colors.border }]}
        accessibilityLabel="Detalle del vehículo"
      >
        <ScrollView
          // Margen arriba como el que dejaba la barrita de la hoja, y la barra de desplazamiento siempre visible.
          style={DOCK_SCROLL}
          contentContainerStyle={[styles.content, { paddingTop: space.xl }]}
        >
          {body}
        </ScrollView>
      </View>
    );
  }

  return (
    <BottomSheet
      ref={ref}
      index={0}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      backgroundComponent={GlassBackground}
      handleIndicatorStyle={{ backgroundColor: colors.textMuted, width: 44 }}
      animatedIndex={animatedIndex}
      // Al empezar a moverse (no al terminar): los controles de arriba no esperan medio segundo.
      onAnimate={(_from, to) => {
        if (to >= 0) onIndexChange?.(to);
      }}
      onChange={(i) => {
        if (i >= 0) haptics.light();
        onIndexChange?.(i);
      }}
      animationConfigs={motion.sheet}
      accessibilityLabel="Detalle del vehículo"
    >
      <BottomSheetScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {body}
      </BottomSheetScrollView>
    </BottomSheet>
  );
});

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
      <View style={{ gap: 4, marginTop: 6 }}>{children}</View>
    </View>
  );
}

function Action({
  icon: Icon,
  label,
  onPress,
  tone,
  locked,
}: {
  icon: DuoIcon;
  label: string;
  onPress: () => void;
  tone?: 'primary';
  locked?: boolean;
}) {
  const { colors } = useTheme();
  // Acción crítica (corta corriente): borde rojo, sin relleno, para no competir con la acción principal.
  const accent = tone === 'primary' && !locked;
  const badgeBg = accent ? colors.primarySoft : colors.surfaceAlt;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={locked ? `${label}. No incluido en tu plan` : label}
      style={[
        styles.action,
        { backgroundColor: colors.surface, borderColor: accent ? colors.primary : colors.border },
        accent && { borderWidth: 1.5 },
      ]}
    >
      {/* Ícono bicolor dentro de una insignia redonda: gris suave en las comunes, roja suave en la
          crítica (ahí se invierten los colores: trazo rojo y detalle oscuro). Sin plan: todo gris. */}
      <View style={[styles.actionBadge, { backgroundColor: badgeBg }]}>
        <Icon
          size={24}
          color={locked ? colors.textMuted : accent ? colors.primary : colors.text}
          accent={locked ? colors.textMuted : accent ? colors.text : colors.primary}
          bg={badgeBg}
        />
      </View>
      <AppText
        variant="caption"
        center
        style={{ color: accent ? colors.primaryText : colors.text }}
        numberOfLines={2}
      >
        {label}
      </AppText>
      {locked && (
        <View style={[styles.lockBadge, { backgroundColor: colors.surfaceAlt }]}>
          <Lock size={12} color={colors.textMuted} />
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  dock: {
    // Misma altura que tenía la hoja abierta en escritorio (88 % de la columna), pegada abajo.
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: space.lg,
    height: '88%',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  bg: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxxl },
  peekTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  chipRow: { flexDirection: 'row', marginTop: space.sm },
  maintCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: space.md,
    minHeight: 56,
  },
  offlineCard: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: space.md,
  },
  offlineLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xl },
  stat: {
    width: '48.5%',
    borderRadius: radius.md,
    padding: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 92,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionLabel: { marginTop: space.xl, marginBottom: space.sm, letterSpacing: 0.8 },
  mainActions: { flexDirection: 'row', gap: space.sm, marginBottom: space.sm },
  // Las 4 acciones en una sola línea, en partes iguales (con % fijo, en web la cuarta bajaba de línea).
  actions: { flexDirection: 'row', gap: space.sm },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  action: {
    flex: 1,
    minWidth: 0,
    aspectRatio: 0.9,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: space.sm,
  },
  actionBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
