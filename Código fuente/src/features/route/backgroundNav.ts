import * as Location from 'expo-location';
import { askChoice } from '@/lib/confirm';
import * as TaskManager from 'expo-task-manager';
import { create } from 'zustand';

import { BACKGROUND_SUPPORTED } from '@/features/family/locationSharing';
import { palette } from '@/theme';
import type { NavFix } from './useNavLocation';

/**
 * Guía con la pantalla bloqueada o con otra app abierta: mientras navegas, el GPS sigue llegando por
 * una tarea de segundo plano (iOS: indicador azul; Android: notificación fija "LATGPS te está guiando").
 * Solo en development build o tienda (no en Expo Go ni en web) y con el permiso de ubicación "Siempre".
 * Las lecturas llegan a `useBackgroundFix`, que lee `useNavLocation`.
 */

export const NAV_TASK = 'latgps-nav-location';

/** Sobre esta velocidad (m/s, ~5 km/h) confiamos en el rumbo que da el GPS. */
const MOVING_MPS = 1.4;

export const useBackgroundFix = create<{ fix?: NavFix; at: number }>()(() => ({ at: 0 }));

// La tarea se define al cargar el módulo (lo exige expo-task-manager).
if (BACKGROUND_SUPPORTED) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
    NAV_TASK,
    async ({ data, error }) => {
      const loc = data?.locations?.[data.locations.length - 1];
      if (error || !loc) return;
      const { coords } = loc;
      useBackgroundFix.setState({
        at: loc.timestamp,
        fix: {
          point: [coords.latitude, coords.longitude],
          heading:
            (coords.speed ?? 0) > MOVING_MPS && coords.heading != null && coords.heading >= 0
              ? coords.heading
              : undefined,
          accuracyM: coords.accuracy ?? undefined,
        },
      });
    },
  );
}

/**
 * Explica por qué se pide la ubicación con la app cerrada, antes del permiso del sistema.
 * Devuelve si la persona quiere seguir (si no, la guía funciona solo con la app abierta).
 */
function discloseBackgroundNav(): Promise<boolean> {
  return new Promise((resolve) =>
    askChoice(
      'Guía con la pantalla bloqueada',
      'Para seguir dándote las indicaciones por voz con la pantalla apagada o en otra app, LATGPS usa la ubicación de tu teléfono también en segundo plano, solo mientras dure este viaje. No se comparte con nadie. En el siguiente aviso elige "Permitir siempre".',
      [
        { label: 'Continuar', onPress: () => resolve(true) },
        { label: 'Ahora no', style: 'cancel', onPress: () => resolve(false) },
      ],
    ),
  );
}

export type BackgroundNavResult = 'on' | 'unsupported' | 'denied';

/** Empieza el GPS de segundo plano para la ruta. Pide "Siempre" si aún no lo tiene. */
export async function startBackgroundNav(destName: string): Promise<BackgroundNavResult> {
  if (!BACKGROUND_SUPPORTED) return 'unsupported';
  try {
    let bg = await Location.getBackgroundPermissionsAsync();
    // Aviso destacado antes de pedir "Siempre" (lo exige Google Play para la ubicación en segundo plano).
    if (bg.status !== 'granted' && bg.canAskAgain && (await discloseBackgroundNav()))
      bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return 'denied';
    if (await Location.hasStartedLocationUpdatesAsync(NAV_TASK)) {
      await Location.stopLocationUpdatesAsync(NAV_TASK);
    }
    await Location.startLocationUpdatesAsync(NAV_TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      timeInterval: 1000,
      distanceInterval: 3,
      activityType: Location.ActivityType.AutomotiveNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'LATGPS te está guiando',
        notificationBody: `Ruta hacia ${destName}`,
        notificationColor: palette.red[500],
        // Si cierras la app, el GPS de la ruta se apaga con ella.
        killServiceOnDestroy: true,
      },
    });
    return 'on';
  } catch {
    return 'denied';
  }
}

/** Al llegar o terminar la ruta. No toca la tarea del modo integrante (compartir con la familia). */
export async function stopBackgroundNav() {
  if (!BACKGROUND_SUPPORTED) return;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(NAV_TASK)) {
      await Location.stopLocationUpdatesAsync(NAV_TASK);
    }
  } catch {
    // Ya estaba detenida.
  }
  useBackgroundFix.setState({ fix: undefined, at: 0 });
}
