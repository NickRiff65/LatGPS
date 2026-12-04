import {
  CircleCheck,
  CircleDot,
  Disc,
  Droplet,
  Settings2,
  Trash2,
  Wind,
  Wrench,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, SkeletonList } from '@/components/feedback';
import { Card, Chip, IconButton, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { confirmAction } from '@/lib/confirm';
import { formatAgo, formatPlate } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import {
  DEFAULT_NOTIFY_BEFORE_KM,
  formatKmTotal,
  INTERVAL_OPTIONS,
  MAINTENANCE_KINDS,
  MAINTENANCE_PRESETS,
  maintenanceLabel,
  maintenanceStatus,
  type MaintenanceLevel,
} from '@/lib/maintenance';
import type { MaintenanceItem, MaintenanceKind } from '@/services/api';
import {
  useMaintenance,
  useMaintenanceMutations,
  useOdometer,
  useSelectedVehicle,
} from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const ICONS: Record<MaintenanceKind, LucideIcon> = {
  oil: Droplet,
  tires: CircleDot,
  air_filter: Wind,
  brakes: Disc,
  service: Wrench,
  other: Settings2,
};

const newId = () => `mt_${Date.now()}`;
const kmFmt = new Intl.NumberFormat('es-CL');

/**
 * Mantenimiento por kilometraje: el GPS cuenta los km del vehículo y la app avisa cuando se acerca cada
 * mantención (aceite, neumáticos, frenos…). Complementa los vencimientos por fecha (SOAP, permiso, revisión).
 */
export default function Maintenance() {
  const { colors } = useTheme();
  const { vehicle: selected, vehicles } = useSelectedVehicle();
  const [vehicleId, setVehicleId] = useState<string>();
  const vehicle = vehicles?.find((v) => v.id === vehicleId) ?? selected;
  const { data: odo } = useOdometer(vehicle?.id);
  const { data: all, isLoading } = useMaintenance();
  const { save, remove } = useMaintenanceMutations();
  const items = (all ?? []).filter((m) => m.vehicleId === vehicle?.id);
  const km = odo?.km;

  const markDone = (m: MaintenanceItem) => {
    if (km === undefined) return;
    confirmAction({
      title: `¿Ya hiciste: ${maintenanceLabel(m).toLowerCase()}?`,
      message: `La cuenta parte de nuevo desde ${formatKmTotal(km)}. Te avisaremos de nuevo a los ${formatKmTotal(km + m.everyKm)}.`,
      confirmLabel: 'Sí, ya lo hice',
      onConfirm: () =>
        save.mutate(
          { ...m, lastDoneKm: Math.round(km), lastDoneAt: new Date().toISOString() },
          {
            onSuccess: () => {
              haptics.success();
              toast('Listo: la cuenta parte de nuevo');
            },
          },
        ),
    });
  };

  const askRemove = (m: MaintenanceItem) =>
    confirmAction({
      title: `¿Quitar ${maintenanceLabel(m).toLowerCase()}?`,
      message: 'Ya no te avisaremos de esta mantención.',
      confirmLabel: 'Quitar',
      destructive: true,
      onConfirm: () => remove.mutate(m.id),
    });

  return (
    <Screen
      back
      title="Mantenimiento"
      subtitle="Te avisamos según los kilómetros que recorre tu vehículo, contados por el GPS."
    >
      {(vehicles?.length ?? 0) > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.sm, paddingBottom: space.md }}
        >
          {vehicles!.map((v) => (
            <Chip
              key={v.id}
              label={v.alias ?? formatPlate(v.plate)}
              selected={v.id === vehicle?.id}
              onPress={() => setVehicleId(v.id)}
            />
          ))}
        </ScrollView>
      )}

      {/* Odómetro */}
      <Card style={styles.odo}>
        <AppText variant="caption" color="textMuted">
          {vehicle ? `${vehicle.alias ?? 'Vehículo'} · ${formatPlate(vehicle.plate)}` : 'Vehículo'}
        </AppText>
        <AppText
          variant="display"
          tabular
          accessibilityLabel={
            km !== undefined
              ? `${kmFmt.format(Math.round(km))} kilómetros`
              : 'Calculando kilómetros'
          }
        >
          {km !== undefined ? formatKmTotal(km) : '…'}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {odo ? `Según el GPS · actualizado ${formatAgo(odo.updatedAt)}` : 'Calculando…'}
        </AppText>
      </Card>

      <SectionTitle>Mantenciones</SectionTitle>
      {isLoading || km === undefined ? (
        <SkeletonList rows={2} />
      ) : items.length === 0 ? (
        <EmptyState
          kind="odometer"
          title="Sin mantenciones"
          body="Agrega el cambio de aceite o la rotación de neumáticos y te avisamos cuando se acerquen."
        />
      ) : (
        <View style={{ gap: space.sm }}>
          {items
            .map((m) => ({ m, s: maintenanceStatus(m, km) }))
            .sort((a, b) => a.s.leftKm - b.s.leftKm)
            .map(({ m, s }) => (
              <MaintenanceCard
                key={m.id}
                item={m}
                level={s.level}
                leftKm={s.leftKm}
                nextKm={s.nextKm}
                progress={s.progress}
                onDone={() => markDone(m)}
                onRemove={() => askRemove(m)}
                icon={ICONS[m.kind]}
                colors={colors}
              />
            ))}
        </View>
      )}

      {vehicle && km !== undefined && (
        <AddMaintenance
          key={vehicle.id}
          vehicleId={vehicle.id}
          odometerKm={km}
          taken={items.map((m) => m.kind)}
          saving={save.isPending}
          onAdd={(m) =>
            save.mutate(m, {
              onSuccess: () => {
                haptics.success();
                toast(`Agregado: ${maintenanceLabel(m).toLowerCase()}`);
              },
              onError: () => toast('No pudimos guardarla. Inténtalo de nuevo.', 'error'),
            })
          }
        />
      )}

      <AppText variant="caption" color="textMuted" style={{ marginTop: space.xl }}>
        El kilometraje lo calcula el GPS con los recorridos y puede diferir un poco del tablero del
        auto.
      </AppText>
    </Screen>
  );
}

function MaintenanceCard({
  item,
  level,
  leftKm,
  nextKm,
  progress,
  onDone,
  onRemove,
  icon: Icon,
  colors,
}: {
  item: MaintenanceItem;
  level: MaintenanceLevel;
  leftKm: number;
  nextKm: number;
  progress: number;
  onDone: () => void;
  onRemove: () => void;
  icon: LucideIcon;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  // Ámbar si ya avisa, rojo si se pasó; al día, en gris (verde queda solo para "en marcha").
  const tone =
    level === 'due' ? colors.danger : level === 'soon' ? colors.warning : colors.textMuted;
  const status =
    leftKm > 0
      ? `Faltan ${formatKmTotal(leftKm)} · a los ${formatKmTotal(nextKm)}`
      : leftKm > -50
        ? `Toca ahora · a los ${formatKmTotal(nextKm)}`
        : `Pasado por ${formatKmTotal(-leftKm)}`;
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: level === 'ok' ? colors.border : tone,
        },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
          <Icon size={20} color={level === 'ok' ? colors.text : tone} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label">{maintenanceLabel(item)}</AppText>
          <AppText
            variant="caption"
            tabular
            style={{ color: level === 'ok' ? colors.textMuted : tone }}
          >
            {status}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {`Cada ${formatKmTotal(item.everyKm)}`}
          </AppText>
        </View>
        <IconButton
          icon={Trash2}
          label={`Quitar ${maintenanceLabel(item)}`}
          size={44}
          onPress={onRemove}
        />
      </View>
      <View
        style={[styles.bar, { backgroundColor: colors.surfaceAlt }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
      >
        <View
          style={[
            styles.barFill,
            {
              width: `${Math.round(progress * 100)}%`,
              backgroundColor: level === 'ok' ? colors.text : tone,
            },
          ]}
        />
      </View>
      <PressableScale
        onPress={onDone}
        accessibilityRole="button"
        accessibilityLabel={`Marcar ${maintenanceLabel(item)} como hecha`}
        style={[styles.done, { backgroundColor: colors.surfaceAlt }]}
      >
        <CircleCheck size={18} color={colors.text} />
        <AppText variant="label">Ya lo hice</AppText>
      </PressableScale>
    </View>
  );
}

/** Agregar una mantención: tipo, cada cuántos km y a los cuántos km se hizo la última vez. */
function AddMaintenance({
  vehicleId,
  odometerKm,
  taken,
  saving,
  onAdd,
}: {
  vehicleId: string;
  odometerKm: number;
  taken: MaintenanceKind[];
  saving: boolean;
  onAdd: (m: MaintenanceItem) => void;
}) {
  const free = MAINTENANCE_KINDS.filter((k) => k === 'other' || !taken.includes(k));
  const [kind, setKind] = useState<MaintenanceKind>(free[0] ?? 'other');
  const [everyKm, setEveryKm] = useState(MAINTENANCE_PRESETS[free[0] ?? 'other'].everyKm);
  const [label, setLabel] = useState('');
  // Por defecto, recién hecha: la última vez es el kilometraje de hoy.
  const [lastText, setLastText] = useState(String(Math.round(odometerKm)));
  const lastKm = Number(lastText.replace(/\D/g, ''));
  const lastOk = lastText.trim() !== '' && lastKm <= odometerKm + 1;
  const canAdd = lastOk && (kind !== 'other' || label.trim().length >= 3);

  return (
    <>
      <SectionTitle>Agregar mantención</SectionTitle>
      <View style={{ gap: space.md }}>
        <View style={styles.chips}>
          {free.map((k) => (
            <Chip
              key={k}
              label={MAINTENANCE_PRESETS[k].label}
              selected={k === kind}
              onPress={() => {
                setKind(k);
                setEveryKm(MAINTENANCE_PRESETS[k].everyKm);
              }}
            />
          ))}
        </View>
        {kind === 'other' && (
          <TextField
            label="¿Qué mantención?"
            value={label}
            onChangeText={setLabel}
            maxLength={30}
            placeholder="Ej.: correa de distribución"
          />
        )}
        <View>
          <AppText variant="label" style={{ marginBottom: space.sm }}>
            Cada cuántos kilómetros
          </AppText>
          <View style={styles.chips}>
            {INTERVAL_OPTIONS.map((n) => (
              <Chip
                key={n}
                label={formatKmTotal(n)}
                selected={n === everyKm}
                onPress={() => setEveryKm(n)}
              />
            ))}
          </View>
        </View>
        <TextField
          label="La última vez fue a los (km)"
          value={lastText ? kmFmt.format(lastKm) : ''}
          onChangeText={(t) => setLastText(t.replace(/\D/g, ''))}
          keyboardType="number-pad"
          error={lastText && !lastOk ? 'No puede ser más que el kilometraje actual.' : undefined}
        />
        <Button
          label="Agregar"
          disabled={!canAdd}
          loading={saving}
          onPress={() =>
            onAdd({
              id: newId(),
              vehicleId,
              kind,
              label: kind === 'other' ? label.trim() : undefined,
              everyKm,
              lastDoneKm: lastKm,
              notifyBeforeKm: DEFAULT_NOTIFY_BEFORE_KM,
            })
          }
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  odo: { gap: 2 },
  card: {
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: space.md,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 44,
    borderRadius: radius.pill,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
