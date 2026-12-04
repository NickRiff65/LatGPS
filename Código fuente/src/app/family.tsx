import { useRouter } from 'expo-router';
import { BellRing, HeartPulse, MapPin, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { SkeletonList } from '@/components/feedback';
import { Card, ListRow, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { LockedFeature, Screen, Stagger } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { BatteryIcon, MemberAvatar } from '@/features/family/MapFamily';
import { SafeZonesCard } from '@/features/family/SafeZonesCard';
import {
  activeEmergencies,
  ageFrom,
  formatAge,
  familyAlertTitle,
  isLowBattery,
  isMemberOffline,
  memberStatus,
  RELATION_LABEL,
  sortMembers,
} from '@/lib/family';
import { formatAgo, formatWhen } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { ApiError, api } from '@/services/api';
import {
  useFamilyAlerts,
  useFamilyEnabled,
  useFamilyMembers,
  useFamilyPositions,
  useSafeZones,
  useVehicles,
} from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

/** Mi familia. Si el plan no la incluyera, explica qué trae y cómo sumarla (hoy todos los planes la incluyen). */
export default function FamilyScreen() {
  const enabled = useFamilyEnabled();
  if (enabled) return <FamilyContent />;
  return (
    <Screen back title="Mi familia" subtitle="Tu familia y tus vehículos en el mismo mapa.">
      <LockedFeature feature="family" />
    </Screen>
  );
}

/** Todos en un solo lugar, con su estado, zonas seguras y alertas recientes. */
function FamilyContent() {
  const { colors } = useTheme();
  const router = useRouter();
  const now = useNow(15_000);
  const { data: members, isLoading } = useFamilyMembers();
  const { data: positions } = useFamilyPositions();
  const { data: zones } = useSafeZones();
  const { data: alerts } = useFamilyAlerts();
  const { data: vehicles } = useVehicles();
  const setMapFilter = useUiStore((s) => s.setMapFilter);
  const selectMember = useUiStore((s) => s.selectMember);
  const [asking, setAsking] = useState(false);
  const noticesOn = useUiStore((s) => s.familyNotices);
  const setNoticesOn = useUiStore((s) => s.setFamilyNotices);

  const list = sortMembers(members ?? []);
  const nameOf = (id: string) => list.find((m) => m.id === id)?.name ?? 'Un integrante';
  const sos = new Set(activeEmergencies(alerts).map((a) => a.memberId));

  const showOnMap = (id: string) => {
    setMapFilter('all');
    selectMember(id);
    router.navigate('/');
  };

  const me = (useSession((s) => s.session?.user.id) ?? '').replace(/^gc_/, '');
  const askEveryone = async () => {
    const targets = list.filter((m) => m.id !== me);
    if (!targets.length) {
      toast('No hay otra persona a quien preguntarle.', 'info');
      return;
    }
    setAsking(true);
    try {
      await Promise.all(targets.map((m) => api.family.requestCheckIn(m.id)));
      haptics.success();
      toast(`Le preguntamos a ${targets.length} integrantes si están bien`, 'info');
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : 'No pudimos enviar la consulta a todos. Inténtalo de nuevo.',
        'error',
      );
    } finally {
      setAsking(false);
    }
  };

  // Invitación de un solo uso con código (Invitar a un familiar).
  const invite = () => router.push('/family-invite');

  return (
    <Screen
      back
      title="Mi familia"
      subtitle="Dónde está cada uno, en el mismo mapa que tus vehículos."
    >
      {list.some((member) => member.id === 'm_diego') ? (
        <AppText variant="caption" color="textMuted" style={{ marginBottom: space.md }}>
          Familia de demostración, la misma de la cuenta de prueba. Si la empresa tiene familiares
          en el portal, aparecen ellos.
        </AppText>
      ) : null}
      {isLoading ? (
        <SkeletonList rows={4} />
      ) : (
        <View style={{ gap: space.sm }}>
          {list.map((m, i) => {
            const p = positions?.find((x) => x.memberId === m.id);
            const status = memberStatus(p, zones ?? [], vehicles ?? [], now, sos.has(m.id));
            const tone = {
              success: colors.successText,
              warning: colors.warningText,
              danger: colors.primaryText,
              offline: colors.textMuted,
              neutral: colors.textMuted,
            }[status.tone];
            return (
              <Stagger key={m.id} index={i}>
                {/* La fila y el botón del mapa van lado a lado (un botón dentro de otro no es válido en web). */}
                <View
                  style={[
                    styles.row,
                    {
                      backgroundColor: colors.surface,
                      borderColor: sos.has(m.id) ? colors.primary : colors.border,
                    },
                    sos.has(m.id) && { borderWidth: 2 },
                  ]}
                >
                  <PressableScale
                    onPress={() => router.push({ pathname: '/member/[id]', params: { id: m.id } })}
                    scaleTo={0.985}
                    accessibilityLabel={`${m.name}, ${RELATION_LABEL[m.relation]}${m.admin ? ', administra la familia' : ''}. ${status.label}. Ver controles`}
                    style={styles.rowMain}
                  >
                    <MemberAvatar member={m} size={48} offline={isMemberOffline(p, now)} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.nameRow}>
                        <AppText variant="label">
                          {m.name}{' '}
                          <AppText variant="caption" color="textMuted">
                            · {RELATION_LABEL[m.relation]}
                            {ageFrom(m.profile?.birthDate) !== undefined &&
                              ` · ${formatAge(ageFrom(m.profile?.birthDate)!)}`}
                          </AppText>
                        </AppText>
                        {m.admin && (
                          <View style={[styles.adminBadge, { backgroundColor: colors.surfaceAlt }]}>
                            <AppText variant="caption" style={{ fontSize: 11, lineHeight: 14 }}>
                              Administra
                            </AppText>
                          </View>
                        )}
                      </View>
                      <AppText variant="caption" style={{ color: tone }} numberOfLines={1}>
                        {status.label}
                      </AppText>
                      {p && (
                        <View style={styles.meta}>
                          {p.batteryPct != null && (
                            <>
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
                                {p.batteryPct} %
                              </AppText>
                            </>
                          )}
                          <AppText variant="caption" color="textMuted" tabular>
                            {p.batteryPct != null ? '· ' : ''}
                            {formatAgo(p.timestamp, now)}
                          </AppText>
                        </View>
                      )}
                    </View>
                  </PressableScale>
                  <PressableScale
                    onPress={() => showOnMap(m.id)}
                    accessibilityLabel={`Ver a ${m.name} en el mapa`}
                    style={[styles.mapBtn, { backgroundColor: colors.surfaceAlt }]}
                  >
                    <MapPin size={18} color={colors.text} />
                  </PressableScale>
                </View>
              </Stagger>
            );
          })}
        </View>
      )}

      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Button
          label="Preguntar a todos si están bien"
          variant="secondary"
          icon={<HeartPulse size={20} color={colors.text} />}
          loading={asking}
          disabled={!list.length}
          onPress={() => void askEveryone()}
        />
        <Button
          label="Invitar a un familiar"
          variant="ghost"
          icon={<UserPlus size={20} color={colors.text} />}
          onPress={invite}
        />
      </View>

      {!!zones?.length && (
        <>
          <SectionTitle>Avisos</SectionTitle>
          <Card style={{ paddingVertical: space.xs }}>
            <ListRow
              icon={BellRing}
              title="Mostrar avisos en pantalla"
              subtitle="Un mensaje breve, sin sonido ni vibración, cuando alguien llega o sale de una zona, tiene poca batería o se le apaga el teléfono."
              right={
                <Toggle
                  value={noticesOn}
                  onChange={setNoticesOn}
                  label="Mostrar avisos de la familia en pantalla"
                />
              }
            />
          </Card>
          <AppText variant="caption" color="textMuted" style={{ marginTop: space.xs }}>
            Qué avisos recibes de cada uno se elige en su ficha. Igual quedan todos en Actividad
            reciente.
          </AppText>

          <SectionTitle>Zonas seguras</SectionTitle>
          <SafeZonesCard
            zones={zones}
            members={list}
            positions={positions ?? []}
            onPress={(id) => router.push({ pathname: '/safe-zone-editor', params: { id } })}
          />
          <AppText variant="caption" color="textMuted" style={{ marginTop: space.xs }}>
            Te avisamos cuando alguien llega o sale. Se configuran por integrante.
          </AppText>
        </>
      )}

      {!!alerts?.length && (
        <>
          <SectionTitle>Actividad reciente</SectionTitle>
          <View style={{ gap: space.xs }}>
            {alerts.slice(0, 8).map((a) => (
              <View key={a.id} style={styles.alert}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        a.type === 'sos'
                          ? colors.primary
                          : a.type === 'low_battery'
                            ? colors.warning
                            : colors.textMuted,
                    },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <AppText variant="label">{familyAlertTitle(a, nameOf(a.memberId))}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {formatWhen(a.timestamp)}
                    {a.handledBy ? ` · Atendida por ${a.handledBy}` : ''}
                  </AppText>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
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
    borderWidth: StyleSheet.hairlineWidth,
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  adminBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  mapBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alert: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    paddingVertical: space.xs,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
});
