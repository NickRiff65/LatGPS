import { usePreventScreenCapture as nativePrevent } from 'expo-screen-capture';
import { Platform } from 'react-native';

/** Bloquea capturas de pantalla en pantallas sensibles. En web no existe: no hace nada. */
export const usePreventScreenCapture: typeof nativePrevent = Platform.OS === 'web' ? () => undefined : nativePrevent;
