import * as Battery from 'expo-battery';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { api, type PositionReport } from '@/services/api';

/**
 * Modo integrante: el teléfono envía su ubicación a la familia.
 * - Primer plano (Expo Go, web y development build): mientras la app está abierta, cada ~15 s.
 * - Segundo plano (solo development build / tienda): sigue enviando con la app cerrada, con
 *   la tarea `latgps-share-location` (iOS muestra el indicador azul; Android, una notificación fija).
 */

export const SHARE_TASK = 'latgps-share-location';
const MIN_REPORT_MS = 15_000;

const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
/** Segundo plano: no existe en Expo Go ni en web. */
export const BACKGROUND_SUPPORTED = Platform.OS !== 'web' && !IN_EXPO_GO;

async function battery(): Promise<Pick<PositionReport, 'batteryPct' | 'charging'>> {
  try {
    const [level, state] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
    ]);
    if (level < 0) return {};
    return {
      batteryPct: Math.round(level * 100),
      charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
    };
  } catch {
    return {};
  }
}

async function report(loc: Location.LocationObject) {
  const b = await battery();
  await api.family.reportPosition({
    lat: loc.coords.latitude,
    lng: loc.coords.longitude,
    accuracyM: loc.coords.accuracy ?? 50,
    speedKmh: Math.max(0, (loc.coords.speed ?? 0) * 3.6),
    timestamp: new Date(loc.timestamp).toISOString(),
    ...b,
  });
}

// La tarea de segundo plano se define al cargar el módulo (lo exige expo-task-manager).
if (BACKGROUND_SUPPORTED) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(
    SHARE_TASK,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) return;
      try {
        await report(data.locations[data.locations.length - 1]);
      } catch {
        // Sin conexión: se envía la próxima.
      }
    },
  );
}

export type SharingMode = 'background' | 'foreground' | 'denied';

/**
 * Pide los permisos y empieza a compartir. Pide "Siempre" solo si el teléfono puede usarlo
 * (development build); si lo rechaza, igual comparte con la app abierta.
 */
export async function startSharing(): Promise<SharingMode> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return 'denied';
  if (!BACKGROUND_SUPPORTED) return 'foreground';
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') return 'foreground';
  if (!(await Location.hasStartedLocationUpdatesAsync(SHARE_TASK))) {
    await Location.startLocationUpdatesAsync(SHARE_TASK, {
      accuracy: Location.Accuracy.Balanced,
      distanceInterval: 50,
      deferredUpdatesInterval: 60_000,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'LATGPS comparte tu ubicación',
        notificationBody: 'Tu familia puede ver dónde estás.',
        notificationColor: '#CA181A',
      },
    });
  }
  return 'background';
}

export async function stopSharing() {
  if (BACKGROUND_SUPPORTED && (await Location.hasStartedLocationUpdatesAsync(SHARE_TASK))) {
    await Location.stopLocationUpdatesAsync(SHARE_TASK);
  }
}

/**
 * Mientras la app está abierta y `enabled`, envía la ubicación (como máximo cada 15 s).
 * Devuelve el modo con que se comparte y la hora del último envío.
 */
export function useLocationSharing(enabled: boolean) {
  const [mode, setMode] = useState<SharingMode | null>(null);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const lastAt = useRef(0);

  useEffect(() => {
    if (!enabled) {
      void stopSharing();
      return;
    }
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    void (async () => {
      const m = await startSharing().catch((): SharingMode => 'denied');
      if (cancelled) return;
      setMode(m);
      if (m === 'denied') return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: MIN_REPORT_MS, distanceInterval: 10 },
        (loc) => {
          const now = Date.now();
          if (now - lastAt.current < MIN_REPORT_MS) return;
          lastAt.current = now;
          void report(loc)
            .then(() => setLastSent(now))
            .catch(() => undefined);
        },
      );
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled]);

  return { mode, lastSent };
}
