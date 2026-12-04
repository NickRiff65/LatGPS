import { useQueries } from '@tanstack/react-query';
import {
  CalendarRange,
  Clock,
  Download,
  Gauge,
  MapPin,
  Pause,
  Play,
  Route,
  Square,
} from 'lucide-react-native';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedNumber } from '@/components/AnimatedNumber';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, ErrorState, Skeleton, SkeletonList } from '@/components/feedback';
import { Chip, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Stagger } from '@/components/Screen';
import { Slider } from '@/components/Slider';
import { ALERT_META } from '@/features/alerts/copy';
import { SOS_OVERHANG } from '@/features/navigation/TabBar';
import { DateStrip, type DayRange } from '@/features/trips/DateStrip';
import { exportTripsPdf } from '@/features/trips/exportTrip';
import { TripMap, type TripMapHandle } from '@/features/trips/TripMap';
import { SpeedChart } from '@/features/trips/SpeedChart';
import { RATES, usePlayback } from '@/features/trips/usePlayback';
import {
  formatDayLabel,
  formatDuration,
  formatKm,
  formatPlate,
  formatTime,
  fromDateKey,
  toDateKey,
} from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { distanceM } from '@/lib/geo';
import { openWhatsApp } from '@/lib/links';
import { historyUpgrades, PLAN_INFO } from '@/lib/plans';
import { api, type Trip, type TripEvent } from '@/services/api';
import { keys, useActivityDays, useRules, useSelectedVehicle } from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const EVENT_LABEL: Record<TripEvent['type'], string> = {
  ignition_on: 'Encendido de motor',
  ignition_off: 'Apagado de motor',
  overspeed: 'Exceso de velocidad',
  geofence_in: 'Entró a geocerca',
  geofence_out: 'Salió de geocerca',
  movement_engine_off: 'Movimiento con motor apagado',
  power_cut: 'Desconexión del equipo',
  low_battery: 'Batería baja',
};

function daysBetween(r: DayRange) {
  const out: string[] = [];
  for (let d = fromDateKey(r.from); toDateKey(d) <= r.to; d.setDate(d.getDate() + 1))
    out.push(toDateKey(d));
  return out;
}

export default function TripsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<TripMapHandle>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { vehicle } = useSelectedVehicle();
  const historyDays = vehicle?.features.historyDays ?? 30;
  const today = toDateKey(new Date());
  const [range, setRange] = useState<DayRange>({ from: today, to: today });
  const [rangeMode, setRangeMode] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState<string>();

  const fromKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - historyDays + 1);
    return toDateKey(d);
  }, [historyDays]);
  const { data: activity } = useActivityDays(vehicle?.id, fromKey, today);
  const activeDays = useMemo(() => new Set(activity ?? []), [activity]);

  const dayKeys = daysBetween(range).slice(0, 7);
  const results = useQueries({
    queries: dayKeys.map((d) => ({
      queryKey: keys.trips(vehicle?.id ?? '', d),
      queryFn: () => api.trips.list(vehicle!.id, d),
      enabled: !!vehicle,
    })),
  });
  const loading = !vehicle || results.some((r) => r.isLoading);
  const error = results.find((r) => r.isError);
  const trips = useMemo(() => results.flatMap((r) => r.data ?? []), [results]);

  const selected = trips.find((t) => t.id === selectedTripId);
  const shown = useMemo(() => (selected ? [selected] : trips), [selected, trips]);
  const playback = usePlayback(selected);
  // Límite del viaje: el del evento de exceso (el que regía ese día) o el configurado hoy.
  const { data: rules } = useRules(vehicle?.id);
  const ruleLimit = rules?.find((r) => r.type === 'overspeed' && r.enabled)?.threshold;
  const tripLimit =
    selected?.events.find((e) => e.type === 'overspeed' && e.limit)?.limit ?? ruleLimit;

  const summary = useMemo(() => {
    const km = trips.reduce((s, t) => s + t.distanceKm, 0);
    const ms = trips.reduce(
      (s, t) => s + (new Date(t.end).getTime() - new Date(t.start).getTime()),
      0,
    );
    const max = trips.reduce((m, t) => Math.max(m, t.maxSpeed), 0);
    return { km, ms, count: trips.length, max, stops: Math.max(0, trips.length - 1) };
  }, [trips]);

  const label =
    range.from === range.to
      ? formatDayLabel(fromDateKey(range.from))
      : `${formatDayLabel(fromDateKey(range.from))} → ${formatDayLabel(fromDateKey(range.to))}`;

  const changeRange = (r: DayRange) => {
    haptics.tap();
    setSelectedTripId(undefined);
    setRange(r);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + space.sm }}>
        <View style={styles.titleRow}>
          <AppText variant="display" accessibilityRole="header">
            Recorridos
          </AppText>
          <Chip
            label={rangeMode ? 'Rango' : 'Día'}
            icon={CalendarRange}
            selected={rangeMode}
            onPress={() => {
              setRangeMode((m) => !m);
              changeRange({ from: range.to, to: range.to });
            }}
          />
        </View>
        <DateStrip
          historyDays={historyDays}
          activeDays={activeDays}
          range={range}
          onChange={changeRange}
          rangeMode={rangeMode}
        />
        <AppText
          variant="caption"
          color="textMuted"
          style={{ paddingHorizontal: space.lg, marginTop: space.sm }}
        >
          {rangeMode
            ? 'Toca el día de inicio y luego el de término (máx. 7 días).'
            : `Tu plan guarda ${historyDays} días de historial.`}
        </AppText>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: SOS_OVERHANG + space.xl }}
        style={{ marginTop: space.md }}
      >
        <View style={[styles.mapWrap, { borderColor: colors.border }]}>
          <TripMap
            ref={mapRef}
            trips={shown}
            frame={selected ? playback.frame : undefined}
            vehicle={vehicle}
            height={260}
          />
        </View>

        <View style={{ paddingHorizontal: space.lg }}>
          {selected && playback.frame && (
            <View
              style={[
                styles.player,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.playerTop}>
                <PressableScale
                  onPress={playback.toggle}
                  haptic="light"
                  accessibilityLabel={
                    playback.playing ? 'Pausar recorrido' : 'Reproducir recorrido'
                  }
                  style={[styles.play, { backgroundColor: colors.primary }]}
                >
                  {playback.playing ? (
                    <Pause size={24} color="#fff" fill="#fff" />
                  ) : (
                    <Play size={24} color="#fff" fill="#fff" />
                  )}
                </PressableScale>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
                    <AnimatedNumber value={playback.frame.speedKmh} size={30} />
                    <AppText variant="caption" color="textMuted" style={{ marginBottom: 5 }}>
                      km/h
                    </AppText>
                  </View>
                  <AppText variant="label" color="textMuted" tabular>
                    {formatTime(playback.frame.time)}
                  </AppText>
                </View>
                <View style={styles.rates}>
                  {RATES.map((r) => (
                    <PressableScale
                      key={r}
                      onPress={() => playback.setRate(r)}
                      accessibilityLabel={`Velocidad ${r}x`}
                      accessibilityState={{ selected: playback.rate === r }}
                      style={[styles.rate, playback.rate === r && { backgroundColor: colors.text }]}
                    >
                      <AppText
                        variant="caption"
                        style={{ color: playback.rate === r ? colors.bg : colors.textMuted }}
                        tabular
                      >
                        {r}x
                      </AppText>
                    </PressableScale>
                  ))}
                </View>
              </View>
              <View style={{ marginTop: space.sm }}>
                <SpeedChart
                  trip={selected}
                  progress={playback.progress}
                  limit={tripLimit}
                  onSeek={(f) => {
                    playback.pause();
                    playback.seek(f);
                  }}
                />
              </View>
              <Slider
                label="Línea de tiempo del recorrido"
                value={Math.round(playback.progress * 1000)}
                min={0}
                max={1000}
                onChange={(v) => {
                  playback.pause();
                  playback.seek(v / 1000);
                }}
                formatValue={() => formatTime(playback.frame!.time)}
              />
              <View style={styles.rowBetween}>
                <AppText variant="caption" color="textMuted" tabular>
                  {formatTime(selected.start)}
                </AppText>
                <AppText variant="caption" color="textMuted" tabular>
                  {formatTime(selected.end)}
                </AppText>
              </View>
            </View>
          )}

          <SectionTitle
            action={
              trips.length > 0 && vehicle ? (
                <PressableScale
                  onPress={() =>
                    exportTripsPdf(vehicle, label, shown).catch(() =>
                      toast('No pudimos generar el PDF.', 'error'),
                    )
                  }
                  accessibilityLabel="Exportar o compartir recorrido en PDF"
                  style={styles.export}
                >
                  <Download size={16} color={colors.primaryText} />
                  <AppText variant="label" color="primaryText">
                    Compartir
                  </AppText>
                </PressableScale>
              ) : undefined
            }
          >
            {label}
          </SectionTitle>

          {trips.some((trip) => trip.id.startsWith('sim_')) && (
            <AppText variant="caption" color="textMuted" style={{ marginBottom: space.md }}>
              Recorridos de prueba para el mapa, la reproducción y los eventos. Si el portal tiene
              historial ese día, se muestra ese.
            </AppText>
          )}

          {error ? (
            <ErrorState onRetry={() => results.forEach((r) => void r.refetch())} />
          ) : loading ? (
            <View style={{ gap: space.lg }}>
              <View style={styles.kpis}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} width="48%" height={84} r={radius.md} />
                ))}
              </View>
              <SkeletonList rows={3} />
            </View>
          ) : trips.length === 0 ? (
            <EmptyState
              kind="route"
              title="Sin recorridos este día"
              body="Tu vehículo no se movió o estuvo con el motor apagado. Prueba con un día marcado con punto rojo."
            />
          ) : (
            <>
              <View style={styles.kpis}>
                <Kpi icon={Route} label="Recorridos" value={formatKm(summary.km)} />
                <Kpi icon={Clock} label="En marcha" value={formatDuration(summary.ms)} />
                <Kpi
                  icon={Gauge}
                  label="Velocidad máx."
                  value={`${summary.max} km/h`}
                  warn={summary.max > 100}
                />
                <Kpi
                  icon={Square}
                  label="Viajes · paradas"
                  value={`${summary.count} · ${summary.stops}`}
                />
              </View>

              <SectionTitle
                action={
                  selected ? (
                    <PressableScale
                      onPress={() => setSelectedTripId(undefined)}
                      accessibilityLabel="Ver todos los viajes"
                      style={styles.export}
                    >
                      <AppText variant="label" color="primaryText">
                        Ver todos
                      </AppText>
                    </PressableScale>
                  ) : undefined
                }
              >
                Viajes
              </SectionTitle>
              <View style={{ gap: space.sm }}>
                {trips.map((t, i) => (
                  <Stagger key={t.id} index={i}>
                    <TripCard
                      trip={t}
                      selected={t.id === selectedTripId}
                      onPress={() => {
                        const next = t.id === selectedTripId ? undefined : t.id;
                        setSelectedTripId(next);
                        // Sube al mapa para ver la reproducción.
                        if (next) scrollRef.current?.scrollTo({ y: 0, animated: true });
                      }}
                    />
                  </Stagger>
                ))}
              </View>

              {selected && (
                <>
                  <SectionTitle>Línea de tiempo</SectionTitle>
                  <Timeline trip={selected} />
                </>
              )}
            </>
          )}

          {historyUpgrades(historyDays, vehicle?.type === 'portable').length > 0 && (
            <View style={{ marginTop: space.xxl }}>
              <LockedHistory
                historyDays={historyDays}
                plate={vehicle?.plate}
                portable={vehicle?.type === 'portable'}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function LockedHistory({
  historyDays,
  plate,
  portable,
}: {
  historyDays: number;
  plate?: string;
  portable: boolean;
}) {
  const { colors } = useTheme();
  // Solo ofrece planes a la venta con más historial que el actual y para el mismo tipo de equipo.
  const options = historyUpgrades(historyDays, portable).map(
    (o) => `${PLAN_INFO[o.plan].name} guarda ${o.days} días`,
  );
  if (!options.length) return null;
  return (
    <View style={[styles.more, { borderColor: colors.border }]}>
      <AppText variant="label">¿Necesitas ver más de {historyDays} días?</AppText>
      <AppText variant="caption" color="textMuted">
        {options.length === 1
          ? `El ${options[0]}.`
          : `El ${options.slice(0, -1).join(', el ')} y el ${options[options.length - 1]}.`}
      </AppText>
      <Button
        label="Consultar por WhatsApp"
        variant="secondary"
        size="md"
        onPress={() =>
          void openWhatsApp(
            `Hola, quiero más días de historial${plate ? ` para ${formatPlate(plate)}` : ''}.`,
          )
        }
        style={{ alignSelf: 'flex-start', marginTop: space.sm }}
      />
    </View>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  warn,
}: {
  icon: typeof Route;
  label: string;
  value: string;
  warn?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.kpi, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Icon size={18} color={warn ? colors.warning : colors.textMuted} />
      <AppText
        variant="title"
        tabular
        style={warn && { color: colors.warningText }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </AppText>
      <AppText variant="caption" color="textMuted">
        {label}
      </AppText>
    </View>
  );
}

/** Termina donde empezó (misma dirección o a menos de 150 m): no repetimos la dirección. */
const ROUND_TRIP_M = 150;
const endLabel = (trip: Trip) =>
  trip.startAddress === trip.endAddress ||
  distanceM(trip.path[0], trip.path[trip.path.length - 1]) < ROUND_TRIP_M
    ? 'Vuelta en la zona'
    : trip.endAddress;

function TripCard({
  trip,
  selected,
  onPress,
}: {
  trip: Trip;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const dur = new Date(trip.end).getTime() - new Date(trip.start).getTime();
  const over = trip.events.some((e) => e.type === 'overspeed');
  const end = endLabel(trip);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={`Viaje de ${formatTime(trip.start)} a ${formatTime(trip.end)}, desde ${trip.startAddress}, ${end === trip.endAddress ? `hasta ${end}` : end}, ${formatKm(trip.distanceKm)}`}
      accessibilityHint="Reproduce el viaje en el mapa"
      accessibilityState={{ selected }}
      style={[
        styles.trip,
        { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border },
      ]}
    >
      <View style={styles.rail}>
        <View style={[styles.railDot, { backgroundColor: colors.success }]} />
        <View style={[styles.railLine, { backgroundColor: colors.border }]} />
        <View style={[styles.railDot, { backgroundColor: colors.danger }]} />
      </View>
      <View style={{ flex: 1, gap: space.sm }}>
        <View style={styles.rowBetween}>
          <AppText variant="label" tabular>
            {formatTime(trip.start)}
          </AppText>
          <AppText
            variant="caption"
            color="textMuted"
            numberOfLines={1}
            style={{ flex: 1, marginLeft: space.sm }}
          >
            {trip.startAddress}
          </AppText>
        </View>
        <View style={styles.rowBetween}>
          <AppText variant="label" tabular>
            {formatTime(trip.end)}
          </AppText>
          <AppText
            variant="caption"
            color="textMuted"
            numberOfLines={1}
            style={{ flex: 1, marginLeft: space.sm }}
          >
            {end}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Chip label={formatDuration(dur)} />
          <Chip label={formatKm(trip.distanceKm)} />
          {over && <Chip label={`Máx. ${trip.maxSpeed} km/h`} tone="warning" />}
        </View>
      </View>
      {/* Indica que al tocar se reproduce el viaje en el mapa. */}
      <View
        style={[
          styles.playBadge,
          { backgroundColor: selected ? colors.primary : colors.surfaceAlt },
        ]}
      >
        <Play
          size={16}
          color={selected ? colors.onPrimary : colors.text}
          fill={selected ? colors.onPrimary : colors.text}
        />
      </View>
    </PressableScale>
  );
}

function Timeline({ trip }: { trip: Trip }) {
  const { colors } = useTheme();
  const tone = (t: TripEvent['type']) =>
    t === 'ignition_on'
      ? colors.success
      : t === 'ignition_off'
        ? colors.danger
        : t === 'overspeed'
          ? colors.warning
          : colors.textMuted;
  return (
    <View>
      {trip.events.map((e, i) => {
        const Icon = ALERT_META[e.type].icon;
        return (
          <Stagger key={`${e.type}${e.timestamp}`} index={i}>
            <View
              style={styles.tlRow}
              accessible
              accessibilityLabel={`${formatTime(e.timestamp)}, ${EVENT_LABEL[e.type]}`}
            >
              <AppText variant="label" tabular style={{ width: 48 }}>
                {formatTime(e.timestamp)}
              </AppText>
              <View style={{ alignItems: 'center' }}>
                <View style={[styles.tlIcon, { backgroundColor: tone(e.type) }]}>
                  <Icon size={16} color="#fff" />
                </View>
                {i < trip.events.length - 1 && (
                  <View style={[styles.tlLine, { backgroundColor: colors.border }]} />
                )}
              </View>
              <View style={{ flex: 1, paddingBottom: space.lg }}>
                <AppText variant="label">
                  {EVENT_LABEL[e.type]}
                  {e.value ? ` · ${e.value} km/h` : ''}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MapPin size={12} color={colors.textMuted} />
                  <AppText variant="caption" color="textMuted" numberOfLines={1}>
                    {e.type === 'ignition_on'
                      ? trip.startAddress
                      : e.type === 'ignition_off'
                        ? trip.endAddress
                        : 'En ruta'}
                  </AppText>
                </View>
              </View>
            </View>
          </Stagger>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    marginBottom: space.md,
  },
  mapWrap: {
    marginHorizontal: space.lg,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  player: {
    marginTop: space.md,
    borderRadius: radius.md,
    padding: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: space.xs,
  },
  playerTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  play: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  rates: { flexDirection: 'row', gap: 2 },
  rate: {
    minWidth: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  export: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingLeft: space.md,
  },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between' },
  kpi: {
    width: '48.8%',
    borderRadius: radius.md,
    padding: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  trip: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  playBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  rail: { alignItems: 'center', paddingVertical: 6 },
  railDot: { width: 10, height: 10, borderRadius: 5 },
  railLine: { width: 2, flex: 1, marginVertical: 4, minHeight: 18 },
  tlRow: { flexDirection: 'row', gap: space.md },
  tlIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tlLine: { width: 2, flex: 1, minHeight: 20 },
  more: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: space.lg,
    gap: 2,
  },
});
