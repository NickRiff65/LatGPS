/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Entrada de la app. Antes de Expo Router se prepara la pantalla del auto (Android Auto):
 *
 * 1. Los timers de la librería del auto van PRIMERO, antes que cualquier otro módulo guarde los
 *    originales: así la ruta sigue avanzando en el auto con el teléfono bloqueado.
 * 2. Se registra lo que se muestra al conectar el auto.
 *
 * Su parte nativa solo existe en una app compilada para Android (development build o tienda): en
 * Expo Go, en web y en iPhone (sin CarPlay todavía) falla al cargar, y la app sigue normal sin ella.
 */
try {
  require('@iternio/react-native-auto-play/installTimers');
  require('./src/features/car/registerCar').registerCar();
} catch (e) {
  if (__DEV__ && require('react-native').Platform.OS === 'android') {
    console.info('Android Auto no disponible aquí (normal en Expo Go):', String(e));
  }
}

// Tareas del widget (actualizarlo con la app cerrada): deben definirse antes de que el sistema las lance.
try {
  require('./src/widgets/background');
} catch {
  // Sin módulos nativos (Expo Go, web): la app sigue normal.
}

require('expo-router/entry');
