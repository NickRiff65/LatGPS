import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from './api';
import type { Reminder } from './api/types';
import { NOTICE_OPTIONS, noticeDays } from '@/lib/reminderDates';
import {
  ACTIONS,
  CATEGORIES,
  CHANNELS,
  type PhoneNotification,
  type Priority,
} from '@/features/alerts/notificationCatalog';

Notifications.setNotificationHandler({
  // En primer plano la app muestra su propio banner animado; la notificación de prueba sí se ve como en el
  // teléfono, para que la persona vea exactamente cómo le llegará.
  handleNotification: async (n) => {
    const data = n.request.content.data ?? {};
    const show = !!data.test || !!data.family;
    return {
      shouldShowBanner: show,
      shouldShowList: true,
      shouldPlaySound: show,
      shouldSetBadge: true,
    };
  },
});

const IMPORTANCE: Record<Priority, AndroidImportance> = {
  critical: AndroidImportance.MAX,
  high: AndroidImportance.HIGH,
  normal: AndroidImportance.DEFAULT,
};

let setupDone = false;
/**
 * Canales de Android (uno por tipo de aviso, con su nombre y descripción en Ajustes) y los botones de
 * cada notificación (categorías). Se puede llamar varias veces.
 */
export async function setupNotifications() {
  if (setupDone || Platform.OS === 'web') return;
  setupDone = true;
  if (Platform.OS === 'android') {
    for (const [id, ch] of Object.entries(CHANNELS)) {
      await Notifications.setNotificationChannelAsync(id, {
        name: ch.name,
        description: ch.description,
        importance: IMPORTANCE[ch.priority],
        vibrationPattern:
          ch.priority === 'critical' ? [0, 600, 200, 600, 200, 600] : [0, 200, 120, 200],
        lightColor: '#CA181A',
        // Emergencias: atraviesan "No molestar" si el usuario lo permite.
        bypassDnd: id === 'sos',
        // Sin nombre de archivo = sonido por defecto del teléfono ('default' se busca como archivo propio y falla).
        ...(ch.sound ? {} : { sound: null }),
      }).catch(() => undefined);
    }
  }
  for (const [id, actions] of Object.entries(CATEGORIES)) {
    await Notifications.setNotificationCategoryAsync(
      id,
      actions.map((a) => ({
        identifier: a,
        buttonTitle: ACTIONS[a],
        options: { opensAppToForeground: true },
      })),
    ).catch(() => undefined);
  }
}

/** Aviso de la familia que sí se muestra, también con la app en segundo plano. */
export async function presentFamilyNotice(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await setupNotifications();
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: { family: true },
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.HIGH,
    },
    trigger:
      Platform.OS === 'android'
        ? {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 1,
            channelId: 'family',
          }
        : { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1 },
  });
}

/** Muestra ahora una notificación de ejemplo, igual a la real (canal, sonido y botones). */
export async function sendTestNotification(
  n: PhoneNotification,
  data: Record<string, unknown> = {},
) {
  await setupNotifications();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: n.title,
      body: n.body,
      data: { ...data, test: true },
      categoryIdentifier: n.category,
      sound: CHANNELS[n.channel].sound,
      priority:
        n.priority === 'critical'
          ? Notifications.AndroidNotificationPriority.MAX
          : n.priority === 'high'
            ? Notifications.AndroidNotificationPriority.HIGH
            : Notifications.AndroidNotificationPriority.DEFAULT,
      // iOS: las críticas y las altas interrumpen aunque el teléfono esté en modo concentración.
      interruptionLevel: n.priority === 'normal' ? 'active' : 'timeSensitive',
    },
    trigger:
      Platform.OS === 'android'
        ? {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 2,
            channelId: n.channel,
          }
        : { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2 },
  });
}

export async function notificationStatus() {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

/**
 * Pide permiso SOLO después de explicar para qué sirve (pantalla previa en el onboarding o en Alertas)
 * y registra el token en el backend. En Expo Go el push remoto no está disponible: se omite el token.
 */
export async function enablePush(): Promise<boolean> {
  await setupNotifications();
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return false;

  if (Device.isDevice) {
    try {
      await syncFcmToken();
    } catch {
      // Sin token FCM (Expo Go o Firebase sin el paquete de esta app): los avisos locales siguen.
    }
  }
  return true;
}

/**
 * Token nativo de Firebase (FCM en Android, APNs en iOS) y lo registra en el portal.
 * Se llama al quedar autenticado. No usa el token de Expo.
 */
export async function syncFcmToken(): Promise<void> {
  if (Platform.OS === 'web') return;
  await setupNotifications();
  const device = await Notifications.getDevicePushTokenAsync();
  const token = typeof device.data === 'string' ? device.data.trim() : '';
  if (!token) return;
  await api.push.registerToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
}

const REMINDER_TITLES: Record<Reminder['kind'], string> = {
  permiso_circulacion: 'Permiso de circulación',
  soap: 'SOAP',
  revision_tecnica: 'Revisión técnica',
  licencia: 'Licencia de conducir',
};

export const reminderTitle = (k: Reminder['kind']) => REMINDER_TITLES[k];

/**
 * Aviso local N días antes del vencimiento, a las 10:00. Con varios vehículos, el aviso dice cuál
 * ("Camioneta · EF·GH·34"); la licencia no lleva vehículo.
 */
/** Un aviso por cada día elegido (30, 15, 7, 1 antes), a las 10:00. Los que ya pasaron no se programan. */
export async function scheduleReminder(r: Reminder, vehicleName?: string) {
  await cancelReminder(r.id);
  for (const days of noticeDays(r)) {
    const date = new Date(`${r.dueDate}T10:00:00`);
    date.setDate(date.getDate() - days);
    if (date.getTime() < Date.now()) continue;
    const when = days === 1 ? 'mañana' : `en ${days} días`;
    await Notifications.scheduleNotificationAsync({
      identifier: `${r.id}:${days}`,
      content: {
        title: `${REMINDER_TITLES[r.kind]} por vencer`,
        body: `${vehicleName ? `${vehicleName}: v` : 'V'}ence ${when}.${days > 1 ? ' Te avisamos con tiempo para que lo renueves.' : ''}`,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
        ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
      },
    });
  }
}

/** Al borrar un recordatorio, también su aviso programado. */
export async function cancelReminder(id: string) {
  // El aviso antiguo (uno solo, con el id) y uno por cada día que se puede elegir.
  const ids = [id, ...NOTICE_OPTIONS.map((d) => `${id}:${d}`)];
  await Promise.all(
    ids.map((i) => Notifications.cancelScheduledNotificationAsync(i).catch(() => undefined)),
  );
}
