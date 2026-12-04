import { useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Car,
  HeartPulse,
  LogOut,
  MapPinOff,
  Share2,
  ShieldCheck,
  Siren,
} from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card, Divider, ListRow, SectionTitle } from '@/components/primitives';
import { Logotipo } from '@/components/Logo';
import { PressableScale } from '@/components/PressableScale';
import { Toggle } from '@/components/Toggle';
import { ArrivalWatchCard } from '@/features/family/ArrivalWatchCard';
import { MemberAvatar } from '@/features/family/MapFamily';
import { BACKGROUND_SUPPORTED, useLocationSharing } from '@/features/family/locationSharing';
import {
  emergencyContactsFor,
  askEmergencyPdf,
  shareEmergencyText,
} from '@/features/family/shareEmergencyCard';
import { SosSheet } from '@/features/sos/SosSheet';
import { RELATION_LABEL } from '@/lib/family';
import { formatAgo, formatTime } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { api, ApiError, type CheckIn } from '@/services/api';
import {
  memberKeys,
  useFamilyMembers,
  useMyCheckIns,
  useMyMember,
  useMyOnTheWay,
} from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore } from '@/store/ui';
import { radius, shadow, space, useTheme } from '@/theme';

/**
 * Inicio del integrante (quien se unió con una invitación): comparte su ubicación con la familia,
 * responde "¿Estás bien?", tiene el SOS a mano y ve siempre quién lo ve. Sin vehículos ni ajustes.
 */
export default function MemberHome() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const now = useNow(15_000);
  const user = useSession((s) => s.session?.user);
  const signOut = useSession((s) => s.signOut);
  const setSosOpen = useUiStore((s) => s.setSosOpen);
  const { data: me } = useMyMember();
  const { data: family } = useFamilyMembers();
  const { data: checkIns } = useMyCheckIns();
  const { data: onTheWay } = useMyOnTheWay();
  const [paused, setPaused] = useState(false);
  const { mode, lastSent } = useLocationSharing(!paused);
  const locked = !!me?.controls.lockSharing;
  const admin = user?.familyAdminName ?? 'Tu familia';
  // Quien administra la familia: primero en "a quién llamar" de la ficha (si dejó su celular).
  const holder = {
    name: admin,
    country: user?.country ?? 'CL',
    phone: user?.familyAdminPhone,
  } as const;
  const viewers = [
    admin,
    ...(family ?? []).filter((m) => m.id !== user?.memberId).map((m) => m.name),
  ];

  const togglePause = async (value: boolean) => {
    try {
      await api.family.setSharingPaused(value);
      setPaused(value);
      toast(
        value ? 'Pausaste tu ubicación. Tu familia lo verá.' : 'Volviste a compartir tu ubicación',
      );
    } catch (e) {
      toast(
        e instanceof ApiError ? e.message : 'No pudimos cambiarlo. Inténtalo de nuevo.',
        'error',
      );
    }
  };

  const answer = async (c: CheckIn, status: 'ok' | 'help') => {
    try {
      await api.family.answerCheckIn(c.id, status);
      void qc.invalidateQueries({ queryKey: memberKeys.myCheckIns });
      if (status === 'ok') {
        haptics.success();
        toast(`Le avisamos a ${admin} que estás bien`);
      } else {
        haptics.error();
        toast(`Le avisamos a ${admin} que necesitas ayuda`, 'error');
      }
    } catch (e) {
      toast(
        e instanceof ApiError ? e.message : 'No pudimos enviar tu respuesta. Inténtalo de nuevo.',
        'error',
      );
    }
  };

  const sharingOk = !paused && mode !== 'denied';
  const statusText = paused
    ? 'Pausaste tu ubicación'
    : mode === 'denied'
      ? Platform.OS === 'web'
        ? 'Permite la ubicación en tu navegador para compartirla'
        : 'Falta el permiso de ubicación'
      : mode === 'background'
        ? 'Compartiendo tu ubicación, también con la app cerrada'
        : 'Compartiendo tu ubicación mientras la app está abierta';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + space.md,
          paddingBottom: insets.bottom + space.xxl,
          paddingHorizontal: space.lg,
        }}
      >
        <View style={styles.head}>
          <Logotipo width={96} variant={scheme === 'dark' ? 'negativa' : 'principal'} />
        </View>
        <AppText variant="display" accessibilityRole="header">
          Hola, {user?.name ?? ''}
        </AppText>
        <AppText color="textMuted">Familia de {admin}</AppText>

        {/* "Voy en camino": alguien de la familia viene a buscarte con la ruta guiada. */}
        {onTheWay?.map((o) => (
          <View
            key={o.id}
            style={[styles.onTheWay, { backgroundColor: colors.successSoft }]}
            accessible
            accessibilityLiveRegion="polite"
            accessibilityLabel={`${o.byName} va en camino a buscarte, llega a las ${formatTime(o.eta)}`}
          >
            <Car size={26} color={colors.successText} />
            <View style={{ flex: 1 }}>
              <AppText variant="headline" style={{ color: colors.successText }}>
                {o.byName} va en camino
              </AppText>
              <AppText variant="body" color="successText" tabular>
                Llega a las {formatTime(o.eta)}
              </AppText>
            </View>
          </View>
        ))}

        {checkIns?.map((c) => (
          <Card key={c.id} style={[styles.checkIn, { borderColor: colors.primary }]}>
            <View style={styles.row}>
              <HeartPulse size={22} color={colors.primaryText} />
              <AppText variant="headline" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                {`${c.fromName ?? admin} te pregunta: ${c.message?.trim() || '¿Estás bien?'}`}
              </AppText>
            </View>
            <View style={styles.row}>
              <Button
                label="Estoy bien"
                size="md"
                style={{ flex: 1 }}
                onPress={() => void answer(c, 'ok')}
              />
              <Button
                label="Necesito ayuda"
                size="md"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => void answer(c, 'help')}
              />
            </View>
          </Card>
        ))}

        <Card
          style={[
            styles.status,
            {
              backgroundColor: sharingOk ? colors.successSoft : colors.warningSoft,
              borderColor: 'transparent',
            },
          ]}
        >
          {sharingOk ? (
            <ShieldCheck size={28} color={colors.successText} />
          ) : (
            <MapPinOff size={28} color={colors.warningText} />
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <AppText
              variant="label"
              style={{ color: sharingOk ? colors.successText : colors.warningText }}
            >
              {statusText}
            </AppText>
            {sharingOk && lastSent && (
              <AppText variant="caption" color="textMuted">
                Último envío {formatAgo(new Date(lastSent).toISOString(), now)}
              </AppText>
            )}
            {mode === 'foreground' && !BACKGROUND_SUPPORTED && !paused && (
              <AppText variant="caption" color="textMuted">
                Con la app de la tienda se comparte también con la app cerrada.
              </AppText>
            )}
          </View>
        </Card>
        {mode === 'denied' && !paused && Platform.OS !== 'web' && (
          <Button
            label="Abrir Ajustes para dar el permiso"
            variant="secondary"
            size="md"
            onPress={() => void Linking.openSettings()}
            style={{ marginTop: space.sm }}
          />
        )}

        <PressableScale
          onPress={() => setSosOpen(true)}
          haptic="medium"
          accessibilityRole="button"
          accessibilityLabel="SOS. Abre el botón de emergencia para avisar a tu familia"
          style={[styles.sos, { backgroundColor: colors.primary }, shadow.lifted]}
        >
          <Siren size={28} color={colors.onPrimary} />
          <AppText variant="title" style={{ color: colors.onPrimary }}>
            SOS
          </AppText>
        </PressableScale>
        <AppText variant="caption" color="textMuted" center style={{ marginTop: space.xs }}>
          Avisa a toda tu familia con tu ubicación.
        </AppText>

        {me && (
          <>
            <SectionTitle>Voy en camino</SectionTitle>
            <ArrivalWatchCard member={me} self />
            <AppText variant="caption" color="textMuted" style={{ marginTop: space.xs }}>
              Si algo pasa en el camino, tu familia se entera aunque no alcances a apretar el SOS.
            </AppText>
          </>
        )}

        <SectionTitle>Quién ve tu ubicación</SectionTitle>
        <Card style={{ gap: space.md }}>
          {viewers.map((n, i) => {
            const m = family?.find((x) => x.name === n);
            return (
              <View key={`${n}${i}`} style={styles.row}>
                <MemberAvatar member={{ name: n, color: m?.color ?? colors.primary }} size={36} />
                <AppText variant="label" style={{ flex: 1 }}>
                  {n}
                  {m ? (
                    <AppText
                      variant="caption"
                      color="textMuted"
                    >{` · ${RELATION_LABEL[m.relation]}`}</AppText>
                  ) : null}
                  {i === 0 ? (
                    <AppText variant="caption" color="textMuted">
                      {' · administra la familia'}
                    </AppText>
                  ) : null}
                </AppText>
              </View>
            );
          })}
        </Card>

        {me && (
          <>
            <SectionTitle>Mi ficha de emergencia</SectionTitle>
            <Card style={{ paddingVertical: space.xs }}>
              <ListRow
                icon={Share2}
                title="Compartir mi ficha"
                subtitle="Alergias, enfermedades y a quién llamar, por WhatsApp o SMS."
                onPress={() =>
                  void shareEmergencyText(me, emergencyContactsFor(me, family ?? [], holder))
                    .then(
                      (r) =>
                        r === 'copied' && toast('Ficha copiada: pégala en WhatsApp o en un correo'),
                    )
                    .catch(() => undefined)
                }
              />
              <Divider />
              <ListRow
                icon={FileText}
                title="Ficha en PDF"
                subtitle="Para descargar o imprimir y llevar en la mochila."
                onPress={() => askEmergencyPdf(me, emergencyContactsFor(me, family ?? [], holder))}
              />
            </Card>
            <AppText variant="caption" color="textMuted" style={{ marginTop: space.xs }}>
              Los datos los completa {admin}.
            </AppText>
          </>
        )}

        <SectionTitle>Tu ubicación</SectionTitle>
        <Card style={{ paddingVertical: space.xs }}>
          <ListRow
            title="Pausar mi ubicación"
            subtitle={
              locked ? 'Tu familia pidió que no la pauses.' : 'Tu familia verá que la pausaste.'
            }
            right={
              <Toggle
                value={paused}
                onChange={(v) => void togglePause(v)}
                label="Pausar mi ubicación"
                disabled={locked}
              />
            }
          />
          <Divider />
          <ListRow
            icon={LogOut}
            title="Salir de esta cuenta"
            danger
            onPress={() => {
              // Como en Cuenta: sin datos de esta sesión en memoria para la próxima cuenta.
              qc.clear();
              void signOut();
            }}
          />
        </Card>
      </ScrollView>
      <SosSheet />
    </View>
  );
}

const styles = StyleSheet.create({
  onTheWay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
  },
  head: { marginBottom: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  checkIn: { marginTop: space.lg, gap: space.md, borderWidth: 1.5 },
  status: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  sos: {
    marginTop: space.xl,
    height: 88,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
});
