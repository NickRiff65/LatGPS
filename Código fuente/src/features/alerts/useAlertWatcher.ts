import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';

import { usePosition, useRules, useSelectedVehicle } from '@/services/queries';
import { useUiStore } from '@/store/ui';
import { alertTitle } from './copy';

/**
 * Banner in-app para alertas nuevas:
 * - push recibido con la app abierta (backend real)
 * - en modo mock, exceso de velocidad detectado en vivo según la regla configurada
 */
export function useAlertWatcher() {
  const showBanner = useUiStore((s) => s.showBanner);
  const { vehicle } = useSelectedVehicle();
  const { data: p } = usePosition(vehicle?.id);
  const { data: rules } = useRules(vehicle?.id);
  const lastShown = useRef(0);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const data = n.request.content.data as { lat?: number; lng?: number } | undefined;
      showBanner({
        title: n.request.content.title ?? 'Nueva alerta',
        body: n.request.content.body ?? '',
        lat: data?.lat,
        lng: data?.lng,
      });
    });
    return () => sub.remove();
  }, [showBanner]);

  useEffect(() => {
    const rule = rules?.find((r) => r.type === 'overspeed');
    if (!p || !vehicle || !rule?.enabled) return;
    const limit = rule.threshold ?? 100;
    if (p.speedKmh > limit && Date.now() - lastShown.current > 3 * 60_000) {
      lastShown.current = Date.now();
      showBanner({
        title: alertTitle({ type: 'overspeed', value: Math.round(p.speedKmh), limit }, vehicle),
        body: p.address ?? 'Toca para verlo en el mapa',
        lat: p.lat,
        lng: p.lng,
      });
    }
  }, [p, vehicle, rules, showBanner]);
}
