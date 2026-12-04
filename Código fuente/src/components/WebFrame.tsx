import type { ReactNode } from 'react';
import { Platform, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';

/**
 * En web, en ventanas medianas (bajo DESKTOP_MIN_WIDTH) la app se muestra en una columna del ancho de un
 * teléfono, centrada, para que botones, mapa y hojas mantengan sus proporciones. En el teléfono
 * (iOS / Android) no hace nada.
 */
export const WEB_MAX_WIDTH = 440;
const WEB_MAX_HEIGHT = 920;

/** Desde este ancho, en web se usa el diseño de escritorio (barra lateral, mapa con paneles). */
export const DESKTOP_MIN_WIDTH = 1024;

/** Web en una ventana ancha: diseño de escritorio. En el teléfono siempre es false. */
export function useIsDesktop() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= DESKTOP_MIN_WIDTH;
}

/** Ancho útil de la app: el de la ventana, o el de la columna en web. */
export function useAppWidth() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width < DESKTOP_MIN_WIDTH ? Math.min(width, WEB_MAX_WIDTH) : width;
}

export function WebFrame({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web') return <>{children}</>;
  // Escritorio: ancho completo con su propio diseño. Mismo árbol de vistas en ambos casos, para que
  // cambiar el tamaño de la ventana no reinicie la app.
  const desktop = width >= DESKTOP_MIN_WIDTH;
  // En pantallas grandes, la columna se ve como un teléfono: alto acotado y bordes redondeados.
  const framed = !desktop && width > WEB_MAX_WIDTH + 40;
  const tall = !desktop && height > WEB_MAX_HEIGHT + 48;
  return (
    <View style={[styles.stage, { backgroundColor: scheme === 'dark' ? '#0E0E0D' : '#E4E4E1' }]}>
      <View
        style={[
          styles.frame,
          desktop && { maxWidth: '100%' },
          framed && styles.framed,
          tall && { maxHeight: WEB_MAX_HEIGHT, borderRadius: 32 },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { flex: 1, width: '100%', maxWidth: WEB_MAX_WIDTH, overflow: 'hidden' },
  framed: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(128,128,128,0.35)',
    boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
  },
});
