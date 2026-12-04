import { BellRing } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Isotipo } from '@/components/Logo';
import { Chip } from '@/components/primitives';
import { RULE_COPY } from '@/features/alerts/copy';
import type { AlertType } from '@/services/api';
import { enablePush, sendTestNotification } from '@/services/push';
import { toast } from '@/store/ui';
import { fonts, radius, space, useTheme } from '@/theme';
import { ACTIONS, CATEGORIES, CHANNELS, sampleVehicleNotification } from './notificationCatalog';

const PRIORITY_COPY = {
  critical: 'Suena fuerte y aparece arriba aunque estés usando otra app.',
  high: 'Suena y aparece arriba de la pantalla.',
  normal: 'Llega en silencio al centro de notificaciones.',
} as const;

/**
 * "Así te llega en el teléfono": maqueta de la notificación de cada alerta (título, texto y botones,
 * iguales a los reales) y un botón para recibir una de prueba en este teléfono.
 */
export function NotificationPreview({
  types,
  who,
  canBlock,
  speedLimit,
  vehicleId,
}: {
  types: AlertType[];
  who: string;
  canBlock: boolean;
  speedLimit?: number;
  vehicleId?: string;
}) {
  const { colors } = useTheme();
  const [picked, setPicked] = useState<AlertType>(types[0] ?? 'movement_engine_off');
  const type = types.includes(picked) ? picked : (types[0] ?? 'movement_engine_off');
  const n = sampleVehicleNotification(type, who, canBlock, speedLimit);
  const buttons = n.category ? CATEGORIES[n.category] : [];
  const channel = CHANNELS[n.channel];
  const [sending, setSending] = useState(false);

  const test = async () => {
    if (Platform.OS === 'web') {
      toast('Prueba la notificación desde la app en tu teléfono.', 'info');
      return;
    }
    setSending(true);
    try {
      if (!(await enablePush())) {
        toast('Activa las notificaciones de LATGPS en los ajustes del teléfono.', 'info');
        return;
      }
      await sendTestNotification(n, { vehicleId });
      toast('En 2 segundos te llega la prueba', 'info');
    } catch {
      toast('No pudimos enviar la prueba.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: space.sm }}
      >
        {types.map((t) => (
          <Chip
            key={t}
            label={RULE_COPY[t]?.title ?? t}
            selected={t === type}
            onPress={() => setPicked(t)}
          />
        ))}
      </ScrollView>

      {/* Maqueta de la notificación del sistema (pantalla bloqueada / banner). */}
      <View
        accessible
        accessibilityLabel={`Vista previa de la notificación. ${n.title}. ${n.body}`}
        style={[styles.phone, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
      >
        <View style={[styles.notif, { backgroundColor: colors.surface }]}>
          <View style={styles.head}>
            <Isotipo size={18} />
            <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
              LATGPS · {channel.name}
            </AppText>
            <AppText variant="caption" color="textMuted">
              ahora
            </AppText>
          </View>
          <AppText variant="label" numberOfLines={2}>
            {n.title}
          </AppText>
          {!!n.body && (
            <AppText
              variant="label"
              color="textMuted"
              numberOfLines={3}
              style={{ fontFamily: fonts.regular }}
            >
              {n.body}
            </AppText>
          )}
          {buttons.length > 0 && (
            <View style={[styles.actions, { borderTopColor: colors.border }]}>
              {buttons.map((b) => (
                <AppText
                  key={b}
                  variant="label"
                  style={{ color: b === 'block' ? colors.primary : colors.text }}
                >
                  {ACTIONS[b]}
                </AppText>
              ))}
            </View>
          )}
        </View>
      </View>

      <View style={styles.row}>
        <BellRing size={18} color={colors.textMuted} />
        <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
          {PRIORITY_COPY[n.priority]}
          {n.channel === 'security' ? ' Va aparte para que no la silencies por error.' : ''}
        </AppText>
      </View>

      <Button
        label="Probar en mi teléfono"
        variant="secondary"
        size="md"
        loading={sending}
        onPress={test}
        accessibilityHint="Te llega una notificación de ejemplo en unos segundos"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  phone: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.md,
  },
  notif: {
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: 2 },
  actions: {
    flexDirection: 'row',
    gap: space.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: space.sm,
    paddingTop: space.sm,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
});
