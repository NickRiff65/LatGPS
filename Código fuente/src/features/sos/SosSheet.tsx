import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import {
  CircleCheck,
  Clock,
  Headset,
  MessageCircle,
  Phone,
  Radio,
  Share2,
  ShieldAlert,
  Siren,
  UsersRound,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { confirmAction } from '@/lib/confirm';
import Animated, { FadeInDown, FadeOutUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { HoldToConfirm } from '@/components/HoldToConfirm';
import { Divider, IconButton, ListRow } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Toggle } from '@/components/Toggle';
import { useIsDesktop } from '@/components/WebFrame';
import { askShareLocation } from '@/features/map/actions';
import { formatAgo, formatClock, toE164 } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { callNumber, EMERGENCY_NUMBERS, openWhatsApp, SUPPORT_PHONE } from '@/lib/links';
import { ApiError, api, type EmergencyContact, type GeoPoint } from '@/services/api';
import {
  familyKeys,
  keys,
  useContacts,
  useFamilyMembers,
  usePosition,
  useSelectedVehicle,
} from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore } from '@/store/ui';
import { motion, radius, shadow, space, useTheme } from '@/theme';

const SNAP_POINTS = ['88%'];
/** Mientras el SOS sigue activo, la ubicación del teléfono se reenvía cada 10 s. */
const PING_MS = 10_000;

const mapsLink = (p: GeoPoint) => `https://maps.google.com/?q=${p.lat},${p.lng}`;

/** Ubicación del teléfono sin bloquear el SOS: la última conocida, o una lectura rápida si hay permiso. */
async function phoneLocation(fresh = false): Promise<(GeoPoint & { accuracyM?: number }) | undefined> {
  try {
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status === 'undetermined')
      ({ status } = await Location.requestForegroundPermissionsAsync());
    if (status !== 'granted') return undefined;
    const last = fresh ? null : await Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000 });
    const fix =
      last ??
      (await Promise.race([
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
        new Promise<null>((r) => setTimeout(() => r(null), 4000)),
      ]));
    return fix
      ? {
          lat: fix.coords.latitude,
          lng: fix.coords.longitude,
          accuracyM:
            typeof fix.coords.accuracy === 'number' && Number.isFinite(fix.coords.accuracy)
              ? Math.round(fix.coords.accuracy)
              : undefined,
        }
      : undefined;
  } catch {
    return undefined;
  }
}

function sosMessage(address: string | undefined, vehicle?: GeoPoint, phone?: GeoPoint) {
  return [
    'SOS desde LATGPS. Necesito ayuda.',
    phone ? `Estoy aquí: ${mapsLink(phone)}` : undefined,
    vehicle ? `Vehículo: ${address ? `${address} ` : ''}${mapsLink(vehicle)}` : undefined,
    'Te sigo enviando mi ubicación en vivo por la app LATGPS hasta que diga que estoy bien.',
  ]
    .filter(Boolean)
    .join('\n');
}

/** SMS a todos los contactos a la vez: funciona sin datos y en cualquier teléfono. */
function openSms(contacts: EmergencyContact[], body: string) {
  const to = contacts.map((c) => toE164(c.country, c.phone)).join(',');
  if (!to) return Promise.resolve();
  return Linking.openURL(
    `sms:${to}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(body)}`,
  ).catch(() => undefined);
}

const names = (list: string[]) =>
  list.length <= 1
    ? (list[0] ?? 'tus contactos')
    : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;

/**
 * Mientras haya un SOS propio activo: reenvía la ubicación del teléfono cada 10 s, avisa con
 * vibración cuando alguien de la familia lo ve, y sigue aunque se cierre la hoja.
 */
function useSosPinger() {
  const event = useUiStore((s) => s.activeSos);
  const setActive = useUiStore((s) => s.setActiveSos);
  const id = event?.id;
  const seen = useRef(0);

  useEffect(() => {
    if (!id) return;
    seen.current = 0;
    let stopped = false;
    const tick = async () => {
      const phone = await phoneLocation(true);
      try {
        const next = await api.sos.ping(id, phone);
        if (stopped || useUiStore.getState().activeSos?.id !== id) return;
        if (next.acknowledgedBy.length > seen.current) {
          const fresh = next.acknowledgedBy.slice(seen.current).map((a) => a.name);
          seen.current = next.acknowledgedBy.length;
          haptics.success();
          toast(`${names(fresh)} ${fresh.length > 1 ? 'vieron' : 'vio'} tu SOS`);
        }
        setActive(next);
      } catch {
        // Sin conexión: se reintenta en el próximo ciclo. El SMS ya salió con la ubicación inicial.
      }
    };
    const timer = setInterval(() => void tick(), PING_MS);
    const first = setTimeout(() => void tick(), 3_000);
    return () => {
      stopped = true;
      clearInterval(timer);
      clearTimeout(first);
    };
  }, [id, setActive]);
}

/** Píldora roja fija mientras el SOS está activo y la hoja cerrada: el SOS nunca queda "escondido". */
function ActiveSosPill({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const event = useUiStore((s) => s.activeSos);
  const now = useNow(1000);
  if (!event) return null;
  return (
    <Animated.View
      entering={FadeInDown}
      exiting={FadeOutUp}
      style={[styles.pill, { top: insets.top + space.xs }]}
      pointerEvents="box-none"
    >
      <PressableScale
        onPress={onPress}
        haptic="medium"
        accessibilityRole="button"
        accessibilityLabel="SOS activo. Abrir para ver quién lo vio o cancelarlo"
        style={[styles.pillBody, { backgroundColor: colors.primary }, shadow.soft]}
      >
        <Siren size={18} color={colors.onPrimary} />
        <AppText variant="label" style={{ color: colors.onPrimary }} tabular>
          SOS activo · {formatClock(now - new Date(event.createdAt).getTime())}
        </AppText>
      </PressableScale>
    </Animated.View>
  );
}

/** Hoja del botón central: SOS protegido (mantener 3 s) para avisar a la familia y a los contactos. */
export function SosSheet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const ref = useRef<BottomSheet>(null);
  const open = useUiStore((s) => s.sosOpen);
  const setOpen = useUiStore((s) => s.setSosOpen);
  const sosRequest = useUiStore((s) => s.sosRequest);
  const event = useUiStore((s) => s.activeSos);
  const setEvent = useUiStore((s) => s.setActiveSos);
  const country = useSession((s) => s.session?.user.country ?? 'CL');
  // Un integrante (modo integrante) no tiene vehículos: el SOS va solo con la ubicación de su teléfono.
  const isMember = useSession((s) => s.session?.user.role === 'member');
  const { vehicle: selectedVehicle } = useSelectedVehicle();
  const vehicle = isMember ? undefined : selectedVehicle;
  const { data: position } = usePosition(vehicle?.id);
  const { data: contacts } = useContacts();
  const { data: members } = useFamilyMembers();
  const [notifyFamily, setNotifyFamily] = useState(true);
  const [message, setMessage] = useState('');
  const [cancelling, setCancelling] = useState(false);
  // En Android la hoja cerrada asomaba bajo las pestañas ("¿Necesitas ayuda?" sobre la barra): cerrada
  // del todo queda invisible y sin toques; se muestra apenas empieza a abrirse.
  const [shown, setShown] = useState(false);
  const visible = open || shown;
  const now = useNow(1000);
  // Escritorio (web): la hoja centrada, con el ancho de un teléfono, en vez de cruzar toda la pantalla.
  const desktop = useIsDesktop();
  const { width: windowW, height: windowH } = useWindowDimensions();
  const dialogH = Math.min(720, windowH - space.xl * 2);

  useSosPinger();

  useEffect(() => {
    if (open) ref.current?.snapToIndex(0);
    else ref.current?.close();
  }, [open]);

  const list = contacts ?? [];
  // En modo integrante, "la familia" son los demás (no uno mismo).
  const myId = useSession((s) => s.session?.user.memberId);
  const adminName = useSession((s) =>
    s.session?.user.role === 'member' ? s.session.user.familyAdminName : undefined,
  );
  // Un integrante avisa también a quien administra la familia (no aparece entre los integrantes).
  const family = [
    ...(adminName ? [adminName] : []),
    ...(members ?? []).filter((m) => m.id !== myId).map((m) => m.name),
  ];
  const canSend = list.length > 0 || (notifyFamily && family.length > 0);

  const sendSos = async () => {
    try {
      haptics.heavy();
      const vehicleAt = position ? { lat: position.lat, lng: position.lng } : undefined;
      const phoneAt = await phoneLocation();
      // El backend avisa a los contactos y a la familia; además abrimos el SMS con las ubicaciones como respaldo.
      const ev = await api.sos.trigger({
        vehicleId: vehicle?.id,
        vehicle: vehicleAt,
        phone: phoneAt,
        accuracyM: phoneAt?.accuracyM,
        message: 'Necesito ayuda',
        notifyFamily,
      });
      const body = sosMessage(position?.address, vehicleAt, phoneAt);
      setEvent(ev);
      setMessage(body);
      void qc.invalidateQueries({ queryKey: keys.sos });
      void qc.invalidateQueries({ queryKey: familyKeys.alerts });
      await openSms(list, body);
    } catch (err) {
      haptics.error();
      toast(
        err instanceof ApiError ? err.message : 'No pudimos enviar el SOS. Llama directamente a emergencias.',
        'error',
      );
    }
  };

  const sendRef = useRef(sendSos);
  sendRef.current = sendSos;
  useEffect(() => {
    if (!sosRequest) return;
    void sendRef.current();
  }, [sosRequest]);

  const cancelSos = async () => {
    if (!event) return;
    setCancelling(true);
    try {
      await api.sos.cancel(event.id);
      void qc.invalidateQueries({ queryKey: keys.sos });
      haptics.success();
      toast('Cerramos el SOS en este teléfono. El aviso ya quedó en la familia');
      await openSms(list, 'Estoy bien. Pueden cancelar la alerta SOS de LATGPS.');
      setEvent(undefined);
      setOpen(false);
    } catch {
      toast('No pudimos cancelar la alerta. Inténtalo de nuevo.', 'error');
    } finally {
      setCancelling(false);
    }
  };

  // Cancelar pide confirmación: un toque accidental no debe apagar un SOS real.
  const confirmCancel = () =>
    confirmAction({
      title: '¿Estás bien?',
      message: 'Dejaremos de enviar tu ubicación y avisaremos a todos que estás bien.',
      cancelLabel: 'Seguir con el SOS',
      confirmLabel: 'Sí, estoy bien',
      destructive: true,
      onConfirm: () => void cancelSos(),
    });

  const goToContacts = () => {
    setOpen(false);
    router.push('/emergency-contacts');
  };

  const goToFamily = () => {
    setOpen(false);
    router.push('/family');
  };

  const everyone = [...list.map((c) => c.name), ...(notifyFamily ? family : [])];
  const notifiedAll = event ? [...event.familyNotified, ...event.notified] : [];
  const acked = new Set(event?.acknowledgedBy.map((a) => a.name));

  return (
    <>
      {!open && <ActiveSosPill onPress={() => setOpen(true)} />}
      {/* BottomSheet (no BottomSheetModal): el modal no se presentaba en iOS con Expo Go, y esta es la misma
          hoja que ya funciona en el mapa. Se monta cerrada (index -1) encima de las pestañas. */}
      <BottomSheet
        ref={ref}
        index={-1}
        // Escritorio: ventana centrada (alto fijo, separada del borde) en vez de hoja que sube desde abajo.
        snapPoints={desktop ? [dialogH] : SNAP_POINTS}
        detached={desktop}
        bottomInset={desktop ? Math.max(space.lg, (windowH - dialogH) / 2) : 0}
        handleComponent={desktop ? null : undefined}
        enableDynamicSizing={false}
        enablePanDownToClose={!desktop}
        // Cerrar la hoja NO cancela el SOS: sigue activo y enviando la ubicación (píldora roja arriba).
        onAnimate={(_from, to) => {
          if (to >= 0) setShown(true);
        }}
        onChange={(i) => {
          if (i !== -1) return;
          setOpen(false);
          setShown(false);
        }}
        // Solo con la hoja abierta: en web el fondo cerrado igual tapaba toda la pantalla y bloqueaba los toques.
        backdropComponent={
          open
            ? (p) => (
                <BottomSheetBackdrop
                  {...p}
                  appearsOnIndex={0}
                  disappearsOnIndex={-1}
                  pressBehavior="close"
                />
              )
            : undefined
        }
        backgroundStyle={{ backgroundColor: colors.surface, borderRadius: radius.lg }}
        handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
        animationConfigs={motion.sheet}
        style={[
          desktop ? { marginHorizontal: Math.max(0, (windowW - 520) / 2) } : undefined,
          !visible && styles.closed,
        ]}
        containerStyle={visible ? undefined : styles.closed}
      >
        <BottomSheetScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
        >
          <View style={styles.titleRow}>
            <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
              {event ? 'SOS activo' : '¿Necesitas ayuda?'}
            </AppText>
            {/* Escritorio: sin gesto de arrastre, se cierra con la X (o tocando fuera). Cerrar no cancela el SOS. */}
            {desktop && (
              <IconButton icon={X} label="Cerrar" size={40} onPress={() => setOpen(false)} />
            )}
          </View>

          <View style={styles.sosArea}>
            {event ? (
              <View style={{ alignItems: 'center', gap: space.sm, alignSelf: 'stretch' }}>
                <Animated.View
                  entering={ZoomIn.springify()}
                  style={[styles.sentBadge, { backgroundColor: colors.dangerSoft }]}
                >
                  <Siren size={44} color={colors.primaryText} />
                </Animated.View>
                <AppText variant="headline" center accessibilityLiveRegion="assertive">
                  Avisamos a {names(notifiedAll)}
                </AppText>
                <View style={styles.liveRow}>
                  <Radio size={16} color={colors.primaryText} />
                  <AppText variant="label" style={{ color: colors.primaryText }} tabular>
                    Ubicación en vivo · {formatClock(now - new Date(event.createdAt).getTime())}
                    {event.locationUpdates > 0 ? ` · ${event.locationUpdates} envíos` : ''}
                  </AppText>
                </View>

                {event.escalated && (
                  <View style={[styles.notice, { backgroundColor: colors.warningSoft }]}>
                    <ShieldAlert size={18} color={colors.warningText} />
                    <AppText variant="label" style={{ color: colors.warningText, flex: 1 }}>
                      Nadie respondió en 2 minutos: derivamos tu SOS a la central LATGPS, que te va
                      a llamar.
                    </AppText>
                  </View>
                )}

                {event.familyNotified.length > 0 && (
                  <View
                    style={[styles.ackList, { borderColor: colors.border }]}
                    accessibilityLabel="Quién vio tu SOS"
                  >
                    {event.familyNotified.map((n) => {
                      const a = event.acknowledgedBy.find((x) => x.name === n);
                      return (
                        <View key={n} style={styles.ackRow}>
                          {acked.has(n) ? (
                            <CircleCheck size={18} color={colors.successText} />
                          ) : (
                            <Clock size={18} color={colors.textMuted} />
                          )}
                          <AppText variant="label" style={{ flex: 1 }}>
                            {n}
                          </AppText>
                          <AppText variant="caption" color={a ? 'successText' : 'textMuted'}>
                            {a ? `Lo vio ${formatAgo(a.at, now)}` : 'Avisado'}
                          </AppText>
                        </View>
                      );
                    })}
                  </View>
                )}

                {list.map((c) => (
                  <ListRow
                    key={c.id}
                    icon={MessageCircle}
                    title={`Enviar por WhatsApp a ${c.name}`}
                    onPress={() =>
                      void openWhatsApp(
                        message || sosMessage(undefined, event.vehicle, event.phone),
                        toE164(c.country, c.phone).replace('+', ''),
                      )
                    }
                  />
                ))}
                <View style={{ alignSelf: 'stretch', marginTop: space.sm }}>
                  <Button
                    label="Estoy bien, cancelar alerta"
                    variant="secondary"
                    loading={cancelling}
                    onPress={confirmCancel}
                  />
                </View>
              </View>
            ) : canSend ? (
              <View style={{ alignItems: 'center', alignSelf: 'stretch', gap: space.lg }}>
                <HoldToConfirm
                  durationMs={motion.holdSos}
                  onConfirm={() => void sendSos()}
                  hint={`SOS – Mantén presionado 3 s para avisar a ${names(everyone)}`}
                  accessibilityLabel={
                    family.length
                      ? 'Enviar SOS a mi familia y a mis contactos de emergencia'
                      : 'Enviar SOS a mis contactos de emergencia'
                  }
                  showCountdown
                >
                  <Siren size={40} color="#fff" />
                  <AppText variant="title" style={{ color: '#fff' }}>
                    SOS
                  </AppText>
                </HoldToConfirm>
                {family.length > 0 && (
                  <View style={[styles.familyToggle, { backgroundColor: colors.surfaceAlt }]}>
                    <UsersRound size={20} color={colors.text} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="label">Avisar también a mi familia</AppText>
                      <AppText variant="caption" color="textMuted">
                        {names(family)}: notificación urgente con tu ubicación
                      </AppText>
                    </View>
                    <Toggle
                      value={notifyFamily}
                      onChange={setNotifyFamily}
                      label="Avisar también a mi familia"
                    />
                  </View>
                )}
                <AppText variant="caption" color="textMuted" center>
                  Enviamos tu ubicación al instante y la seguimos actualizando cada 10 segundos
                  hasta que digas que estás bien.
                </AppText>
              </View>
            ) : (
              <View style={{ alignSelf: 'stretch', gap: space.sm }}>
                <AppText variant="headline" center>
                  Agrega al menos un contacto
                </AppText>
                <AppText color="textMuted" center>
                  El SOS les envía tu ubicación por SMS o WhatsApp. Sin contactos ni familia no hay
                  a quién avisar.
                </AppText>
                <ListRow
                  icon={UsersRound}
                  title="Ir a Cuenta › Contactos de emergencia"
                  onPress={goToContacts}
                />
                <ListRow icon={UsersRound} title="Ir a Mi familia" onPress={goToFamily} />
              </View>
            )}
          </View>

          {EMERGENCY_NUMBERS[country].map((n) => (
            <View key={n.number}>
              <ListRow
                icon={Phone}
                title={`Llamar a ${n.label} (${n.number})`}
                danger
                onPress={() => void callNumber(n.number)}
              />
              <Divider />
            </View>
          ))}
          <ListRow
            icon={Headset}
            title="Llamar a la central LATGPS"
            subtitle="+56 9 4467 7659"
            onPress={() => void callNumber(SUPPORT_PHONE)}
          />
          <Divider />
          {vehicle && (
            <ListRow
              icon={Share2}
              title="Compartir ubicación en vivo"
              subtitle="Enlace temporal que expira solo"
              onPress={() => askShareLocation(vehicle)}
            />
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  closed: { opacity: 0, pointerEvents: 'none' },
  content:{ paddingHorizontal: space.lg, gap: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.xs },
  sosArea: { alignItems: 'center', paddingVertical: space.xl },
  sentBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  notice: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.md,
    alignSelf: 'stretch',
  },
  ackList: {
    alignSelf: 'stretch',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  ackRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 40 },
  familyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    alignSelf: 'stretch',
  },
  pill: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pillBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
  },
});
