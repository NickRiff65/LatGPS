import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Un solo lugar para el lenguaje háptico de la app. Nunca lanza: si el equipo no vibra, no pasa nada.
 * En web no se usa (el navegador bloquea la vibración y llena la consola de errores). */
const safe = (run: () => Promise<void>) =>
  Platform.OS === 'web' ? Promise.resolve() : run().catch(() => undefined);

export const haptics = {
  tap: () => safe(() => Haptics.selectionAsync()),
  light: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  medium: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  heavy: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  success: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** Para hold-to-confirm: sube de intensidad con el progreso (0–1). */
  ramp: (progress: number) =>
    safe(() =>
      Haptics.impactAsync(
        progress < 0.4
          ? Haptics.ImpactFeedbackStyle.Light
          : progress < 0.8
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Heavy,
      ),
    ),
};
