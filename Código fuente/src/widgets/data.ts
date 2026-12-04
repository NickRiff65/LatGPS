import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

import { formatPlate, formatTime, stateLabel, vehicleState } from '@/lib/format';
import type { Position, Vehicle } from '@/services/api/types';
import type { VehicleWidgetProps, WidgetCar } from './types';

/**
 * Lo común del widget para la app abierta (WidgetSync) y para la tarea en segundo plano: armar los datos de
 * los autos, descargar el mini mapa y recordar qué auto muestra. Solo en un development build o en la tienda:
 * en Expo Go y en la web los módulos nativos no existen y todo queda en nada.
 */
export const WIDGETS_NATIVE =
  Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export function load<T>(get: () => { default?: T }): T | undefined {
  if (!WIDGETS_NATIVE) return undefined;
  try {
    return get().default;
  } catch {
    return undefined;
  }
}

type WidgetApi = { updateSnapshot: (p: VehicleWidgetProps) => void };
type Subscription = { remove: () => void };
type WidgetsModule = {
  addUserInteractionListener: (cb: (e: { source: string; target: string }) => void) => Subscription;
  widgetsDirectory?: string | null;
};

/* eslint-disable @typescript-eslint/no-require-imports -- carga diferida: no existen en Expo Go */
let widget: WidgetApi | undefined | null = null;
export function vehicleWidget() {
  if (widget === null) widget = load<WidgetApi>(() => require('./VehicleWidget'));
  return widget;
}
let widgetsModule: WidgetsModule | undefined | null = null;
export function widgetsModuleApi() {
  if (widgetsModule === null)
    widgetsModule = load<WidgetsModule>(() => ({ default: require('expo-widgets') }));
  return widgetsModule;
}
type FsModule = typeof import('expo-file-system');
let fs: FsModule | undefined | null = null;
function fileSystem() {
  if (fs === null) fs = load<FsModule>(() => ({ default: require('expo-file-system') }));
  return fs;
}
/* eslint-enable @typescript-eslint/no-require-imports */

/** Carpeta compartida con el widget (`file://…`), o nada si no hay widget. */
function widgetDir() {
  return widgetsModuleApi()?.widgetsDirectory ?? undefined;
}

/* ---------- Qué auto muestra el widget ---------- */

const STATE_FILE = 'latgps-widget.json';

/** Índice del auto que muestra el widget: lo cambia el toque en el widget; se guarda para la tarea de fondo. */
export function readShownIndex(): number {
  const dir = widgetDir();
  const f = fileSystem();
  if (!dir || !f) return 0;
  try {
    const file = new f.File(dir, STATE_FILE);
    if (!file.exists) return 0;
    const n = Number(JSON.parse(file.textSync()).index);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveShownIndex(index: number) {
  const dir = widgetDir();
  const f = fileSystem();
  if (!dir || !f) return;
  try {
    const file = new f.File(dir, STATE_FILE);
    if (!file.exists) file.create();
    file.write(JSON.stringify({ index }));
  } catch {
    // Sin carpeta del widget: no pasa nada, se vuelve al primer auto.
  }
}

/* ---------- Mini mapa ---------- */

/**
 * Clave de Google Maps Static API (variable de EAS / .env). Sin ella el widget va sin mapa. Es una clave pública
 * (va dentro de la app): en Google Cloud, restringirla solo a "Maps Static API" y con un tope diario.
 */
const STATIC_MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_STATIC_MAPS_KEY;

/** Estilo oscuro y sobrio, igual al fondo del widget: calles grises, sin puntos de interés. */
const MAP_STYLE = [
  'element:geometry|color:0x242422',
  'element:labels.icon|visibility:off',
  'element:labels.text.fill|color:0x8a8a85',
  'element:labels.text.stroke|color:0x1d1d1b',
  'feature:road|element:geometry|color:0x3a3a37',
  'feature:road.highway|element:geometry|color:0x4a4a46',
  'feature:water|element:geometry|color:0x161819',
  'feature:poi|visibility:off',
  'feature:transit|visibility:off',
]
  .map((s) => `style=${encodeURIComponent(s)}`)
  .join('&');

/** Redondeo de la posición para no volver a descargar el mapa si el auto apenas se movió (~100 m). */
const cell = (v: number) => v.toFixed(3);

/**
 * Descarga (o reutiliza) la imagen del mapa con el auto al centro y devuelve su `file://`. Una por auto:
 * al moverse más de ~100 m se reemplaza.
 */
async function carMap(v: Vehicle, p: Position): Promise<string | undefined> {
  const dir = widgetDir();
  const f = fileSystem();
  if (!STATIC_MAPS_KEY || !dir || !f) return undefined;
  const name = `map-${v.id}-${cell(p.lat)}_${cell(p.lng)}.png`;
  try {
    const file = new f.File(dir, name);
    if (file.exists) return file.uri;
    // Borra los mapas anteriores de este auto.
    for (const item of new f.Directory(dir).list()) {
      if (item instanceof f.File && item.name.startsWith(`map-${v.id}-`)) item.delete();
    }
    const color = (v.color ?? '#CA181A').replace('#', '0x');
    const url =
      'https://maps.googleapis.com/maps/api/staticmap' +
      `?center=${p.lat},${p.lng}&zoom=15&size=220x220&scale=2&maptype=roadmap` +
      `&markers=${encodeURIComponent(`color:${color}|${p.lat},${p.lng}`)}` +
      `&${MAP_STYLE}&key=${STATIC_MAPS_KEY}`;
    const out = await f.File.downloadFileAsync(url, file);
    return out.uri;
  } catch {
    return undefined;
  }
}

/* ---------- Datos de los autos ---------- */

/** Autos del widget: sin remolques ni GPS portátiles. */
export const widgetCars = (vehicles: Vehicle[] | undefined) =>
  (vehicles ?? []).filter((v) => v.type !== 'portable');

export async function buildWidgetCars(
  cars: Vehicle[],
  positions: (Position | undefined)[],
  withMaps = true,
): Promise<WidgetCar[]> {
  const now = Date.now();
  return Promise.all(
    cars.map(async (v, k) => {
      const p = positions[k];
      const state = vehicleState(p);
      return {
        name: v.alias ?? formatPlate(v.plate),
        plate: formatPlate(v.plate),
        state,
        label: stateLabel(p, state, now),
        address: p?.address ?? 'Ubicación en el mapa',
        time: p ? formatTime(p.timestamp) : '',
        map: withMaps && p ? await carMap(v, p) : undefined,
      };
    }),
  );
}
