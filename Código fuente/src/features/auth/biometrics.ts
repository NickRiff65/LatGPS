import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

// Expo Go en iOS no soporta Face ID (ver docs de expo-local-authentication) y la app se cierra
// al pedirlo. Ahí se ingresa con contraseña; en un development build o en la tienda funciona normal.
const UNSUPPORTED =
  Platform.OS === 'ios' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export async function biometricKind(): Promise<'face' | 'fingerprint' | null> {
  if (UNSUPPORTED) return null;
  const [hardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  if (!hardware || !enrolled) return null;
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  return types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
    ? 'face'
    : 'fingerprint';
}

export const biometricLabel = (k: 'face' | 'fingerprint') => (k === 'face' ? 'Face ID' : 'huella');

export async function authenticate(reason: string) {
  const r = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    cancelLabel: 'Cancelar',
    disableDeviceFallback: false,
  });
  return r.success;
}
