import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { callNumber } from '@/lib/links';
import { setupNotifications } from '@/services/push';
import { useUiStore } from '@/store/ui';

/**
 * Qué pasa al tocar una notificación o uno de sus botones. Los datos vienen en `data` (los manda el
 * servidor con la push): `vehicleId`, `memberId`, `lat`, `lng`, `phone`.
 */
type Data = {
  vehicleId?: string;
  memberId?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  test?: boolean;
};

export function handleNotificationResponse(action: string, data: Data) {
  const ui = useUiStore.getState();
  const focus = () => {
    if (typeof data.lat === 'number' && typeof data.lng === 'number')
      ui.focusOn(data.lat, data.lng);
  };

  // Notificación de prueba: solo vuelve a la app, sin ejecutar nada.
  if (data.test) {
    if (action === 'block')
      ui.showToast('En una alerta real, este botón abre el corte de corriente', 'info');
    return;
  }

  switch (action) {
    case 'block':
      if (data.vehicleId) ui.selectVehicle(data.vehicleId);
      // Sigue pidiendo mantener presionado y el PIN o la huella: el botón solo abre la pantalla.
      router.push('/engine-cut');
      return;
    case 'call':
      if (data.phone) void callNumber(data.phone);
      return;
    case 'seen':
    case 'map':
    default:
      if (data.memberId) {
        router.push({ pathname: '/member/[id]', params: { id: data.memberId } });
        return;
      }
      if (data.vehicleId) ui.selectVehicle(data.vehicleId);
      focus();
      router.navigate('/');
  }
}

/** Escucha los toques en las notificaciones mientras la app está abierta o al abrirla desde una. */
export function NotificationResponses() {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    void setupNotifications();
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const id = r.actionIdentifier;
      handleNotificationResponse(
        id === Notifications.DEFAULT_ACTION_IDENTIFIER ? 'map' : id,
        (r.notification.request.content.data ?? {}) as Data,
      );
    });
    return () => sub.remove();
  }, []);
  return null;
}
