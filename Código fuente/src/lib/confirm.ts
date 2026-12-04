import { Alert, Platform } from 'react-native';

import { useUiStore, type ChoiceOption } from '@/store/ui';

/**
 * Pregunta con opciones. En el teléfono usa el diálogo del sistema; en web `Alert` no muestra
 * botones (no haría nada), así que se abre el diálogo propio de la app (`ChoiceHost`).
 */
export function askChoice(title: string, message: string | undefined, options: ChoiceOption[]) {
  if (Platform.OS === 'web') {
    useUiStore.getState().setChoice({ id: Date.now(), title, message, options });
    return;
  }
  Alert.alert(
    title,
    message,
    options.map((o) => ({ text: o.label, style: o.style, onPress: o.onPress })),
  );
}

/** Confirmar una acción: Cancelar + la acción. */
export function confirmAction({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancelar',
  destructive = false,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}) {
  askChoice(title, message, [
    { label: cancelLabel, style: 'cancel' },
    { label: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}
