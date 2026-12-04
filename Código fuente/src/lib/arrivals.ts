import { toDateKey } from '@/lib/format';
import { distanceM } from '@/lib/geo';
import type {
  ArrivalWatch,
  FamilyAlertType,
  FamilyMember,
  MemberPosition,
  SafeZone,
} from '@/services/api/types';

/**
 * Llegadas esperadas: avisar cuando alguien NO llega a tiempo (lo que más preocupa), no solo cuando entra
 * o sale de una zona. Dos formas:
 * - Horario de una zona segura: "Sofía debe estar en el Colegio a las 8:15, de lunes a viernes".
 * - "Avísame cuando llegue", por única vez: a una zona guardada o a cualquier lugar ("Casa de la Antonia"),
 *   con hora límite opcional ("…y si no llega antes de las 23:00"). Lo pide el administrador o el mismo
 *   integrante desde su teléfono ("Voy a…"). Se cierra sola al llegar, al vencer o a las 12 horas.
 * Lo calcula el backend (aquí, el simulador) cada vez que llegan ubicaciones.
 */

/** Radio por defecto de un lugar temporal: una casa o un local y su vereda. */
export const PLACE_RADIUS_M = 150;
/** Sin hora límite, la espera dura 12 horas. */
export const WATCH_TTL_MS = 12 * 3_600_000;

/** Pasado el horario, se sigue revisando 3 horas; después ya no tiene sentido avisar. */
export const LATE_WINDOW_MS = 3 * 3_600_000;

export const DAY_LABELS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'] as const;
export const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** De lunes a viernes. */
export const WEEKDAYS = [1, 2, 3, 4, 5];

/** "08:15" de hoy (hora local) como fecha. */
export function todayAt(hhmm: string, now = Date.now()) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  return d;
}

/** "de lunes a viernes", "todos los días", "lunes, miércoles y viernes". */
export function daysLabel(days: number[]) {
  const set = [...new Set(days)].sort();
  if (set.length === 7) return 'todos los días';
  if (set.length === 5 && WEEKDAYS.every((d) => set.includes(d))) return 'de lunes a viernes';
  if (set.length === 2 && set.includes(0) && set.includes(6)) return 'los fines de semana';
  const names = set.map((d) => DAY_NAMES[d]);
  return names.length <= 1
    ? (names[0] ?? 'ningún día')
    : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

/** A quién aplica el horario de una zona: sus integrantes (vacío = toda la familia). */
export const zoneMembers = (z: SafeZone, members: FamilyMember[]) =>
  z.memberIds.length ? members.filter((m) => z.memberIds.includes(m.id)) : members;

export type ArrivalAlertDraft = {
  memberId: string;
  type: Extract<FamilyAlertType, 'late' | 'arrived'>;
  zoneName: string;
  /** Hora esperada (ISO). */
  expectedAt: string;
  lat: number;
  lng: number;
  timestamp: string;
};

/**
 * Horarios de las zonas: quién debía estar a esta hora y no está. `alerted` guarda lo ya avisado hoy
 * (clave zona|integrante|día) para avisar una sola vez; la función agrega las claves nuevas.
 */
export function scheduledLateArrivals(
  zones: SafeZone[],
  members: FamilyMember[],
  positions: MemberPosition[],
  alerted: Set<string>,
  now = Date.now(),
): ArrivalAlertDraft[] {
  const out: ArrivalAlertDraft[] = [];
  const today = new Date(now).getDay();
  for (const z of zones) {
    if (!z.arriveBy || !z.arriveBy.days.includes(today)) continue;
    const due = todayAt(z.arriveBy.time, now).getTime();
    if (now < due || now > due + LATE_WINDOW_MS) continue;
    for (const m of zoneMembers(z, members)) {
      const key = `${z.id}|${m.id}|${toDateKey(new Date(now))}`;
      if (alerted.has(key)) continue;
      const p = positions.find((x) => x.memberId === m.id);
      if (p?.zoneId === z.id) continue;
      alerted.add(key);
      out.push({
        memberId: m.id,
        type: 'late',
        zoneName: z.name,
        expectedAt: new Date(due).toISOString(),
        lat: p?.lat ?? z.center[0],
        lng: p?.lng ?? z.center[1],
        timestamp: new Date(now).toISOString(),
      });
    }
  }
  return out;
}

/**
 * "Avísame si no llega": cierra las que llegaron (aviso "llegó") y las que vencieron (aviso "aún no llega").
 * Devuelve las esperas actualizadas y los avisos.
 */
export function checkArrivalWatches(
  watches: ArrivalWatch[],
  positions: MemberPosition[],
  now = Date.now(),
): { watches: ArrivalWatch[]; alerts: ArrivalAlertDraft[] } {
  const alerts: ArrivalAlertDraft[] = [];
  const next = watches.map((w) => {
    if (w.status !== 'waiting') return w;
    const p = positions.find((x) => x.memberId === w.memberId);
    const base = {
      memberId: w.memberId,
      zoneName: w.zoneName,
      expectedAt: w.deadline ?? w.createdAt,
      lat: p?.lat ?? w.place?.lat ?? 0,
      lng: p?.lng ?? w.place?.lng ?? 0,
      timestamp: new Date(now).toISOString(),
    };
    const arrived =
      !!p &&
      (w.place
        ? distanceM([p.lat, p.lng], [w.place.lat, w.place.lng]) <= w.place.radiusM
        : p.zoneId === w.zoneId);
    if (arrived) {
      alerts.push({ ...base, type: 'arrived' });
      return { ...w, status: 'arrived' as const };
    }
    if (w.deadline && now > new Date(w.deadline).getTime()) {
      alerts.push({ ...base, type: 'late' });
      return { ...w, status: 'late' as const };
    }
    if (!w.deadline && now > new Date(w.createdAt).getTime() + WATCH_TTL_MS)
      return { ...w, status: 'expired' as const };
    return w;
  });
  return { watches: next, alerts };
}

/** "18:40" de una fecha ISO. */
export const clockOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
