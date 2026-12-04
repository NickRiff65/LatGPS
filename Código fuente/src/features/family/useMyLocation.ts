import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { HOLDER_AT } from '@/mocks/family';
import { API_MODE } from '@/services/api';

export type MyLocation = { lat: number; lng: number; accuracyM?: number };

/** En modo simulado, quien administra la familia está en casa (un poco al lado, para no tapar a nadie). */
const MOCK_ME: MyLocation = { lat: HOLDER_AT[0], lng: HOLDER_AT[1], accuracyM: 15 };

/**
 * Ubicación de quien usa la app, para dibujarla en el mapa junto a su familia. Con el backend real sale del
 * GPS del teléfono, solo si ya dio permiso (no lo pide aquí: lo pide el botón "Mi ubicación").
 * `retry` cambia cuando el permiso pudo haberse concedido.
 */
export function useMyLocation(active: boolean, retry?: unknown): MyLocation | undefined {
  const [me, setMe] = useState<MyLocation>();

  useEffect(() => {
    if (!active || API_MODE === 'mock') return;
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    void (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 25, timeInterval: 15_000 },
        (p) =>
          setMe({
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            accuracyM: p.coords.accuracy ?? undefined,
          }),
      );
      if (cancelled) sub.remove();
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [active, retry]);

  if (!active) return undefined;
  return API_MODE === 'mock' ? MOCK_ME : me;
}
