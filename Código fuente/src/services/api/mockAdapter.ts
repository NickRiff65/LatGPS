import {
  adminBlockReason,
  DEFAULT_CONTROLS,
  detectFamilyAlerts,
  INVITE_TTL_MS,
  newInviteCode,
  normalizeInviteCode,
  zoneAt,
} from '@/lib/family';
import { fromDateKey, LOW_DEVICE_BATTERY, toDateKey } from '@/lib/format';
import { checkArrivalWatches, scheduledLateArrivals } from '@/lib/arrivals';
import { normalizePlan } from '@/lib/plans';
import { osrmToRoute, type OsrmResponse } from '@/lib/route';
import { ENGINE_PIN_LOCK_MS, ENGINE_PIN_MAX_ATTEMPTS, enginePinProblem } from '@/lib/enginePin';
import {
  DEMO_EMAIL,
  MEMBER_DEMO_EMAILS,
  type DemoProfile,
  hasActivity,
  mockAlerts,
  mockChannels,
  mockContacts,
  mockGeofences,
  mockReminders,
  mockRules,
  HOLDER_PROFILE,
  mockUser,
  mockVehicles,
  profileFor,
  tripsFor,
} from '@/mocks/data';
import {
  HOLDER_ID,
  holderMember,
  mockFamilyAlerts,
  mockMembers,
  mockSafeZones,
  setMemberPaused,
  simulateMember,
} from '@/mocks/family';
import { setSimulatedBlocked, simulatePosition } from '@/mocks/simulator';
import { Platform } from 'react-native';

import { useSession } from '@/store/session';
import { useUiStore } from '@/store/ui';
import { ApiError, type ApiClient } from './client';
import type {
  AlertChannels,
  AlertItem,
  AlertRule,
  ArrivalWatch,
  CheckIn,
  EmergencyContact,
  EngineCommand,
  EngineCutState,
  FamilyAlert,
  FamilyMember,
  FamilyInvite,
  PositionReport,
  Session,
  MemberPosition,
  Geofence,
  OnTheWay,
  Reminder,
  MaintenanceItem,
  SafeZone,
  SosEvent,
  Vehicle,
  MemberProfile,
  RouteResult,
} from './types';

const wait = (ms = 350 + Math.random() * 350) => new Promise((r) => setTimeout(r, ms));
const plan = () => normalizePlan(useUiStore.getState().demoPlan);
const uid = () => Math.random().toString(36).slice(2, 10);

/** "Base de datos" en memoria; se reinicia al recargar la app. */
const db = {
  /** Celular del titular (Cuenta › Mi celular). */
  userPhone: undefined as string | undefined,
  userName: undefined as string | undefined,
  userProfile: HOLDER_PROFILE as MemberProfile | undefined,
  /** Versión de los Términos aceptada en esta sesión de prueba (empieza sin aceptar). */
  termsVersion: undefined as string | undefined,
  vehiclePatches: new Map<string, Partial<Vehicle>>(),
  alerts: undefined as AlertItem[] | undefined,
  rules: new Map<string, AlertRule[]>(),
  channels: mockChannels() as AlertChannels,
  geofences: new Map<string, Geofence[]>(),
  engine: new Map<string, EngineCutState>(),
  commands: [] as EngineCommand[],
  /** Clave del corta corriente (en el servidor real: solo un hash). */
  enginePin: undefined as string | undefined,
  pinFails: 0,
  pinLockedUntil: 0,
  contacts: mockContacts() as EmergencyContact[],
  /** Contactos de emergencia propios de cada integrante (los de arriba son de la titular). */
  memberContacts: new Map<string, EmergencyContact[]>(),
  /** GPS portátiles que ya avisaron batería baja (vuelve a avisar después de cargarse sobre 30 %). */
  lowBatteryAlerted: new Set<string>(),
  reminders: mockReminders() as Reminder[],
  maintenance: undefined as MaintenanceItem[] | undefined,
  sos: [] as SosEvent[],
};

const sessionUser = () => useSession.getState().session?.user;

/** Contactos de emergencia de quien usa la app: cada persona tiene los suyos. */
const myContacts = () => {
  const id = sessionUser()?.memberId;
  return id ? (db.memberContacts.get(id) ?? []) : db.contacts;
};

/** Cuenta con la que se ingresó: define qué familia y qué vehículos de prueba se ven. */
const profile = () => profileFor(useSession.getState().session?.user.email);

/** Datos de la familia de cada cuenta de prueba (se crean la primera vez que se piden). */
type FamilyDb = {
  members: FamilyMember[];
  zones: SafeZone[];
  alerts?: FamilyAlert[];
  checkIns: CheckIn[];
  /** Última ubicación vista de cada integrante, para detectar cambios. */
  last?: Map<string, MemberPosition>;
  invites: FamilyInvite[];
  /** Ubicaciones que envió el teléfono de cada integrante (modo integrante). */
  reported: Map<string, PositionReport & { at: number }>;
  /** "Avísame si no llega" y "Voy a…". */
  watches: ArrivalWatch[];
  /** "Voy en camino" de quien administra hacia un integrante. */
  onTheWay: OnTheWay[];
  /** Horarios de zonas ya avisados hoy (zona|integrante|día). */
  lateAlerted: Set<string>;
};
const families = new Map<DemoProfile, FamilyDb>();
function familyOf(p: DemoProfile): FamilyDb {
  let f = families.get(p);
  if (!f) {
    f = {
      members: mockMembers(p),
      zones: mockSafeZones(p),
      checkIns: [],
      invites: [],
      reported: new Map(),
      watches: [],
      onTheWay: [],
      lateAlerted: new Set(),
    };
    families.set(p, f);
  }
  return f;
}
const fam = () => familyOf(profile());

/**
 * Integrantes que ve quien usa la app. Un coadministrador (Diego) no se ve a sí mismo en la lista
 * (aparece como "Tú") y sí ve a la titular, que no es un integrante más en los datos de la familia.
 */
function visibleMembers(f: FamilyDb): FamilyMember[] {
  const u = sessionUser();
  if (u?.role !== 'admin' || !u.memberId) return f.members;
  return [
    holderMember(u.familyAdminName ?? 'Titular', db.userPhone, db.userProfile),
    ...f.members.filter((m) => m.id !== u.memberId),
  ];
}

/** Los datos y controles de la titular los cambia ella, no quien coadministra. */
function notHolder(memberId: string) {
  if (memberId === HOLDER_ID)
    throw new ApiError(
      `${sessionUser()?.familyAdminName ?? 'La titular'} es la titular de la cuenta: sus datos y controles los cambia ella.`,
      'rejected',
    );
}

/** Una ubicación enviada por el teléfono sirve 10 minutos; después vuelve el simulador. */
const REPORT_TTL_MS = 10 * 60_000;

/** Ubicación de un integrante: la que envió su teléfono si es reciente; si no, la simulada. */
function positionNow(f: FamilyDb, memberId: string, now = Date.now()): MemberPosition {
  const sim = simulateMember(memberId, f.zones, now);
  const r = f.reported.get(memberId);
  if (!r || now - r.at > REPORT_TTL_MS || sim.paused) return sim;
  return {
    ...sim,
    lat: r.lat,
    lng: r.lng,
    accuracyM: Math.round(r.accuracyM),
    speedKmh: r.speedKmh,
    activity: r.speedKmh > 15 ? 'vehicle' : r.speedKmh > 2 ? 'walking' : 'still',
    batteryPct: r.batteryPct ?? sim.batteryPct,
    charging: r.charging ?? sim.charging,
    timestamp: r.timestamp,
    zoneId: zoneAt(r.lat, r.lng, f.zones, memberId)?.id,
    vehicleId: undefined,
  };
}

/** Invitaciones vigentes de todas las familias demo, por código (se buscan sin sesión). */
const invitesByCode = new Map<string, { invite: FamilyInvite; profile: DemoProfile }>();
// Invitación demo siempre disponible para la cuenta familia: la abuela Rosa.
invitesByCode.set('FAM234', {
  profile: 'familia',
  invite: {
    id: 'inv_demo',
    code: 'FAM234',
    url: 'https://latgps.com/familia/unirse/FAM234',
    name: 'Rosa',
    relation: 'abuela',
    minor: false,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    status: 'pending',
  },
});

function findInvite(raw: string) {
  const found = invitesByCode.get(normalizeInviteCode(raw));
  if (
    !found ||
    found.invite.status !== 'pending' ||
    new Date(found.invite.expiresAt).getTime() < Date.now()
  ) {
    throw new ApiError(
      'Ese código no existe o ya venció. Pide uno nuevo a quien te invitó.',
      'not_found',
    );
  }
  return found;
}

const myMemberId = () => {
  const id = useSession.getState().session?.user.memberId;
  if (!id) throw new ApiError('Esta cuenta no es de un integrante de la familia.', 'rejected');
  return id;
};

/** Sesión de un integrante. Simulado: le llega un "¿Estás bien?" de quien administra la familia. */
function memberSession(member: FamilyMember, email: string): Session {
  familyOf(profileFor(email)).checkIns.push({
    id: `ci_${uid()}`,
    memberId: member.id,
    status: 'pending',
    requestedAt: new Date().toISOString(),
  });
  return {
    token: `mock.${uid()}`,
    user: {
      ...mockUser(plan()),
      id: `u_${member.id}`,
      name: member.name,
      email,
      role: 'member',
      memberId: member.id,
      familyAdminName: 'Camila',
      familyAdminPhone: db.userPhone,
    },
  };
}

const pinStatus = () => ({
  enabled: !!db.enginePin,
  lockedUntil:
    db.pinLockedUntil > Date.now() ? new Date(db.pinLockedUntil).toISOString() : undefined,
});

/** Con la clave activa, la exige; tras varios fallos seguidos la bloquea 15 minutos. */
function checkPin(pin?: string) {
  if (!db.enginePin) return;
  if (db.pinLockedUntil > Date.now())
    throw new ApiError(
      'Demasiados intentos. Espera 15 minutos o desactiva la clave con tu contraseña.',
      'rejected',
    );
  if (pin === db.enginePin) {
    db.pinFails = 0;
    return;
  }
  db.pinFails += 1;
  if (db.pinFails >= ENGINE_PIN_MAX_ATTEMPTS) {
    db.pinFails = 0;
    db.pinLockedUntil = Date.now() + ENGINE_PIN_LOCK_MS;
    throw new ApiError(
      'Demasiados intentos. Espera 15 minutos o desactiva la clave con tu contraseña.',
      'rejected',
    );
  }
  const left = ENGINE_PIN_MAX_ATTEMPTS - db.pinFails;
  throw new ApiError(
    `Clave incorrecta. Te queda${left === 1 ? '' : 'n'} ${left} intento${left === 1 ? '' : 's'}.`,
    'rejected',
  );
}

/** A quién de la familia avisa un SOS: todos menos uno mismo; un integrante avisa también a la titular. */
function sosFamily(): string[] {
  const u = sessionUser();
  const others = visibleMembers(fam())
    .filter((m) => m.id !== u?.memberId)
    .map((m) => m.name);
  return u?.role === 'member' && u.familyAdminName ? [u.familyAdminName, ...others] : others;
}

/**
 * Como el servidor real: cuando un GPS portátil baja de LOW_DEVICE_BATTERY (20 %) crea una alerta "low_battery" (y manda el
 * push), una sola vez por descarga, y solo si la regla está activa.
 */
function checkLowBattery() {
  for (const v of vehicles().filter((x) => x.type === 'portable')) {
    const p = simulatePosition(v.id);
    const b = p.deviceBattery;
    if (b === undefined) continue;
    if (b >= 30) db.lowBatteryAlerted.delete(v.id);
    if (b >= LOW_DEVICE_BATTERY || db.lowBatteryAlerted.has(v.id)) continue;
    db.lowBatteryAlerted.add(v.id);
    const rules = db.rules.get(v.id) ?? mockRules(v.id);
    if (rules.find((r) => r.type === 'low_battery')?.enabled === false) continue;
    db.alerts = [
      {
        id: `a_${uid()}`,
        vehicleId: v.id,
        type: 'low_battery',
        timestamp: new Date().toISOString(),
        lat: p.lat,
        lng: p.lng,
        address: p.address,
        value: b,
        read: false,
      },
      ...(db.alerts ?? []),
    ];
  }
}

/** Como el servidor: horarios de las zonas y "Avísame si no llega"; agrega los avisos a la familia. */
function refreshArrivals(f: FamilyDb, positions: MemberPosition[], now: number) {
  const late = scheduledLateArrivals(f.zones, f.members, positions, f.lateAlerted, now);
  const checked = checkArrivalWatches(f.watches, positions, now);
  f.watches = checked.watches;
  const fresh = [...late, ...checked.alerts];
  if (fresh.length)
    f.alerts = [
      ...fresh.map((d) => ({ ...d, id: `fa_${uid()}`, active: false })),
      ...(f.alerts ?? mockFamilyAlerts(f.zones, now, profile())),
    ];
}

const vehicles = () =>
  mockVehicles(plan(), profile()).map((v) => ({ ...v, ...db.vehiclePatches.get(v.id) }) as Vehicle);

/** Límite estimado (solo demo) según el nombre de la vía. */
function demoSpeedLimit(road?: string): number {
  if (!road) return 50;
  if (/autopista|costanera norte|vespucio|ruta 5\b/i.test(road)) return 120;
  if (/^ruta\b|^\d+$|^[a-z]-\d+/i.test(road)) return 100;
  return 50;
}

/**
 * Odómetro de prueba: una base fija por vehículo (entre 40.000 y 120.000 km) más los km que lleva hoy.
 * En producción lo calcula el servidor sumando el recorrido del GPS.
 */
function odometerKm(vehicleId: string): number {
  let h = 0;
  for (const c of vehicleId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const base = 40_000 + (h % 80_000);
  const today = tripsFor(vehicleId, toDateKey(new Date())).reduce((km, t) => km + t.distanceKm, 0);
  return Math.round((base + today) * 10) / 10;
}

export const mockApi: ApiClient = {
  auth: {
    async login(email, password) {
      await wait(900);
      if (password.length < 4 || !email.includes('@')) {
        throw new ApiError('El correo o la contraseña no coinciden.', 'unauthorized');
      }
      // Cuentas demo de integrante (sofia@, tomas@): entran en modo integrante.
      const memberId = MEMBER_DEMO_EMAILS[email.trim().toLowerCase()];
      if (memberId) {
        const member = familyOf('familia').members.find((m) => m.id === memberId)!;
        // Coadministrador (Diego): entra como administrador de la misma familia, con el plan de la titular.
        if (member.admin) {
          useUiStore.getState().setDemoPlan('antirrobo');
          return {
            token: `mock.${uid()}`,
            user: {
              ...mockUser('antirrobo'),
              id: `u_${member.id}`,
              name: member.name,
              email: email.trim().toLowerCase(),
              role: 'admin',
              memberId: member.id,
              familyAdminName: 'Camila',
              familyAdminPhone: db.userPhone,
              phone: member.phone,
            },
          };
        }
        return memberSession(member, email.trim().toLowerCase());
      }
      // La cuenta familia viene con Antirrobo (todas las funciones, para la demo); las demás conservan su plan.
      const ui = useUiStore.getState();
      if (profileFor(email) === 'familia') ui.setDemoPlan('antirrobo');
      return {
        token: `mock.${uid()}`,
        user: {
          ...mockUser(plan()),
          email: email || DEMO_EMAIL,
          role: 'admin',
          phone: db.userPhone,
        },
      };
    },
    async requestPasswordReset() {
      await wait(800);
    },
    async me() {
      await wait();
      return { ...mockUser(plan()), phone: db.userPhone };
    },
    async logout() {
      await wait(200);
    },
  },

  vehicles: {
    async list() {
      await wait();
      return vehicles();
    },
    async update(id, patch) {
      await wait();
      db.vehiclePatches.set(id, { ...db.vehiclePatches.get(id), ...patch });
      const v = vehicles().find((x) => x.id === id);
      if (!v) throw new ApiError('Vehículo no encontrado', 'not_found');
      return v;
    },
    async lastPosition(id) {
      await wait(250);
      return simulatePosition(id);
    },
    async odometer(id) {
      await wait(200);
      return { vehicleId: id, km: odometerKm(id), updatedAt: new Date().toISOString() };
    },
    // Simulado: guarda la dirección local de la foto (dura hasta recargar la app).
    async uploadPhoto(id, photo) {
      await wait(800);
      return this.update(id, { photoUrl: photo.uri });
    },
    async removePhoto(id) {
      return this.update(id, { photoUrl: undefined });
    },
  },

  realtime: {
    subscribe(vehicleIds, onPosition, { intervalMs }) {
      const tick = () => vehicleIds.forEach((id) => onPosition(simulatePosition(id)));
      tick();
      const timer = setInterval(tick, intervalMs);
      return () => clearInterval(timer);
    },
  },

  trips: {
    async activityDays(vehicleId, from, to) {
      await wait(250);
      const days: string[] = [];
      for (let d = fromDateKey(from); d <= fromDateKey(to); d.setDate(d.getDate() + 1)) {
        const key = toDateKey(d);
        if (hasActivity(vehicleId, key)) days.push(key);
      }
      return days;
    },
    async list(vehicleId, date) {
      await wait(600);
      return tripsFor(vehicleId, date);
    },
  },

  alerts: {
    async feed() {
      await wait();
      db.alerts ??= mockAlerts();
      checkLowBattery();
      return db.alerts;
    },
    async markRead(ids) {
      await wait(150);
      db.alerts = (db.alerts ?? mockAlerts()).map((a) =>
        ids.includes(a.id) ? { ...a, read: true } : a,
      );
    },
    async rules(vehicleId) {
      await wait();
      if (!db.rules.has(vehicleId)) db.rules.set(vehicleId, mockRules(vehicleId));
      return db.rules.get(vehicleId)!;
    },
    async saveRule(rule) {
      await wait(300);
      const list = db.rules.get(rule.vehicleId) ?? mockRules(rule.vehicleId);
      const next = list.some((r) => r.type === rule.type)
        ? list.map((r) => (r.type === rule.type ? rule : r))
        : [...list, rule];
      db.rules.set(rule.vehicleId, next);
      return rule;
    },
    async channels() {
      await wait();
      return db.channels;
    },
    async saveChannels(channels) {
      await wait(300);
      db.channels = channels;
      return channels;
    },
  },

  geofences: {
    async list(vehicleId) {
      await wait();
      if (!db.geofences.has(vehicleId)) db.geofences.set(vehicleId, mockGeofences(vehicleId));
      return db.geofences.get(vehicleId)!;
    },
    async create(input) {
      await wait();
      const g = { ...input, id: `g_${uid()}` };
      db.geofences.set(input.vehicleId, [...(db.geofences.get(input.vehicleId) ?? []), g]);
      return g;
    },
    async update(id, patch) {
      await wait(250);
      for (const [vid, list] of db.geofences) {
        const g = list.find((x) => x.id === id);
        if (g) {
          const next = { ...g, ...patch };
          db.geofences.set(
            vid,
            list.map((x) => (x.id === id ? next : x)),
          );
          return next;
        }
      }
      throw new ApiError('Geocerca no encontrada', 'not_found');
    },
    async remove(id) {
      await wait(250);
      for (const [vid, list] of db.geofences)
        db.geofences.set(
          vid,
          list.filter((x) => x.id !== id),
        );
    },
  },

  engine: {
    async pinStatus() {
      await wait(200);
      return pinStatus();
    },
    async setPin({ pin, currentPin }) {
      await wait(400);
      if (db.enginePin) checkPin(currentPin);
      const problem = enginePinProblem(pin);
      if (problem) throw new ApiError(problem, 'rejected');
      db.enginePin = pin;
      return pinStatus();
    },
    async removePin({ currentPin, password }) {
      await wait(400);
      // Simulado: cualquier contraseña de 4+ caracteres sirve, como en el login.
      if (password !== undefined) {
        if (password.length < 4)
          throw new ApiError('La contraseña no coincide con la de tu cuenta.', 'rejected');
      } else checkPin(currentPin);
      db.enginePin = undefined;
      db.pinFails = 0;
      db.pinLockedUntil = 0;
      return pinStatus();
    },
    async state(vehicleId) {
      await wait();
      return (
        db.engine.get(vehicleId) ?? {
          vehicleId,
          blocked: false,
          updatedAt: new Date().toISOString(),
        }
      );
    },
    async send(vehicleId, action, pin) {
      await wait(500);
      checkPin(pin);
      const p = simulatePosition(vehicleId);
      // Regla simulada: el bloqueo solo se aplica bajo 20 km/h. Validar la regla real con GPSCONTROL.
      const tooFast = action === 'block' && p.speedKmh > 20;
      const cmd: EngineCommand = {
        id: `cmd_${uid()}`,
        vehicleId,
        action,
        status: 'sending',
        requestedAt: new Date().toISOString(),
      };
      db.commands.unshift(cmd);
      const finish = (done: EngineCommand) => {
        db.commands = db.commands.map((c) => (c.id === cmd.id ? done : c));
        if (done.status === 'confirmed') {
          db.engine.set(vehicleId, {
            vehicleId,
            blocked: action === 'block',
            updatedAt: done.confirmedAt!,
          });
          setSimulatedBlocked(vehicleId, action === 'block');
        }
      };
      const confirm = () =>
        finish({ ...cmd, status: 'confirmed', confirmedAt: new Date().toISOString() });
      if (!tooFast) {
        setTimeout(confirm, 2600);
        return cmd;
      }
      // Programado: el equipo espera a que el vehículo baje de 20 km/h (máximo 5 minutos).
      const scheduled: EngineCommand = { ...cmd, status: 'scheduled' };
      db.commands = db.commands.map((c) => (c.id === cmd.id ? scheduled : c));
      const startedAt = Date.now();
      const watch = setInterval(() => {
        if (simulatePosition(vehicleId).speedKmh <= 20) {
          clearInterval(watch);
          setTimeout(confirm, 1500);
        } else if (Date.now() - startedAt > 5 * 60_000) {
          clearInterval(watch);
          finish({
            ...cmd,
            status: 'failed',
            error: 'El vehículo no bajó de 20 km/h en 5 minutos. Inténtalo de nuevo.',
          });
        }
      }, 1000);
      return scheduled;
    },
    async command(id) {
      await wait(200);
      const c = db.commands.find((x) => x.id === id);
      if (!c) throw new ApiError('Comando no encontrado', 'not_found');
      return c;
    },
    async history(vehicleId) {
      await wait();
      return db.commands.filter((c) => c.vehicleId === vehicleId);
    },
  },

  places: {
    // Sin backend: busca en OpenStreetMap (Nominatim), que permite pocas consultas por segundo y pide
    // identificarse. Solo para la demo; en producción lo hace el servidor (GET /places/search).
    async search(query, country) {
      const params = new URLSearchParams({
        q: query,
        format: 'jsonv2',
        addressdetails: '1',
        limit: '5',
        countrycodes: country.toLowerCase(),
        'accept-language': 'es',
      });
      const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
        headers: Platform.OS === 'web' ? {} : { 'User-Agent': 'LATGPS-app/2.0 (demo)' },
      });
      if (!res.ok) throw new ApiError('No pudimos buscar el lugar. Inténtalo de nuevo.', 'network');
      const rows = (await res.json()) as {
        place_id: number;
        name?: string;
        display_name: string;
        lat: string;
        lon: string;
        address?: Record<string, string>;
      }[];
      return rows.map((r) => {
        const a = r.address ?? {};
        const street = a.road
          ? `${a.road}${a.house_number ? ` ${a.house_number}` : ''}`
          : undefined;
        const name = r.name || street || r.display_name.split(',')[0];
        const area = [a.suburb ?? a.neighbourhood, a.city ?? a.town ?? a.village, a.state]
          .filter((x): x is string => !!x && x !== name)
          .join(', ');
        return {
          id: String(r.place_id),
          name,
          address: area || r.display_name.split(',').slice(1, 4).join(',').trim(),
          lat: Number(r.lat),
          lng: Number(r.lon),
        };
      });
    },
  },

  share: {
    async createLink(vehicleId, minutes) {
      await wait();
      const expiresAt = new Date(Date.now() + minutes * 60_000).toISOString();
      // URL de ejemplo: el backend real debe entregar el enlace público temporal.
      return { url: `https://latgps.com/s/${vehicleId.slice(2)}-${uid()}`, expiresAt };
    },
  },

  routes: {
    // Sin backend: usa el servidor demo público de OSRM (solo autos, pocas consultas, sin garantía) y
    // traduce las maniobras al español. En producción lo hace el servidor (GET /routes) con Google o Mapbox.
    async directions(from, to) {
      const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
      let res: Response;
      try {
        res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true&alternatives=2`,
        );
      } catch {
        throw new ApiError('Sin conexión: no pudimos calcular la ruta.', 'network');
      }
      if (!res.ok)
        throw new ApiError('No pudimos calcular la ruta. Inténtalo de nuevo.', 'network');
      const route = osrmToRoute((await res.json()) as OsrmResponse);
      if (!route) throw new ApiError('No encontramos un camino hasta ese punto.', 'not_found');
      // OSRM no entrega límites de velocidad: en la demo se estiman con las reglas de Chile según el tipo de
      // vía (urbana 50, ruta 100, autopista 120). En producción los entrega el servidor (Google, HERE…).
      const withLimits = (r: RouteResult): RouteResult => ({
        ...r,
        steps: r.steps.map((s) => ({ ...s, speedLimitKmh: demoSpeedLimit(s.road) })),
        alternatives: r.alternatives?.map(withLimits),
      });
      return withLimits(route);
    },
  },

  sos: {
    // Simula el envío: no sale ningún mensaje real, solo queda en el historial de SOS.
    async trigger({ vehicleId, vehicle, phone, notifyFamily }) {
      await wait(700);
      const ev: SosEvent = {
        id: `sos_${uid()}`,
        vehicleId,
        vehicle,
        phone,
        notified: myContacts().map((c) => c.name),
        familyNotified: notifyFamily ? sosFamily() : [],
        acknowledgedBy: [],
        locationUpdates: 0,
        escalated: false,
        status: 'sent',
        createdAt: new Date().toISOString(),
      };
      db.sos.unshift(ev);
      return ev;
    },
    // Simulado: Diego ve la alerta a los ~8 s y Tomás a los ~20 s. Si nadie la ve en 2 minutos, pasa a la central.
    async ping(id, phone) {
      await wait(250);
      const ev = db.sos.find((x) => x.id === id);
      if (!ev) throw new ApiError('Alerta no encontrada', 'not_found');
      const elapsed = Date.now() - new Date(ev.createdAt).getTime();
      const acks = [
        { name: 'Camila', after: 5_000 },
        { name: 'Diego', after: 8_000 },
        { name: 'Tomás', after: 20_000 },
      ].filter(
        (a) =>
          ev.familyNotified.includes(a.name) &&
          elapsed >= a.after &&
          !ev.acknowledgedBy.some((x) => x.name === a.name),
      );
      Object.assign(ev, {
        phone: phone ?? ev.phone,
        locationUpdates: ev.locationUpdates + 1,
        acknowledgedBy: [
          ...ev.acknowledgedBy,
          ...acks.map((a) => ({ name: a.name, at: new Date().toISOString() })),
        ],
        escalated:
          ev.escalated || (ev.acknowledgedBy.length + acks.length === 0 && elapsed > 120_000),
      });
      return { ...ev };
    },
    async cancel(id) {
      await wait(400);
      const ev = db.sos.find((x) => x.id === id);
      if (!ev) throw new ApiError('Alerta no encontrada', 'not_found');
      Object.assign(ev, { status: 'cancelled', cancelledAt: new Date().toISOString() });
      return ev;
    },
    async history() {
      await wait();
      return db.sos;
    },
  },

  family: {
    async members() {
      await wait();
      return visibleMembers(fam());
    },
    async setAdmin(memberId, admin) {
      await wait(400);
      notHolder(memberId);
      const f = fam();
      const m = f.members.find((x) => x.id === memberId);
      if (!m) throw new ApiError('Integrante no encontrado', 'not_found');
      const reason = admin ? adminBlockReason(m, f.members) : undefined;
      if (reason) throw new ApiError(reason, 'rejected');
      const next = { ...m, admin };
      f.members = f.members.map((x) => (x.id === memberId ? next : x));
      return next;
    },
    async updateMember(memberId, patch) {
      await wait(400);
      notHolder(memberId);
      const f = fam();
      const m = f.members.find((x) => x.id === memberId);
      if (!m) throw new ApiError('Integrante no encontrado', 'not_found');
      const next = { ...m, ...patch };
      f.members = f.members.map((x) => (x.id === memberId ? next : x));
      return next;
    },
    async removeMember(memberId) {
      await wait(500);
      notHolder(memberId);
      const f = fam();
      f.members = f.members.filter((x) => x.id !== memberId);
      // Ya no aparece en zonas, ubicaciones ni "¿Estás bien?" pendientes.
      f.zones = f.zones.map((z) => ({
        ...z,
        memberIds: z.memberIds.filter((id) => id !== memberId),
      }));
      f.reported.delete(memberId);
      f.last?.delete(memberId);
      f.checkIns = f.checkIns.filter((c) => c.memberId !== memberId);
    },
    async updateControls(memberId, controls) {
      await wait(300);
      notHolder(memberId);
      const m = fam().members.find((x) => x.id === memberId);
      if (!m) throw new ApiError('Integrante no encontrado', 'not_found');
      const next = { ...m, controls };
      fam().members = fam().members.map((x) => (x.id === memberId ? next : x));
      return next;
    },
    async positions() {
      await wait(200);
      const f = fam();
      const now = Date.now();
      // También la propia (la de quien coadministra), para dibujarla como "Tú".
      const self = sessionUser()?.memberId;
      const ids = new Set([...visibleMembers(f).map((m) => m.id), ...(self ? [self] : [])]);
      return [...ids].map((id) => positionNow(f, id, now));
    },
    async safeZones() {
      await wait();
      return fam().zones;
    },
    async createZone(input) {
      await wait(400);
      const z: SafeZone = { ...input, id: `z_${uid()}` };
      fam().zones = [...fam().zones, z];
      return z;
    },
    async updateZone(id, patch) {
      await wait(300);
      const f = fam();
      const z = f.zones.find((x) => x.id === id);
      if (!z) throw new ApiError('Zona no encontrada', 'not_found');
      const next = { ...z, ...patch };
      f.zones = f.zones.map((x) => (x.id === id ? next : x));
      return next;
    },
    async removeZone(id) {
      await wait(300);
      fam().zones = fam().zones.filter((x) => x.id !== id);
    },
    async alerts() {
      await wait(200);
      const f = fam();
      const now = Date.now();
      f.alerts ??= mockFamilyAlerts(f.zones, now, profile());
      // Como haría el backend: compara con la ubicación anterior y agrega los avisos nuevos.
      const positions = f.members.map((m) => positionNow(f, m.id, now));
      if (f.last) {
        const fresh = detectFamilyAlerts(f.last, positions, f.members, f.zones, now);
        f.alerts = [...fresh.map((d) => ({ ...d, id: `fa_${uid()}`, active: false })), ...f.alerts];
      }
      refreshArrivals(f, positions, now);
      f.last = new Map(positions.map((p) => [p.memberId, p]));
      return f.alerts;
    },
    async markAlertsRead() {},
    async handleAlert(id) {
      await wait(300);
      const list = fam().alerts ?? [];
      const a = list.find((x) => x.id === id);
      if (!a) throw new ApiError('Alerta no encontrada', 'not_found');
      const next = { ...a, active: false, handledBy: 'Tú' };
      fam().alerts = list.map((x) => (x.id === id ? next : x));
      return next;
    },
    async arrivalWatches() {
      await wait(150);
      const f = fam();
      const now = Date.now();
      refreshArrivals(
        f,
        f.members.map((m) => positionNow(f, m.id, now)),
        now,
      );
      const u = sessionUser();
      // Un integrante ve solo las suyas; se muestran las activas y las de las últimas 12 horas.
      return f.watches.filter(
        (w) =>
          (u?.role !== 'member' || w.memberId === u.memberId) &&
          (w.status === 'waiting' ||
            now - new Date(w.deadline ?? w.createdAt).getTime() < 12 * 3_600_000),
      );
    },
    async createArrivalWatch(input) {
      await wait(300);
      const f = fam();
      const u = sessionUser();
      const memberId = input.memberId ?? u?.memberId;
      const zone = input.zoneId ? f.zones.find((z) => z.id === input.zoneId) : undefined;
      if (!memberId || (!zone && !input.place))
        throw new ApiError('Elige a quién y a qué lugar.', 'rejected');
      if (input.deadline && new Date(input.deadline).getTime() <= Date.now())
        throw new ApiError('Elige una hora que aún no haya pasado.', 'rejected');
      // Una espera activa por persona: la nueva reemplaza a la anterior.
      f.watches = f.watches.map((w) =>
        w.memberId === memberId && w.status === 'waiting' ? { ...w, status: 'cancelled' } : w,
      );
      const w: ArrivalWatch = {
        id: `aw_${uid()}`,
        memberId,
        zoneId: zone?.id,
        place: zone ? undefined : input.place,
        zoneName: zone?.name ?? input.place?.name ?? 'su destino',
        deadline: input.deadline,
        createdBy: input.memberId ? 'admin' : 'member',
        status: 'waiting',
        createdAt: new Date().toISOString(),
      };
      f.watches = [w, ...f.watches];
      return w;
    },
    // Sin backend no hay push: el integrante lo ve en su inicio (myOnTheWay) si entra con su cuenta.
    async startOnTheWay(memberId, eta) {
      await wait(150);
      const f = fam();
      const now = new Date().toISOString();
      f.onTheWay = f.onTheWay.map((o) =>
        o.memberId === memberId && o.status === 'active' ? { ...o, status: 'cancelled' } : o,
      );
      const o: OnTheWay = {
        id: `otw_${uid()}`,
        memberId,
        byName: sessionUser()?.name.split(' ')[0] ?? 'Tu familia',
        eta,
        status: 'active',
        updatedAt: now,
      };
      f.onTheWay = [o, ...f.onTheWay];
      return o;
    },
    async updateOnTheWay(id, eta) {
      await wait(100);
      const f = fam();
      const o = f.onTheWay.find((x) => x.id === id);
      if (!o) throw new ApiError('Aviso no encontrado', 'not_found');
      const next = { ...o, eta, updatedAt: new Date().toISOString() };
      f.onTheWay = f.onTheWay.map((x) => (x.id === id ? next : x));
      return next;
    },
    async endOnTheWay(id, status) {
      await wait(100);
      const f = fam();
      f.onTheWay = f.onTheWay.map((x) =>
        x.id === id ? { ...x, status, updatedAt: new Date().toISOString() } : x,
      );
    },
    async myOnTheWay() {
      await wait(100);
      const id = sessionUser()?.memberId;
      // Un aviso olvidado (la app se cerró sin terminar) deja de mostrarse 30 min después de la hora.
      const now = Date.now();
      return fam().onTheWay.filter(
        (o) =>
          o.memberId === id &&
          o.status === 'active' &&
          new Date(o.eta).getTime() + 30 * 60_000 > now,
      );
    },
    async cancelArrivalWatch(id) {
      await wait(200);
      const f = fam();
      f.watches = f.watches.map((w) => (w.id === id ? { ...w, status: 'cancelled' } : w));
    },
    // Simulado: responde "Estoy bien" a los ~5 s.
    async requestCheckIn(memberId) {
      await wait(400);
      const c: CheckIn = {
        id: `ci_${uid()}`,
        memberId,
        status: 'pending',
        requestedAt: new Date().toISOString(),
      };
      fam().checkIns.push(c);
      return c;
    },
    async checkIn(id) {
      await wait(200);
      const c = fam().checkIns.find((x) => x.id === id);
      if (!c) throw new ApiError('Consulta no encontrada', 'not_found');
      if (c.status === 'pending' && Date.now() - new Date(c.requestedAt).getTime() > 5_000) {
        Object.assign(c, { status: 'ok', answeredAt: new Date().toISOString() });
        const p = simulateMember(c.memberId, fam().zones);
        fam().alerts = [
          {
            id: `fa_${uid()}`,
            memberId: c.memberId,
            type: 'checkin_ok',
            timestamp: c.answeredAt!,
            lat: p.lat,
            lng: p.lng,
            active: false,
          },
          ...(fam().alerts ?? mockFamilyAlerts(fam().zones, Date.now(), profile())),
        ];
      }
      return { ...c };
    },

    /* ----- Invitaciones (administrador) ----- */
    async createInvite(input) {
      await wait(500);
      const now = Date.now();
      const code = newInviteCode();
      const inv: FamilyInvite = {
        ...input,
        id: `inv_${uid()}`,
        code,
        url: `https://latgps.com/familia/unirse/${code}`,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + INVITE_TTL_MS).toISOString(),
        status: 'pending',
      };
      fam().invites.unshift(inv);
      invitesByCode.set(code, { invite: inv, profile: profile() });
      return inv;
    },
    async invites() {
      await wait(200);
      return fam().invites.filter(
        (i) => i.status === 'pending' && new Date(i.expiresAt).getTime() > Date.now(),
      );
    },
    async cancelInvite(id) {
      await wait(200);
      const inv = fam().invites.find((i) => i.id === id);
      if (inv) inv.status = 'cancelled';
    },

    /* ----- Unirse (sin sesión) ----- */
    async previewInvite(raw) {
      await wait(500);
      const found = findInvite(raw);
      const f = familyOf(found.profile);
      return {
        code: found.invite.code,
        adminName: 'Camila',
        name: found.invite.name,
        relation: found.invite.relation,
        minor: found.invite.minor,
        viewers: ['Camila', ...f.members.map((m) => m.name)],
      };
    },
    async joinFamily({ code, consent, guardianName }) {
      await wait(900);
      const found = findInvite(code);
      if (!consent)
        throw new ApiError('Hay que aceptar compartir la ubicación para unirse.', 'rejected');
      if (found.invite.minor && !guardianName?.trim()) {
        throw new ApiError('Un adulto responsable debe autorizar a un menor de edad.', 'rejected');
      }
      const f = familyOf(found.profile);
      const member: FamilyMember = {
        id: `m_${uid()}`,
        name: found.invite.name,
        relation: found.invite.relation,
        color: '#0F766E',
        admin: false,
        minor: found.invite.minor,
        country: 'CL',
        controls: { ...DEFAULT_CONTROLS, lockSharing: found.invite.minor },
      };
      f.members.push(member);
      found.invite.status = 'accepted';
      invitesByCode.delete(found.invite.code);
      return memberSession(member, `${member.id}@${found.profile}.latgps.cl`);
    },

    /* ----- Modo integrante ----- */
    async reportPosition(report) {
      await wait(150);
      const id = myMemberId();
      fam().reported.set(id, { ...report, at: Date.now() });
    },
    async setSharingPaused(value) {
      await wait(300);
      const me = fam().members.find((m) => m.id === myMemberId());
      if (value && me?.controls.lockSharing) {
        throw new ApiError('Tu familia pidió que no pauses tu ubicación.', 'rejected');
      }
      setMemberPaused(myMemberId(), value);
    },
    async myCheckIns() {
      await wait(200);
      return fam().checkIns.filter((c) => c.memberId === myMemberId() && c.status === 'pending');
    },
    async answerCheckIn(id, status) {
      await wait(400);
      const f = fam();
      const c = f.checkIns.find((x) => x.id === id);
      if (!c) throw new ApiError('Consulta no encontrada', 'not_found');
      Object.assign(c, { status, answeredAt: new Date().toISOString() });
      const p = simulateMember(c.memberId, f.zones);
      f.alerts = [
        // "Necesito ayuda" queda activa y fija arriba del mapa de la familia, como un SOS.
        {
          id: `fa_${uid()}`,
          memberId: c.memberId,
          type: status === 'ok' ? 'checkin_ok' : 'checkin_help',
          timestamp: c.answeredAt!,
          lat: p.lat,
          lng: p.lng,
          active: status === 'help',
        },
        ...(f.alerts ?? mockFamilyAlerts(f.zones, Date.now(), profile())),
      ];
      return { ...c };
    },
    async me() {
      await wait(200);
      const m = fam().members.find((x) => x.id === myMemberId());
      if (!m) throw new ApiError('Integrante no encontrado', 'not_found');
      return m;
    },
  },

  account: {
    async updateProfile(patch) {
      await wait(400);
      if ('phone' in patch) db.userPhone = patch.phone || undefined;
      if (patch.name?.trim()) db.userName = patch.name.trim();
      if (patch.profile) db.userProfile = patch.profile;
      const current = useSession.getState().session?.user;
      return {
        ...mockUser(plan()),
        ...current,
        phone: db.userPhone,
        name: db.userName ?? current?.name ?? 'Titular',
        profile: db.userProfile,
      };
    },
    async acceptTerms(version) {
      await wait(400);
      db.termsVersion = version;
      const current = useSession.getState().session?.user;
      return { ...mockUser(plan()), ...current, termsVersion: version };
    },
    // Simulada: no se borra nada. En producción el backend borra en el plazo que diga la Política de privacidad.
    async requestDeletion() {
      await wait(600);
      const now = Date.now();
      return {
        id: `del_${uid()}`,
        requestedAt: new Date(now).toISOString(),
        completesBy: new Date(now + 30 * 86_400_000).toISOString(),
      };
    },
    async contacts() {
      await wait();
      return myContacts();
    },
    async saveContacts(contacts) {
      await wait(300);
      const id = sessionUser()?.memberId;
      if (id) db.memberContacts.set(id, contacts);
      else db.contacts = contacts;
      return contacts;
    },
    async reminders() {
      await wait();
      return db.reminders;
    },
    async saveReminder(r) {
      await wait(300);
      db.reminders = db.reminders.some((x) => x.id === r.id)
        ? db.reminders.map((x) => (x.id === r.id ? r : x))
        : [...db.reminders, r];
      return r;
    },
    async removeReminder(id) {
      await wait(200);
      db.reminders = db.reminders.filter((x) => x.id !== id);
    },
    async maintenance() {
      await wait();
      // De ejemplo, el primer vehículo trae el aceite casi por vencer y los neumáticos al día.
      if (!db.maintenance) {
        const v = vehicles()[0];
        const km = v ? odometerKm(v.id) : 0;
        db.maintenance = v
          ? [
              {
                id: 'mt_oil',
                vehicleId: v.id,
                kind: 'oil',
                everyKm: 10_000,
                lastDoneKm: Math.round(km - 9_520),
                notifyBeforeKm: 500,
              },
              {
                id: 'mt_tires',
                vehicleId: v.id,
                kind: 'tires',
                everyKm: 10_000,
                lastDoneKm: Math.round(km - 3_100),
                notifyBeforeKm: 500,
              },
            ]
          : [];
      }
      return db.maintenance;
    },
    async saveMaintenance(m) {
      await wait(300);
      const list = db.maintenance ?? [];
      db.maintenance = list.some((x) => x.id === m.id)
        ? list.map((x) => (x.id === m.id ? m : x))
        : [...list, m];
      return m;
    },
    async removeMaintenance(id) {
      await wait(200);
      db.maintenance = (db.maintenance ?? []).filter((x) => x.id !== id);
    },
  },

  push: {
    async registerToken() {
      await wait(100);
    },
  },
};
