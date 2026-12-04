import { CalendarPlus, IdCard, Sparkles, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { DateField } from '@/components/DateField';
import { EmptyState, SkeletonList } from '@/components/feedback';
import { Chip, IconButton, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen, Stagger } from '@/components/Screen';
import { VehicleAvatar } from '@/components/VehicleIcon';
import { confirmAction } from '@/lib/confirm';
import { daysLeft, formatPlate, fromDateKey, toDateKey } from '@/lib/format';
import { MaintenanceSummary } from '@/features/maintenance/MaintenanceSummary';
import {
  DEFAULT_NOTICE_DAYS,
  NOTICE_OPTIONS,
  noticeDays,
  noticeLabel,
  suggestedDueDate,
} from '@/lib/reminderDates';
import { bodyOf } from '@/lib/vehicles';
import type { Reminder, ReminderKind, Vehicle } from '@/services/api';
import { cancelReminder, reminderTitle, scheduleReminder } from '@/services/push';
import {
  useReminderMutations,
  useReminders,
  useSelectedVehicle,
  useVehicles,
} from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const KINDS: ReminderKind[] = ['permiso_circulacion', 'soap', 'revision_tecnica', 'licencia'];
const longDate = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
/** La licencia de conducir es de la persona, no de un vehículo. */
const isPersonal = (k: ReminderKind) => k === 'licencia';

const vehicleLabel = (v: Vehicle) => `${v.alias ?? 'Vehículo'} · ${formatPlate(v.plate)}`;

/** Id nuevo (fuera del componente: el reloj no se lee durante el render). */
const newReminderId = () => `r_${Date.now()}`;

const inMonths = (n: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + n);
  return d;
};

/**
 * Vencimientos de los papeles: permiso de circulación, SOAP y revisión técnica de cada vehículo, y la
 * licencia de conducir. Con varios vehículos, la lista se agrupa por vehículo (foto, nombre y patente) y al
 * agregar se elige de cuál es, para que no se confundan.
 */
export default function Reminders() {
  const { colors } = useTheme();
  const { vehicle: selected } = useSelectedVehicle();
  const { data: vehicles } = useVehicles();
  const { data, isLoading } = useReminders();
  const { save, remove } = useReminderMutations();

  const [kind, setKind] = useState<ReminderKind>('permiso_circulacion');
  const [vehicleId, setVehicleId] = useState<string | undefined>(selected?.id);
  const [date, setDate] = useState(() => inMonths(3));
  // Avisos: 30, 15, 7 y 1 día antes (se pueden quitar; siempre queda al menos uno).
  const [days, setDays] = useState<number[]>(DEFAULT_NOTICE_DAYS);
  const toggleDay = (d: number) =>
    setDays((cur) =>
      cur.includes(d) ? (cur.length > 1 ? cur.filter((x) => x !== d) : cur) : [...cur, d],
    );

  const list = vehicles ?? [];
  const many = list.length > 1;
  const targetId = isPersonal(kind) ? undefined : (vehicleId ?? selected?.id ?? list[0]?.id);
  const target = list.find((v) => v.id === targetId);
  // Ya hay uno igual (mismo vehículo y documento): se actualiza su fecha en vez de duplicarlo.
  const existing = (data ?? []).find((r) => r.kind === kind && r.vehicleId === targetId);
  const suggestion = suggestedDueDate(kind, target?.plate);

  // Al cambiar de documento o de vehículo (sin uno guardado), parte con la fecha sugerida.
  const suggestedKey = suggestion && toDateKey(suggestion.date);
  const [appliedFor, setAppliedFor] = useState<string>();
  const forKey = `${kind}:${targetId ?? ''}`;
  if (appliedFor !== forKey && !existing && suggestion && suggestedKey) {
    setAppliedFor(forKey);
    setDate(suggestion.date);
  }

  // Solo recordatorios de vehículos que siguen en la cuenta (o personales).
  const visible = (data ?? []).filter(
    (r) => !r.vehicleId || list.some((v) => v.id === r.vehicleId),
  );
  const groups: { key: string; vehicle?: Vehicle; items: Reminder[] }[] = [
    ...list.map((v) => ({
      key: v.id,
      vehicle: v,
      items: visible.filter((r) => r.vehicleId === v.id),
    })),
    { key: 'personal', items: visible.filter((r) => !r.vehicleId) },
  ]
    .filter((g) => g.items.length)
    .map((g) => ({ ...g, items: [...g.items].sort((a, b) => a.dueDate.localeCompare(b.dueDate)) }));

  const edit = (r: Reminder) => {
    setKind(r.kind);
    if (r.vehicleId) setVehicleId(r.vehicleId);
    setDate(fromDateKey(r.dueDate));
    setDays(noticeDays(r));
    toast(`Cambia la fecha o los avisos abajo`, 'info');
  };

  const add = () => {
    if (!isPersonal(kind) && !target) return;
    const r: Reminder = {
      id: existing?.id ?? newReminderId(),
      vehicleId: target?.id,
      kind,
      dueDate: toDateKey(date),
      notifyDaysBefore: Math.max(...days),
      notifyDays: [...days].sort((a, b) => b - a),
    };
    save.mutate(r, {
      onSuccess: () => {
        void scheduleReminder(r, target ? vehicleLabel(target) : undefined).catch(() => undefined);
        toast(
          existing
            ? `Guardado: te avisaremos ${noticeLabel(days)}`
            : `Te avisaremos ${noticeLabel(days)}`,
        );
      },
      onError: () => toast('No pudimos guardar el recordatorio. Inténtalo de nuevo.', 'error'),
    });
  };

  const askRemove = (r: Reminder, owner?: Vehicle) =>
    confirmAction({
      title: `¿Eliminar ${reminderTitle(r.kind)}?`,
      message: owner ? `De ${vehicleLabel(owner)}. Ya no te avisaremos.` : 'Ya no te avisaremos.',
      confirmLabel: 'Eliminar',
      destructive: true,
      onConfirm: () => remove.mutate(r.id, { onSuccess: () => void cancelReminder(r.id) }),
    });

  return (
    <Screen
      back
      title="Vencimientos"
      subtitle="Te avisamos antes de que venzan los papeles de tus vehículos y tu licencia, y cuando toca una mantención."
    >
      {isLoading ? (
        <SkeletonList rows={3} />
      ) : groups.length === 0 ? (
        <EmptyState
          kind="calendar"
          title="Sin recordatorios"
          body="Agrega el permiso de circulación, el SOAP o la revisión técnica."
        />
      ) : (
        <View style={{ gap: space.lg }}>
          {groups.map((g, gi) => (
            <View key={g.key} style={{ gap: space.sm }}>
              {(many || !g.vehicle) && (
                <View style={styles.groupHead} accessibilityRole="header">
                  {g.vehicle ? (
                    <VehicleAvatar
                      body={bodyOf(g.vehicle)}
                      color={g.vehicle.color}
                      size={36}
                      photoUrl={g.vehicle.photoUrl}
                    />
                  ) : (
                    <View style={[styles.personIcon, { backgroundColor: colors.surfaceAlt }]}>
                      <IdCard size={18} color={colors.text} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <AppText variant="headline" numberOfLines={1}>
                      {g.vehicle ? (g.vehicle.alias ?? 'Vehículo') : 'Tus documentos'}
                    </AppText>
                    {g.vehicle && (
                      <AppText variant="caption" color="textMuted" tabular>
                        {formatPlate(g.vehicle.plate)}
                      </AppText>
                    )}
                  </View>
                </View>
              )}
              {g.items.map((r, i) => {
                const left = daysLeft(fromDateKey(r.dueDate).toISOString());
                const overdue = left < 0;
                const soon = left <= r.notifyDaysBefore;
                const who = g.vehicle ? ` de ${vehicleLabel(g.vehicle)}` : '';
                return (
                  <Stagger key={r.id} index={gi * 3 + i}>
                    <View
                      style={[
                        styles.row,
                        {
                          backgroundColor: colors.surface,
                          borderColor: overdue
                            ? colors.danger
                            : soon
                              ? colors.warning
                              : colors.border,
                        },
                      ]}
                    >
                      <PressableScale
                        onPress={() => edit(r)}
                        scaleTo={0.99}
                        accessibilityRole="button"
                        accessibilityLabel={`${reminderTitle(r.kind)}${who}. Vence el ${longDate.format(fromDateKey(r.dueDate))}`}
                        accessibilityHint="Toca para cambiar la fecha"
                        style={{ flex: 1, gap: 4 }}
                      >
                        <AppText variant="label">{reminderTitle(r.kind)}</AppText>
                        <AppText variant="caption" color="textMuted">
                          Vence el {longDate.format(fromDateKey(r.dueDate))}
                        </AppText>
                        <AppText variant="caption" color="textMuted">
                          {`Avisos: ${noticeLabel(noticeDays(r))}`}
                        </AppText>
                        <Chip
                          label={
                            overdue
                              ? `Venció hace ${-left} día${left === -1 ? '' : 's'}`
                              : left === 0
                                ? 'Vence hoy'
                                : `Faltan ${left} días`
                          }
                          tone={overdue ? 'danger' : soon ? 'warning' : 'neutral'}
                          dot={soon}
                        />
                      </PressableScale>
                      <IconButton
                        icon={Trash2}
                        label={`Eliminar ${reminderTitle(r.kind)}${who}`}
                        size={44}
                        onPress={() => askRemove(r, g.vehicle)}
                      />
                    </View>
                  </Stagger>
                );
              })}
            </View>
          ))}
        </View>
      )}

      {list.length > 0 && <MaintenanceSummary vehicles={list} />}

      <SectionTitle>Agregar o cambiar una fecha</SectionTitle>
      <View style={styles.wrap}>
        {KINDS.map((k) => (
          <Chip key={k} label={reminderTitle(k)} selected={k === kind} onPress={() => setKind(k)} />
        ))}
      </View>

      {!isPersonal(kind) && many && (
        <>
          <AppText variant="label" style={{ marginTop: space.lg }}>
            ¿De qué vehículo?
          </AppText>
          <View style={[styles.wrap, { marginTop: space.sm }]}>
            {list.map((v) => (
              <Chip
                key={v.id}
                label={vehicleLabel(v)}
                selected={v.id === targetId}
                onPress={() => setVehicleId(v.id)}
              />
            ))}
          </View>
        </>
      )}

      <View style={{ marginTop: space.lg }}>
        <DateField
          label={`Vence el${target ? ` · ${vehicleLabel(target)}` : isPersonal(kind) ? ' · tu licencia' : ''}`}
          value={date}
          onChange={setDate}
          minimumDate={new Date()}
        />
      </View>

      <View style={{ marginTop: space.lg }}>
        <AppText variant="label" style={{ marginBottom: space.sm }}>
          Avisarme
        </AppText>
        <View style={styles.wrap} accessibilityRole="list">
          {NOTICE_OPTIONS.map((d) => (
            <Chip
              key={d}
              label={d === 1 ? '1 día antes' : `${d} días antes`}
              selected={days.includes(d)}
              onPress={() => toggleDay(d)}
            />
          ))}
        </View>
      </View>

      {suggestion && !existing && (
        <PressableScale
          onPress={() => setDate(suggestion.date)}
          accessibilityRole="button"
          accessibilityLabel={`Usar la fecha sugerida: ${longDate.format(suggestion.date)}`}
          style={styles.suggest}
        >
          <Sparkles size={14} color={colors.primaryText} />
          <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
            {`Sugerida: ${longDate.format(suggestion.date)} (${suggestion.reason}). `}
            {toDateKey(date) !== toDateKey(suggestion.date) && (
              <AppText variant="caption" color="primaryText">
                Usar esta fecha
              </AppText>
            )}
          </AppText>
        </PressableScale>
      )}

      {existing && (
        <AppText variant="caption" color="textMuted" style={{ marginTop: space.sm }}>
          Ya tienes este recordatorio (vence el {longDate.format(fromDateKey(existing.dueDate))}):
          se cambiarán su fecha y sus avisos.
        </AppText>
      )}

      <Button
        label={existing ? 'Guardar cambios' : 'Agregar recordatorio'}
        icon={<CalendarPlus size={20} color={colors.onPrimary} />}
        onPress={add}
        loading={save.isPending}
        disabled={!isPersonal(kind) && !target}
        style={{ marginTop: space.lg }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.xs },
  personIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  suggest: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
    marginTop: space.sm,
    minHeight: 44,
    paddingTop: 2,
  },
});
