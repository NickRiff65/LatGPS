import { useRouter } from 'expo-router';
import {
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Car,
  Eye,
  HeartPulse,
  LayoutGrid,
  Navigation,
  Phone,
  Siren,
  UsersRound,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, FadeOutDown, FadeOutUp } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { PressableScale } from '@/components/PressableScale';
import {
  criticalInfo,
  familyAlertTitle,
  initials,
  isLowBattery,
  isMemberOffline,
  memberStatus,
  RELATION_LABEL,
} from '@/lib/family';
import { formatAgo, toE164 } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { callNumber } from '@/lib/links';
import {
  ApiError,
  api,
  type FamilyAlert,
  type FamilyMember,
  type MemberPosition,
  type SafeZone,
  type Vehicle,
} from '@/services/api';
import { useCheckIn } from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, type MapFilter } from '@/store/ui';
import { radius, shadow, space, useTheme } from '@/theme';

/* ---------- Avatar ---------- */

export function MemberAvatar({
  member,
  size = 40,
  offline,
}: {
  member: Pick<FamilyMember, 'name' | 'color' | 'photoUrl'>;
  size?: number;
  offline?: boolean;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  if (member.photoUrl && !photoFailed) {
    return (
      <Image
        source={{ uri: member.photoUrl }}
        onError={() => setPhotoFailed(true)}
        accessibilityElementsHidden
        importantForAccessibility="no"
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: member.color,
          opacity: offline ? 0.55 : 1,
        }}
      />
    );
  }
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: offline ? '#8A8A8A' : member.color,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <AppText variant={size >= 48 ? 'headline' : 'label'} style={{ color: '#fff' }}>
        {initials(member.name)}
      </AppText>
    </View>
  );
}

export function BatteryIcon({
  p,
  size = 16,
  color,
}: {
  p: MemberPosition;
  size?: number;
  color: string;
}) {
  if (p.batteryPct == null) return null;
  const Icon = p.charging
    ? BatteryCharging
    : p.batteryPct < 20
      ? BatteryLow
      : p.batteryPct < 60
        ? BatteryMedium
        : BatteryFull;
  return <Icon size={size} color={color} />;
}

/* ---------- Filtro del mapa ---------- */

const FILTERS: { value: MapFilter; label: string; icon: typeof Car }[] = [
  { value: 'all', label: 'Todo', icon: LayoutGrid },
  { value: 'vehicles', label: 'Vehículos', icon: Car },
  { value: 'family', label: 'Familia', icon: UsersRound },
];

export function MapFilterBar({
  value,
  onChange,
  top,
}: {
  value: MapFilter;
  onChange: (f: MapFilter) => void;
  top: number;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.filters, { top }]} accessibilityRole="tablist" pointerEvents="box-none">
      {FILTERS.map((f) => {
        const on = f.value === value;
        return (
          <PressableScale
            key={f.value}
            onPress={() => onChange(f.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`Mostrar ${f.label.toLowerCase()} en el mapa`}
            style={[
              styles.filter,
              { backgroundColor: on ? colors.text : colors.surface, borderColor: colors.border },
              shadow.soft,
            ]}
          >
            <f.icon size={16} color={on ? colors.bg : colors.text} />
            <AppText variant="label" style={{ color: on ? colors.bg : colors.text }}>
              {f.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

/* ---------- Fila de la familia (acceso rápido en el mapa) ---------- */

/** Alto de la fila: la tarjeta del integrante se apoya encima. */
export const FAMILY_STRIP_H = 84;

type StripTone = 'sos' | 'moving' | 'battery' | 'offline' | undefined;

function stripTone(p: MemberPosition | undefined, now: number, sos: boolean): StripTone {
  if (sos) return 'sos';
  if (!p || p.paused || isMemberOffline(p, now)) return 'offline';
  if (isLowBattery(p)) return 'battery';
  if (p.activity === 'vehicle' || p.activity === 'walking') return 'moving';
  return undefined;
}

const TONE_LABEL: Record<NonNullable<StripTone>, string> = {
  sos: 'SOS activo',
  moving: 'en movimiento',
  battery: 'batería baja',
  offline: 'sin señal',
};

/**
 * Fila deslizable con cada integrante (foto o inicial, nombre corto y un punto de estado). Un toque:
 * el mapa vuela a esa persona y se abre su tarjeta.
 */
export function FamilyStrip({
  members,
  positions,
  selectedId,
  sosMembers,
  now,
  bottom,
  onSelect,
}: {
  members: FamilyMember[];
  positions: MemberPosition[];
  selectedId?: string;
  sosMembers: Set<string>;
  now: number;
  bottom: number;
  onSelect: (id: string) => void;
}) {
  const { colors } = useTheme();
  const toneColor = {
    sos: colors.primary,
    moving: colors.success,
    battery: colors.warning,
    offline: colors.offline,
  };

  const chip = (
    key: string,
    who: Pick<FamilyMember, 'name' | 'color'>,
    label: string,
    tone: StripTone,
    selected: boolean,
    onPress: () => void,
  ) => (
    <PressableScale
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Ver a ${label} en el mapa${tone ? `, ${TONE_LABEL[tone]}` : ''}`}
      style={[
        styles.stripChip,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? who.color : colors.border,
          borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
        },
        shadow.soft,
      ]}
    >
      <View>
        <MemberAvatar member={who} size={40} offline={tone === 'offline'} />
        {tone && tone !== 'offline' && (
          <View
            style={[
              styles.stripDot,
              { backgroundColor: toneColor[tone], borderColor: colors.surface },
            ]}
          />
        )}
      </View>
      <AppText variant="caption" numberOfLines={1} style={styles.stripName}>
        {label}
      </AppText>
    </PressableScale>
  );

  return (
    <Animated.View
      entering={FadeInDown}
      exiting={FadeOutDown}
      style={[styles.strip, { bottom }]}
      pointerEvents="box-none"
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.stripContent}
        accessibilityLabel="Tu familia en el mapa"
      >
        {members.map((m) => {
          const p = positions.find((x) => x.memberId === m.id);
          return chip(
            m.id,
            m,
            m.name.split(' ')[0],
            stripTone(p, now, sosMembers.has(m.id)),
            m.id === selectedId,
            () => onSelect(m.id),
          );
        })}
      </ScrollView>
    </Animated.View>
  );
}

/* ---------- "¿Estás bien?" ---------- */

/** Botón que envía "¿Estás bien?" y muestra la respuesta cuando llega. */
export function CheckInButton({ member, compact }: { member: FamilyMember; compact?: boolean }) {
  const { colors } = useTheme();
  const me = (useSession((s) => s.session?.user.id) ?? '').replace(/^gc_/, '');
  const [id, setId] = useState<string>();
  const [sending, setSending] = useState(false);
  const { data } = useCheckIn(id);
  const answered = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!data || data.status === 'pending' || answered.current === data.id) return;
    answered.current = data.id;
    const reply = data.reply?.trim() || (data.status === 'help' ? 'Necesito ayuda' : 'Estoy bien');
    if (data.status === 'help' || /ayuda/i.test(reply)) {
      haptics.error();
      toast(`${member.name} respondió: ${reply}`, 'error');
    } else {
      haptics.success();
      toast(`${member.name} respondió: ${reply}`);
    }
  }, [data, member.name]);

  if (me && member.id === me) return null;

  const pending = sending || data?.status === 'pending';
  const reply = data && data.status !== 'pending' ? data.reply?.trim() : undefined;
  const label = pending
    ? 'Esperando respuesta…'
    : reply
      ? `Respondió: ${reply}`
      : data?.status === 'ok'
        ? 'Respondió: estoy bien'
        : data?.status === 'help'
          ? 'Respondió: necesita ayuda'
          : '¿Estás bien?';

  return (
    <PressableScale
      disabled={pending}
      onPress={async () => {
        setSending(true);
        try {
          const c = await api.family.requestCheckIn(member.id);
          setId(c.id);
          toast(`Le preguntamos a ${member.name} si está bien`, 'info');
        } catch (err) {
          toast(
            err instanceof ApiError ? err.message : 'No pudimos enviar la consulta. Inténtalo de nuevo.',
            'error',
          );
        } finally {
          setSending(false);
        }
      }}
      accessibilityLabel={`Preguntarle a ${member.name} si está bien`}
      accessibilityState={{ busy: pending }}
      style={[styles.action, compact && { flex: 1 }, { backgroundColor: colors.surfaceAlt }]}
    >
      <HeartPulse size={18} color={colors.text} />
      <AppText variant="label" numberOfLines={1}>
        {label}
      </AppText>
    </PressableScale>
  );
}

/* ---------- Tarjeta del integrante en el mapa ---------- */

export function MemberCard({
  member,
  position,
  zones,
  vehicles,
  sos,
  bottom,
  now,
  onClose,
}: {
  member: FamilyMember;
  position?: MemberPosition;
  zones: SafeZone[];
  vehicles: Vehicle[];
  sos?: boolean;
  bottom: number;
  now: number;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const status = memberStatus(position, zones, vehicles, now, sos);
  const offline = isMemberOffline(position, now);
  const tone = {
    success: colors.successText,
    warning: colors.warningText,
    danger: colors.primaryText,
    offline: colors.textMuted,
    neutral: colors.textMuted,
  }[status.tone];

  return (
    <Animated.View
      entering={FadeInDown}
      exiting={FadeOutDown}
      style={[
        styles.card,
        {
          bottom,
          backgroundColor: colors.surface,
          borderColor: sos ? colors.primary : colors.border,
        },
        shadow.soft,
        { zIndex: 6 },
      ]}
      accessibilityLabel={`${member.name}, ${RELATION_LABEL[member.relation]}. ${status.label}`}
    >
      <View style={styles.cardHead}>
        <MemberAvatar member={member} size={44} offline={offline} />
        <View style={{ flex: 1 }}>
          <AppText variant="headline" numberOfLines={1}>
            {member.name}{' '}
            <AppText variant="caption" color="textMuted">
              {RELATION_LABEL[member.relation]}
            </AppText>
          </AppText>
          <AppText variant="label" style={{ color: tone }} numberOfLines={1}>
            {status.label}
          </AppText>
          {position && (
            <View style={styles.meta}>
              {position.batteryPct != null && (
                <>
                  <BatteryIcon
                    p={position}
                    size={14}
                    color={isLowBattery(position) ? colors.warningText : colors.textMuted}
                  />
                  <AppText
                    variant="caption"
                    color={isLowBattery(position) ? 'warningText' : 'textMuted'}
                    tabular
                  >
                    {position.batteryPct} %
                  </AppText>
                </>
              )}
              <AppText variant="caption" color="textMuted">
                {position.batteryPct != null ? '· ' : ''}
                {formatAgo(position.timestamp, now)} · ±{position.accuracyM} m
              </AppText>
            </View>
          )}
        </View>
        <PressableScale
          onPress={onClose}
          accessibilityLabel="Cerrar tarjeta"
          style={[styles.close, { backgroundColor: colors.surfaceAlt }]}
        >
          <X size={20} color={colors.text} />
        </PressableScale>
      </View>
      <View style={styles.actions}>
        {member.phone && (
          <PressableScale
            onPress={() => void callNumber(toE164(member.country, member.phone!))}
            accessibilityLabel={`Llamar a ${member.name}`}
            style={[styles.action, { backgroundColor: colors.surfaceAlt }]}
          >
            <Phone size={18} color={colors.text} />
          </PressableScale>
        )}
        {position && (
          <PressableScale
            onPress={() =>
              router.push({ pathname: '/route', params: { to: `member:${member.id}` } })
            }
            accessibilityLabel={`Cómo llegar donde ${member.name}`}
            style={[styles.action, { backgroundColor: colors.surfaceAlt }]}
          >
            <Navigation size={18} color={colors.text} />
          </PressableScale>
        )}
        <CheckInButton member={member} compact />
        <PressableScale
          onPress={() => router.push({ pathname: '/member/[id]', params: { id: member.id } })}
          accessibilityLabel={`Ver controles de ${member.name}`}
          style={[styles.action, { backgroundColor: colors.surfaceAlt }]}
        >
          <Eye size={18} color={colors.text} />
        </PressableScale>
      </View>
    </Animated.View>
  );
}

/* ---------- SOS de un integrante ---------- */

/**
 * Aviso fijo arriba del mapa cuando alguien de la familia activa el SOS. No se puede cerrar con un
 * gesto: solo "Lo estoy viendo" (avisa al resto de la familia que alguien se hizo cargo).
 */
export function FamilyEmergencyBanner({
  alert,
  member,
  top,
  now,
  onLocate,
  onHandle,
}: {
  alert: FamilyAlert;
  member?: FamilyMember;
  top: number;
  now: number;
  onLocate: () => void;
  onHandle: () => void;
}) {
  const { colors } = useTheme();
  const name = member?.name ?? 'Un integrante';

  // Vibración fuerte y repetida al aparecer: tiene que notarse aunque el teléfono esté en el bolsillo.
  useEffect(() => {
    haptics.error();
    const timers = [400, 800, 1400, 2000].map((ms) => setTimeout(() => void haptics.heavy(), ms));
    return () => timers.forEach(clearTimeout);
  }, [alert.id]);

  return (
    <Animated.View
      entering={FadeInUp}
      exiting={FadeOutUp}
      style={[styles.emergency, { top, backgroundColor: colors.primary }, shadow.soft]}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.cardHead}>
        <View style={styles.sirenBadge}>
          <Siren size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="headline" style={{ color: colors.onPrimary }}>
            {familyAlertTitle(alert, name)}
          </AppText>
          <AppText variant="caption" style={{ color: colors.onPrimary, opacity: 0.9 }}>
            {formatAgo(alert.timestamp, now)} · Toca para ver dónde está
          </AppText>
          {/* De la ficha: lo que hay que saber al llegar (alergias, condiciones, sangre). */}
          {criticalInfo(member?.profile) && (
            <AppText variant="label" style={{ color: colors.onPrimary, marginTop: 4 }}>
              {criticalInfo(member?.profile)}
            </AppText>
          )}
        </View>
      </View>
      <View style={styles.actions}>
        <PressableScale
          onPress={onLocate}
          accessibilityLabel={`Ver a ${name} en el mapa`}
          style={[styles.emAction, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
        >
          <Eye size={18} color={colors.onPrimary} />
          <AppText variant="label" style={{ color: colors.onPrimary }}>
            Ver
          </AppText>
        </PressableScale>
        {member?.phone && (
          <PressableScale
            onPress={() => void callNumber(toE164(member.country, member.phone!))}
            accessibilityLabel={`Llamar a ${name}`}
            style={[styles.emAction, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
          >
            <Phone size={18} color={colors.onPrimary} />
            <AppText variant="label" style={{ color: colors.onPrimary }}>
              Llamar
            </AppText>
          </PressableScale>
        )}
        <PressableScale
          onPress={onHandle}
          haptic="medium"
          accessibilityLabel="Lo estoy viendo: avisar a la familia que me hago cargo"
          style={[styles.emAction, { backgroundColor: colors.onPrimary, flex: 1.4 }]}
        >
          <AppText variant="label" style={{ color: colors.primary }}>
            Lo estoy viendo
          </AppText>
        </PressableScale>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  filters: { position: 'absolute', left: space.lg, flexDirection: 'row', gap: space.xs },
  filter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  strip: { position: 'absolute', left: 0, right: 0, height: FAMILY_STRIP_H },
  stripContent: { paddingHorizontal: space.lg, gap: space.sm, alignItems: 'center' },
  stripChip: {
    width: 68,
    height: FAMILY_STRIP_H - 6,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  stripDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  stripName: { maxWidth: 60 },
  card: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: space.md,
    gap: space.md,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    zIndex: 2,
  },
  actions: { flexDirection: 'row', gap: space.sm },
  action: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emergency: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.md,
  },
  sirenBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emAction: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
