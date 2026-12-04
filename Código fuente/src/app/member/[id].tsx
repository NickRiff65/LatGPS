import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  BatteryLow,
  Hourglass,
  Lock,
  MapPin,
  MoonStar,
  Navigation,
  Phone,
  PhoneOff,
  ShieldCheck,
  UserCog,
  UserMinus,
} from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { confirmAction } from '@/lib/confirm';

import { AppText } from '@/components/AppText';
import { EmptyState, SkeletonList } from '@/components/feedback';
import { Card, Chip, Divider, ListRow, SectionTitle, Segmented } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { ArrivalWatchCard } from '@/features/family/ArrivalWatchCard';
import { EmergencyCardSection } from '@/features/family/EmergencyCardSection';
import { BatteryIcon, CheckInButton, MemberAvatar } from '@/features/family/MapFamily';
import {
  emergencyContactsFor,
} from '@/features/family/shareEmergencyCard';
import {
  activeEmergencies,
  adminBlockReason,
  ageFrom,
  formatAge,
  familyAlertTitle,
  isLowBattery,
  isMemberOffline,
  MAX_ADMINS,
  memberStatus,
  RELATION_LABEL,
} from '@/lib/family';
import { formatAgo, formatWhen, toE164 } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { callNumber } from '@/lib/links';
import { ApiError, type FamilyControls } from '@/services/api';
import {
  useFamilyAlerts,
  useFamilyMembers,
  useFamilyPositions,
  useMemberAdminMutations,
  useSafeZones,
  useUpdateControls,
  useVehicles,
} from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const CURFEW_FROM = ['21:00', '22:00', '23:00', '00:00'] as const;
/** Horas sin movimiento antes de avisar: de medio día a dos días. */
const INACTIVITY_HOURS = [12, 24, 36, 48];

/** Controles de un integrante: qué avisos recibes sobre él y qué puede hacer con su ubicación. */
export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const { data: members, isLoading } = useFamilyMembers();
  const { data: positions } = useFamilyPositions();
  const { data: zones } = useSafeZones();
  const { data: alerts } = useFamilyAlerts();
  const { data: vehicles } = useVehicles();
  const update = useUpdateControls();
  const admins = useMemberAdminMutations();
  const session = useSession((s) => s.session);
  const setMapFilter = useUiStore((s) => s.setMapFilter);
  const selectMember = useUiStore((s) => s.selectMember);
  const now = useNow(15_000);

  const m = members?.find((x) => x.id === id);
  if (isLoading) {
    return (
      <Screen back title="Integrante">
        <SkeletonList rows={4} />
      </Screen>
    );
  }
  if (!m) {
    return (
      <Screen back title="Integrante">
        <EmptyState
          kind="person"
          title="No encontramos a este integrante"
          body="Puede que ya no forme parte de tu familia."
        />
      </Screen>
    );
  }

  const p = positions?.find((x) => x.memberId === m.id);
  const sos = activeEmergencies(alerts).some((a) => a.memberId === m.id);
  const status = memberStatus(p, zones ?? [], vehicles ?? [], now, sos);
  const c = m.controls;
  const save = (next: Partial<FamilyControls>) =>
    update.mutate(
      { id: m.id, controls: { ...c, ...next } },
      { onError: () => toast('No pudimos guardar el cambio. Inténtalo de nuevo.', 'error') },
    );
  const myZones = (zones ?? []).filter(
    (z) => z.memberIds.length === 0 || z.memberIds.includes(m.id),
  );
  const myAlerts = (alerts ?? []).filter((a) => a.memberId === m.id).slice(0, 5);
  const adminBlock = adminBlockReason(m, members ?? []);
  const holder = session?.user;
  const age = ageFrom(m.profile?.birthDate);
  const emergencyContacts = emergencyContactsFor(
    m,
    members ?? [],
    holder && { name: holder.name, country: holder.country, phone: holder.phone },
  );

  const confirmRemove = () => {
    const go = () =>
      admins.remove.mutate(m.id, {
        onSuccess: () => {
          toast(`${m.name} ya no es parte de la familia`);
          router.replace('/family');
        },
        onError: () => toast('No pudimos quitarlo. Inténtalo de nuevo.', 'error'),
      });
    const text = `Dejará de compartir su ubicación y no podrá entrar a la familia. Puedes invitarlo de nuevo cuando quieras.`;
    confirmAction({
      title: `¿Quitar a ${m.name} de la familia?`,
      message: text,
      confirmLabel: 'Quitar',
      destructive: true,
      onConfirm: go,
    });
  };

  return (
    <Screen
      back
      title={m.name}
      subtitle={[
        RELATION_LABEL[m.relation],
        age !== undefined && formatAge(age),
        m.minor && 'Menor de edad',
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      <Card style={{ gap: space.md }}>
        <View style={styles.head}>
          <MemberAvatar member={m} size={56} offline={isMemberOffline(p, now)} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="headline" style={sos && { color: colors.primaryText }}>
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
                      {p.batteryPct} %{p.charging ? ' cargando' : ''}
                    </AppText>
                  </>
                )}
                <AppText variant="caption" color="textMuted" tabular>
                  {p.batteryPct != null ? '· ' : ''}
                  {formatAgo(p.timestamp, now)} · ±{p.accuracyM} m
                </AppText>
              </View>
            )}
          </View>
        </View>
        <View style={styles.actions}>
          {m.phone && (
            <PressableScale
              onPress={() => void callNumber(toE164(m.country, m.phone!))}
              accessibilityLabel={`Llamar a ${m.name}`}
              style={[styles.action, { backgroundColor: colors.surfaceAlt }]}
            >
              <Phone size={18} color={colors.text} />
              <AppText variant="label">Llamar</AppText>
            </PressableScale>
          )}
          <CheckInButton member={m} compact />
        </View>
        <View style={styles.actions}>
          <PressableScale
            onPress={() => {
              setMapFilter('all');
              selectMember(m.id);
              router.navigate('/');
            }}
            accessibilityLabel={`Ver a ${m.name} en el mapa`}
            style={[styles.action, { flex: 1, backgroundColor: colors.surfaceAlt }]}
          >
            <MapPin size={18} color={colors.text} />
            <AppText variant="label">Ver en el mapa</AppText>
          </PressableScale>
          {p && (
            <PressableScale
              onPress={() => router.push({ pathname: '/route', params: { to: `member:${m.id}` } })}
              accessibilityLabel={`Cómo llegar donde ${m.name}`}
              style={[styles.action, { flex: 1, backgroundColor: colors.surfaceAlt }]}
            >
              <Navigation size={18} color={colors.text} />
              <AppText variant="label">Cómo llegar</AppText>
            </PressableScale>
          )}
        </View>
      </Card>

      <EmergencyCardSection
        person={m}
        contacts={emergencyContacts}
        onEdit={() => router.push({ pathname: '/member-edit', params: { id: m.id } })}
        emptyText="Agrega su edad, alergias, enfermedades y otros datos importantes para tenerlos a mano en una emergencia."
      />
      {/* Sin el celular del titular, la ficha no dice a quién llamar: se ofrece agregarlo. */}
      {holder && !holder.phone && (
        <PressableScale
          onPress={() => router.push('/my-phone')}
          accessibilityRole="link"
          style={styles.phoneHint}
        >
          <AppText variant="caption" color="textMuted">
            Para que la ficha diga a quién llamar,{' '}
            <AppText variant="caption" color="primaryText">
              agrega tu celular
            </AppText>
            .
          </AppText>
        </PressableScale>
      )}

      <SectionTitle>Avísame cuando llegue</SectionTitle>
      <ArrivalWatchCard member={m} />

      <SectionTitle>{`Avisos sobre ${m.name}`}</SectionTitle>
      <Card style={{ paddingVertical: space.xs }}>
        <ListRow
          icon={ShieldCheck}
          title="Llegadas y salidas"
          subtitle={myZones.length ? myZones.map((z) => z.name).join(', ') : 'Sin zonas seguras'}
          right={
            <Toggle
              value={c.safeZoneAlerts}
              onChange={(v) => save({ safeZoneAlerts: v })}
              label="Avisos de llegadas y salidas"
            />
          }
        />
        <Divider />
        <ListRow
          icon={BatteryLow}
          title="Batería baja"
          subtitle="Bajo el 20 %, antes de que se apague el teléfono"
          right={
            <Toggle
              value={c.lowBatteryAlert}
              onChange={(v) => save({ lowBatteryAlert: v })}
              label="Aviso de batería baja"
            />
          }
        />
        <Divider />
        <ListRow
          icon={PhoneOff}
          title="Teléfono apagado"
          subtitle="Si se apaga o deja de enviar su ubicación"
          right={
            <Toggle
              value={c.phoneOffAlert}
              onChange={(v) => save({ phoneOffAlert: v })}
              label="Aviso de teléfono apagado"
            />
          }
        />
        <Divider />
        <ListRow
          icon={MoonStar}
          title="Horario de regreso"
          subtitle={
            c.curfew.enabled
              ? `Fuera de casa entre ${c.curfew.from} y ${c.curfew.to}`
              : 'Te avisamos si no está en casa a la hora'
          }
          right={
            <Toggle
              value={c.curfew.enabled}
              onChange={(v) => save({ curfew: { ...c.curfew, enabled: v } })}
              label="Aviso de horario de regreso"
            />
          }
        />
        {c.curfew.enabled && (
          <View style={styles.option}>
            <Segmented
              options={CURFEW_FROM.map((v) => ({ value: v, label: v }))}
              value={
                (CURFEW_FROM as readonly string[]).includes(c.curfew.from)
                  ? (c.curfew.from as (typeof CURFEW_FROM)[number])
                  : '22:00'
              }
              onChange={(v) => save({ curfew: { ...c.curfew, from: v } })}
            />
          </View>
        )}
        <Divider />
        <ListRow
          icon={Hourglass}
          title="Sin movimiento"
          subtitle={
            c.inactivity.enabled
              ? `Si el teléfono no se mueve en ${c.inactivity.hours} h`
              : 'Pensado para adultos mayores que viven solos'
          }
          right={
            <Toggle
              value={c.inactivity.enabled}
              onChange={(v) => save({ inactivity: { ...c.inactivity, enabled: v } })}
              label="Aviso sin movimiento"
            />
          }
        />
        {c.inactivity.enabled && (
          // Chips que pasan a una segunda línea si no caben.
          <View
            style={[styles.option, styles.hours]}
            accessibilityRole="radiogroup"
            accessibilityLabel="Horas sin movimiento"
          >
            {INACTIVITY_HOURS.map((h) => (
              <Chip
                key={h}
                label={`${h} h`}
                selected={c.inactivity.hours === h}
                onPress={() => save({ inactivity: { ...c.inactivity, hours: h } })}
              />
            ))}
          </View>
        )}
      </Card>

      {m.minor && (
        <>
          <SectionTitle>Control parental</SectionTitle>
          <Card style={{ paddingVertical: space.xs }}>
            <ListRow
              icon={Lock}
              title="No puede pausar su ubicación"
              subtitle="Si se apaga el GPS o la app, te avisamos"
              right={
                <Toggle
                  value={c.lockSharing}
                  onChange={(v) => save({ lockSharing: v })}
                  label="Bloquear pausa de ubicación"
                />
              }
            />
          </Card>
          <AppText variant="caption" color="textMuted" style={{ marginTop: space.xs }}>
            {m.name} ve en su teléfono que la familia puede ver su ubicación. Lo exige la ley y las
            tiendas de apps.
          </AppText>
        </>
      )}

      {!!myAlerts.length && (
        <>
          <SectionTitle>Actividad reciente</SectionTitle>
          <View style={{ gap: space.xs }}>
            {myAlerts.map((a) => (
              <View key={a.id}>
                <AppText variant="label">{familyAlertTitle(a, m.name)}</AppText>
                <AppText variant="caption" color="textMuted">
                  {formatWhen(a.timestamp)}
                </AppText>
              </View>
            ))}
          </View>
        </>
      )}

      <SectionTitle>Administración</SectionTitle>
      <Card style={{ paddingVertical: space.xs }}>
        <ListRow
          icon={UserCog}
          title="Administra la familia"
          subtitle={
            adminBlock ??
            (m.admin
              ? 'Puede ver a todos, invitar, quitar integrantes y cambiar los avisos.'
              : `Máximo ${MAX_ADMINS} administradores: tú y un adulto más.`)
          }
          right={
            <Toggle
              value={m.admin}
              disabled={!!adminBlock || admins.setAdmin.isPending}
              onChange={(v) =>
                admins.setAdmin.mutate(
                  { id: m.id, admin: v },
                  {
                    onSuccess: () =>
                      toast(
                        v
                          ? `${m.name} ahora administra la familia`
                          : `${m.name} ya no administra la familia`,
                      ),
                    onError: (e) =>
                      toast(
                        e instanceof ApiError
                          ? e.message
                          : 'No pudimos cambiar el rol. Inténtalo de nuevo.',
                        'error',
                      ),
                  },
                )
              }
              label="Administra la familia"
            />
          }
        />
        <Divider />
        <ListRow
          icon={UserMinus}
          title="Quitar de la familia"
          subtitle="Deja de compartir su ubicación y pierde el acceso. Puedes invitarlo de nuevo."
          danger
          onPress={confirmRemove}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  phoneHint: { minHeight: 44, justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: {
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  option: { paddingHorizontal: space.md, paddingBottom: space.md },
  hours: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
