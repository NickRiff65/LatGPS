import { Check, MessageCircle, Minus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { openWhatsApp } from '@/lib/links';
import { hasFamily, PLAN_FEATURES, PLAN_INFO, PLANS, SECURITY_PLAN } from '@/lib/plans';
import type { Plan } from '@/services/api';
import { useCurrentPlan } from '@/services/queries';
import { radius, space, useTheme } from '@/theme';

export default function PlanScreen() {
  const { colors } = useTheme();
  const currentPlan = useCurrentPlan();

  // `only`: la fila se muestra solo en esos planes (en Antirrobo, el sistema de seguridad, se llama "Bloqueo seguro").
  const rows: { label: string; has: (p: Plan) => boolean | string; only?: (p: Plan) => boolean }[] =
    [
      { label: 'Rastreo en tiempo real 24/7', has: () => true },
      { label: 'Alertas y geocercas', has: (p) => PLAN_FEATURES[p].geofences },
      { label: 'Historial', has: (p) => `${PLAN_FEATURES[p].historyDays} días` },
      {
        label: 'Corta corriente',
        has: (p) => PLAN_FEATURES[p].engineCut,
        only: (p) => p !== SECURITY_PLAN,
      },
      {
        label: 'Bloqueo seguro',
        has: (p) => PLAN_FEATURES[p].engineCut,
        only: (p) => p === SECURITY_PLAN,
      },
      // Hoy todos los planes la incluyen.
      { label: 'Familia en el mapa, zonas seguras y SOS familiar', has: hasFamily },
    ];

  return (
    <Screen
      back
      title="Planes"
      subtitle="Todos los planes incluyen a tu familia en el mapa. Cambia cuando quieras."
    >
      <View style={{ gap: space.sm }}>
        {PLANS.map((p) => {
          const info = PLAN_INFO[p];
          const current = p === currentPlan;
          return (
            <View
              key={p}
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: current ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={styles.head}>
                <AppText variant="title" style={{ flex: 1 }}>
                  {info.name}
                </AppText>
                {current && <Chip label="Tu plan" tone="primary" />}
                {!info.available && <Chip label="Próximamente" />}
              </View>
              <AppText color="textMuted">{info.tagline}</AppText>
              <View style={{ gap: 6, marginTop: space.sm }}>
                {rows
                  .filter((r) => !r.only || r.only(p))
                  .map((r) => {
                    const v = r.has(p);
                    return (
                      <View key={r.label} style={styles.feature}>
                        {v ? (
                          <Check size={18} color={colors.success} />
                        ) : (
                          <Minus size={18} color={colors.textMuted} />
                        )}
                        <AppText variant="label" color={v ? 'text' : 'textMuted'}>
                          {r.label}
                          {typeof v === 'string' ? ` · ${v}` : ''}
                        </AppText>
                      </View>
                    );
                  })}
              </View>
              {!current && info.available && (
                <Button
                  label="Consultar por WhatsApp"
                  size="md"
                  variant="secondary"
                  icon={<MessageCircle size={18} color={colors.text} />}
                  onPress={() => void openWhatsApp(`Hola, quiero información del ${info.name}.`)}
                  style={{ marginTop: space.md }}
                />
              )}
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, borderWidth: 1.5, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
