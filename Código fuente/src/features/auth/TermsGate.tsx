import { HeartPulse, MapPin, ShieldAlert, Users } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Isotipo } from '@/components/Logo';
import { Card, ListRow } from '@/components/primitives';
import { Toggle } from '@/components/Toggle';
import { useIsDesktop } from '@/components/WebFrame';
import { haptics } from '@/lib/haptics';
import { TERMS_VERSION } from '@/lib/legal';
import { EMERGENCY_NUMBERS } from '@/lib/links';
import { api } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { space, useTheme } from '@/theme';
import { LegalAccordion } from './LegalAccordion';

/**
 * Antes de usar la app (y cada vez que cambian los Términos): resumen de lo importante y aceptación
 * expresa. Quien administra declara además que solo rastrea vehículos propios o autorizados y a
 * personas que lo saben (o de quienes es tutor). Tapa toda la app hasta aceptar; se puede cerrar sesión.
 */
export function TermsGate() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const desktop = useIsDesktop();
  const user = useSession((s) => s.session?.user);
  const updateUser = useSession((s) => s.updateUser);
  const signOut = useSession((s) => s.signOut);
  const member = user?.role === 'member';
  const nums = EMERGENCY_NUMBERS[user?.country ?? 'CL'].map((n) => n.number);
  const sosNumbers =
    nums.length > 1 ? `${nums.slice(0, -1).join(', ')} o ${nums[nums.length - 1]}` : nums[0];
  const updated = !!user?.termsVersion;
  const [terms, setTerms] = useState(false);
  const [lawful, setLawful] = useState(member);
  const [saving, setSaving] = useState(false);

  const accept = async () => {
    setSaving(true);
    try {
      const u = await api.account.acceptTerms(TERMS_VERSION);
      haptics.success();
      await updateUser({ termsVersion: u.termsVersion ?? TERMS_VERSION });
    } catch {
      toast('No pudimos guardar tu aceptación. Revisa tu conexión e inténtalo de nuevo.', 'error');
      setSaving(false);
    }
  };

  const points = member
    ? [
        {
          icon: MapPin,
          title: 'Tu ubicación se comparte con tu familia',
          body: `La ven ${user?.familyAdminName ?? 'quien administra la familia'} y los demás administradores, para cuidarte.`,
        },
        {
          icon: ShieldAlert,
          title: 'El SOS no reemplaza a emergencias',
          body: `Avisa a tu familia, pero si estás en peligro llama al ${sosNumbers}.`,
        },
      ]
    : [
        {
          icon: Users,
          title: 'Solo con permiso',
          body: 'Vehículos tuyos o autorizados, y personas que lo saben o de quienes eres tutor.',
        },
        {
          icon: MapPin,
          title: 'La ubicación puede fallar',
          body: 'Depende de la señal del equipo y del teléfono: puede haber demoras o errores.',
        },
        {
          icon: ShieldAlert,
          title: 'El SOS no reemplaza a emergencias',
          body: `Avisa a tu familia y contactos, pero si hay peligro llama al ${sosNumbers}.`,
        },
        {
          icon: HeartPulse,
          title: 'Datos de salud protegidos',
          body: 'Las fichas solo las ven quienes administran la familia, y en un SOS.',
        },
      ];

  const canAccept = terms && lawful;

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]}
      accessibilityViewIsModal
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl },
          desktop && styles.column,
        ]}
      >
        <Isotipo size={48} variant={scheme === 'dark' ? 'negativa' : 'principal'} />
        <AppText variant="display" accessibilityRole="header" style={{ marginTop: space.lg }}>
          {updated ? 'Actualizamos los Términos' : 'Antes de empezar'}
        </AppText>
        <AppText color="textMuted" style={{ marginTop: space.xs }}>
          {updated
            ? 'Revisa los cambios y acéptalos para seguir usando LATGPS.'
            : 'Lo más importante de los Términos de uso y la Política de privacidad, en simple.'}
        </AppText>

        <Card style={{ marginTop: space.lg, paddingVertical: space.xs }}>
          {points.map((p) => (
            <ListRow key={p.title} icon={p.icon} title={p.title} subtitle={p.body} />
          ))}
        </Card>

        <AppText variant="label" style={{ marginTop: space.xl, marginBottom: space.sm }}>
          Léelos completos
        </AppText>
        <LegalAccordion />

        <Card style={{ gap: space.md, marginTop: space.lg }}>
          <View style={styles.check}>
            <AppText style={{ flex: 1 }}>
              Leí y acepto los Términos de uso y la Política de privacidad.
            </AppText>
            <Toggle
              value={terms}
              onChange={setTerms}
              label="Acepto los Términos de uso y la Política de privacidad"
            />
          </View>
          {!member && (
            <View style={styles.check}>
              <AppText style={{ flex: 1 }}>
                Solo rastrearé vehículos propios o autorizados y a personas que lo saben, o de
                quienes soy tutor.
              </AppText>
              <Toggle
                value={lawful}
                onChange={setLawful}
                label="Solo rastrearé vehículos autorizados y personas que lo saben"
              />
            </View>
          )}
        </Card>

        <Button
          label="Aceptar y continuar"
          onPress={() => void accept()}
          disabled={!canAccept}
          loading={saving}
          style={{ marginTop: space.lg }}
        />
        <Button
          label="Cerrar sesión"
          variant="ghost"
          size="md"
          onPress={() => void signOut()}
          style={{ marginTop: space.sm }}
        />
        <AppText variant="caption" color="textMuted" center style={{ marginTop: space.sm }}>
          {`Versión del ${TERMS_VERSION.split('-').reverse().join('-')}`}
        </AppText>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
