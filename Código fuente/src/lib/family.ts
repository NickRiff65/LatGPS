import { clockOf } from '@/lib/arrivals';
import { insideZone, zoneAreaM2 } from '@/lib/zones';
import { formatAgo } from '@/lib/format';
import type {
  FamilyAlert,
  FamilyAlertType,
  FamilyControls,
  FamilyMember,
  FamilyRelation,
  MemberProfile,
  MemberPosition,
  SafeZone,
  Vehicle,
} from '@/services/api/types';

/** Sin reporte del teléfono en 20 minutos: "Sin señal". */
export const MEMBER_OFFLINE_MS = 20 * 60 * 1000;
export const LOW_BATTERY_PCT = 20;

export const RELATION_LABEL: Record<FamilyRelation, string> = {
  hijo: 'Hijo',
  hija: 'Hija',
  pareja: 'Pareja',
  madre: 'Mamá',
  padre: 'Papá',
  abuelo: 'Abuelo',
  abuela: 'Abuela',
  hermano: 'Hermano',
  hermana: 'Hermana',
  otro: 'Familiar',
};

export const DEFAULT_CONTROLS: FamilyControls = {
  safeZoneAlerts: true,
  lowBatteryAlert: true,
  phoneOffAlert: true,
  curfew: { enabled: false, from: '22:00', to: '07:00' },
  inactivity: { enabled: false, hours: 12 },
  lockSharing: false,
};

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');

/** Zona segura en la que está el punto (la más chica si se superponen) y que aplica al integrante. */
export function zoneAt(
  lat: number,
  lng: number,
  zones: SafeZone[],
  memberId?: string,
): SafeZone | undefined {
  return zones
    .filter((z) => !memberId || z.memberIds.length === 0 || z.memberIds.includes(memberId))
    .filter((z) => insideZone([lat, lng], z))
    .sort((a, b) => zoneAreaM2(a) - zoneAreaM2(b))[0];
}

export const isMemberOffline = (p: MemberPosition | undefined, now = Date.now()) =>
  !p || now - new Date(p.timestamp).getTime() > MEMBER_OFFLINE_MS;

export const isLowBattery = (p: MemberPosition | undefined) =>
  !!p && p.batteryPct != null && !p.charging && p.batteryPct < LOW_BATTERY_PCT;

export type MemberTone = 'success' | 'warning' | 'danger' | 'offline' | 'neutral';

/**
 * Estado corto de un integrante para la lista y la tarjeta del mapa:
 * "En Colegio", "En Auto de la familia · 54 km/h", "Caminando · Av. Colón 1100", "Sin señal · hace 2 h".
 */
export function memberStatus(
  p: MemberPosition | undefined,
  zones: SafeZone[],
  vehicles: Pick<Vehicle, 'id' | 'alias' | 'plate'>[] = [],
  now = Date.now(),
  sos = false,
): { label: string; tone: MemberTone } {
  if (sos) return { label: 'SOS activo', tone: 'danger' };
  if (!p) return { label: 'Sin ubicación todavía', tone: 'offline' };
  if (p.paused)
    return { label: `Pausó su ubicación · ${formatAgo(p.timestamp, now)}`, tone: 'offline' };
  if (isMemberOffline(p, now))
    return { label: `Sin señal · ${formatAgo(p.timestamp, now)}`, tone: 'offline' };
  const zone = p.zoneId
    ? zones.find((z) => z.id === p.zoneId)
    : zoneAt(p.lat, p.lng, zones, p.memberId);
  if (p.activity === 'vehicle') {
    const v = vehicles.find((x) => x.id === p.vehicleId);
    const where = v ? `En ${v.alias ?? v.plate}` : 'En vehículo';
    return { label: `${where} · ${Math.round(p.speedKmh)} km/h`, tone: 'success' };
  }
  if (zone) return { label: `En ${zone.name}`, tone: isLowBattery(p) ? 'warning' : 'success' };
  const action = p.activity === 'walking' ? 'Caminando' : 'Detenido';
  return {
    label: p.address ? `${action} · ${p.address}` : action,
    tone: isLowBattery(p) ? 'warning' : 'neutral',
  };
}

const ALERT_COPY: Record<FamilyAlertType, (name: string, a: FamilyAlert) => string> = {
  sos: (n) => `${n} activó el SOS`,
  checkin_help: (n) => `${n} respondió que necesita ayuda`,
  checkin_ok: (n) => `${n} respondió que está bien`,
  checkin: (n) => `${n} te pregunta: ¿Estás bien?`,
  checkin_reply: (n) => `${n} respondió a tu «¿Estás bien?»`,
  zone_in: (n, a) => `${n} llegó a ${a.zoneName ?? 'una zona segura'}`,
  zone_out: (n, a) => `${n} salió de ${a.zoneName ?? 'una zona segura'}`,
  low_battery: (n, a) => `Batería baja en el teléfono de ${n} (${a.value ?? LOW_BATTERY_PCT} %)`,
  phone_off: (n) => `El teléfono de ${n} se apagó o dejó de enviar su ubicación`,
  inactivity: (n, a) => `El teléfono de ${n} no se mueve hace ${a.value ?? 12} h`,
  curfew: (n) => `${n} está fuera de casa en horario no permitido`,
  late: (n, a) =>
    `${n} aún no llega a ${a.zoneName ?? 'su destino'}${a.expectedAt ? ` (lo esperabas a las ${clockOf(a.expectedAt)})` : ''}`,
  arrived: (n, a) => `${n} llegó a ${a.zoneName ?? 'su destino'}`,
};

export const familyAlertTitle = (a: FamilyAlert, name: string) =>
  a.text?.trim() || ALERT_COPY[a.type](name, a);

/** Alertas que interrumpen: van fijas arriba del mapa hasta que alguien las atiende. */
export const isCritical = (a: FamilyAlert) =>
  a.active && (a.type === 'sos' || a.type === 'checkin_help');

/** SOS activos de la familia, el más nuevo primero. */
export const activeEmergencies = (alerts: FamilyAlert[] | undefined) =>
  (alerts ?? []).filter(isCritical).sort((a, b) => b.timestamp.localeCompare(a.timestamp));

/** Lista para mostrar en la familia: adultos primero, luego menores; dentro, por nombre. */
export const sortMembers = (members: FamilyMember[]) =>
  [...members].sort(
    (a, b) => Number(a.minor) - Number(b.minor) || a.name.localeCompare(b.name, 'es'),
  );

/** Aviso nuevo detectado por `detectFamilyAlerts` (sin id ni estado: los pone quien lo guarda). */
export type FamilyAlertDraft = Omit<FamilyAlert, 'id' | 'active'>;

/** Avisos discretos (no interrumpen como el SOS): se muestran como un mensaje breve. */
export const QUIET_ALERTS: FamilyAlertType[] = [
  'zone_in',
  'zone_out',
  'low_battery',
  'phone_off',
  'late',
  'arrived',
  'checkin',
  'checkin_reply',
];

/**
 * Compara la ubicación anterior y la nueva de cada integrante y devuelve los avisos que corresponden,
 * respetando lo que el administrador activó para cada uno:
 * - Batería baja: cuando baja del 20 % (sin cargar). Una vez, hasta que se recupere.
 * - Teléfono apagado: cuando deja de reportar (o pausa la ubicación). Una vez, hasta que vuelva.
 * - Zonas seguras: al entrar o salir de una zona que le aplica.
 * Lo usa el backend (aquí, el simulador). Sin ubicación anterior, no hay cambio que avisar.
 */
export function detectFamilyAlerts(
  prev: ReadonlyMap<string, MemberPosition>,
  next: MemberPosition[],
  members: FamilyMember[],
  zones: SafeZone[],
  now = Date.now(),
): FamilyAlertDraft[] {
  const out: FamilyAlertDraft[] = [];
  for (const p of next) {
    const before = prev.get(p.memberId);
    const m = members.find((x) => x.id === p.memberId);
    if (!before || !m) continue;
    const base = {
      memberId: p.memberId,
      timestamp: new Date(now).toISOString(),
      lat: p.lat,
      lng: p.lng,
    };
    const offNow = isMemberOffline(p, now) || p.paused;
    const offBefore = isMemberOffline(before, now) || before.paused;

    if (m.controls.phoneOffAlert && offNow && !offBefore) out.push({ ...base, type: 'phone_off' });
    // Con el teléfono apagado, la batería y la zona ya no son confiables.
    if (offNow) continue;

    if (m.controls.lowBatteryAlert && isLowBattery(p) && !isLowBattery(before)) {
      out.push({ ...base, type: 'low_battery', value: p.batteryPct });
    }
    if (m.controls.safeZoneAlerts && before.zoneId !== p.zoneId) {
      const left = zones.find((z) => z.id === before.zoneId);
      const entered = zones.find((z) => z.id === p.zoneId);
      if (left) out.push({ ...base, type: 'zone_out', zoneName: left.name });
      if (entered) out.push({ ...base, type: 'zone_in', zoneName: entered.name });
    }
  }
  return out;
}

/* ---------- Invitaciones ---------- */

/** Sin letras ni números que se confunden al dictarlos (O/0, I/1). */
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 6;
/** Una invitación vale 48 horas. */
export const INVITE_TTL_MS = 48 * 3_600_000;

/** "fam-12 3" → "FAM123": mayúsculas, sin espacios ni guiones. */
export const normalizeInviteCode = (raw: string) => raw.toUpperCase().replace(/[\s-]/g, '');

export const isValidInviteCode = (raw: string) => {
  const c = normalizeInviteCode(raw);
  return c.length === INVITE_CODE_LENGTH && [...c].every((ch) => INVITE_ALPHABET.includes(ch));
};

export function newInviteCode(rand: () => number = Math.random) {
  let out = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++)
    out += INVITE_ALPHABET[Math.floor(rand() * INVITE_ALPHABET.length)];
  return out;
}

/** "ABC234" → "ABC 234", para leerlo y dictarlo fácil. */
export const formatInviteCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

/* ---------- Administradores ---------- */

/**
 * Una familia tiene 1 o 2 administradores: quien contrató la cuenta (siempre, no se puede quitar)
 * y, como máximo, un integrante adulto más (p. ej. la pareja).
 */
export const MAX_ADMINS = 2;

/** Administradores en total: el titular de la cuenta más los integrantes marcados. */
export const adminCount = (members: FamilyMember[]) => 1 + members.filter((m) => m.admin).length;

/** Por qué no se puede hacer administrador a alguien (o undefined si se puede). */
export function adminBlockReason(
  member: FamilyMember,
  members: FamilyMember[],
): string | undefined {
  if (member.admin) return undefined;
  if (member.minor) return 'Un menor de edad no puede administrar la familia.';
  if (adminCount(members) >= MAX_ADMINS) {
    const other = members.find((m) => m.admin);
    return `Ya hay ${MAX_ADMINS} administradores${other ? ` (tú y ${other.name})` : ''}. Quítale el rol a uno primero.`;
  }
  return undefined;
}

/* ---------- Ficha del integrante ---------- */

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

/** Edad en años cumplidos a partir de "YYYY-MM-DD" (undefined si la fecha no es válida o es futura). */
export function ageFrom(birthDate: string | undefined, now = new Date()): number | undefined {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return undefined;
  const [y, m, d] = birthDate.split('-').map(Number);
  const born = new Date(y, m - 1, d);
  if (born.getMonth() !== m - 1 || born > now) return undefined;
  let age = now.getFullYear() - y;
  if (now.getMonth() < m - 1 || (now.getMonth() === m - 1 && now.getDate() < d)) age -= 1;
  return age;
}

/** "07-03-2015" (como se escribe en Chile) → "2015-03-07"; undefined si no es una fecha real. */
export function parseBirthDate(text: string): string | undefined {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text.trim());
  if (!m) return undefined;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return ageFrom(iso) === undefined ? undefined : iso;
}

/** "2015-03-07" → "07-03-2015". */
export const formatBirthDate = (iso?: string) => (iso ? iso.split('-').reverse().join('-') : '');

/** "11 años" / "1 año". */
export const formatAge = (age: number) => `${age} ${age === 1 ? 'año' : 'años'}`;

/** Lo más urgente de la ficha en una línea (para el SOS y la tarjeta del mapa). */
export function criticalInfo(p?: MemberProfile): string | undefined {
  if (!p) return undefined;
  const parts = [
    p.allergies && `Alergias: ${p.allergies}`,
    p.conditions && p.conditions,
    p.bloodType && `Sangre ${p.bloodType}`,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : undefined;
}

/* ---------- Ficha de emergencia (para compartir) ---------- */

export type EmergencyContactLine = { name: string; role: string; phone: string };

/**
 * Datos de la ficha de emergencia en el orden en que sirven a quien atiende: primero lo médico
 * urgente, después quién es y a quién llamar. Solo incluye lo que está completado.
 */
export function emergencyCardRows(
  m: Pick<FamilyMember, 'name' | 'profile'> & { relation?: FamilyRelation },
): [string, string][] {
  const p = m.profile ?? {};
  const age = ageFrom(p.birthDate);
  return (
    [
      ['Alergias', p.allergies],
      ['Enfermedades', p.conditions],
      ['Remedios', p.medications],
      ['Grupo sanguíneo', p.bloodType],
      [
        'Edad',
        age !== undefined
          ? `${formatAge(age)} (nació el ${formatBirthDate(p.birthDate)})`
          : undefined,
      ],
      ['Previsión', p.healthInsurance],
      ['Médico', p.doctor],
      ['Colegio / trabajo', p.school],
      ['Notas', p.notes],
    ] as [string, string | undefined][]
  ).filter((r): r is [string, string] => !!r[1]);
}

/** Ficha de emergencia como texto (WhatsApp, SMS, correo). */
export function emergencyCardText(
  m: Pick<FamilyMember, 'name' | 'profile'> & { relation?: FamilyRelation },
  contacts: EmergencyContactLine[] = [],
) {
  const rows = emergencyCardRows(m);
  return [
    `FICHA DE EMERGENCIA · ${m.name.toUpperCase()}`,
    '',
    ...(rows.length ? rows.map(([k, v]) => `${k}: ${v}`) : ['Sin datos médicos registrados.']),
    ...(contacts.length
      ? [
          '',
          'En caso de emergencia llamar a:',
          ...contacts.map((c) => `• ${c.name} (${c.role}): ${c.phone}`),
        ]
      : []),
    '',
    'Enviado desde LATGPS',
  ].join('\n');
}
