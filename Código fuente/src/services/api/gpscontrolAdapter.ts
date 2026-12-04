import AsyncStorage from '@react-native-async-storage/async-storage';

import { COUNTRIES, fromDateKey, toDateKey, toE164 } from '@/lib/format';
import { bearing, distanceM } from '@/lib/geo';
import { TERMS_VERSION } from '@/lib/legal';
import { sampleHasActivity, sampleTrips } from '@/mocks/data';
import { mockMembers, mockSafeZones, simulateMember } from '@/mocks/family';
import { useSession } from '@/store/session';
import { useUiStore } from '@/store/ui';
import { ApiError, type ApiClient } from './client';
import { mockApi } from './mockAdapter';
import type {
  AlertItem,
  AlertType,
  Country,
  CheckIn,
  EmergencyContact,
  FamilyAlert,
  FamilyAlertType,
  BloodType,
  FamilyMember,
  FamilyRelation,
  MemberProfile,
  Geofence,
  GeoPoint,
  LatLng,
  SafeZone,
  SosEvent,
  MemberPosition,
  PlaceResult,
  Position,
  RouteResult,
  RouteStep,
  Session,
  Trip,
  Vehicle,
  VehicleType,
} from './types';

/**
 * La interfaz es la de la app. Aquí solo se cambian las lecturas que el portal de GPSCONTROL sí entrega:
 * sesión, vehículos, posiciones, recorridos, alertas, geocercas, búsqueda y rutas.
 */
export const GPSCONTROL_URL =
  process.env.EXPO_PUBLIC_GPSCONTROL_URL ?? 'https://heartgps.gpscontrol.cl/api/v1';

/** El portal manda la foto como `/api/v1/media/...`. Se le agrega el dominio de la misma URL de la API. */
export function portalAssetUrl(path?: string | null): string | undefined {
  const value = path?.trim();
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  const origin = GPSCONTROL_URL.replace(/\/api\/v1\/?$/, '');
  return `${origin}${value.startsWith('/') ? '' : '/'}${value}`;
}

type LoginPayload = {
  accessToken?: string;
  refreshToken?: string;
  activeCompanyId?: number;
  memberships?: { companyId?: number; companyName?: string; isDefault?: boolean; familyPlanEnabled?: boolean }[];
  familyPlanEnabled?: boolean;
  user?: {
    id?: string | number;
    username?: string;
    firstName?: string;
    lastName?: string;
    name?: string;
    fullName?: string;
    email?: string;
  };
  requires2fa?: boolean;
  twoFactorRequired?: boolean;
  message?: string | string[];
  statusCode?: number;
};

const messageOf = (m?: string | string[]) => (Array.isArray(m) ? m[0] : m);

/** El portal a veces responde "Validation failed" y deja el motivo en `errors`. */
function portalErrorMessage(payload: any, fallback: string): string {
  const errors = Array.isArray(payload?.errors) ? payload.errors : [];
  for (const item of errors) {
    const text = Object.values(item?.constraints ?? {}).find((value) => typeof value === 'string') as
      | string
      | undefined;
    if (!text) continue;
    if (/radius/i.test(text)) return 'El radio debe estar entre 25 y 10.000 metros.';
    if (/^lat|lng|longitud|latitud/i.test(String(item?.field ?? '')) || /lat inválida|lng inválida/i.test(text))
      return 'La zona necesita un punto en el mapa.';
    if (String(item?.field ?? '') === 'name') return 'Ponle un nombre a la zona.';
  }
  const message = messageOf(payload?.message);
  if (!message || message === 'Validation failed' || message === 'Database query failed') return fallback;
  return message;
}

function unwrap(body: unknown): any {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object' && 'data' in body && (body as { data?: unknown }).data !== undefined) {
    return (body as { data: unknown }).data;
  }
  return body;
}

function rows(data: any, key: string): any[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

export async function gpscontrolPost<T>(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ status: number; data?: T }> {
  let res: Response;
  try {
    res = await fetch(`${GPSCONTROL_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('No pudimos conectarnos con GPSCONTROL. Revisa tu conexión.', 'network');
  }
  const data = (await res.json().catch(() => undefined)) as T | undefined;
  return { status: res.status, data };
}

export async function refreshGpscontrol(session: Session): Promise<Session | undefined> {
  if (!session.refreshToken) return undefined;
  const { status, data } = await gpscontrolPost<LoginPayload>('/portal/auth/refresh', {
    refreshToken: session.refreshToken,
  }).catch(() => ({ status: 0, data: undefined }));
  const payload = unwrap(data) as LoginPayload | undefined;
  if (status < 200 || status >= 300 || !payload?.accessToken) return undefined;
  return {
    ...session,
    token: payload.accessToken,
    refreshToken: payload.refreshToken ?? session.refreshToken,
  };
}

async function gpsGet(path: string): Promise<any> {
  const session = useSession.getState().session;
  if (!session?.token || session.token.startsWith('mock.')) {
    throw new ApiError('Inicia sesión con tu usuario de GPSCONTROL.', 'unauthorized');
  }
  const call = async (token: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(`${GPSCONTROL_URL}${path}`, {
        headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
        signal: ctrl.signal,
      });
      const json = await res.json().catch(() => undefined);
      return { status: res.status, json };
    } finally {
      clearTimeout(timer);
    }
  };
  let { status, json } = await call(session.token);
  if (status === 401) {
    const next = await refreshGpscontrol(session);
    if (next) {
      await useSession.getState().signIn(next);
      ({ status, json } = await call(next.token));
    }
  }
  if (status < 200 || status >= 300) {
    const payload = unwrap(json) as { message?: string | string[] } | undefined;
    throw new ApiError(messageOf(payload?.message) ?? 'GPSCONTROL no respondió.', 'unknown');
  }
  return unwrap(json);
}

async function gpsSend(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  fallback = 'No pudimos guardar la zona.',
): Promise<any> {
  const session = useSession.getState().session;
  if (!session?.token || session.token.startsWith('mock.')) {
    throw new ApiError('Inicia sesión con tu usuario de GPSCONTROL.', 'unauthorized');
  }
  const call = async (token: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(`${GPSCONTROL_URL}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const json = await res.json().catch(() => undefined);
      return { status: res.status, json };
    } finally {
      clearTimeout(timer);
    }
  };
  let { status, json } = await call(session.token);
  if (status === 401) {
    const next = await refreshGpscontrol(session);
    if (next) {
      await useSession.getState().signIn(next);
      ({ status, json } = await call(next.token));
    }
  }
  if (status < 200 || status >= 300) {
    const payload = unwrap(json) as { message?: string | string[] } | undefined;
    throw new ApiError(portalErrorMessage(payload, fallback), status === 429 ? 'rejected' : 'unknown');
  }
  return unwrap(json);
}

function zoneGeometry(input: { center: LatLng; points?: LatLng[]; radiusM?: number }) {
  if (input.points && input.points.length >= 3) {
    const ring = input.points.map(([lat, lng]) => [lng, lat]);
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([...first]);
    return { geofenceType: 'polygon' as const, geometry: { type: 'Polygon', coordinates: [ring] } };
  }
  return {
    geofenceType: 'circle' as const,
    geometry: { type: 'Point', coordinates: [input.center[1], input.center[0]] },
    radiusMeters: input.radiusM,
  };
}

function vehicleTypeOf(raw?: string): VehicleType {
  const text = (raw ?? '').toLowerCase();
  if (text.includes('moto')) return 'motorcycle';
  if (text.includes('truck') || text.includes('camion') || text.includes('camión')) return 'truck';
  if (text.includes('port')) return 'portable';
  return 'car';
}

function toVehicle(raw: any): Vehicle {
  const plate = String(raw.plateNumber || raw.internalCode || raw.id);
  const brand = [raw.brand, raw.model].filter(Boolean).join(' ');
  const code = raw.internalCode ? String(raw.internalCode) : '';
  return {
    id: String(raw.id),
    plate,
    alias: code && code !== plate ? code : brand || plate,
    type: vehicleTypeOf(raw.vehicleType),
    color: '#CA181A',
    marker: 'flecha_navegacion',
    features: { engineCut: true, historyDays: 90, geofences: true, sos: true },
  };
}

function gsmLevel(value: unknown): 0 | 1 | 2 | 3 | 4 | undefined {
  const n = Number(value);
  if (!Number.isFinite(n)) return undefined;
  if (n <= 4) return n as 0 | 1 | 2 | 3 | 4;
  if (n < 8) return 1;
  if (n < 15) return 2;
  if (n < 22) return 3;
  return 4;
}

function stampOf(raw: any): string {
  const value = raw.deviceTime ?? raw.gpsTime ?? raw.updatedAt ?? raw.timestamp ?? raw.time;
  if (typeof value === 'number') return new Date(value).toISOString();
  if (typeof value === 'string' && value) return value;
  return new Date().toISOString();
}

function toPosition(raw: any): Position | undefined {
  const lat = Number(raw.lat ?? raw.latitude);
  const lng = Number(raw.lng ?? raw.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return {
    vehicleId: String(raw.vehicleId ?? raw.id),
    lat,
    lng,
    speedKmh: Math.round(Number(raw.speed ?? raw.speedKmh ?? 0)),
    heading: Number(raw.heading ?? 0),
    timestamp: stampOf(raw),
    ignition: Boolean(raw.ignitionOn ?? raw.ignition),
    deviceBattery: raw.batteryLevel == null ? undefined : Number(raw.batteryLevel),
    gsmSignal: gsmLevel(raw.gsmSignal),
    gpsFix: Number(raw.satellites ?? 1) > 0,
  };
}

let positionsAt = 0;
let positionsCache: Position[] = [];

async function loadPositions(): Promise<Position[]> {
  if (Date.now() - positionsAt < 8000 && positionsCache.length) return positionsCache;
  const data = await gpsGet('/portal/fleet/positions?updatedSince=1970-01-01T00:00:00.000Z');
  positionsCache = rows(data, 'positions').map(toPosition).filter((p): p is Position => !!p);
  positionsAt = Date.now();
  return positionsCache;
}

const addresses = new Map<string, string>();

async function withAddress(position: Position): Promise<Position> {
  const key = `${position.vehicleId}:${position.lat.toFixed(3)}:${position.lng.toFixed(3)}`;
  const cached = addresses.get(key);
  if (cached) return { ...position, address: cached };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${position.lat}&lon=${position.lng}`,
      { headers: { Accept: 'application/json', 'User-Agent': 'LATGPS/1.0' }, signal: ctrl.signal },
    );
    const json = await res.json();
    const address = String(json.display_name ?? '')
      .split(',')
      .slice(0, 2)
      .map((part: string) => part.trim())
      .filter(Boolean)
      .join(', ');
    if (address) addresses.set(key, address);
    return { ...position, address: address || undefined };
  } catch {
    return position;
  } finally {
    clearTimeout(timer);
  }
}

function alertType(raw: any): AlertType {
  const code = `${raw.code ?? ''} ${raw.label ?? ''}`.toLowerCase();
  if (code.includes('overspeed') || code.includes('veloc')) return 'overspeed';
  if (code.includes('ignition_off') || code.includes('apag')) return 'ignition_off';
  if (code.includes('ignition') || code.includes('encend')) return 'ignition_on';
  if (code.includes('exit') || code.includes('sali')) return 'geofence_out';
  if (code.includes('enter') || code.includes('geofence') || code.includes('entr')) return 'geofence_in';
  if (code.includes('battery') || code.includes('bater')) return 'low_battery';
  if (code.includes('engine_off') || code.includes('mov')) return 'movement_engine_off';
  return 'power_cut';
}

function numAt(value: unknown, index: number): number {
  const list = value as number[] | undefined;
  return Number(list?.[index] ?? 0);
}

type TrackPoint = { lat: number; lng: number; t: number; spd: number };

/** Una parada de varios minutos parte el día en recorridos distintos. */
const STOP_GAP_MS = 4 * 60 * 1000;
const MIN_TRIP_M = 80;

/** Conserva los puntos que doblan o avanzan, para que la línea siga la calle y no corte por encima. */
function keepStreet(points: TrackPoint[]) {
  if (points.length <= 2) return points;
  const kept = [points[0]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const last = kept[kept.length - 1];
    const point = points[i];
    const moved = distanceM([last.lat, last.lng], [point.lat, point.lng]) >= 18;
    if (moved || Math.abs(point.spd - last.spd) >= 25) kept.push(point);
  }
  kept.push(points[points.length - 1]);
  if (kept.length <= 900) return kept;
  const step = Math.ceil(kept.length / 900);
  const slim = kept.filter((_, i) => i % step === 0);
  if (slim[slim.length - 1] !== kept[kept.length - 1]) slim.push(kept[kept.length - 1]);
  return slim;
}

async function portalTrips(vehicleId: string, date: string): Promise<Trip[]> {
  const track = await gpsGet(
    `/portal/history/track?vehicleId=${encodeURIComponent(vehicleId)}&from=${date}&to=${date}`,
  );
  const points = track?.points ?? {};
  const count = Number(track?.pointCount ?? points.lat?.length ?? 0);
  if (!count || !points.lat || !points.lng) return [];
  const raw: TrackPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const lat = numAt(points.lat, i);
    const lng = numAt(points.lng, i);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    raw.push({ lat, lng, t: numAt(points.t, i), spd: numAt(points.spd, i) });
  }
  if (!raw.length) return [];
  const chunks: TrackPoint[][] = [];
  let current: TrackPoint[] = [];
  for (const point of raw) {
    const prev = current[current.length - 1];
    if (prev && point.t - prev.t > STOP_GAP_MS) {
      chunks.push(current);
      current = [];
    }
    current.push(point);
  }
  if (current.length) chunks.push(current);
  const trips: Trip[] = [];
  chunks.forEach((chunk, index) => {
    let meters = 0;
    for (let i = 1; i < chunk.length; i += 1) {
      meters += distanceM(
        [chunk[i - 1].lat, chunk[i - 1].lng],
        [chunk[i].lat, chunk[i].lng],
      );
    }
    if (meters < MIN_TRIP_M && chunks.length > 1) return;
    const pathPts = keepStreet(chunk);
    const pathTimes = pathPts.map((point) => point.t);
    const start = pathTimes[0] || Date.parse(`${date}T12:00:00`);
    const end = pathTimes[pathTimes.length - 1] || start;
    trips.push({
      id: `${vehicleId}-${date}-${index}`,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      distanceKm: meters / 1000,
      maxSpeed: Math.round(Math.max(0, ...chunk.map((point) => point.spd))),
      path: pathPts.map((point) => [point.lat, point.lng] as LatLng),
      pathTimes,
      pathSpeeds: pathPts.map((point) => point.spd),
      events: [],
    });
  });
  return trips;
}

/** El historial real manda. Si ese día el portal no tiene puntos, se usa el recorrido de prueba. */
async function trackOf(vehicleId: string, date: string): Promise<Trip[]> {
  try {
    const trips = await portalTrips(vehicleId, date);
    if (trips.length) return trips;
  } catch {
    /* Sigue el recorrido de prueba para poder ver el mapa y la reproducción. */
  }
  return sampleTrips(vehicleId, date);
}

let zoneTypeIds: { zone?: number; safe?: number } | undefined;

/** Catálogo de la empresa: `zone` es la geocerca y `zona_segura` es la de la familia. */
async function loadZoneTypeIds() {
  if (zoneTypeIds) return zoneTypeIds;
  const found: { zone?: number; safe?: number } = {};
  try {
    const data = await gpsGet('/portal/zones/types');
    const list = Array.isArray(data) ? data : [];
    for (const item of list) {
      const code = String(item?.code ?? '').trim().toLowerCase();
      const id = Number(item?.id);
      if (!Number.isFinite(id)) continue;
      if (code === 'zone') found.zone = id;
      if (code === 'zona_segura') found.safe = id;
    }
  } catch {
    /* Sin el catálogo se distingue por el nombre del tipo. */
  }
  zoneTypeIds = found;
  return found;
}

/** La ruta de zonas trae todas las de la empresa. La zona segura es de la familia y va por otro listado. */
function isSafeZoneFeature(feature: any, types: { safe?: number }): boolean {
  const props = feature?.properties ?? {};
  const code = String(props.zoneTypeCode ?? props.typeCode ?? '').trim().toLowerCase();
  if (code === 'zona_segura') return true;
  if (String(props.zoneTypeName ?? '').trim().toLowerCase() === 'zona segura') return true;
  const id = Number(props.zoneTypeId);
  return types.safe != null && id === types.safe;
}

function ringOf(geometry: any): LatLng[] {
  const coords = geometry?.type === 'Polygon' ? geometry.coordinates?.[0] : geometry?.coordinates;
  if (!Array.isArray(coords)) return [];
  const pairs = (geometry?.type === 'LineString' ? coords : coords).filter(Array.isArray);
  const step = Math.max(1, Math.ceil(pairs.length / 30));
  const points = pairs
    .filter((_: unknown, i: number) => i % step === 0)
    .map((pair: number[]) => [Number(pair[1]), Number(pair[0])] as LatLng)
    .filter((pair: LatLng) => Number.isFinite(pair[0]) && Number.isFinite(pair[1]));
  if (points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) points.pop();
  }
  return points;
}

function shapeOf(feature: any): { points?: LatLng[]; center?: LatLng; radiusM: number } | undefined {
  const props = feature?.properties ?? {};
  const geom = feature?.geometry ?? props.geometry;
  const stated = Number(props.radiusMeters ?? props.radiusM);
  if (geom?.type === 'Point' && Array.isArray(geom.coordinates)) {
    const lat = Number(geom.coordinates[1]);
    const lng = Number(geom.coordinates[0]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
    return { center: [lat, lng], radiusM: Number.isFinite(stated) && stated > 0 ? stated : 150 };
  }
  const points = ringOf(geom);
  if (points.length < 3) return undefined;
  const center: LatLng = [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
  const reach = points.reduce((max, point) => Math.max(max, distanceM(center, point)), 0);
  return {
    points,
    center,
    radiusM: Number.isFinite(stated) && stated > 0 ? stated : Math.max(50, Math.round(reach)),
  };
}

const TURN: Record<string, string> = {
  left: 'a la izquierda',
  right: 'a la derecha',
  'slight left': 'levemente a la izquierda',
  'slight right': 'levemente a la derecha',
  straight: 'recto',
  uturn: 'en U',
};

function instruction(type: string, modifier: string | undefined, road: string) {
  const where = road ? ` en ${road}` : '';
  if (type === 'arrive') return 'Llegaste';
  if (type === 'depart') return `Sal${where}`;
  if (type === 'roundabout') return `Entra a la rotonda${where}`;
  const turn = TURN[modifier ?? ''];
  return turn ? `Gira ${turn}${where}` : `Sigue${where || ' derecho'}`;
}

/** El demo público a veces no responde desde el teléfono. El segundo es el mismo formato OSRM. */
const OSRM_BASES = [
  'https://router.project-osrm.org/route/v1/driving',
  'https://routing.openstreetmap.de/routed-car/route/v1/driving',
];

function osrmPair(point: GeoPoint): string | undefined {
  const lat = Number(point?.lat);
  const lng = Number(point?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return `${lng.toFixed(6)},${lat.toFixed(6)}`;
}

/** El proxy del portal ya simplifica la línea. Si viniera muy densa, se adelgaza para no trabar el mapa. */
function thinPath(path: LatLng[], max = 700): LatLng[] {
  if (path.length <= max) return path;
  const step = Math.ceil((path.length - 1) / (max - 1));
  const out: LatLng[] = [];
  for (let i = 0; i < path.length - 1; i += step) out.push(path[i]);
  out.push(path[path.length - 1]);
  return out;
}

function turnModifier(delta: number): string {
  const abs = Math.abs(delta);
  if (abs >= 150) return 'uturn';
  const side = delta > 0 ? 'right' : 'left';
  return abs < 50 ? `slight ${side}` : side;
}

/** El proxy del portal trae la calle, pero no las maniobras. Se arman con los cambios de rumbo. */
function stepsFromPath(path: LatLng[], durationS: number): RouteStep[] {
  if (path.length < 2) return [];
  const seg: number[] = [];
  let full = 0;
  for (let i = 1; i < path.length; i++) {
    const d = distanceM(path[i - 1], path[i]);
    seg.push(d);
    full += d;
  }
  const cuts = [0];
  let since = 0;
  let heading = bearing(path[0], path[1]);
  for (let i = 1; i < path.length - 1; i++) {
    since += seg[i - 1];
    const next = bearing(path[i], path[i + 1]);
    const delta = ((next - heading + 540) % 360) - 180;
    if (Math.abs(delta) >= 45 && since >= 40) {
      cuts.push(i);
      heading = next;
      since = 0;
    }
  }
  cuts.push(path.length - 1);
  const along = (index: number) => {
    let m = 0;
    for (let i = 0; i < index; i++) m += seg[i];
    return m;
  };
  const steps: RouteStep[] = [];
  for (let c = 0; c < cuts.length - 1; c++) {
    const start = cuts[c];
    const end = cuts[c + 1];
    const dist = Math.max(0, Math.round(along(end) - along(start)));
    let maneuver = 'depart';
    let modifier: string | undefined;
    if (c > 0 && start > 0) {
      const before = bearing(path[start - 1], path[start]);
      const after = bearing(path[start], path[Math.min(path.length - 1, start + 1)]);
      maneuver = 'turn';
      modifier = turnModifier(((after - before + 540) % 360) - 180);
    }
    steps.push({
      instruction: instruction(maneuver, modifier, ''),
      distanceM: dist,
      durationS: full ? Math.round((durationS * dist) / full) : 0,
      location: path[start],
      maneuver,
      modifier,
    });
  }
  steps.push({
    instruction: 'Llegaste',
    distanceM: 0,
    durationS: 0,
    location: path[path.length - 1],
    maneuver: 'arrive',
  });
  return steps;
}

/** Primero el proxy del portal (rápido). El demo público queda de respaldo y con tope corto. */
async function portalDrive(a: string, b: string): Promise<any | undefined> {
  const session = useSession.getState().session;
  if (!session?.token || session.token.startsWith('mock.')) return undefined;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(
      `${GPSCONTROL_URL}/portal/routing/drive?coords=${encodeURIComponent(`${a};${b}`)}`,
      {
        headers: { Accept: 'application/json', Authorization: `Bearer ${session.token}` },
        signal: ctrl.signal,
      },
    );
    if (!res.ok) return undefined;
    const data = unwrap(await res.json().catch(() => undefined));
    const route = data?.routes?.[0];
    if (data?.code === 'Ok' && route?.geometry?.coordinates?.length) return route;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
  return undefined;
}

/** Geometría siguiendo calles. Si un servidor no contesta, prueba el siguiente. */
async function osrmDriving(from: GeoPoint, to: GeoPoint): Promise<any> {
  const a = osrmPair(from);
  const b = osrmPair(to);
  if (!a || !b) throw new ApiError('No hay ruta para ese destino.', 'not_found');
  const portal = await portalDrive(a, b);
  if (portal) return portal;
  const path = `${a};${b}?overview=simplified&geometries=geojson&steps=true`;
  let answered = false;
  for (const base of OSRM_BASES) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(`${base}/${path}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'LATGPS/1.0' },
        signal: ctrl.signal,
      });
      if (!res.ok && res.status !== 400) continue;
      answered = true;
      const json = (await res.json().catch(() => undefined)) as
        | { code?: string; routes?: any[] }
        | undefined;
      const route = json?.routes?.[0];
      if (json?.code === 'Ok' && route?.geometry?.coordinates?.length) return route;
    } catch {
      // Red, tiempo agotado o el servidor cortó la conexión: el siguiente.
    } finally {
      clearTimeout(timer);
    }
  }
  throw new ApiError(
    answered
      ? 'No hay ruta para ese destino.'
      : 'No pudimos calcular la ruta. Revisa tu conexión e inténtalo de nuevo.',
    answered ? 'not_found' : 'network',
  );
}

function companiesOf(list: unknown): { id: number; name: string }[] {
  if (!Array.isArray(list)) return [];
  const out: { id: number; name: string }[] = [];
  for (const raw of list) {
    const item = raw as { companyId?: number; id?: number; companyName?: string; name?: string };
    const id = Number(item?.companyId ?? item?.id);
    const name = String(item?.companyName ?? item?.name ?? '').trim();
    if (!Number.isFinite(id) || !name || out.some((c) => c.id === id)) continue;
    out.push({ id, name });
  }
  return out;
}

const KINSHIP: Record<string, FamilyRelation> = {
  son: 'hijo',
  hijo: 'hijo',
  daughter: 'hija',
  hija: 'hija',
  spouse: 'pareja',
  pareja: 'pareja',
  mother: 'madre',
  madre: 'madre',
  father: 'padre',
  padre: 'padre',
  grandfather: 'abuelo',
  abuelo: 'abuelo',
  grandmother: 'abuela',
  abuela: 'abuela',
  brother: 'hermano',
  hermano: 'hermano',
  sister: 'hermana',
  hermana: 'hermana',
  other: 'otro',
  otro: 'otro',
};

const MEMBER_COLORS = ['#CA181A', '#1D4ED8', '#047857', '#B45309', '#7C3AED', '#0F766E'];

const FAMILY_CONTROLS: FamilyMember['controls'] = {
  safeZoneAlerts: true,
  lowBatteryAlert: true,
  phoneOffAlert: true,
  curfew: { enabled: false, from: '22:00', to: '07:00' },
  inactivity: { enabled: false, hours: 12 },
  lockSharing: false,
};

let familyCache: { enabled: boolean; members: FamilyMember[]; positions: MemberPosition[] } = {
  enabled: false,
  members: [],
  positions: [],
};
let familyFlight: Promise<{ enabled: boolean; members: FamilyMember[]; positions: MemberPosition[] }> | null =
  null;

function clearPortalCaches() {
  positionsAt = 0;
  positionsCache = [];
  familyFlight = null;
  familyCache = { enabled: false, members: [], positions: [] };
}

function plain(value: unknown) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function relationOf(raw: { familyKinship?: string; familyKinshipLabel?: string }): FamilyRelation {
  for (const value of [raw.familyKinship, raw.familyKinshipLabel]) {
    const key = plain(value);
    if (key && KINSHIP[key]) return KINSHIP[key];
  }
  return 'otro';
}

/**
 * Familia de la empresa activa, directo de `GET /portal/family/positions`.
 * Si esa empresa todavía no tiene familiares, la app muestra la familia de demostración.
 */
function portalHasFamily(loaded: { enabled: boolean; members: FamilyMember[] }) {
  return loaded.enabled && loaded.members.length > 0;
}

function demoFamilyZones() {
  return mockSafeZones('familia');
}

const SAFE_ZONE_KEY = 'latgps.safeZones';
let safeZoneMemory: SafeZone[] | undefined;
let safeZoneLoad: Promise<SafeZone[]> | undefined;

async function localSafeZones(portalFamily: boolean) {
  if (safeZoneMemory) return safeZoneMemory;
  if (!safeZoneLoad) {
    safeZoneLoad = (async () => {
      try {
        const raw = await AsyncStorage.getItem(SAFE_ZONE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SafeZone[];
          if (Array.isArray(parsed)) {
            safeZoneMemory = parsed;
            return parsed;
          }
        }
      } catch {
        // Si el teléfono no puede leerlas, se parte de las de demostración.
      }
      safeZoneMemory = portalFamily ? [] : demoFamilyZones().map((zone) => ({ ...zone }));
      return safeZoneMemory;
    })();
  }
  return safeZoneLoad;
}

async function saveSafeZones(list: SafeZone[]) {
  safeZoneMemory = list;
  await AsyncStorage.setItem(SAFE_ZONE_KEY, JSON.stringify(list));
}

/** El plan familiar está activo cuando el portal responde la familia (un 403 deja la demostración). */
async function familyPlanOn() {
  const loaded = await loadFamily();
  return loaded.enabled;
}

function listOf(data: any, keys: string[]): any[] {
  if (Array.isArray(data)) return data;
  for (const key of keys) if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

function splitContact(contact: string): { country: Country; phone: string } {
  const digits = contact.replace(/\D/g, '');
  const ranked = (Object.keys(COUNTRIES) as Country[]).sort(
    (a, b) => COUNTRIES[b].dial.length - COUNTRIES[a].dial.length,
  );
  for (const country of ranked) {
    const dial = COUNTRIES[country].dial.replace('+', '');
    if (digits.startsWith(dial)) return { country, phone: digits.slice(dial.length) };
  }
  return { country: 'CL', phone: digits };
}

function contactFromPortal(raw: any): EmergencyContact | undefined {
  const id = String(raw?.id ?? '');
  const name = String(raw?.name ?? '').trim();
  const contact = String(raw?.contact ?? raw?.phone ?? '').trim();
  if (!id || !name || !contact) return undefined;
  const { country, phone } = splitContact(contact);
  return {
    id,
    name,
    country,
    phone,
    description: raw?.description ? String(raw.description) : undefined,
    ownerName: raw?.ownerName ? String(raw.ownerName) : undefined,
    ownerUserId: raw?.ownerUserId != null ? String(raw.ownerUserId) : undefined,
    isOwn: raw?.isOwn !== false,
  };
}

function zoneToPortal(
  input: {
    name: string;
    center: LatLng;
    radiusM: number;
    points?: LatLng[];
    isActive?: boolean;
  },
  options?: { includeActive?: boolean },
) {
  // Al crear, el portal rechaza `isActive` ("property isActive should not exist"). Solo va al editar.
  const active = options?.includeActive ? { isActive: input.isActive !== false } : {};
  const lat = input.center[0];
  const lng = input.center[1];
  if (input.points && input.points.length >= 3) {
    const ring = input.points.map(([pointLat, pointLng]) => [pointLng, pointLat]);
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) ring.push([...first]);
    return {
      ...active,
      name: input.name,
      shape: 'polygon' as const,
      lat,
      lng,
      geometry: { type: 'Polygon' as const, coordinates: [ring] },
    };
  }
  return {
    ...active,
    name: input.name,
    shape: 'circle' as const,
    lat,
    lng,
    radiusMeters: Math.min(10_000, Math.max(25, Math.round(input.radiusM))),
  };
}

function zoneFromPortal(raw: any): SafeZone | undefined {
  const props = raw?.properties && typeof raw.properties === 'object' ? raw.properties : raw;
  const feature = raw?.geometry ? { ...raw, properties: props } : { properties: props, geometry: props?.geometry };
  const id = String(raw?.id ?? props?.id ?? '');
  const name = String(props?.name ?? raw?.name ?? '').trim();
  const shape = shapeOf(feature);
  const lat = Number(props?.lat ?? raw?.lat ?? props?.center?.lat);
  const lng = Number(props?.lng ?? raw?.lng ?? props?.center?.lng);
  const center: LatLng | undefined = shape?.center
    ?? (Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : undefined);
  const stated = Number(props?.radiusMeters ?? props?.radiusM ?? raw?.radiusMeters);
  if (!id || !name || !center) return undefined;
  return {
    id,
    name,
    icon: 'pin',
    center,
    radiusM: shape?.radiusM ?? (Number.isFinite(stated) && stated > 0 ? stated : 150),
    points: shape?.points,
    memberIds: [],
    isOwn: props?.isOwn !== false && raw?.isOwn !== false,
    isActive: props?.isActive !== false && raw?.isActive !== false,
    ownerName: props?.ownerName ? String(props.ownerName) : undefined,
    ownerUserId: props?.ownerUserId != null ? String(props.ownerUserId) : undefined,
  };
}

const INBOX_KIND: Record<string, FamilyAlertType> = {
  safe_zone_enter: 'zone_in',
  safe_zone_exit: 'zone_out',
  sos: 'sos',
  checkin: 'checkin',
  checkin_reply: 'checkin_reply',
};

function alertFromInbox(raw: any): FamilyAlert | undefined {
  const type = INBOX_KIND[String(raw?.kind ?? raw?.type ?? '')];
  const id = String(raw?.id ?? '');
  if (!type || !id) return undefined;
  const lat = Number(raw?.lat);
  const lng = Number(raw?.lng);
  const title = String(raw?.title ?? '').trim();
  const body = String(raw?.text ?? raw?.body ?? raw?.message ?? '').trim();
  const text = body && title && body !== title ? `${title}. ${body}` : body || title;
  const checkInId =
    raw?.checkinId != null
      ? String(raw.checkinId)
      : raw?.checkInId != null
        ? String(raw.checkInId)
        : type === 'checkin' || type === 'checkin_reply'
          ? id
          : undefined;
  return {
    id,
    memberId: String(raw?.fromUserId ?? raw?.userId ?? raw?.memberId ?? raw?.ownerUserId ?? ''),
    type,
    timestamp: String(raw?.createdAt ?? raw?.timestamp ?? raw?.at ?? new Date().toISOString()),
    lat: Number.isFinite(lat) ? lat : 0,
    lng: Number.isFinite(lng) ? lng : 0,
    zoneName: raw?.zoneName ? String(raw.zoneName) : undefined,
    text: text || undefined,
    active: type === 'sos' && raw?.read !== true && raw?.unread !== false,
    read: raw?.read === true || raw?.unread === false,
    checkInId,
  };
}

async function markInbox(ids?: string[]) {
  const body =
    ids && ids.length
      ? { ids: ids.map((id) => (/^\d+$/.test(id) ? Number(id) : id)) }
      : {};
  await gpsSend('POST', '/portal/family/inbox/read', body, 'No pudimos marcar los avisos.');
}

function sosFromPortal(raw: any, fallback?: { phone?: { lat: number; lng: number }; vehicleId?: string }): SosEvent {
  const lat = Number(raw?.lat);
  const lng = Number(raw?.lng);
  const who = [raw?.senderName ?? raw?.name, raw?.kinship ?? raw?.relation].filter(Boolean).join(' · ');
  const note = String(raw?.message ?? raw?.text ?? who).trim();
  return {
    id: String(raw?.id ?? `sos_${Date.now()}`),
    vehicleId: fallback?.vehicleId,
    phone:
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : fallback?.phone,
    notified: [],
    familyNotified: [],
    acknowledgedBy: [],
    locationUpdates: 0,
    escalated: false,
    status: 'sent',
    createdAt: String(raw?.createdAt ?? raw?.timestamp ?? new Date().toISOString()),
    note: note || undefined,
  };
}

/** Id del usuario en el portal. La sesión lo guarda con el prefijo `gc_`. */
function portalUserId(): string {
  const id = useSession.getState().session?.user.id ?? '';
  return id.startsWith('gc_') ? id.slice(3) : id;
}

function portalRef(id: string): number | string {
  return /^\d+$/.test(id) ? Number(id) : id;
}

function checkInFromPortal(raw: any): CheckIn | undefined {
  const id = String(raw?.id ?? '');
  if (!id) return undefined;
  const reply = String(raw?.reply ?? raw?.replyMessage ?? raw?.answer ?? '').trim();
  const statusRaw = String(raw?.status ?? '').toLowerCase();
  let status: CheckIn['status'] = 'pending';
  if (statusRaw === 'ok' || statusRaw === 'help') status = statusRaw;
  else if (statusRaw === 'answered' || reply) {
    if (/necesito ayuda/i.test(reply)) status = 'help';
    else if (/estoy bien/i.test(reply)) status = 'ok';
    else status = 'answered';
  }
  const toUserId = raw?.toUserId != null ? String(raw.toUserId) : undefined;
  const fromUserId = raw?.fromUserId != null ? String(raw.fromUserId) : undefined;
  return {
    id,
    memberId: toUserId ?? fromUserId ?? '',
    status,
    requestedAt: String(raw?.createdAt ?? raw?.requestedAt ?? new Date().toISOString()),
    answeredAt: raw?.answeredAt ? String(raw.answeredAt) : status === 'pending' ? undefined : new Date().toISOString(),
    message: String(raw?.message ?? '').trim() || '¿Estás bien?',
    reply: reply || undefined,
    fromUserId,
    toUserId,
    fromName: raw?.fromName
      ? String(raw.fromName)
      : raw?.senderName
        ? String(raw.senderName)
        : undefined,
  };
}

const BLOOD_VALUES: BloodType[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function profileText(value: unknown): string | undefined {
  const text = value == null ? '' : String(value).trim();
  return text || undefined;
}

/** La edad no viene del portal: solo la fecha, y la app la calcula. */
function profileFromPortal(raw: any): MemberProfile | undefined {
  const src = raw?.profile && typeof raw.profile === 'object' ? raw.profile : raw;
  if (!src || typeof src !== 'object') return undefined;
  const birthRaw = String(src.birthDate ?? '').slice(0, 10);
  const birthDate = /^\d{4}-\d{2}-\d{2}$/.test(birthRaw) ? birthRaw : undefined;
  const bloodRaw = String(src.bloodType ?? '').trim().toUpperCase();
  const bloodType = BLOOD_VALUES.find((item) => item === bloodRaw);
  const profile: MemberProfile = {
    birthDate,
    bloodType,
    allergies: profileText(src.allergies),
    conditions: profileText(src.medicalConditions ?? src.conditions),
    medications: profileText(src.medications),
    healthInsurance: profileText(src.healthInsurance),
    doctor: profileText(src.healthProvider ?? src.doctor),
    school: profileText(src.occupation ?? src.school),
    notes: profileText(src.importantNotes ?? src.notes),
  };
  return Object.values(profile).some(Boolean) ? profile : undefined;
}

/** Un campo vacío se envía en null para borrarlo. Lo que no va en el cuerpo, el portal lo conserva. */
function profileToPortal(profile: MemberProfile) {
  const clear = (value?: string) => value ?? null;
  return {
    birthDate: clear(profile.birthDate),
    bloodType: clear(profile.bloodType),
    allergies: clear(profile.allergies),
    medicalConditions: clear(profile.conditions),
    medications: clear(profile.medications),
    healthInsurance: clear(profile.healthInsurance),
    healthProvider: clear(profile.doctor),
    occupation: clear(profile.school),
    importantNotes: clear(profile.notes),
  };
}

function profileOfResponse(data: any, userId: string): MemberProfile | undefined {
  const list = listOf(data, ['profiles', 'members', 'users']);
  const row = list.find((raw) => String(raw?.userId ?? raw?.id ?? '') === userId);
  return profileFromPortal(row ?? data);
}

async function loadProfiles(): Promise<Map<string, MemberProfile>> {
  const data = await gpsGet('/portal/family/profiles');
  const profiles = new Map<string, MemberProfile>();
  for (const raw of listOf(data, ['profiles', 'members', 'users'])) {
    const id = String(raw?.userId ?? raw?.id ?? '');
    const profile = profileFromPortal(raw);
    if (id && profile) profiles.set(id, profile);
  }
  return profiles;
}

async function listCheckIns(): Promise<CheckIn[]> {
  const data = await gpsGet('/portal/family/checkins?limit=100');
  return listOf(data, ['checkins', 'items'])
    .map(checkInFromPortal)
    .filter((item): item is CheckIn => !!item);
}
async function loadFamily(): Promise<{ enabled: boolean; members: FamilyMember[]; positions: MemberPosition[] }> {
  if (familyFlight) return familyFlight;
  familyFlight = (async () => {
    try {
      const body = await gpsGet('/portal/family/positions');
      const list = Array.isArray(body) ? body : Array.isArray(body?.members) ? body.members : [];
      const members: FamilyMember[] = [];
      const positions: MemberPosition[] = [];
      for (const raw of list) {
        const relation = relationOf(raw ?? {});
        const id = String(raw?.userId ?? raw?.id ?? '');
        if (!id) continue;
        const name = String(raw?.fullName || raw?.username || 'Familiar');
        members.push({
          id,
          name,
          relation,
          color: MEMBER_COLORS[members.length % MEMBER_COLORS.length],
          admin: false,
          minor: relation === 'hijo' || relation === 'hija',
          country: 'CL',
          photoUrl: portalAssetUrl(raw?.photoUrl),
          controls: FAMILY_CONTROLS,
        });
        const lat = Number(raw?.mobileLastLat);
        const lng = Number(raw?.mobileLastLng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !raw?.mobileLastPositionAt) continue;
        const battery = Number(raw?.mobileLastBatteryPct);
        const hasBattery = raw?.mobileLastBatteryPct != null && raw?.mobileLastBatteryPct !== '' && Number.isFinite(battery);
        positions.push({
          memberId: id,
          lat,
          lng,
          accuracyM: 50,
          timestamp: String(raw.mobileLastPositionAt),
          batteryPct: hasBattery ? Math.max(0, Math.min(100, Math.round(battery))) : undefined,
          charging: false,
          activity: 'still',
          speedKmh: 0,
          paused: false,
        });
      }
      familyCache = { enabled: true, members, positions };
    } catch {
      familyCache = { enabled: false, members: [], positions: [] };
    }
    return familyCache;
  })().finally(() => {
    familyFlight = null;
  });
  return familyFlight;
}

/**
 * Empresa activa y plan familiar, desde el portal. No cambia de empresa: eso solo ocurre si la persona lo toca.
 */
export async function syncPortalAccount() {
  const session = useSession.getState().session;
  if (!session?.token || session.token.startsWith('mock.')) return;
  const data = await gpsGet('/portal/me');
  const memberships = Array.isArray(data?.memberships) ? data.memberships : [];
  const companies = companiesOf(memberships);
  const companyId = Number(data?.activeCompanyId ?? session.user.companyId);
  const active = companies.find((c) => c.id === companyId) ?? companies[0];
  const family = await loadFamily().catch(() => familyCache);
  const familyPlan =
    family.enabled ||
    data?.familyPlanEnabled === true ||
    memberships.some((m: { familyPlanEnabled?: boolean }) => m?.familyPlanEnabled === true);
  const permissions = Array.isArray(data?.permissions)
    ? data.permissions.map((code: unknown) => String(code))
    : session.user.permissions;
  await useSession.getState().updateUser({
    companyId: Number.isFinite(companyId) ? companyId : session.user.companyId,
    companyName: active?.name ?? session.user.companyName,
    companies,
    permissions,
    familyPlan,
  });
}

/** Cambia la empresa activa. Solo debe llamarse cuando la persona elige una. */
export async function selectGpscontrolCompany(companyId: number): Promise<Session> {
  const session = useSession.getState().session;
  if (!session) throw new ApiError('No hay sesión.', 'unauthorized');
  const { status, data } = await gpscontrolPost<LoginPayload>(
    '/portal/auth/select-company',
    { companyId },
    session.token,
  );
  const payload = unwrap(data) as LoginPayload;
  if (status < 200 || status >= 300) {
    throw new ApiError(messageOf(payload?.message) ?? 'No pudimos cambiar de empresa.', 'unknown');
  }
  clearPortalCaches();
  const companies = companiesOf(payload.memberships);
  const active = companies.find((c) => c.id === (payload.activeCompanyId ?? companyId));
  const next: Session = {
    ...session,
    token: payload.accessToken ?? session.token,
    refreshToken: payload.refreshToken ?? session.refreshToken,
    user: {
      ...session.user,
      companyId: payload.activeCompanyId ?? companyId,
      companyName: active?.name ?? session.user.companies?.find((c) => c.id === companyId)?.name,
      companies: companies.length ? companies : session.user.companies,
      familyPlan: payload.familyPlanEnabled === true,
    },
  };
  await useSession.getState().signIn(next);
  await syncPortalAccount().catch(() => undefined);
  return useSession.getState().session ?? next;
}

export const gpscontrolApi: ApiClient = {
  ...mockApi,
  auth: {
    ...mockApi.auth,
    async login(usernameOrEmail, password) {
      const { status, data } = await gpscontrolPost<LoginPayload>('/portal/auth/login', {
        usernameOrEmail: usernameOrEmail.trim(),
        password,
      });
      const payload = unwrap(data) as LoginPayload;
      if (status === 401 || status === 400 || status === 403) {
        throw new ApiError(
          messageOf(payload?.message) ?? 'El usuario o la contraseña no coinciden.',
          'unauthorized',
        );
      }
      if (status < 200 || status >= 300) {
        throw new ApiError(messageOf(payload?.message) ?? `GPSCONTROL respondió ${status}.`, 'unknown');
      }
      if (!payload?.accessToken) {
        throw new ApiError(
          payload?.requires2fa || payload?.twoFactorRequired
            ? 'Tu cuenta usa verificación en dos pasos: todavía no está disponible en la app.'
            : 'GPSCONTROL no devolvió la sesión. Inténtalo de nuevo.',
          'rejected',
        );
      }
      const user = payload.user ?? {};
      const name =
        [user.firstName, user.lastName].filter(Boolean).join(' ') ||
        user.name ||
        user.fullName ||
        user.username ||
        usernameOrEmail;
      const companies = companiesOf(payload.memberships);
      const active = companies.find((c) => c.id === payload.activeCompanyId) ?? companies[0];
      return {
        token: payload.accessToken,
        refreshToken: payload.refreshToken,
        user: {
          id: `gc_${user.id ?? usernameOrEmail}`,
          name,
          email: user.email ?? (usernameOrEmail.includes('@') ? usernameOrEmail : `${user.username ?? 'cuenta'}@gpscontrol.cl`),
          country: 'CL',
          plan: 'lite',
          planExpiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(),
          role: 'admin',
          companyId: payload.activeCompanyId ?? active?.id,
          companyName: active?.name,
          companies,
          familyPlan: payload.familyPlanEnabled === true,
          termsVersion: TERMS_VERSION,
        },
      };
    },
    async requestPasswordReset(login) {
      const { status, data } = await gpscontrolPost<LoginPayload>('/portal/auth/forgot-password', {
        login: login.trim(),
      });
      if (status < 200 || status >= 300) {
        const payload = unwrap(data) as LoginPayload;
        throw new ApiError(messageOf(payload?.message) ?? 'No pudimos pedir el cambio de contraseña.', 'unknown');
      }
    },
    async me() {
      const session = useSession.getState().session;
      if (!session) throw new ApiError('No hay sesión.', 'unauthorized');
      return session.user;
    },
    async logout() {
      const session = useSession.getState().session;
      clearPortalCaches();
      await gpscontrolPost('/portal/auth/logout', { refreshToken: session?.refreshToken }, session?.token).catch(
        () => undefined,
      );
    },
  },
  vehicles: {
    ...mockApi.vehicles,
    async list() {
      const data = await gpsGet('/portal/vehicles');
      return rows(data, 'vehicles').filter((raw) => raw.isActive !== false).map(toVehicle);
    },
    async lastPosition(id) {
      const found = (await loadPositions()).find((position) => position.vehicleId === id);
      if (!found) throw new ApiError('Este vehículo no tiene posición.', 'not_found');
      return withAddress(found);
    },
    async odometer(id) {
      try {
        const data = await gpsGet('/portal/share-links/vehicles');
        const row = rows(data, 'vehicles').find((item) => String(item.id) === id);
        const km = Number(row?.currentOdometer ?? 0);
        return { vehicleId: id, km: Number.isFinite(km) ? km : 0, updatedAt: new Date().toISOString() };
      } catch {
        return { vehicleId: id, km: 0, updatedAt: new Date().toISOString() };
      }
    },
  },
  realtime: {
    subscribe(vehicleIds, onPosition, { intervalMs }) {
      let stop = false;
      const tick = async () => {
        if (stop) return;
        try {
          const all = await loadPositions();
          all.filter((position) => vehicleIds.includes(position.vehicleId)).forEach(onPosition);
        } catch {
          /* Se conserva la última posición en pantalla. */
        }
      };
      void tick();
      const timer = setInterval(() => void tick(), Math.max(intervalMs, 15_000));
      return () => {
        stop = true;
        clearInterval(timer);
      };
    },
  },
  trips: {
    async activityDays(vehicleId, from, to) {
      let portal: string[] = [];
      try {
        const data = await gpsGet(
          `/portal/history/calendar?vehicleId=${encodeURIComponent(vehicleId)}&from=${from}&to=${to}`,
        );
        portal = rows(data, 'days')
          .filter((day) => day.hasData || Number(day.packetCount) > 0 || Number(day.distanceKm) > 0)
          .map((day) => String(day.date));
      } catch {
        portal = [];
      }
      const sample: string[] = [];
      for (let day = fromDateKey(from); toDateKey(day) <= to; day.setDate(day.getDate() + 1)) {
        const key = toDateKey(day);
        if (sampleHasActivity(key)) sample.push(key);
      }
      return [...new Set([...portal, ...sample])];
    },
    list: trackOf,
  },
  alerts: {
    ...mockApi.alerts,
    async feed() {
      const data = await gpsGet('/portal/alerts/feed?timezone=America%2FSantiago&limit=40');
      return rows(data, 'items').map(
        (raw): AlertItem => ({
          id: String(raw.id),
          vehicleId: String(raw.vehicleId ?? ''),
          type: alertType(raw),
          timestamp: stampOf({ ...raw, deviceTime: raw.occurredAt }),
          lat: Number(raw.latitude ?? raw.lat ?? 0),
          lng: Number(raw.longitude ?? raw.lng ?? 0),
          address: raw.message ? String(raw.message) : undefined,
          read: false,
        }),
      );
    },
    async markRead() {
      return undefined;
    },
  },
  geofences: {
    ...mockApi.geofences,
    async list(vehicleId) {
      const [data, types] = await Promise.all([
        gpsGet('/portal/geofences/geojson'),
        loadZoneTypeIds(),
      ]);
      const features = (Array.isArray(data?.features) ? data.features : []).filter(
        (feature: any) => !isSafeZoneFeature(feature, types),
      );
      return features.flatMap((feature: any): Geofence[] => {
        const shape = shapeOf(feature);
        const id = String(feature.id ?? feature.properties?.id ?? '');
        if (!shape?.center || !id) return [];
        return [
          {
            id,
            vehicleId,
            name: String(feature.properties?.name ?? 'Geocerca'),
            icon: (feature.properties?.metadata?.icon ?? feature.properties?.icon ?? 'pin') as Geofence['icon'],
            center: shape.center,
            radiusM: shape.radiusM,
            points: shape.points,
            notifyIn: feature.properties?.metadata?.notifyIn !== false,
            notifyOut: feature.properties?.metadata?.notifyOut !== false,
          },
        ];
      });
    },
    async create(input) {
      const shape = zoneGeometry(input);
      const types = await loadZoneTypeIds();
      const created = await gpsSend('POST', '/portal/zones', {
        name: input.name,
        geofenceType: shape.geofenceType,
        purpose: 'zone',
        ...(types.zone ? { zoneTypeId: types.zone } : {}),
        geometry: shape.geometry,
        ...(shape.radiusMeters ? { radiusMeters: shape.radiusMeters } : {}),
        color: '#CA181A',
        metadata: { icon: input.icon, notifyIn: input.notifyIn, notifyOut: input.notifyOut },
      });
      const id = String(created?.id ?? created?.properties?.id ?? '');
      if (!id) throw new ApiError('El portal no devolvió la geocerca.', 'unknown');
      return { ...input, id };
    },
    async update(id, patch) {
      const shape = patch.center
        ? zoneGeometry({ center: patch.center, points: patch.points, radiusM: patch.radiusM })
        : undefined;
      const types = await loadZoneTypeIds();
      const updated = await gpsSend('PATCH', `/portal/zones/${encodeURIComponent(id)}`, {
        ...(patch.name ? { name: patch.name } : {}),
        ...(types.zone ? { zoneTypeId: types.zone, purpose: 'zone' } : {}),
        ...(shape
          ? {
              geofenceType: shape.geofenceType,
              geometry: shape.geometry,
              ...(shape.radiusMeters ? { radiusMeters: shape.radiusMeters } : {}),
            }
          : {}),
        metadata: { icon: patch.icon, notifyIn: patch.notifyIn, notifyOut: patch.notifyOut },
      });
      return {
        id,
        vehicleId: '',
        name: patch.name ?? String(updated?.name ?? ''),
        icon: patch.icon ?? 'pin',
        center: patch.center ?? ([0, 0] as LatLng),
        radiusM: patch.radiusM ?? 0,
        points: patch.points,
        notifyIn: patch.notifyIn ?? true,
        notifyOut: patch.notifyOut ?? true,
      };
    },
    async remove(id) {
      await gpsSend('DELETE', `/portal/zones/${encodeURIComponent(id)}`);
    },
  },
  places: {
    async search(query, country: Country) {
      const text = query.trim();
      if (text.length < 2) return [];
      const cc = country === 'CL' ? '&countrycodes=cl' : '';
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5${cc}&q=${encodeURIComponent(text)}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'LATGPS/1.0' } },
      );
      const list = (await res.json().catch(() => [])) as any[];
      return (Array.isArray(list) ? list : []).map(
        (item, index): PlaceResult => ({
          id: String(item.place_id ?? index),
          name: String(item.name || String(item.display_name ?? '').split(',')[0] || 'Lugar'),
          address: String(item.display_name ?? ''),
          lat: Number(item.lat),
          lng: Number(item.lon),
        }),
      );
    },
  },
  routes: {
    async directions(from: GeoPoint, to: GeoPoint) {
      const route = await osrmDriving(from, to);
      const path = thinPath(
        (route.geometry?.coordinates ?? []).map(
          (pair: number[]) => [Number(pair[1]), Number(pair[0])] as LatLng,
        ),
      );
      const durationS = Math.round(Number(route.duration ?? 0));
      const fromServer: RouteStep[] = (route.legs ?? []).flatMap((leg: any) =>
        (leg.steps ?? []).map((step: any) => ({
          instruction: instruction(step.maneuver?.type ?? '', step.maneuver?.modifier, step.name ?? ''),
          distanceM: Math.round(Number(step.distance ?? 0)),
          durationS: Math.round(Number(step.duration ?? 0)),
          location: [
            Number(step.maneuver?.location?.[1] ?? to.lat),
            Number(step.maneuver?.location?.[0] ?? to.lng),
          ] as LatLng,
          maneuver: String(step.maneuver?.type ?? 'turn'),
          modifier: step.maneuver?.modifier,
          road: step.name || undefined,
        })),
      );
      const steps = fromServer.length ? fromServer : stepsFromPath(path, durationS);
      const result: RouteResult = {
        path,
        distanceM: Math.round(Number(route.distance ?? 0)),
        durationS: Math.round(Number(route.duration ?? 0)),
        steps,
        via: steps.find((step) => step.road)?.road,
      };
      return result;
    },
  },
  account: {
    ...mockApi.account,
    async contacts() {
      if (!(await familyPlanOn())) return mockApi.account.contacts();
      const data = await gpsGet('/portal/family/contacts');
      return listOf(data, ['contacts', 'items'])
        .map(contactFromPortal)
        .filter((contact): contact is EmergencyContact => !!contact);
    },
    async saveContacts(next) {
      if (!(await familyPlanOn())) return mockApi.account.saveContacts(next);
      const current = listOf(await gpsGet('/portal/family/contacts'), ['contacts', 'items'])
        .map(contactFromPortal)
        .filter((contact): contact is EmergencyContact => !!contact);
      const nextIds = new Set(next.map((contact) => contact.id));
      for (const contact of current) {
        if (!nextIds.has(contact.id)) {
          await gpsSend(
            'DELETE',
            `/portal/family/contacts/${encodeURIComponent(contact.id)}`,
            undefined,
            'No pudimos quitar el contacto.',
          );
        }
      }
      const currentIds = new Set(current.map((contact) => contact.id));
      const saved: EmergencyContact[] = [];
      for (const contact of next) {
        const body = {
          name: contact.name,
          contact: toE164(contact.country, contact.phone),
          ...(contact.description ? { description: contact.description } : {}),
        };
        if (!currentIds.has(contact.id)) {
          const created = contactFromPortal(
            await gpsSend('POST', '/portal/family/contacts', body, 'No pudimos agregar el contacto.'),
          );
          saved.push(created ?? contact);
        } else {
          const prev = current.find((item) => item.id === contact.id);
          const changed =
            !prev ||
            prev.name !== contact.name ||
            prev.phone !== contact.phone ||
            prev.country !== contact.country ||
            prev.description !== contact.description;
          if (!changed) saved.push(contact);
          else {
            const updated = contactFromPortal(
              await gpsSend(
                'PATCH',
                `/portal/family/contacts/${encodeURIComponent(contact.id)}`,
                body,
                'No pudimos guardar el contacto.',
              ),
            );
            saved.push(updated ?? contact);
          }
        }
      }
      return saved;
    },
  },
  sos: {
    ...mockApi.sos,
    async trigger(input) {
      if (!(await familyPlanOn())) return mockApi.sos.trigger(input);
      const point = input.phone ?? input.vehicle;
      if (!point) throw new ApiError('No tenemos tu ubicación para el SOS.', 'rejected');
      const fallback = 'No pudimos enviar el SOS.';
      let created: unknown;
      try {
        created = await gpsSend(
          'POST',
          '/portal/family/sos',
          {
            lat: point.lat,
            lng: point.lng,
            accuracyM: Math.max(0, Math.round(input.accuracyM ?? 0)),
            message: input.message?.trim() || 'Necesito ayuda',
          },
          fallback,
        );
      } catch (err) {
        if (err instanceof ApiError && err.code === 'rejected' && err.message === fallback) {
          throw new ApiError('Puedes enviar un SOS cada 30 segundos.', 'rejected');
        }
        throw err;
      }
      return sosFromPortal(created, { phone: point, vehicleId: input.vehicleId });
    },
    async ping(id, phone) {
      if (!(await familyPlanOn())) return mockApi.sos.ping(id, phone);
      const current = useUiStore.getState().activeSos;
      if (!current || current.id !== id) throw new ApiError('Alerta no encontrada', 'not_found');
      return { ...current, phone: phone ?? current.phone, locationUpdates: current.locationUpdates + 1 };
    },
    async cancel(id) {
      if (!(await familyPlanOn())) return mockApi.sos.cancel(id);
      const current = useUiStore.getState().activeSos;
      if (!current || current.id !== id) throw new ApiError('Alerta no encontrada', 'not_found');
      return { ...current, status: 'cancelled' as const, cancelledAt: new Date().toISOString() };
    },
    async history() {
      if (!(await familyPlanOn())) return mockApi.sos.history();
      const data = await gpsGet('/portal/family/sos?limit=40');
      return listOf(data, ['items', 'sos', 'alerts']).map((raw) => sosFromPortal(raw));
    },
  },
  family: {
    ...mockApi.family,
    async members() {
      const loaded = await loadFamily();
      if (!portalHasFamily(loaded)) return mockMembers('familia');
      const profiles = await loadProfiles().catch(() => new Map<string, MemberProfile>());
      return loaded.members.map((member) => ({ ...member, profile: profiles.get(member.id) }));
    },
    async updateMember(id, patch) {
      if (!(await familyPlanOn())) return mockApi.family.updateMember(id, patch);
      const current = (await this.members()).find((member) => member.id === id);
      if (!current) throw new ApiError('Integrante no encontrado', 'not_found');
      let profile = current.profile;
      if (patch.profile) {
        const saved = await gpsSend(
          'PATCH',
          `/portal/family/profiles/${encodeURIComponent(id)}`,
          profileToPortal(patch.profile),
          'No pudimos guardar la ficha.',
        );
        profile = profileOfResponse(saved, id) ?? patch.profile;
      }
      return { ...current, profile };
    },
    async positions() {
      const loaded = await loadFamily();
      if (portalHasFamily(loaded)) return loaded.positions;
      const zones = await localSafeZones(false);
      const now = Date.now();
      return mockMembers('familia').map((member) => simulateMember(member.id, zones, now));
    },
    async alerts() {
      // Sin plan familiar no se inventan avisos: Tomás, Martina y Sofía tapaban la bandeja real.
      if (!(await familyPlanOn())) return [];
      const data = await gpsGet('/portal/family/inbox?limit=40');
      return listOf(data, ['items', 'alerts', 'inbox'])
        .map(alertFromInbox)
        .filter((alert): alert is FamilyAlert => !!alert);
    },
    async handleAlert(id) {
      if (!(await familyPlanOn())) return mockApi.family.handleAlert(id);
      await markInbox([id]);
      const data = await gpsGet('/portal/family/inbox?limit=40');
      const found = listOf(data, ['items', 'alerts', 'inbox'])
        .map(alertFromInbox)
        .find((alert) => alert?.id === id);
      if (found) return { ...found, active: false, read: true };
      return {
        id,
        memberId: '',
        type: 'sos',
        timestamp: new Date().toISOString(),
        lat: 0,
        lng: 0,
        active: false,
        read: true,
      };
    },
    async markAlertsRead(ids) {
      if (!(await familyPlanOn())) return;
      await markInbox(ids);
    },
    async safeZones() {
      if (!(await familyPlanOn())) return localSafeZones(false);
      const [family, geo, types] = await Promise.all([
        gpsGet('/portal/family/safe-zones'),
        gpsGet('/portal/geofences/geojson').catch(() => undefined),
        loadZoneTypeIds(),
      ]);
      const own = listOf(family, ['zones', 'safeZones', 'items'])
        .map(zoneFromPortal)
        .filter((zone): zone is SafeZone => !!zone);
      const seen = new Set(own.map((zone) => zone.id));
      const fromMap = (Array.isArray(geo?.features) ? geo.features : [])
        .filter((feature: any) => isSafeZoneFeature(feature, types))
        .map(zoneFromPortal)
        .filter((zone): zone is SafeZone => !!zone && !seen.has(zone.id));
      return [...own, ...fromMap];
    },
    async createZone(input) {
      if (!(await familyPlanOn())) {
        const list = await localSafeZones(false);
        const zone: SafeZone = { ...input, id: `z_${Date.now()}` };
        await saveSafeZones([...list, zone]);
        return zone;
      }
      const created = zoneFromPortal(
        await gpsSend('POST', '/portal/family/safe-zones', zoneToPortal(input), 'No pudimos crear la zona.'),
      );
      if (!created) throw new ApiError('El portal no devolvió la zona.', 'unknown');
      return created;
    },
    async updateZone(id, patch) {
      if (!(await familyPlanOn())) {
        const list = await localSafeZones(false);
        const current = list.find((zone) => zone.id === id);
        if (!current) throw new ApiError('Zona no encontrada', 'not_found');
        const next = { ...current, ...patch };
        await saveSafeZones(list.map((zone) => (zone.id === id ? next : zone)));
        return next;
      }
      const current = (await this.safeZones()).find((zone) => zone.id === id);
      if (current?.isOwn === false) {
        throw new ApiError('Solo puede editarla quien la creó.', 'rejected');
      }
      const merged = { ...current, ...patch, name: patch.name ?? current?.name ?? '' };
      if (!merged.center || !merged.name || merged.radiusM == null) {
        throw new ApiError('Zona no encontrada', 'not_found');
      }
      const updated = zoneFromPortal(
        await gpsSend(
          'PATCH',
          `/portal/family/safe-zones/${encodeURIComponent(id)}`,
          zoneToPortal(
            {
              name: merged.name,
              center: merged.center,
              radiusM: merged.radiusM,
              points: merged.points,
              isActive: merged.isActive,
            },
            { includeActive: true },
          ),
          'No pudimos guardar la zona.',
        ),
      );
      if (!updated) throw new ApiError('El portal no devolvió la zona.', 'unknown');
      return updated;
    },
    async removeZone(id) {
      if (!(await familyPlanOn())) {
        const list = await localSafeZones(false);
        await saveSafeZones(list.filter((zone) => zone.id !== id));
        return;
      }
      const current = (await this.safeZones()).find((zone) => zone.id === id);
      if (current?.isOwn === false) {
        throw new ApiError('Solo puede eliminarla quien la creó.', 'rejected');
      }
      await gpsSend(
        'DELETE',
        `/portal/family/safe-zones/${encodeURIComponent(id)}`,
        undefined,
        'No pudimos eliminar la zona.',
      );
    },
    async requestCheckIn(memberId) {
      if (!(await familyPlanOn())) return mockApi.family.requestCheckIn(memberId);
      const me = portalUserId();
      if (!memberId || memberId === me) {
        throw new ApiError('No puedes preguntarte a ti mismo.', 'rejected');
      }
      const pending = (await listCheckIns()).find(
        (item) =>
          item.status === 'pending' &&
          ((item.fromUserId === me && item.toUserId === memberId) ||
            (item.fromUserId === memberId && item.toUserId === me)),
      );
      if (pending) return pending;
      const created = checkInFromPortal(
        await gpsSend(
          'POST',
          '/portal/family/checkins',
          { toUserId: portalRef(memberId), message: '¿Estás bien?' },
          'No pudimos enviar la consulta.',
        ),
      );
      if (!created) throw new ApiError('El portal no devolvió la consulta.', 'unknown');
      return created;
    },
    async checkIn(id) {
      if (!(await familyPlanOn())) return mockApi.family.checkIn(id);
      const found = (await listCheckIns()).find((item) => item.id === id);
      if (!found) throw new ApiError('Consulta no encontrada', 'not_found');
      return found;
    },
    async myCheckIns() {
      if (!(await familyPlanOn())) return mockApi.family.myCheckIns();
      const me = portalUserId();
      return (await listCheckIns()).filter((item) => item.status === 'pending' && item.toUserId === me);
    },
    async answerCheckIn(id, status) {
      if (!(await familyPlanOn())) return mockApi.family.answerCheckIn(id, status);
      const me = portalUserId();
      const current = (await listCheckIns()).find((item) => item.id === id);
      if (current?.toUserId && current.toUserId !== me) {
        throw new ApiError('Solo puede responder quien recibió la consulta.', 'rejected');
      }
      const message = status === 'help' ? 'Necesito ayuda' : 'Estoy bien';
      const updated = checkInFromPortal(
        await gpsSend(
          'POST',
          `/portal/family/checkins/${encodeURIComponent(id)}/reply`,
          { message },
          'No pudimos enviar tu respuesta.',
        ),
      );
      return (
        updated ?? {
          id,
          memberId: current?.memberId ?? me,
          status,
          requestedAt: current?.requestedAt ?? new Date().toISOString(),
          answeredAt: new Date().toISOString(),
          message: current?.message ?? '¿Estás bien?',
          reply: message,
          fromUserId: current?.fromUserId,
          toUserId: current?.toUserId ?? me,
          fromName: current?.fromName,
        }
      );
    },
  },
  push: {
    async registerToken(token, platform) {
      const session = useSession.getState().session;
      if (!session?.token || session.token.startsWith('mock.')) return;
      const body = { token, platform };
      let res = await gpscontrolPost('/portal/push/token', body, session.token);
      if (res.status === 401) {
        const fresh = await refreshGpscontrol(session);
        if (fresh) {
          await useSession.getState().signIn(fresh);
          res = await gpscontrolPost('/portal/push/token', body, fresh.token);
        }
      }
      if (res.status < 200 || res.status >= 300) {
        throw new ApiError('No pudimos registrar el aviso en el teléfono.', 'unknown');
      }
    },
  },
};
