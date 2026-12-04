import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';

import { api } from '@/services/api';
import { keys, useSelectedVehicle } from '@/services/queries';
import { registerWidgetTasks } from './background';
import {
  buildWidgetCars,
  load,
  readShownIndex,
  saveShownIndex,
  vehicleWidget,
  widgetCars,
  widgetsModuleApi,
} from './data';
import type { NavActivityProps } from './types';

/**
 * Widget de inicio y Live Activity. Necesitan un development build: en Expo Go y en la web no existe el
 * módulo nativo, así que se cargan con `require` solo donde corresponde y cualquier falla se ignora.
 */
type ActivityInstance = {
  update: (p: NavActivityProps) => Promise<void>;
  end: (policy?: 'default' | 'immediate', p?: NavActivityProps) => Promise<void>;
};
type ActivityApi = {
  start: (p: NavActivityProps) => ActivityInstance;
  getInstances: () => ActivityInstance[];
};

let activity: ActivityApi | undefined | null = null;
function navActivity() {
  if (activity === null)
    activity =
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- solo iPhone y development build
      Platform.OS === 'ios' ? load<ActivityApi>(() => require('./NavActivity')) : undefined;
  return activity;
}

/**
 * Mantiene el widget al día con todos los autos (sin remolques ni GPS portátiles): estado, dirección, hora del
 * último reporte y mini mapa. Al elegir un auto en la app, el widget lo muestra; tocar el widget pasa al
 * siguiente (el widget cambia solo, y la app lo anota para no devolverlo atrás al mandarle datos nuevos).
 * Con la app cerrada lo actualiza la tarea de src/widgets/background.ts.
 */
export function WidgetSync() {
  const { vehicle, vehicles } = useSelectedVehicle();
  const cars = useMemo(() => widgetCars(vehicles), [vehicles]);
  const positions = useQueries({
    queries: cars.map((v) => ({
      queryKey: keys.position(v.id),
      queryFn: () => api.vehicles.lastPosition(v.id),
      staleTime: Infinity,
    })),
  });
  const last = useRef('');
  // Auto que muestra el widget (índice en `cars`).
  const shown = useRef(readShownIndex());

  useEffect(() => {
    void registerWidgetTasks();
  }, []);

  // Al elegir otro auto en la app, el widget pasa a ese.
  useEffect(() => {
    const k = cars.findIndex((v) => v.id === vehicle?.id);
    if (k >= 0 && k !== shown.current) {
      shown.current = k;
      saveShownIndex(k);
    }
  }, [vehicle?.id, cars]);

  // Toques en el widget: avanzar igual que él, para que la próxima actualización no lo devuelva al primero.
  useEffect(() => {
    const sub = widgetsModuleApi()?.addUserInteractionListener((e) => {
      if (e.source !== 'VehicleWidget' || !cars.length) return;
      shown.current = (shown.current + 1) % cars.length;
      saveShownIndex(shown.current);
    });
    return () => sub?.remove();
  }, [cars.length]);

  const data = positions.map((q) => q.data);
  const dataKey = JSON.stringify(data);
  useEffect(() => {
    const w = vehicleWidget();
    if (!w || !cars.length) return;
    let alive = true;
    void buildWidgetCars(cars, data).then((list) => {
      if (!alive) return;
      const props = { cars: list, index: shown.current % cars.length };
      const key = JSON.stringify(props);
      if (key === last.current) return;
      last.current = key;
      try {
        w.updateSnapshot(props);
      } catch {
        // El widget no está disponible (sin app group o build sin la extensión).
      }
    });
    return () => {
      alive = false;
    };
    // `data` cambia de identidad en cada render: se sigue por su contenido (`dataKey`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cars, dataKey, vehicle?.id]);

  return null;
}

/**
 * Live Activity de la navegación (iPhone): se inicia al partir, se actualiza con cada maniobra y se cierra
 * al llegar o al terminar. Las actualizaciones se limitan a cuando cambia lo que se ve.
 */
export function useNavActivity(props: NavActivityProps | undefined, active: boolean) {
  const inst = useRef<ActivityInstance | undefined>(undefined);
  const last = useRef('');

  useEffect(() => {
    const api = navActivity();
    if (!api) return;
    if (!active || !props) {
      if (inst.current) {
        void inst.current.end('default', props).catch(() => undefined);
        inst.current = undefined;
        last.current = '';
      }
      return;
    }
    // Avance redondeado al 2 %: suficiente para la barra sin saturar ActivityKit.
    const shown = { ...props, progress: Math.round(props.progress * 50) / 50 };
    const key = JSON.stringify(shown);
    if (key === last.current) return;
    last.current = key;
    try {
      if (!inst.current) {
        // Si la app se cerró con una navegación abierta, se reutiliza en vez de duplicarla.
        inst.current = api.getInstances()[0] ?? api.start(shown);
      }
      void inst.current.update(shown).catch(() => undefined);
    } catch {
      inst.current = undefined;
    }
  }, [props, active]);

  // Al salir de la pantalla de navegación, se cierra.
  useEffect(
    () => () => {
      void inst.current?.end('immediate').catch(() => undefined);
      inst.current = undefined;
    },
    [],
  );
}
