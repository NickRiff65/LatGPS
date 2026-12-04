import * as Location from 'expo-location';

import { toast } from '@/store/ui';
import type { LatLng } from '@/services/api';

/**
 * Ubicación actual del teléfono (pide permiso si hace falta). Si no hay permiso o no se pudo
 * obtener, avisa y devuelve undefined.
 */
export async function myLocation(): Promise<LatLng | undefined> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      toast('Activa la ubicación de LATGPS en los ajustes del teléfono.', 'info');
      return undefined;
    }
    const me = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return [me.coords.latitude, me.coords.longitude];
  } catch {
    toast('No pudimos obtener tu ubicación. Inténtalo de nuevo.', 'error');
    return undefined;
  }
}
