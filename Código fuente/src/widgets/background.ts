import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

import { api } from '@/services/api';
import { useSession } from '@/store/session';
import {
  buildWidgetCars,
  load,
  readShownIndex,
  vehicleWidget,
  widgetCars,
  WIDGETS_NATIVE,
} from './data';

/**
 * El widget con la app cerrada:
 * - Cada ~15 min (el mínimo de Android; en iPhone, cuando el sistema decida) una tarea lee las posiciones y lo
 *   actualiza. No corre si el usuario cerró la app a la fuerza (deslizándola en recientes).
 * - Al instante, si el servidor manda una push silenciosa (solo datos, sin título ni texto) con
 *   \`{ "type": "widget_refresh" }\`. Ver docs/backend/backend.md.
 * Se carga al inicio desde index.js: las tareas deben definirse antes de que el sistema las lance.
 */
export const WIDGET_REFRESH_TASK = 'latgps-widget-refresh';
export const WIDGET_PUSH_TASK = 'latgps-widget-push';

/** Lee los autos y sus posiciones y actualiza el widget. Devuelve si pudo. */
export async function refreshWidgetFromServer(): Promise<boolean> {
  const w = vehicleWidget();
  if (!w) return false;
  const session = useSession.getState();
  if (session.status === 'loading') await session.hydrate(false);
  if (!useSession.getState().session) return false;
  const cars = widgetCars(await api.vehicles.list());
  if (!cars.length) return false;
  const positions = await Promise.all(
    cars.map((v) => api.vehicles.lastPosition(v.id).catch(() => undefined)),
  );
  const list = await buildWidgetCars(cars, positions);
  w.updateSnapshot({ cars: list, index: readShownIndex() % list.length });
  return true;
}

type BackgroundTaskModule = typeof import('expo-background-task');
/* eslint-disable-next-line @typescript-eslint/no-require-imports -- carga diferida: no existe en Expo Go */
const bg = load<BackgroundTaskModule>(() => ({ default: require('expo-background-task') }));

if (WIDGETS_NATIVE && bg) {
  TaskManager.defineTask(WIDGET_REFRESH_TASK, async () => {
    try {
      await refreshWidgetFromServer();
      return bg.BackgroundTaskResult.Success;
    } catch {
      return bg.BackgroundTaskResult.Failed;
    }
  });

  TaskManager.defineTask<Notifications.NotificationTaskPayload>(
    WIDGET_PUSH_TASK,
    async ({ data }) => {
      try {
        if (isWidgetRefresh(data)) await refreshWidgetFromServer();
      } catch {
        // Sin conexión o sin sesión: se actualiza en la próxima vuelta.
      }
    },
  );
}

/** ¿La push silenciosa pide actualizar el widget? Android la entrega como texto JSON en `data.dataString`. */
function isWidgetRefresh(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object' || 'actionIdentifier' in payload) return false;
  const p = payload as { data?: { dataString?: string; type?: string }; type?: string };
  if (p.type === 'widget_refresh' || p.data?.type === 'widget_refresh') return true;
  try {
    return JSON.parse(p.data?.dataString ?? '{}').type === 'widget_refresh';
  } catch {
    return false;
  }
}

let registered = false;
/** Registra las dos tareas (una vez, con sesión iniciada). */
export async function registerWidgetTasks() {
  if (registered || !WIDGETS_NATIVE || !bg || !vehicleWidget()) return;
  registered = true;
  try {
    if ((await bg.getStatusAsync()) === bg.BackgroundTaskStatus.Available)
      await bg.registerTaskAsync(WIDGET_REFRESH_TASK, { minimumInterval: 15 });
    await Notifications.registerTaskAsync(WIDGET_PUSH_TASK);
  } catch {
    registered = false;
  }
}
