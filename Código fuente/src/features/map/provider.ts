import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { PROVIDER_DEFAULT, PROVIDER_GOOGLE } from 'react-native-maps';

const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

/**
 * Motor del mapa: Google Maps en Android y también en iPhone (development build y tienda), para que se
 * vea y se mueva igual en los dos. Solo en Expo Go para iPhone se usa Apple Maps (Expo Go no trae Google
 * Maps para iOS). La clave de iOS es `GOOGLE_MAPS_API_KEY_IOS` (EAS), restringida a com.latgps.app.
 */
export const APPLE_MAPS = Platform.OS === 'ios' && IN_EXPO_GO;
export const MAP_PROVIDER = APPLE_MAPS ? PROVIDER_DEFAULT : PROVIDER_GOOGLE;
