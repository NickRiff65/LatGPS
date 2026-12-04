import { Bell, Gauge } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AnimatedNumber } from '@/components/AnimatedNumber';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, Skeleton } from '@/components/feedback';
import { EmptyArt } from '@/components/EmptyArt';
import { HoldToConfirm } from '@/components/HoldToConfirm';
import { Isotipo, Logotipo } from '@/components/Logo';
import { Card, Chip, SectionTitle, Segmented } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { Slider } from '@/components/Slider';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { VehicleBadge } from '@/components/VehicleMarker';
import { AnimatedSplash } from '@/features/onboarding/AnimatedSplash';
import { toast, useUiStore } from '@/store/ui';
import { palette, radius, space, typeScale, useTheme, type TypeLevel } from '@/theme';

/** Vitrina del design system: tokens y componentes vivos, en el tema actual. */
export default function DesignSystem() {
  const { colors, scheme } = useTheme();
  const showBanner = useUiStore((s) => s.showBanner);
  const [on, setOn] = useState(true);
  const [speed, setSpeed] = useState(100);
  const [n, setN] = useState(42);
  const [seg, setSeg] = useState<'a' | 'b'>('a');
  // Vista previa de la pantalla de carga: 5 s esperando y luego "lista".
  const [loading, setLoading] = useState<'off' | 'wait' | 'ready'>('off');
  const previewLoading = () => {
    setLoading('wait');
    setTimeout(() => setLoading('ready'), 5000);
  };

  return (
    <>
      <Screen back title="Design system" subtitle="LATGPS · tokens y componentes">
        <SectionTitle>Marca</SectionTitle>
        <View style={[styles.brand, { backgroundColor: colors.surface }]}>
          <Logotipo width={200} variant={scheme === 'dark' ? 'negativa' : 'principal'} />
          <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
            <Isotipo size={56} />
            <View style={[styles.tile, { backgroundColor: palette.neutral[900] }]}>
              <Isotipo size={40} variant="negativa" />
            </View>
            <View style={[styles.tile, { backgroundColor: palette.red[500] }]}>
              <Isotipo size={40} variant="blanca" />
            </View>
          </View>
        </View>

        <SectionTitle>Color</SectionTitle>
        {(['red', 'neutral'] as const).map((k) => (
          <View key={k} style={styles.scale}>
            {Object.entries(palette[k]).map(([step, hex]) => (
              <View
                key={step}
                style={[styles.swatch, { backgroundColor: hex }]}
                accessibilityLabel={`${k} ${step} ${hex}`}
              >
                <AppText
                  variant="caption"
                  style={{ color: Number(step) >= 500 ? '#fff' : '#1D1D1B', fontSize: 9 }}
                >
                  {step}
                </AppText>
              </View>
            ))}
          </View>
        ))}
        <View style={styles.row}>
          <Chip label="Éxito · en marcha" tone="success" dot />
          <Chip label="Advertencia" tone="warning" dot />
          <Chip label="Peligro" tone="danger" dot />
          <Chip label="Sin señal" tone="offline" dot />
        </View>

        <SectionTitle>Tipografía · Archivo</SectionTitle>
        {(Object.keys(typeScale) as TypeLevel[]).map((lvl) => (
          <AppText key={lvl} variant={lvl}>
            {lvl} · Protegemos lo que más valoras
          </AppText>
        ))}
        <AppText variant="headline" tabular>
          Datos tabulares: 07:32 · 104 km/h · 18,4 km
        </AppText>

        <SectionTitle>Botones</SectionTitle>
        <View style={{ gap: space.sm }}>
          <Button label="Primario (forma A)" onPress={() => toast('Botón primario')} />
          <Button label="Oscuro" variant="dark" onPress={() => undefined} />
          <Button label="Secundario" variant="secondary" onPress={() => undefined} />
          <Button label="Texto" variant="ghost" onPress={() => undefined} />
          <Button label="Cargando" loading />
        </View>

        <SectionTitle>Controles</SectionTitle>
        <Card>
          <View style={styles.between}>
            <AppText variant="label">Toggle</AppText>
            <Toggle label="Toggle de ejemplo" value={on} onChange={setOn} />
          </View>
          <AppText variant="display" tabular style={{ marginTop: space.md }}>
            {speed} km/h
          </AppText>
          <Slider
            label="Slider"
            min={40}
            max={160}
            step={5}
            hapticEvery={10}
            value={speed}
            onChange={setSpeed}
            color={colors.warning}
          />
          <View style={{ marginTop: space.md }}>
            <Segmented
              value={seg}
              onChange={setSeg}
              options={[
                { value: 'a', label: 'Mapa' },
                { value: 'b', label: 'Satélite' },
              ]}
            />
          </View>
        </Card>

        <SectionTitle>Campo de texto</SectionTitle>
        <View style={{ gap: space.md }}>
          <TextField label="Correo" />
          <TextField label="Con error" value="correo@" error="Revisa el formato del correo." />
        </View>

        <SectionTitle>Contador y marcador</SectionTitle>
        <Card
          onPress={() => setN((x) => (x > 90 ? 12 : x + 17))}
          accessibilityLabel="Cambiar número"
        >
          <View style={styles.between}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
              <Gauge size={22} color={colors.textMuted} />
              <AnimatedNumber value={n} size={44} />
            </View>
            <View style={{ flexDirection: 'row' }}>
              <VehicleBadge type="car" state="moving" heading={45} />
              <VehicleBadge type="motorcycle" state="stopped" heading={0} />
              <VehicleBadge type="portable" state="offline" heading={0} />
            </View>
          </View>
          <AppText variant="caption" color="textMuted">
            Toca para ver el contador rodar
          </AppText>
        </Card>

        <SectionTitle>Hold-to-confirm</SectionTitle>
        <HoldToConfirm
          durationMs={2000}
          onConfirm={() => toast('Confirmado')}
          hint="Mantén 2 s"
          accessibilityLabel="Confirmar ejemplo"
          size={140}
        >
          <AppText variant="label" style={{ color: '#fff' }}>
            Mantener
          </AppText>
        </HoldToConfirm>

        <SectionTitle>Feedback</SectionTitle>
        <View style={{ gap: space.sm }}>
          <Skeleton height={18} width="70%" />
          <Skeleton height={14} width="40%" />
          <Button
            label="Mostrar banner de alerta"
            variant="secondary"
            icon={<Bell size={18} color={colors.text} />}
            onPress={() =>
              showBanner({
                title: 'Tu auto ABCD12 superó los 100 km/h',
                body: 'Autopista Concepción–Talcahuano km 8',
              })
            }
          />
          <Button
            label="Mostrar toast"
            variant="secondary"
            onPress={() => toast('Cambios guardados')}
          />
          <Button
            label="Ver pantalla de carga (5 s)"
            variant="secondary"
            onPress={previewLoading}
          />
        </View>
        <EmptyState kind="route" title="Sin recorridos este día" body="Estado vacío de ejemplo." />
        <View style={[styles.row, { flexWrap: 'wrap', justifyContent: 'center' }]}>
          {(
            [
              'route',
              'calm',
              'zone',
              'contacts',
              'odometer',
              'calendar',
              'person',
              'search',
              'error',
              'offline',
              'empty',
            ] as const
          ).map((k) => (
            <View key={k} style={{ alignItems: 'center' }}>
              <EmptyArt kind={k} />
              <AppText variant="caption" color="textMuted">
                {k}
              </AppText>
            </View>
          ))}
        </View>

        <SectionTitle>Radios</SectionTitle>
        <View style={styles.row}>
          {Object.entries(radius).map(([k, r]) => (
            <View
              key={k}
              style={[
                styles.radius,
                { borderRadius: Math.min(r, 32), backgroundColor: colors.surfaceAlt },
              ]}
            >
              <AppText variant="caption">{k}</AppText>
            </View>
          ))}
        </View>
      </Screen>
      {loading !== 'off' && (
        <AnimatedSplash ready={loading === 'ready'} onDone={() => setLoading('off')} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  brand: { borderRadius: radius.lg, padding: space.xl, gap: space.xl, alignItems: 'flex-start' },
  tile: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  scale: {
    flexDirection: 'row',
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginBottom: space.sm,
  },
  swatch: {
    flex: 1,
    height: 44,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  radius: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
});
