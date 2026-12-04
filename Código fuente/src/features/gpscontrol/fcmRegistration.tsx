import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { syncFcmToken } from '@/services/push';
import { useSession } from '@/store/session';

/**
 * Con la sesión del portal abierta, manda el token FCM:
 * `POST /portal/push/token` `{ token, platform }`.
 * También si Firebase rota el token mientras la sesión sigue abierta.
 */
export function FcmRegistration() {
  const access = useSession((s) => s.session?.token);
  useEffect(() => {
    if (!access || Platform.OS === 'web') return;
    let alive = true;
    const send = () => {
      if (!alive) return;
      void syncFcmToken().catch(() => undefined);
    };
    send();
    const sub = Notifications.addPushTokenListener(() => send());
    return () => {
      alive = false;
      sub.remove();
    };
  }, [access]);
  return null;
}
