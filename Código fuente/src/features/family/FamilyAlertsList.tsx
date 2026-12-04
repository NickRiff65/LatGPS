import { useRouter } from 'expo-router';
import {
  AlarmClock,
  BatteryLow,
  CircleCheck,
  HeartPulse,
  Hourglass,
  LogIn,
  LogOut,
  MoonStar,
  PhoneOff,
  Siren,
  type LucideIcon,
} from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { EmptyState, ErrorState, SkeletonList } from '@/components/feedback';
import { Chip, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Stagger } from '@/components/Screen';
import { familyAlertTitle, isCritical } from '@/lib/family';
import { formatDayLabel, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { ApiError, api, type FamilyAlert, type FamilyAlertType, type FamilyMember } from '@/services/api';
import {
  familyKeys,
  memberKeys,
  useFamilyAlerts,
  useFamilyMembers,
  useHandleFamilyAlert,
} from '@/services/queries';
import { toast, useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';
import { MemberAvatar } from './MapFamily';

type Filter = 'all' | 'help' | 'zones' | 'phone' | 'routine';

const FILTERS: { key: Filter; label: string; types: FamilyAlertType[] }[] = [
  { key: 'all', label: 'Todas', types: [] },
  { key: 'help', label: 'SOS y ayuda', types: ['sos', 'checkin_help', 'checkin_ok', 'checkin', 'checkin_reply'] },
  { key: 'zones', label: 'Zonas y llegadas', types: ['zone_in', 'zone_out', 'late', 'arrived'] },
  { key: 'phone', label: 'Batería y teléfono', types: ['low_battery', 'phone_off'] },
  { key: 'routine', label: 'Rutina', types: ['inactivity', 'curfew'] },
];

const META: Record<
  FamilyAlertType,
  { icon: LucideIcon; tone: 'danger' | 'warning' | 'success' | 'neutral' }
> = {
  sos: { icon: Siren, tone: 'danger' },
  checkin_help: { icon: HeartPulse, tone: 'danger' },
  checkin_ok: { icon: CircleCheck, tone: 'success' },
  checkin: { icon: HeartPulse, tone: 'warning' },
  checkin_reply: { icon: CircleCheck, tone: 'success' },
  zone_in: { icon: LogIn, tone: 'neutral' },
  zone_out: { icon: LogOut, tone: 'neutral' },
  low_battery: { icon: BatteryLow, tone: 'warning' },
  phone_off: { icon: PhoneOff, tone: 'warning' },
  inactivity: { icon: Hourglass, tone: 'warning' },
  curfew: { icon: MoonStar, tone: 'warning' },
  late: { icon: AlarmClock, tone: 'warning' },
  arrived: { icon: CircleCheck, tone: 'success' },
};

/** Alertas de la familia en la pestaña Alertas, separadas de las del vehículo, agrupadas por día. */
export function FamilyAlertsList() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useFamilyAlerts();
  const { data: members } = useFamilyMembers();
  const setMapFilter = useUiStore((s) => s.setMapFilter);
  const selectMember = useUiStore((s) => s.selectMember);
  const [filter, setFilter] = useState<Filter>('all');
  const handle = useHandleFamilyAlert();
  const qc = useQueryClient();
  const [replied, setReplied] = useState<string[]>([]);

  const answer = async (alert: FamilyAlert, status: 'ok' | 'help') => {
    if (!alert.checkInId) return;
    try {
      await api.family.answerCheckIn(alert.checkInId, status);
      if (alert.read === false) handle.mutate(alert.id);
      void qc.invalidateQueries({ queryKey: familyKeys.alerts });
      void qc.invalidateQueries({ queryKey: memberKeys.myCheckIns });
      setReplied((ids) => (ids.includes(alert.id) ? ids : [...ids, alert.id]));
      if (status === 'ok') {
        haptics.success();
        toast('Respondiste que estás bien');
      } else {
        haptics.error();
        toast('Respondiste que necesitas ayuda', 'error');
      }
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : 'No pudimos enviar tu respuesta. Inténtalo de nuevo.',
        'error',
      );
    }
  };

  const groups = useMemo(() => {
    const types = FILTERS.find((f) => f.key === filter)!.types;
    const list = (data ?? []).filter((a) => !types.length || types.includes(a.type));
    const map = new Map<string, FamilyAlert[]>();
    for (const a of list) {
      const label = formatDayLabel(new Date(a.timestamp));
      map.set(label, [...(map.get(label) ?? []), a]);
    }
    return [...map.entries()];
  }, [data, filter]);

  // Tocar una alerta: el mapa con todo a la vista, centrado en ese integrante.
  const open = (a: FamilyAlert) => {
    if (a.read === false) handle.mutate(a.id);
    setMapFilter('all');
    selectMember(a.memberId || undefined);
    router.navigate('/');
  };

  let i = 0;
  return (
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
            title="Todo tranquilo en la familia"
            body="Aquí aparecen las llegadas y salidas, la batería baja, los teléfonos apagados y los SOS."
            actionLabel="Elegir qué avisos recibo"
            onAction={() => router.push('/family')}
          />
        ) : (
          groups.map(([day, items]) => (
            <View key={day}>
              <SectionTitle>{day}</SectionTitle>
              <View style={{ gap: space.sm }}>
                {items.map((a) => (
                  <Stagger key={a.id} index={i++}>
                    <FamilyAlertRow
                      alert={a}
                      member={members?.find((m) => m.id === a.memberId)}
                      onPress={() => open(a)}
                      onAnswer={(status) => void answer(a, status)}
                      canReply={a.type === 'checkin' && !!a.checkInId && !replied.includes(a.id)}
                    />
                  </Stagger>
                ))}
              </View>
            </View>
          ))
        )}
      </View>
    </>
  );
}

function FamilyAlertRow({
  alert,
  member,
  onPress,
  onAnswer,
  canReply,
}: {
  alert: FamilyAlert;
  member?: FamilyMember;
  onPress: () => void;
  onAnswer: (status: 'ok' | 'help') => void;
  canReply: boolean;
}) {
  const { colors } = useTheme();
  const meta = META[alert.type];
  const Icon = meta.icon;
  const tint = {
    danger: colors.danger,
    warning: colors.warning,
    success: colors.success,
    neutral: colors.textMuted,
  }[meta.tone];
  const title = familyAlertTitle(alert, member?.name ?? 'Un integrante');
  const urgent = isCritical(alert);
  const detail = alert.handledBy
    ? `Atendida por ${alert.handledBy}`
    : urgent
      ? 'Sin atender'
      : undefined;

  return (
    <View
      style={[
        styles.row,
        canReply && styles.replyRow,
        { backgroundColor: colors.surface, borderColor: urgent || canReply ? colors.primary : colors.border },
        (urgent || canReply) && { borderWidth: 1.5 },
      ]}
    >
    <PressableScale
      onPress={onPress}
      scaleTo={0.985}
      accessibilityLabel={`${title}. ${detail ?? ''}. ${formatTime(alert.timestamp)}. Toca para verlo en el mapa`}
      style={styles.replyMain}
    >
      <View>
        {member ? (
          <MemberAvatar member={member} size={40} />
        ) : (
          <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]} />
        )}
        <View style={[styles.badge, { backgroundColor: tint, borderColor: colors.surface }]}>
          <Icon size={12} color="#fff" />
        </View>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="label" style={urgent ? { fontFamily: 'Archivo_700Bold' } : undefined}>
          {title}
        </AppText>
        {detail && (
          <AppText variant="caption" color={urgent ? 'primaryText' : 'textMuted'}>
            {detail}
          </AppText>
        )}
      </View>
      <AppText variant="caption" color="textMuted" tabular>
        {formatTime(alert.timestamp)}
      </AppText>
    </PressableScale>
    {canReply && (
      <View style={styles.replyActions}>
        <PressableScale
          onPress={() => onAnswer('ok')}
          accessibilityLabel="Responder que estoy bien"
          style={[styles.replyBtn, { backgroundColor: colors.surfaceAlt }]}
        >
          <AppText variant="label">Estoy bien</AppText>
        </PressableScale>
        <PressableScale
          onPress={() => onAnswer('help')}
          accessibilityLabel="Responder que necesito ayuda"
          style={[styles.replyBtn, { backgroundColor: colors.surfaceAlt }]}
        >
          <AppText variant="label">Necesito ayuda</AppText>
        </PressableScale>
      </View>
    )}
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { paddingHorizontal: space.lg, gap: space.sm, paddingVertical: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  replyRow: { flexDirection: 'column', alignItems: 'stretch' },
  replyMain: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  replyActions: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  replyBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  icon: { width: 40, height: 40, borderRadius: 20 },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
