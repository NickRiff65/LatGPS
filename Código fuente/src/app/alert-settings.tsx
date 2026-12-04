import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { SkeletonList } from '@/components/feedback';
import { Chip, SectionTitle } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { Slider } from '@/components/Slider';
import { TextField } from '@/components/TextField';
import { TimeField } from '@/components/TimeField';
import { Toggle } from '@/components/Toggle';
import { RULE_COPY } from '@/features/alerts/copy';
import { NotificationPreview } from '@/features/alerts/NotificationPreview';
import { COUNTRIES, formatPhone, formatPlate, isValidEmail, isValidPhone } from '@/lib/format';
import type { AlertChannels, AlertRule, AlertType, Country } from '@/services/api';
import {
  useChannels,
  useRules,
  useSaveChannels,
  useSaveRule,
  useSelectedVehicle,
} from '@/services/queries';
import { enablePush } from '@/services/push';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const ORDER: AlertType[] = [
  'movement_engine_off',
  'ignition_on',
  'overspeed',
  'geofence_out',
  'power_cut',
  'low_battery',
  'curfew',
];
const CURFEWS = [
  { from: '00:00', to: '06:00' },
  { from: '22:00', to: '06:00' },
  { from: '23:00', to: '07:00' },
];
/** Marcas del límite de velocidad, cada 20 km/h. */
const SPEED_MARKS = [40, 60, 80, 100, 120, 140, 160];

export default function AlertSettings() {
  const { vehicles, vehicle: current } = useSelectedVehicle();
  const [vehicleId, setVehicleId] = useState<string>();
  const vehicle = vehicles?.find((v) => v.id === vehicleId) ?? current;
  const { data: rules, isLoading } = useRules(vehicle?.id);
  const saveRule = useSaveRule();

  const save = (rule: AlertRule) =>
    saveRule.mutate(rule, {
      onSuccess: () => toast('Cambios guardados'),
      onError: () => toast('No pudimos guardar. Revisa tu conexión.', 'error'),
    });

  const visible = ORDER.filter((t) =>
    vehicle?.type === 'portable' ? t !== 'power_cut' && t !== 'ignition_on' : t !== 'low_battery',
  );

  return (
    <Screen back title="Configurar alertas" subtitle="Los cambios se guardan solos.">
      {(vehicles?.length ?? 0) > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space.sm }}
        >
          {vehicles!.map((v) => (
            <Chip
              key={v.id}
              label={v.alias ?? formatPlate(v.plate)}
              selected={v.id === vehicle?.id}
              onPress={() => setVehicleId(v.id)}
            />
          ))}
        </ScrollView>
      )}

      <SectionTitle>{`Alertas de ${vehicle ? formatPlate(vehicle.plate) : 'tu vehículo'}`}</SectionTitle>
      {isLoading || !vehicle ? (
        <SkeletonList rows={5} />
      ) : (
        <View style={{ gap: space.sm }}>
          {visible.map((type) => {
            const rule = rules?.find((r) => r.type === type) ?? {
              vehicleId: vehicle.id,
              type,
              enabled: false,
              channels: ['push'] as AlertRule['channels'],
            };
            return <RuleCard key={type} rule={rule} onChange={save} />;
          })}
        </View>
      )}

      <SectionTitle>¿Cómo te avisamos?</SectionTitle>
      <ChannelsCard />

      {vehicle && (
        <>
          <SectionTitle>Así te llega en el teléfono</SectionTitle>
          <NotificationPreview
            types={visible}
            who={vehicle.alias ?? formatPlate(vehicle.plate)}
            canBlock={vehicle.features.engineCut}
            speedLimit={rules?.find((r) => r.type === 'overspeed')?.threshold ?? 100}
            vehicleId={vehicle.id}
          />
        </>
      )}
    </Screen>
  );
}

function RuleCard({ rule, onChange }: { rule: AlertRule; onChange: (r: AlertRule) => void }) {
  const { colors } = useTheme();
  const copy = RULE_COPY[rule.type];
  const [threshold, setThreshold] = useState(rule.threshold ?? 100);
  if (!copy) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label">{copy.title}</AppText>
          <AppText variant="caption" color="textMuted">
            {copy.body}
          </AppText>
        </View>
        <Toggle
          label={copy.title}
          value={rule.enabled}
          onChange={(enabled) => onChange({ ...rule, enabled })}
        />
      </View>

      {rule.type === 'overspeed' && rule.enabled && (
        <View style={{ marginTop: space.md }}>
          <View style={styles.speedRow}>
            <AppText variant="display" tabular style={{ fontSize: 44, lineHeight: 46 }}>
              {threshold}
            </AppText>
            <AppText variant="label" color="textMuted" style={{ marginBottom: 8 }}>
              km/h
            </AppText>
          </View>
          <Slider
            label="Límite de velocidad"
            min={40}
            max={160}
            step={5}
            hapticEvery={10}
            value={threshold}
            color={colors.warning}
            onChange={setThreshold}
            onChangeEnd={(v) => onChange({ ...rule, threshold: v })}
            formatValue={(v) => `${v} kilómetros por hora`}
            marks={SPEED_MARKS}
          />
        </View>
      )}

      {rule.type === 'curfew' && rule.enabled && (
        <CurfewPicker
          value={rule.schedule ?? CURFEWS[1]}
          onChange={(schedule) => onChange({ ...rule, schedule })}
        />
      )}
    </View>
  );
}

/**
 * Horario no permitido: tres horarios típicos en un toque o "Otro horario" con desde/hasta a elección.
 * Si el horario guardado no es uno de los típicos, se abre directo en "Otro horario".
 */
function CurfewPicker({
  value,
  onChange,
}: {
  value: { from: string; to: string };
  onChange: (v: { from: string; to: string }) => void;
}) {
  const preset = CURFEWS.find((c) => c.from === value.from && c.to === value.to);
  const [custom, setCustom] = useState(!preset);
  return (
    <View style={{ gap: space.md, marginTop: space.md }}>
      <View style={styles.chips}>
        {CURFEWS.map((c) => (
          <Chip
            key={c.from}
            label={`${c.from}–${c.to}`}
            selected={!custom && preset === c}
            onPress={() => {
              setCustom(false);
              onChange(c);
            }}
          />
        ))}
        <Chip label="Otro horario" selected={custom} onPress={() => setCustom(true)} />
      </View>
      {custom && (
        <View style={styles.timeRow}>
          <View style={{ flex: 1 }}>
            <TimeField
              label="Desde"
              value={value.from}
              onChange={(from) => onChange({ ...value, from })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <TimeField
              label="Hasta"
              value={value.to}
              onChange={(to) => onChange({ ...value, to })}
            />
          </View>
        </View>
      )}
    </View>
  );
}

function ChannelsCard() {
  const { colors } = useTheme();
  const { data } = useChannels();
  const save = useSaveChannels();
  // Borrador local sobre lo que trae el servidor: así el campo responde al instante mientras se guarda.
  const [draft, setC] = useState<AlertChannels>();
  const c = draft ?? data;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Guardado automático: los toggles al instante, los campos de texto 800 ms después de dejar de escribir.
  const update = (next: AlertChannels, debounce = false) => {
    setC(next);
    if (timer.current) clearTimeout(timer.current);
    const persist = () => {
      const phoneOk =
        !next.whatsapp.enabled || isValidPhone(next.whatsapp.country, next.whatsapp.number);
      const mailOk = !next.email.enabled || isValidEmail(next.email.address);
      if (!phoneOk || !mailOk) return;
      save.mutate(next, { onSuccess: () => toast('Cambios guardados') });
    };
    if (debounce) timer.current = setTimeout(persist, 800);
    else persist();
  };

  if (!c) return <SkeletonList rows={3} />;
  const phoneError =
    c.whatsapp.enabled && c.whatsapp.number && !isValidPhone(c.whatsapp.country, c.whatsapp.number)
      ? `Ingresa los ${COUNTRIES[c.whatsapp.country].digits} dígitos del número.`
      : undefined;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, gap: space.lg },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <AppText variant="label">Notificaciones en el celular</AppText>
          <AppText variant="caption" color="textMuted">
            La forma más rápida. Recomendado.
          </AppText>
        </View>
        <Toggle
          label="Notificaciones push"
          value={c.push}
          onChange={async (push) => {
            if (push && !(await enablePush())) {
              toast('Activa las notificaciones de LATGPS en los ajustes del teléfono.', 'info');
              return;
            }
            update({ ...c, push });
          }}
        />
      </View>

      <View style={{ gap: space.md }}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <AppText variant="label">WhatsApp</AppText>
            <AppText variant="caption" color="textMuted">
              Útil si alguien más de la familia debe enterarse.
            </AppText>
          </View>
          <Toggle
            label="Avisos por WhatsApp"
            value={c.whatsapp.enabled}
            onChange={(enabled) => update({ ...c, whatsapp: { ...c.whatsapp, enabled } })}
          />
        </View>
        {c.whatsapp.enabled && (
          <>
            <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' }}>
              {(Object.keys(COUNTRIES) as Country[]).map((k) => (
                <Chip
                  key={k}
                  label={`${COUNTRIES[k].flag} ${COUNTRIES[k].dial}`}
                  selected={c.whatsapp.country === k}
                  onPress={() =>
                    update({ ...c, whatsapp: { ...c.whatsapp, country: k, number: '' } })
                  }
                />
              ))}
            </View>
            <TextField
              label="Número de WhatsApp"
              value={formatPhone(c.whatsapp.country, c.whatsapp.number)}
              onChangeText={(t) =>
                update({ ...c, whatsapp: { ...c.whatsapp, number: t.replace(/\D/g, '') } }, true)
              }
              keyboardType="phone-pad"
              textContentType="telephoneNumber"
              error={phoneError}
              prefix={
                <AppText variant="label" color="textMuted">
                  {COUNTRIES[c.whatsapp.country].dial}
                </AppText>
              }
            />
          </>
        )}
      </View>

      <View style={{ gap: space.md }}>
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <AppText variant="label">Correo</AppText>
            <AppText variant="caption" color="textMuted">
              Un resumen con cada alerta.
            </AppText>
          </View>
          <Toggle
            label="Avisos por correo"
            value={c.email.enabled}
            onChange={(enabled) => update({ ...c, email: { ...c.email, enabled } })}
          />
        </View>
        {c.email.enabled && (
          <TextField
            label="Correo para alertas"
            value={c.email.address}
            onChangeText={(address) => update({ ...c, email: { ...c.email, address } }, true)}
            keyboardType="email-address"
            autoCapitalize="none"
            error={
              c.email.address && !isValidEmail(c.email.address)
                ? 'Revisa el formato del correo.'
                : undefined
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: space.lg, borderWidth: StyleSheet.hairlineWidth },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  speedRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  chips: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  timeRow: { flexDirection: 'row', gap: space.sm },
});
