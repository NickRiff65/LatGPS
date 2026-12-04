import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  Bell,
  CalendarClock,
  ChevronRight,
  Car,
  CircleHelp,
  FileText,
  Fingerprint,
  Hexagon,
  KeyRound,
  Phone,
  LogOut,
  MessageCircle,
  Palette,
  Satellite,
  ShieldCheck,
  UsersRound,
  Wrench,
  House,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Isotipo } from '@/components/Logo';
import { Divider, ListRow, SectionTitle, Segmented } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { authenticate, biometricKind, biometricLabel } from '@/features/auth/biometrics';
import { confirmAction } from '@/lib/confirm';
import { selectGpscontrolCompany } from '@/services/api/gpscontrolAdapter';
import { COUNTRIES, daysLeft, formatPhone } from '@/lib/format';
import { LEGAL_URLS, openWhatsApp } from '@/lib/links';
import { PLAN_INFO } from '@/lib/plans';
import { usePhoneTelemetry } from '@/features/gpscontrol/phoneTelemetry';
import { useNow } from '@/lib/hooks';
import { api, API_MODE } from '@/services/api';
import { useCurrentPlan, useFamilyEnabled } from '@/services/queries';
import { useSession } from '@/store/session';
import { toast, useUiStore, type ThemePref } from '@/store/ui';
import { palette, radius, space, useTheme } from '@/theme';

export default function Account() {
  const { colors, scheme } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const user = useSession((s) => s.session?.user);
  const signOut = useSession((s) => s.signOut);
  const themePref = useUiStore((s) => s.themePref);
  const setThemePref = useUiStore((s) => s.setThemePref);
  const biometricEnabled = useUiStore((s) => s.biometricEnabled);
  const setBiometricEnabled = useUiStore((s) => s.setBiometricEnabled);
  const [bio, setBio] = useState<'face' | 'fingerprint' | null>(null);

  useEffect(() => {
    void biometricKind().then(setBio);
  }, []);

  const plan = PLAN_INFO[useCurrentPlan()];
  const onPlan = palette.neutral[0];
  const familyOn = useFamilyEnabled();
  const left = user ? daysLeft(user.planExpiresAt) : 0;

  return (
    <Screen title="Cuenta">
      <PressableScale
        onPress={() => router.push('/profile')}
        accessibilityRole="button"
        accessibilityLabel={`${user?.name ?? 'Tu perfil'}. Ver mis datos`}
        style={styles.profile}
      >
        <View style={[styles.avatar, { backgroundColor: colors.text }]}>
          <AppText variant="title" style={{ color: colors.bg }}>
            {user?.name.charAt(0) ?? 'L'}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="headline">{user?.name}</AppText>
          <AppText color="textMuted" numberOfLines={1}>
            {user?.companyName ? `${user.companyName} · ${user.email}` : user?.email}
          </AppText>
          <AppText variant="caption" style={{ color: colors.primaryText }}>
            Ver mis datos
          </AppText>
        </View>
        <ChevronRight size={20} color={colors.textMuted} />
      </PressableScale>

      {/* Siempre oscura (también con el tema oscuro, un tono más claro que el fondo y con borde). */}
      <View
        style={[
          styles.plan,
          {
            backgroundColor: scheme === 'dark' ? palette.neutral[800] : palette.neutral[900],
            borderColor: scheme === 'dark' ? palette.neutral[700] : palette.neutral[900],
          },
        ]}
      >
        <View style={styles.planTop}>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" style={{ color: onPlan, opacity: 0.7 }}>
              TU PLAN
            </AppText>
            <AppText variant="title" style={{ color: onPlan }}>
              {plan.name}
            </AppText>
          </View>
          <Isotipo size={44} variant="negativa" />
        </View>
        <AppText style={{ color: onPlan, opacity: 0.85 }}>{plan.tagline}</AppText>
        <View style={[styles.bar, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
          <View
            style={[
              styles.barFill,
              { width: `${Math.min(100, (left / 365) * 100)}%`, backgroundColor: colors.primary },
            ]}
          />
        </View>
        <AppText variant="label" style={{ color: onPlan }} tabular>
          {left} días de servicio restantes
        </AppText>
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
          <Button
            label="Renovar o cotizar"
            size="md"
            onPress={() => void openWhatsApp(`Hola, quiero renovar mi ${plan.name}.`)}
            style={{ flex: 1 }}
          />
          <Button
            label="Ver plan"
            size="md"
            variant="secondary"
            onPress={() => router.push('/plan')}
          />
        </View>
      </View>

      {(user?.companies?.length ?? 0) > 1 && (
        <>
          <SectionTitle>Empresa</SectionTitle>
          {user?.companies?.map((company, index) => (
            <View key={company.id}>
              {index > 0 && <Divider />}
              <ListRow
                icon={Car}
                title={company.name}
                subtitle={company.id === user.companyId ? 'Empresa activa' : 'Tocar para ver esta empresa'}
                onPress={
                  company.id === user.companyId
                    ? undefined
                    : () =>
                        confirmAction({
                          title: company.name,
                          message: 'Vas a ver los vehículos y la familia de esta empresa.',
                          confirmLabel: 'Cambiar',
                          onConfirm: () => {
                            void selectGpscontrolCompany(company.id)
                              .then(() => {
                                void qc.invalidateQueries();
                                toast(`Ahora ves ${company.name}`);
                              })
                              .catch((e: unknown) =>
                                toast(e instanceof Error ? e.message : 'No pudimos cambiar de empresa.', 'error'),
                              );
                          },
                        })
                }
              />
            </View>
          ))}
        </>
      )}

      <SectionTitle>Mis cosas</SectionTitle>
      <ListRow
        icon={Phone}
        title="Mi celular"
        subtitle={
          user?.phone
            ? `${COUNTRIES[user.country].dial} ${formatPhone(user.country, user.phone)}`
            : familyOn
              ? 'Agrégalo para que la ficha de tu familia diga a quién llamar'
              : 'Para que podamos contactarte'
        }
        onPress={() => router.push('/my-phone')}
      />
      <Divider />
      <ListRow
        icon={House}
        title="Mi familia"
        subtitle="Ubicación, zonas seguras y control parental"
        onPress={() => router.push('/family')}
      />
      <Divider />
      <ListRow
        icon={ShieldCheck}
        title="Zonas seguras"
        subtitle="Casa, colegio y trabajo de la familia"
        onPress={() => router.push('/safe-zones')}
      />
      <Divider />
      <ListRow
        icon={Hexagon}
        title="Geocercas"
        subtitle="Zonas del vehículo: aviso al entrar o salir"
        onPress={() => router.push('/geofences')}
      />
      <Divider />
      <ListRow
        icon={Car}
        title="Vehículos"
        subtitle="Nombre, ícono y color"
        onPress={() => router.push('/vehicles')}
      />
      <Divider />
      <ListRow
        icon={UsersRound}
        title="Contactos de emergencia"
        subtitle="A quién avisa el SOS"
        onPress={() => router.push('/emergency-contacts')}
      />
      <Divider />
      <ListRow
        icon={Wrench}
        title="Mantenimiento por kilometraje"
        subtitle="Aceite, neumáticos y frenos según los km del GPS"
        onPress={() => router.push('/maintenance')}
      />
      <Divider />
      <ListRow
        icon={CalendarClock}
        title="Recordatorios de vencimientos"
        subtitle="Permiso de circulación, SOAP, revisión técnica, licencia"
        onPress={() => router.push('/reminders')}
      />
      <Divider />
      <ListRow
        icon={Bell}
        title="Notificaciones"
        subtitle="Alertas y canales"
        onPress={() => router.push('/alert-settings')}
      />

      {API_MODE === 'gpscontrol' && <GpscontrolStatus />}

      <SectionTitle>Apariencia</SectionTitle>
      <View style={styles.inline}>
        <Palette size={20} color={colors.textMuted} />
        <View style={{ flex: 1 }}>
          <Segmented<ThemePref>
            value={themePref}
            onChange={setThemePref}
            options={[
              { value: 'system', label: 'Sistema' },
              { value: 'light', label: 'Claro' },
              { value: 'dark', label: 'Oscuro' },
            ]}
          />
        </View>
      </View>

      <SectionTitle>Seguridad</SectionTitle>
      {bio && (
        <>
          <ListRow
            icon={Fingerprint}
            title={`Ingresar con ${biometricLabel(bio)}`}
            subtitle="Te lo pedimos cada vez que abres la app"
            right={
              <Toggle
                label={`Ingresar con ${biometricLabel(bio)}`}
                value={biometricEnabled}
                onChange={async (v) => {
                  if (v && !(await authenticate('Activa el ingreso biométrico'))) return;
                  setBiometricEnabled(v);
                }}
              />
            }
          />
          <Divider />
        </>
      )}
      <ListRow
        icon={KeyRound}
        title="Cambiar contraseña"
        subtitle="Te enviamos un enlace a tu correo"
        onPress={async () => {
          if (!user) return;
          await api.auth.requestPasswordReset(user.email);
          toast(`Te enviamos un enlace a ${user.email}`, 'info');
        }}
      />

      <SectionTitle>Ayuda</SectionTitle>
      <ListRow
        icon={MessageCircle}
        title="Escríbenos por WhatsApp"
        subtitle="+56 9 4467 7659"
        onPress={() => void openWhatsApp('Hola, necesito ayuda con la app LATGPS.')}
      />
      <Divider />
      <ListRow
        icon={CircleHelp}
        title="Preguntas frecuentes"
        onPress={() => void Linking.openURL(LEGAL_URLS.faq)}
      />
      <Divider />
      <ListRow
        icon={FileText}
        title="Términos de uso"
        onPress={() => void Linking.openURL(LEGAL_URLS.terms)}
      />
      <Divider />
      <ListRow
        icon={ShieldCheck}
        title="Política de privacidad"
        onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}
      />

      <View style={{ marginTop: space.xl }}>
        <ListRow
          icon={LogOut}
          title="Cerrar sesión"
          danger
          onPress={() =>
            confirmAction({
              title: '¿Cerrar sesión?',
              message:
                'Dejarás de ver tus vehículos en este dispositivo hasta que vuelvas a ingresar. Las alertas por WhatsApp y correo siguen activas.',
              confirmLabel: 'Cerrar sesión',
              destructive: true,
              onConfirm: async () => {
                await api.auth.logout().catch(() => undefined);
                qc.clear();
                await signOut();
              },
            })
          }
        />
      </View>
      <AppText variant="caption" color="textMuted" center style={{ marginTop: space.xl }}>
        LATGPS · Powered by GPSCONTROL
      </AppText>
    </Screen>
  );
}

/** Ubicación de quien tiene la sesión abierta: se manda al portal cada 15 s. */
function GpscontrolStatus() {
  const { lastSentAt, lastError, sent } = usePhoneTelemetry();
  const now = useNow(5000);
  const ago = lastSentAt ? Math.max(0, Math.round((now - lastSentAt) / 1000)) : undefined;
  return (
    <>
      <SectionTitle>Tu ubicación</SectionTitle>
      <ListRow
        icon={Satellite}
        title="Posición de esta sesión"
        subtitle={
          lastError
            ? lastError
            : ago !== undefined
              ? `Enviada al portal hace ${ago} s · ${sent} envíos`
              : 'Esperando la primera ubicación'
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plan: {
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  planTop: { flexDirection: 'row', alignItems: 'center' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: space.sm },
  barFill: { height: 6, borderRadius: 3 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
