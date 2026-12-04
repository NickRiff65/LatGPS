import * as Speech from 'expo-speech';
import { Check, Play, Volume2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card, Divider, SectionTitle, Segmented } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen } from '@/components/Screen';
import { SkeletonList } from '@/components/feedback';
import { speakGuide } from '@/features/route/voice';
import { haptics } from '@/lib/haptics';
import {
  spanishVoices,
  voiceLabel,
  VOICE_SAMPLE,
  type GuideRate,
  type GuideVoice,
} from '@/lib/voices';
import { useUiStore } from '@/store/ui';
import { radius, space, touch, useTheme } from '@/theme';

const RATES: { value: GuideRate; label: string }[] = [
  { value: 'slow', label: 'Lenta' },
  { value: 'normal', label: 'Normal' },
  { value: 'fast', label: 'Rápida' },
];

/** Dónde se descargan más voces (mejoradas) en cada sistema. */
const MORE_VOICES =
  Platform.OS === 'ios'
    ? 'Para más voces: Ajustes › Accesibilidad › Contenido leído › Voces › Español. Las "mejoradas" suenan más naturales.'
    : Platform.OS === 'android'
      ? 'Para más voces: Ajustes › Sistema › Idiomas › Salida de texto a voz, y descarga voces en español.'
      : 'Las voces dependen del navegador y del sistema del computador.';

/**
 * Voz de la guía: elegir entre las voces en español del teléfono y la velocidad. Al tocar una voz se
 * escucha de ejemplo. Se usa en la ruta del teléfono y en la pantalla del auto.
 */
export default function NavVoiceScreen() {
  const { colors } = useTheme();
  const guideVoice = useUiStore((s) => s.guideVoice);
  const guideRate = useUiStore((s) => s.guideRate);
  const setGuideVoice = useUiStore((s) => s.setGuideVoice);
  const setGuideRate = useUiStore((s) => s.setGuideRate);
  const [voices, setVoices] = useState<GuideVoice[]>();

  useEffect(() => {
    let alive = true;
    Speech.getAvailableVoicesAsync()
      .then((list) => alive && setVoices(spanishVoices(list)))
      .catch(() => alive && setVoices([]));
    return () => {
      alive = false;
      void Speech.stop();
    };
  }, []);

  const choose = (v?: GuideVoice) => {
    haptics.tap();
    setGuideVoice(v && { id: v.id, language: v.language, label: voiceLabel(v) });
    // Se escucha con la voz recién elegida (el store ya cambió).
    speakGuide(VOICE_SAMPLE);
  };

  const row = (v: GuideVoice | undefined, title: string, subtitle: string) => {
    const selected = v ? guideVoice?.id === v.id : !guideVoice;
    return (
      <PressableScale
        key={v?.id ?? 'system'}
        onPress={() => choose(v)}
        scaleTo={0.985}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={`${title}. ${subtitle}`}
        accessibilityHint="Elige esta voz y escucha un ejemplo"
        style={styles.row}
      >
        <View
          style={[
            styles.icon,
            { backgroundColor: selected ? colors.primarySoft : colors.surfaceAlt },
          ]}
        >
          {selected ? (
            <Check size={20} color={colors.primaryText} />
          ) : (
            <Volume2 size={20} color={colors.textMuted} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label">{title}</AppText>
          <AppText variant="caption" color="textMuted">
            {subtitle}
          </AppText>
        </View>
      </PressableScale>
    );
  };

  return (
    <Screen back title="Voz de la guía" subtitle="La que lee las indicaciones de la ruta">
      <SectionTitle>Velocidad</SectionTitle>
      <Segmented
        options={RATES}
        value={guideRate}
        onChange={(r) => {
          setGuideRate(r);
          speakGuide(VOICE_SAMPLE);
        }}
      />

      <SectionTitle
        action={
          <PressableScale
            onPress={() => speakGuide(VOICE_SAMPLE)}
            accessibilityRole="button"
            accessibilityLabel="Escuchar la voz elegida"
            style={[styles.play, { backgroundColor: colors.surfaceAlt }]}
          >
            <Play size={16} color={colors.text} fill={colors.text} />
            <AppText variant="label">Escuchar</AppText>
          </PressableScale>
        }
      >
        Voces en español de este teléfono
      </SectionTitle>
      <Card style={styles.card}>
        {row(undefined, 'Automática', 'La voz en español del sistema')}
        {voices === undefined ? (
          <SkeletonList rows={3} />
        ) : (
          voices.map((v) => (
            <View key={v.id}>
              <Divider />
              {row(v, v.name, [v.region, v.enhanced ? 'Mejorada' : ''].filter(Boolean).join(' · '))}
            </View>
          ))
        )}
      </Card>
      {voices?.length === 0 && (
        <AppText variant="body" color="textMuted" style={styles.note}>
          Este teléfono no tiene voces en español aparte de la del sistema.
        </AppText>
      )}
      <AppText variant="caption" color="textMuted" style={styles.note}>
        {MORE_VOICES}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touch.min + 12,
    paddingVertical: space.sm,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: touch.min,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
  },
  note: { marginTop: space.md },
});
