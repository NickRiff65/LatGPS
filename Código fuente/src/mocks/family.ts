import { DEFAULT_CONTROLS, MEMBER_OFFLINE_MS, zoneAt } from '@/lib/family';
import { bearing, lerp } from '@/lib/geo';
import type {
  FamilyAlert,
  FamilyMember,
  MemberProfile,
  LatLng,
  MemberActivity,
  MemberPosition,
  SafeZone,
} from '@/services/api/types';
import { addressFor, HOME } from './routes';
import type { DemoProfile } from './data';
import { simulatePosition } from './simulator';

/**
 * Familia de prueba en el Gran Concepción. Cada integrante tiene una rutina que se repite
 * (en el colegio, caminando, en el auto…) para que el mapa muestre movimiento real.
 */

/** La titular de la cuenta (Camila), vista como integrante por quien coadministra (Diego). */
export const HOLDER_ID = 'm_titular';
/** En casa, un poco al lado para no tapar a nadie. */
export const HOLDER_AT: LatLng = [HOME[0] + 0.0004, HOME[1] - 0.0005];

export function holderMember(name: string, phone?: string, profile?: MemberProfile): FamilyMember {
  return {
    id: HOLDER_ID,
    name,
    relation: 'pareja',
    color: '#DB2777',
    admin: true,
    minor: false,
    country: 'CL',
    phone,
    controls: { ...DEFAULT_CONTROLS },
    profile,
  };
}

const SCHOOL: LatLng = [-36.8236, -73.0452];
const LICEO: LatLng = [-36.8025, -73.0585];
const GRANDPARENTS: LatLng = [-36.8452, -73.0858];

/** Contorno a partir de desplazamientos [este, norte] en metros desde un punto. */
const outline = (from: LatLng, offsets: [number, number][]): LatLng[] =>
  offsets.map(([e, n]) => move(from, e, n));

/** Casa y colegio dibujados punto por punto (siguen el sitio y la manzana); liceo y abuelos, círculos antiguos. */
const HOME_POINTS = outline(HOME, [
  [-70, -40],
  [60, -50],
  [70, 30],
  [10, 75],
  [-65, 60],
]);
const SCHOOL_POINTS = outline(SCHOOL, [
  [-110, -60],
  [80, -70],
  [95, 50],
  [-20, 90],
  [-100, 80],
]);

export function mockSafeZones(profile: DemoProfile = 'base'): SafeZone[] {
  if (profile === 'familia') {
    return [
      {
        id: 'z_home',
        name: 'Casa',
        icon: 'home',
        center: HOME,
        radiusM: 150,
        points: HOME_POINTS,
        memberIds: [],
      },
      {
        id: 'z_school',
        name: 'Colegio',
        icon: 'school',
        center: SCHOOL,
        radiusM: 180,
        points: SCHOOL_POINTS,
        memberIds: ['m_sofia', 'm_martina'],
        // Deben estar a las 8:15 de lunes a viernes: si no, aviso "aún no llega".
        arriveBy: { time: '08:15', days: [1, 2, 3, 4, 5] },
      },
      {
        id: 'z_liceo',
        name: 'Liceo',
        icon: 'school',
        center: LICEO,
        radiusM: 200,
        memberIds: ['m_tomas'],
      },
    ];
  }
  return [
    {
      id: 'z_home',
      name: 'Casa',
      icon: 'home',
      center: HOME,
      radiusM: 150,
      points: HOME_POINTS,
      memberIds: [],
    },
    {
      id: 'z_school',
      name: 'Colegio',
      icon: 'school',
      center: SCHOOL,
      radiusM: 180,
      points: SCHOOL_POINTS,
      memberIds: ['m_sofia'],
    },
    {
      id: 'z_liceo',
      name: 'Liceo',
      icon: 'school',
      center: LICEO,
      radiusM: 200,
      memberIds: ['m_tomas'],
    },
    {
      id: 'z_abuelos',
      name: 'Casa de los abuelos',
      icon: 'home',
      center: GRANDPARENTS,
      radiusM: 160,
      memberIds: [],
    },
  ];
}

export function mockMembers(profile: DemoProfile = 'base'): FamilyMember[] {
  const all = baseMembers();
  if (profile === 'base') return all;
  // Cuenta familia: la pareja y 3 hijos (sin abuelos).
  return [
    ...all.filter((m) => ['m_diego', 'm_sofia', 'm_tomas'].includes(m.id)),
    {
      id: 'm_martina',
      name: 'Martina',
      relation: 'hija',
      color: '#C026D3',
      admin: false,
      minor: true,
      country: 'CL',
      profile: {
        birthDate: '2019-05-14',
        bloodType: 'A+',
        allergies: 'Maní',
        school: 'Colegio Concepción, 2.º básico',
        healthInsurance: 'Fonasa',
      },
      controls: {
        ...DEFAULT_CONTROLS,
        curfew: { enabled: true, from: '20:00', to: '07:00' },
        lockSharing: true,
      },
    },
  ];
}

function baseMembers(): FamilyMember[] {
  return [
    {
      id: 'm_diego',
      name: 'Diego',
      relation: 'pareja',
      color: '#2563EB',
      admin: true,
      minor: false,
      country: 'CL',
      phone: '987654321',
      profile: { birthDate: '1986-08-21', bloodType: 'O+', healthInsurance: 'Isapre Banmédica' },
      controls: { ...DEFAULT_CONTROLS, safeZoneAlerts: false },
    },
    {
      id: 'm_sofia',
      name: 'Sofía',
      relation: 'hija',
      color: '#7C3AED',
      admin: false,
      minor: true,
      country: 'CL',
      phone: '956781234',
      profile: {
        birthDate: '2015-03-07',
        bloodType: 'O+',
        allergies: 'Penicilina',
        conditions: 'Asma (inhalador en la mochila)',
        medications: 'Salbutamol si tiene crisis',
        school: 'Colegio Concepción, 6.º básico',
        healthInsurance: 'Fonasa',
      },
      controls: {
        ...DEFAULT_CONTROLS,
        curfew: { enabled: true, from: '21:00', to: '07:00' },
        lockSharing: true,
      },
    },
    {
      id: 'm_tomas',
      name: 'Tomás',
      relation: 'hijo',
      color: '#0891B2',
      admin: false,
      minor: true,
      country: 'CL',
      phone: '945671239',
      profile: {
        birthDate: '2009-01-30',
        bloodType: 'A+',
        school: 'Liceo Enrique Molina, 4.º medio',
        healthInsurance: 'Fonasa',
      },
      controls: {
        ...DEFAULT_CONTROLS,
        curfew: { enabled: true, from: '23:30', to: '07:00' },
        lockSharing: true,
      },
    },
    {
      id: 'm_rosa',
      name: 'Rosa',
      relation: 'abuela',
      color: '#DB2777',
      admin: false,
      minor: false,
      country: 'CL',
      phone: '934512876',
      profile: {
        birthDate: '1952-04-03',
        bloodType: 'B+',
        conditions: 'Diabetes tipo 2, hipertensión',
        medications: 'Metformina, losartán',
        doctor: 'Cesfam San Pedro · Dra. Pérez',
        healthInsurance: 'Fonasa',
        notes: 'Usa audífono; hablarle de frente.',
      },
      controls: { ...DEFAULT_CONTROLS, inactivity: { enabled: true, hours: 12 } },
    },
    {
      id: 'm_hernan',
      name: 'Hernán',
      relation: 'abuelo',
      color: '#475569',
      admin: false,
      minor: false,
      country: 'CL',
      phone: '923456781',
      controls: { ...DEFAULT_CONTROLS, inactivity: { enabled: true, hours: 24 } },
    },
  ];
}

/** Desplaza un punto `east`/`north` metros. */
function move([lat, lng]: LatLng, east: number, north: number): LatLng {
  return [lat + north / 111_320, lng + east / (111_320 * Math.cos((lat * Math.PI) / 180))];
}

/** Recorre una ida y vuelta por `path` en `periodMs`; devuelve punto, rumbo y si va avanzando. */
function along(path: LatLng[], periodMs: number, now: number) {
  const t = (now % periodMs) / periodMs;
  const u = t < 0.5 ? t * 2 : 2 - t * 2;
  const seg = Math.min(path.length - 2, Math.floor(u * (path.length - 1)));
  const k = u * (path.length - 1) - seg;
  const a = path[seg];
  const b = path[seg + 1];
  return {
    at: [lerp(a[0], b[0], k), lerp(a[1], b[1], k)] as LatLng,
    heading: t < 0.5 ? bearing(a, b) : bearing(b, a),
  };
}

/** Pequeño vaivén del GPS del teléfono (±6 m), determinístico en el tiempo. */
const jitter = (p: LatLng, now: number, seed: number): LatLng =>
  move(p, Math.sin(now / 9_000 + seed) * 6, Math.cos(now / 11_000 + seed) * 6);

const SOFIA_WALK: LatLng[] = [
  SCHOOL,
  move(SCHOOL, 160, -40),
  move(SCHOOL, 320, -150),
  move(SCHOOL, 380, -320),
];
const HERNAN_WALK: LatLng[] = [
  GRANDPARENTS,
  move(GRANDPARENTS, 120, 90),
  move(GRANDPARENTS, 260, 140),
  move(GRANDPARENTS, 330, 20),
  move(GRANDPARENTS, 210, -120),
];

const batteries = new Map<string, number>([
  ['m_diego', 72],
  ['m_sofia', 58],
  ['m_tomas', 17],
  ['m_rosa', 34],
  ['m_hernan', 81],
  ['m_martina', 88],
]);
const paused = new Set<string>();
/** Solo demo: teléfonos "apagados" (dejan de reportar desde ese momento). */
const turnedOff = new Map<string, number>();

export function setMemberPhoneOff(memberId: string, off: boolean, now = Date.now()) {
  if (off) turnedOff.set(memberId, now);
  else turnedOff.delete(memberId);
}

export const isMemberPhoneOff = (memberId: string) => turnedOff.has(memberId);

export function setMemberPaused(memberId: string, value: boolean) {
  if (value) paused.add(memberId);
  else paused.delete(memberId);
}

export function simulateMember(
  memberId: string,
  zones: SafeZone[],
  now = Date.now(),
): MemberPosition {
  let at: LatLng;
  let activity: MemberActivity = 'still';
  let speedKmh = 0;
  let vehicleId: string | undefined;
  let timestamp = new Date(now).toISOString();

  switch (memberId) {
    case 'm_diego': {
      // Va manejando el auto de la familia: comparte la posición del GPS del vehículo.
      const v = simulatePosition('v_abcd12', now);
      at = [v.lat, v.lng];
      speedKmh = v.speedKmh;
      activity = v.speedKmh > 2 ? 'vehicle' : 'still';
      vehicleId = v.speedKmh > 2 ? 'v_abcd12' : undefined;
      break;
    }
    case 'm_sofia': {
      // 4 minutos en el colegio y 4 caminando hacia la plaza y de vuelta.
      const cycle = 8 * 60_000;
      if (now % cycle < cycle / 2) at = jitter(SCHOOL, now, 1);
      else {
        at = along(SOFIA_WALK, cycle / 2, now % (cycle / 2)).at;
        activity = 'walking';
        speedKmh = 4;
      }
      break;
    }
    case 'm_martina':
      // Segundo básico: todo el día en el colegio, junto a la sala de su hermana.
      at = jitter(move(SCHOOL, -60, 40), now, 4);
      break;
    case 'm_tomas':
      at = jitter(LICEO, now, 2);
      break;
    case 'm_rosa':
      at = jitter(GRANDPARENTS, now, 3);
      // Su teléfono reporta cada 5 minutos para cuidar la batería.
      timestamp = new Date(now - (now % (5 * 60_000))).toISOString();
      break;
    case 'm_hernan': {
      // Sale a caminar por el barrio: entra y sale de la zona "Casa de los abuelos".
      at = along(HERNAN_WALK, 10 * 60_000, now).at;
      activity = 'walking';
      speedKmh = 3;
      break;
    }
    case HOLDER_ID:
      at = HOLDER_AT;
      break;
    default:
      at = HOME;
  }

  // Apagado: la última ubicación queda con la hora en que dejó de reportar (más vieja que el umbral de "sin señal").
  const offAt = turnedOff.get(memberId);
  if (offAt !== undefined) timestamp = new Date(offAt - MEMBER_OFFLINE_MS - 60_000).toISOString();
  const battery = Math.max(4, (batteries.get(memberId) ?? 80) - 0.0004);
  batteries.set(memberId, battery);
  const zone = zoneAt(at[0], at[1], zones, memberId);
  return {
    memberId,
    lat: at[0],
    lng: at[1],
    accuracyM: activity === 'vehicle' ? 8 : memberId === 'm_rosa' ? 35 : 15,
    timestamp,
    batteryPct: Math.round(battery),
    charging: memberId === 'm_rosa',
    activity,
    speedKmh,
    address: addressFor(at),
    zoneId: zone?.id,
    vehicleId,
    paused: paused.has(memberId),
  };
}

export function mockFamilyAlerts(
  zones: SafeZone[],
  now = Date.now(),
  profile: DemoProfile = 'base',
): FamilyAlert[] {
  const at = (memberId: string) => simulateMember(memberId, zones, now);
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  const sofia = at('m_sofia');
  const tomas = at('m_tomas');
  if (profile === 'familia') {
    const martina = at('m_martina');
    return [
      {
        id: 'fa_1',
        memberId: 'm_tomas',
        type: 'low_battery',
        timestamp: ago(12),
        lat: tomas.lat,
        lng: tomas.lng,
        value: 17,
        active: false,
      },
      {
        id: 'fa_2',
        memberId: 'm_tomas',
        type: 'zone_in',
        timestamp: ago(150),
        lat: tomas.lat,
        lng: tomas.lng,
        zoneName: 'Liceo',
        active: false,
      },
      {
        id: 'fa_3',
        memberId: 'm_martina',
        type: 'zone_in',
        timestamp: ago(205),
        lat: martina.lat,
        lng: martina.lng,
        zoneName: 'Colegio',
        active: false,
      },
      {
        id: 'fa_4',
        memberId: 'm_sofia',
        type: 'zone_in',
        timestamp: ago(210),
        lat: sofia.lat,
        lng: sofia.lng,
        zoneName: 'Colegio',
        active: false,
      },
    ];
  }
  const rosa = at('m_rosa');
  const hernan = at('m_hernan');
  return [
    {
      id: 'fa_1',
      memberId: 'm_tomas',
      type: 'low_battery',
      timestamp: ago(12),
      lat: tomas.lat,
      lng: tomas.lng,
      value: 17,
      active: false,
    },
    {
      id: 'fa_2',
      memberId: 'm_hernan',
      type: 'zone_out',
      timestamp: ago(38),
      lat: hernan.lat,
      lng: hernan.lng,
      zoneName: 'Casa de los abuelos',
      active: false,
    },
    {
      id: 'fa_3',
      memberId: 'm_rosa',
      type: 'checkin_ok',
      timestamp: ago(95),
      lat: rosa.lat,
      lng: rosa.lng,
      active: false,
    },
    {
      id: 'fa_4',
      memberId: 'm_sofia',
      type: 'zone_in',
      timestamp: ago(210),
      lat: sofia.lat,
      lng: sofia.lng,
      zoneName: 'Colegio',
      active: false,
    },
  ];
}
