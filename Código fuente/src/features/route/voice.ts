import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { GUIDE_RATES } from '@/lib/voices';
import { useUiStore } from '@/store/ui';

/**
 * Lo que dice la guía, con la voz y la velocidad elegidas en "Voz de la guía". Un solo lugar para el
 * teléfono y el auto. Si la voz guardada ya no está en el teléfono, `expo-speech` usa la del idioma.
 */
export function speakGuide(text: string) {
  const { guideVoice, guideRate } = useUiStore.getState();
  void Speech.stop();
  Speech.speak(text, {
    language: guideVoice?.language ?? 'es-CL',
    voice: guideVoice?.id,
    rate: GUIDE_RATES[guideRate],
    // iPhone: la voz maneja su propia sesión de audio (baja la música y suena con la pantalla bloqueada,
    // con el modo "audio" de segundo plano de app.config.ts).
    ...(Platform.OS === 'ios' ? { useApplicationAudioSession: false } : {}),
  });
}

export const stopGuide = () => void Speech.stop();
