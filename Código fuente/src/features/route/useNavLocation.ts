import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import type { LatLng } from '@/services/api';
import { useBackgroundFix } from './backgroundNav';

export type NavFix = {
  point: LatLng;
  /** Rumbo del GPS en grados; solo si vas en movimiento (detenido, el GPS no sabe hacia dónde miras). */
  heading?: number;
  accuracyM?: number;
  /** Velocidad en km/h (si el GPS la entrega). */
  speedKmh?: number;
};

export type NavPermission = 'unknown' | 'granted' | 'denied';

/** Sobre esta velocidad (m/s, ~5 km/h) confiamos en el rumbo que da el GPS. */
const MOVING_MPS = 1.4;

/**
 * Ubicación del teléfono para navegar: la más precisa y frecuente (cada segundo o cada 3 m), distinta a
 * la del mapa general, que ahorra batería. Pide permiso al abrir la ruta. Funciona en todos los modos,
 * también con la cuenta de prueba: así la guía te sigue a tu ritmo.
 */
export function useNavLocation(): { fix?: NavFix; permission: NavPermission } {
  const [fg, setFg] = useState<{ fix: NavFix; at: number }>();
  // Con la ruta en segundo plano (pantalla bloqueada), las lecturas llegan por la tarea de backgroundNav.
  const bg = useBackgroundFix();
  const [permission, setPermission] = useState<NavPermission>('unknown');

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    void (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelled) return;
        if (status !== 'granted') {
          setPermission('denied');
          return;
        }
        setPermission('granted');
        sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 1000,
            distanceInterval: 3,
          },
          ({ coords, timestamp }) =>
            setFg({
              at: timestamp,
              fix: {
                point: [coords.latitude, coords.longitude],
                heading:
                  (coords.speed ?? 0) > MOVING_MPS && coords.heading != null && coords.heading >= 0
                    ? coords.heading
                    : undefined,
                accuracyM: coords.accuracy ?? undefined,
                speedKmh:
                  coords.speed != null && coords.speed >= 0 ? coords.speed * 3.6 : undefined,
              },
            }),
        );
        if (cancelled) sub.remove();
      } catch {
        if (!cancelled) setPermission('denied');
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);

  // La lectura más nueva, venga de donde venga.
  const fix = bg.fix && bg.at > (fg?.at ?? 0) ? bg.fix : fg?.fix;
  return { fix, permission };
}
