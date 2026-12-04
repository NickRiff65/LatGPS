import { useEffect, useRef } from 'react';

import { useAlerts, useVehicles } from '@/services/queries';
import { toast } from '@/store/ui';

import { alertTitle } from './copy';

/**
 * Aviso en pantalla cuando a un GPS portátil le queda poca batería. Con la app cerrada lo entrega el push del
 * servidor; con la app abierta, este mensaje (el aviso también queda en Alertas). Respeta la regla
 * "Batería baja del equipo portátil": si está apagada, el servidor no genera el aviso.
 */
export function useDeviceBatteryNotices() {
  const { data: alerts } = useAlerts(30_000);
  const { data: vehicles } = useVehicles();
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!alerts) return;
    // Primera carga: lo que ya estaba no se anuncia.
    if (!seen.current) {
      seen.current = new Set(alerts.map((a) => a.id));
      return;
    }
    const fresh = alerts.filter((a) => !seen.current!.has(a.id));
    fresh.forEach((a) => seen.current!.add(a.id));
    const low = fresh.find((a) => a.type === 'low_battery' && !a.read);
    if (!low) return;
    const v = vehicles?.find((x) => x.id === low.vehicleId);
    toast(`${alertTitle(low, v)}. Cárgalo pronto.`, 'info');
  }, [alerts, vehicles]);
}

/** Se monta en la raíz para avisar en cualquier pantalla. */
export function DeviceBatteryNotices() {
  useDeviceBatteryNotices();
  return null;
}
