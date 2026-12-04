import { distanceM, maxSpeedKmh, pathLengthKm } from '@/lib/geo';
import { fromDateKey, toDateKey } from '@/lib/format';
import { PLAN_FEATURES } from '@/lib/plans';
import type {
  AlertChannels,
  AlertItem,
  AlertRule,
  EmergencyContact,
  Geofence,
  LatLng,
  MemberProfile,
  Plan,
  Reminder,
  Trip,
  TripEvent,
  User,
  Vehicle,
} from '@/services/api/types';
import { addressFor, HOME, ROUTES, speedProfile, type RouteKey } from './routes';

/** PRNG determinístico: el mismo día siempre muestra los mismos recorridos. */
export function seeded(seedText: string) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_EMAIL = 'demo@latgps.cl';
/** Cuenta de prueba de una familia: 2 autos, 1 remolque y 3 hijos. Cualquier contraseña de 4+ caracteres. */
export const FAMILY_DEMO_EMAIL = 'familia@latgps.cl';

/** Datos de prueba según la cuenta con la que se ingresa (solo modo mock). */
export type DemoProfile = 'base' | 'familia';
/** Cuentas demo de integrante (modo integrante): entran como ese hijo de la cuenta familia. */
export const MEMBER_DEMO_EMAILS: Record<string, string> = {
  'diego@latgps.cl': 'm_diego',
  'sofia@latgps.cl': 'm_sofia',
  'tomas@latgps.cl': 'm_tomas',
};

export function profileFor(email?: string): DemoProfile {
  const e = email?.trim().toLowerCase() ?? '';
  // Los integrantes que se unen con invitación reciben un correo interno con el perfil: m_x@familia.latgps.cl.
  return e === FAMILY_DEMO_EMAIL || e in MEMBER_DEMO_EMAILS || e.endsWith('@familia.latgps.cl')
    ? 'familia'
    : 'base';
}

/** Ficha de emergencia de la titular de prueba (Camila). */
export const HOLDER_PROFILE: MemberProfile = {
  birthDate: '1988-03-22',
  bloodType: 'O+',
  healthInsurance: 'Isapre Colmena',
  school: 'Clínica Sanatorio Alemán, enfermera',
};

export function mockUser(plan: Plan): User {
  const expires = new Date();
  expires.setDate(expires.getDate() + 47);
  return {
    id: 'u_1',
    name: 'Camila Rojas',
    email: DEMO_EMAIL,
    country: 'CL',
    plan,
    planExpiresAt: expires.toISOString(),
    profile: HOLDER_PROFILE,
  };
}

export function mockVehicles(plan: Plan, profile: DemoProfile = 'base'): Vehicle[] {
  const car: Vehicle = {
    id: 'v_abcd12',
    plate: 'ABCD12',
    alias: 'Auto de la familia',
    type: 'car',
    body: 'sedan',
    color: '#CA181A',
    features: PLAN_FEATURES[plan],
  };
  const trailer: Vehicle = {
    id: 'v_port01',
    plate: 'PORT01',
    alias: profile === 'familia' ? 'Remolque' : 'Carro de arrastre',
    type: 'portable',
    body: 'trailer',
    color: '#4B4F54',
    // GPS portátil: Plan Seguimiento Activo (sin corta corriente: no va conectado a un motor).
    features: PLAN_FEATURES.seguimiento_activo,
  };
  if (profile === 'base') return [car, trailer];
  // Cuenta familia: segundo auto, una camioneta que también anda en movimiento.
  const suv: Vehicle = {
    id: 'v_efgh34',
    plate: 'EFGH34',
    alias: 'Camioneta',
    type: 'car',
    body: 'suv',
    color: '#2B4C7E',
    features: PLAN_FEATURES[plan],
  };
  return [car, suv, trailer];
}

/* ---------- Recorridos ---------- */

const OVERSPEED_LIMIT = 100;

function buildTrip(vehicleId: string, route: RouteKey, startMs: number, seed: string): Trip {
  const rand = seeded(seed);
  const path = ROUTES[route];
  const n = path.length - 1;
  const pathTimes: number[] = [startMs];
  const pathSpeeds: number[] = [0];
  const events: TripEvent[] = [
    {
      type: 'ignition_on',
      timestamp: new Date(startMs).toISOString(),
      lat: path[0][0],
      lng: path[0][1],
    },
  ];
  let t = startMs;
  let inOverspeed = false;
  /** Tramos sobre el límite: índices [from, to) en pathSpeeds. */
  const episodes: { event: TripEvent; from: number; to: number }[] = [];

  for (let i = 1; i <= n; i++) {
    let v = speedProfile(route, i, n, rand);
    // En la autopista hacia Talcahuano aparece un exceso de velocidad, para mostrar la alerta ámbar.
    if (route === 'conceToThno' && i / n > 0.52 && i / n < 0.6) v += 20;
    const d = distanceM(path[i - 1], path[i]);
    t += (d / (v / 3.6)) * 1000;
    const speed = i === n ? 0 : v;
    pathTimes.push(t);
    pathSpeeds.push(speed);
    if (speed > OVERSPEED_LIMIT) {
      if (!inOverspeed) {
        const event: TripEvent = {
          type: 'overspeed',
          timestamp: new Date(t).toISOString(),
          lat: path[i][0],
          lng: path[i][1],
          limit: OVERSPEED_LIMIT,
        };
        events.push(event);
        episodes.push({ event, from: i, to: i + 1 });
      }
      episodes[episodes.length - 1].to = i + 1;
    }
    inOverspeed = speed > OVERSPEED_LIMIT;
  }
  // La alerta informa la velocidad máxima del tramo, con el mismo cálculo que el resumen del viaje.
  for (const ep of episodes) ep.event.value = maxSpeedKmh(pathSpeeds.slice(ep.from, ep.to));

  const end = path[n];
  events.push({
    type: 'ignition_off',
    timestamp: new Date(t).toISOString(),
    lat: end[0],
    lng: end[1],
  });

  return {
    id: `${vehicleId}_${seed}`,
    start: new Date(startMs).toISOString(),
    end: new Date(t).toISOString(),
    distanceKm: Math.round(pathLengthKm(path) * 10) / 10,
    maxSpeed: maxSpeedKmh(pathSpeeds),
    path,
    pathTimes,
    pathSpeeds,
    startAddress: addressFor(path[0]),
    endAddress: addressFor(end),
    events,
  };
}

const at = (dateKey: string, h: number, m: number) => {
  const d = fromDateKey(dateKey);
  d.setHours(h, m, 0, 0);
  return d.getTime();
};

const DAY_TEMPLATES: { route: RouteKey; h: number; m: number }[][] = [
  [
    { route: 'spToConce', h: 7, m: 32 },
    { route: 'conceToThno', h: 12, m: 10 },
    { route: 'thnoLoop', h: 13, m: 30 },
    { route: 'thnoToSp', h: 18, m: 5 },
  ],
  [
    { route: 'spToConce', h: 8, m: 5 },
    { route: 'thnoToSp', h: 19, m: 20 },
  ],
  [{ route: 'thnoLoop', h: 11, m: 0 }],
];

export function tripsFor(vehicleId: string, dateKey: string, now = Date.now()): Trip[] {
  const isToday = dateKey === toDateKey(new Date(now));
  if (!hasActivity(vehicleId, dateKey, now)) return [];

  const rand = seeded(`${vehicleId}${dateKey}`);
  const template =
    vehicleId === 'v_port01'
      ? DAY_TEMPLATES[2]
      : isToday
        ? DAY_TEMPLATES[0]
        : DAY_TEMPLATES[Math.floor(rand() * 2)];

  return template
    .map((s, i) =>
      buildTrip(
        vehicleId,
        s.route,
        at(dateKey, s.h, s.m + Math.floor(rand() * (isToday ? 1 : 25))),
        `${dateKey}_${i}`,
      ),
    )
    .filter((trip) => new Date(trip.end).getTime() <= now);
}

export function hasActivity(vehicleId: string, dateKey: string, now = Date.now()) {
  if (dateKey === toDateKey(new Date(now)))
    return vehicleId === 'v_abcd12' || vehicleId === 'v_efgh34';
  if (fromDateKey(dateKey).getTime() > now) return false;
  const r = seeded(`act${vehicleId}${dateKey}`)();
  return vehicleId === 'v_port01' ? r > 0.75 : r > 0.22;
}

/** Días con recorrido de prueba cuando el portal no trae historial. */
const SAMPLE_DAYS = 7;

export function sampleHasActivity(dateKey: string, now = Date.now()) {
  const today = toDateKey(new Date(now));
  if (dateKey > today) return false;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (SAMPLE_DAYS - 1));
  return dateKey >= toDateKey(start);
}

/** Suma eventos que la línea de tiempo ya sabe mostrar, para probar cada tipo. */
function withSampleEvents(trip: Trip): Trip {
  const n = trip.path.length;
  const at = (fraction: number) => {
    const idx = Math.min(n - 1, Math.max(1, Math.round((n - 1) * fraction)));
    return {
      timestamp: new Date(trip.pathTimes[idx]).toISOString(),
      lat: trip.path[idx][0],
      lng: trip.path[idx][1],
    };
  };
  const extra: TripEvent[] = trip.maxSpeed > OVERSPEED_LIMIT
    ? [
        { type: 'geofence_out', ...at(0.12) },
        { type: 'low_battery', ...at(0.4) },
        { type: 'geofence_in', ...at(0.78) },
      ]
    : trip.distanceKm > 8
      ? [
          { type: 'movement_engine_off', ...at(0.35) },
          { type: 'power_cut', ...at(0.62) },
        ]
      : [];
  if (!extra.length) return trip;
  const events = [...trip.events, ...extra].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return { ...trip, events };
}

/**
 * Recorridos de prueba sobre calles de Concepción.
 * Hoy solo incluye los viajes que ya terminaron, para poder reproducirlos.
 */
export function sampleTrips(vehicleId: string, dateKey: string, now = Date.now()): Trip[] {
  if (!sampleHasActivity(dateKey, now)) return [];
  const isToday = dateKey === toDateKey(new Date(now));
  const plan: { route: RouteKey; h: number; m: number }[] = isToday
    ? [
        { route: 'spToConce', h: 7, m: 20 },
        { route: 'conceToThno', h: 8, m: 10 },
        { route: 'thnoLoop', h: 9, m: 5 },
      ]
    : DAY_TEMPLATES[0];
  return plan
    .map((slot, index) =>
      withSampleEvents(
        buildTrip(vehicleId, slot.route, at(dateKey, slot.h, slot.m), `sim_${dateKey}_${index}`),
      ),
    )
    .filter((trip) => new Date(trip.end).getTime() <= now)
    .map((trip) => ({ ...trip, id: `sim_${trip.id}` }));
}

/* ---------- Alertas ---------- */

export function mockAlerts(now = Date.now()): AlertItem[] {
  const today = toDateKey(new Date(now));
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const yesterday = toDateKey(y);

  const items: AlertItem[] = [];
  for (const trip of tripsFor('v_abcd12', today, now)) {
    for (const e of trip.events) {
      if (e.type === 'ignition_off') continue;
      items.push({
        id: `a_${trip.id}_${e.type}_${e.timestamp}`,
        vehicleId: 'v_abcd12',
        type: e.type,
        timestamp: e.timestamp,
        lat: e.lat,
        lng: e.lng,
        address: addressFor([e.lat, e.lng]),
        value: e.value,
        limit: e.limit,
        read: e.type === 'ignition_on',
      });
    }
  }

  const geofenceOut = at(today, 7, 33);
  if (geofenceOut < now) {
    items.push({
      id: 'a_gf_out_today',
      vehicleId: 'v_abcd12',
      type: 'geofence_out',
      timestamp: new Date(geofenceOut).toISOString(),
      lat: HOME[0],
      lng: HOME[1],
      address: addressFor(HOME),
      geofenceName: 'Casa',
      read: true,
    });
  }

  items.push(
    {
      id: 'a_lowbat_y',
      vehicleId: 'v_port01',
      type: 'low_battery',
      timestamp: new Date(at(yesterday, 21, 40)).toISOString(),
      lat: -36.7195,
      lng: -73.1215,
      address: addressFor([-36.7195, -73.1215]),
      value: 18,
      read: false,
    },
    {
      id: 'a_moveoff_y',
      vehicleId: 'v_abcd12',
      type: 'movement_engine_off',
      timestamp: new Date(at(yesterday, 3, 12)).toISOString(),
      lat: HOME[0],
      lng: HOME[1],
      address: addressFor(HOME),
      read: true,
    },
    {
      id: 'a_curfew_y',
      vehicleId: 'v_abcd12',
      type: 'curfew',
      timestamp: new Date(at(yesterday, 0, 48)).toISOString(),
      lat: -36.8268,
      lng: -73.05,
      address: addressFor([-36.8268, -73.05]),
      read: true,
    },
  );

  return items.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function mockRules(vehicleId: string): AlertRule[] {
  const channels: AlertRule['channels'] = ['push'];
  return [
    { vehicleId, type: 'ignition_on', enabled: true, channels },
    { vehicleId, type: 'overspeed', enabled: true, threshold: 100, channels: ['push', 'whatsapp'] },
    { vehicleId, type: 'geofence_out', enabled: true, channels },
    { vehicleId, type: 'movement_engine_off', enabled: true, channels: ['push', 'whatsapp'] },
    { vehicleId, type: 'power_cut', enabled: true, channels: ['push', 'whatsapp'] },
    {
      vehicleId,
      type: 'curfew',
      enabled: false,
      schedule: { from: '00:00', to: '06:00' },
      channels,
    },
  ];
}

export const mockChannels = (): AlertChannels => ({
  push: true,
  whatsapp: { enabled: true, country: 'CL', number: '' },
  email: { enabled: false, address: DEMO_EMAIL },
});

/** Geocerca de la casa dibujada punto por punto (la cuadra y la calle de acceso). */
const CASA_GEOFENCE: LatLng[] = [
  [HOME[0] - 0.0016, HOME[1] - 0.0019],
  [HOME[0] - 0.0018, HOME[1] + 0.0021],
  [HOME[0] + 0.0015, HOME[1] + 0.0024],
  [HOME[0] + 0.0021, HOME[1] - 0.0004],
  [HOME[0] + 0.0012, HOME[1] - 0.0022],
];

export const mockGeofences = (vehicleId: string): Geofence[] =>
  vehicleId === 'v_abcd12'
    ? [
        {
          id: 'g_casa',
          vehicleId,
          name: 'Casa',
          icon: 'home',
          center: HOME,
          radiusM: 250,
          points: CASA_GEOFENCE,
          notifyIn: true,
          notifyOut: true,
        },
        {
          id: 'g_trabajo',
          vehicleId,
          name: 'Trabajo',
          icon: 'work',
          center: [-36.8268, -73.05],
          radiusM: 400,
          notifyIn: false,
          notifyOut: true,
        },
      ]
    : [];

export const mockContacts = (): EmergencyContact[] => [
  { id: 'c_1', name: 'Andrés (pareja)', country: 'CL', phone: '912345678' },
];

export function mockReminders(): Reminder[] {
  const inDays = (d: number) => {
    const x = new Date();
    x.setDate(x.getDate() + d);
    return toDateKey(x);
  };
  return [
    {
      id: 'r_soap',
      vehicleId: 'v_abcd12',
      kind: 'soap',
      dueDate: inDays(120),
      notifyDaysBefore: 30,
      notifyDays: [30, 15, 7, 1],
    },
    {
      id: 'r_rt',
      vehicleId: 'v_abcd12',
      kind: 'revision_tecnica',
      dueDate: inDays(12),
      notifyDaysBefore: 30,
      notifyDays: [30, 15, 7, 1],
    },
    {
      id: 'r_pc',
      vehicleId: 'v_abcd12',
      kind: 'permiso_circulacion',
      dueDate: inDays(150),
      notifyDaysBefore: 30,
      notifyDays: [30, 15, 7, 1],
    },
    // Solo existe en la cuenta familia: en las demás no se muestra.
    {
      id: 'r_soap_suv',
      vehicleId: 'v_efgh34',
      kind: 'soap',
      dueDate: inDays(40),
      notifyDaysBefore: 30,
      notifyDays: [30, 15, 7, 1],
    },
    {
      id: 'r_lic',
      kind: 'licencia',
      dueDate: inDays(300),
      notifyDaysBefore: 30,
      notifyDays: [30, 15, 7, 1],
    },
  ];
}
