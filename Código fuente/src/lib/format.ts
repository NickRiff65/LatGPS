import type { Country, Position } from '@/services/api/types';

const LOCALE = 'es-CL';

const timeFmt = new Intl.DateTimeFormat(LOCALE, {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const dayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const shortDayFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' });

export const formatTime = (iso: string | number) => timeFmt.format(new Date(iso));

export function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Hoy", "Ayer" o "lunes 3 de noviembre". */
export function formatDayLabel(date: Date, now = new Date()) {
  if (isSameDay(date, now)) return 'Hoy';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (isSameDay(date, y)) return 'Ayer';
  const s = dayFmt.format(date);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "Hoy, 07:32" · "Ayer, 18:05" · "3 nov, 09:10". */
export function formatWhen(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day = isSameDay(d, now)
    ? 'Hoy'
    : formatDayLabel(d, now) === 'Ayer'
      ? 'Ayer'
      : shortDayFmt.format(d);
  return `${day}, ${formatTime(iso)}`;
}

/** "hace 8 s", "hace 3 min", "hace 2 h". */
export function formatAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 5) return 'ahora';
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

export function formatDuration(ms: number) {
  const totalMin = Math.round(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Cronómetro "02:07" (o "1:02:07" sobre una hora), para el SOS activo. */
export function formatClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const daysLeft = (iso: string, now = Date.now()) =>
  Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86_400_000));

export const formatKm = (km: number) =>
  `${km.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} km`;

/** Fecha local YYYY-MM-DD (no UTC, para que "hoy" sea hoy en Chile). */
export function toDateKey(d: Date) {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function fromDateKey(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Patente chilena con separador visual: ABCD12 → AB·CD·12. */
export function formatPlate(plate: string) {
  const p = plate.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{4}\d{2}$/.test(p) || /^[A-Z]{2}\d{4}$/.test(p))
    return `${p.slice(0, 2)}·${p.slice(2, 4)}·${p.slice(4)}`;
  return p;
}

export type VehicleState = 'moving' | 'stopped' | 'offline' | 'alert';

export const OFFLINE_AFTER_MS = 30 * 60 * 1000;

export function vehicleState(
  p: Position | undefined,
  now = Date.now(),
  blocked = false,
): VehicleState {
  if (!p) return 'offline';
  if (blocked) return 'alert';
  if (!p.gpsFix || now - new Date(p.timestamp).getTime() > OFFLINE_AFTER_MS) return 'offline';
  return p.ignition && p.speedKmh > 2 ? 'moving' : 'stopped';
}

/** Bajo este porcentaje, el GPS portátil avisa que le queda poca batería. */
export const LOW_DEVICE_BATTERY = 20;

/** Los GPS portátiles van con batería: se muestra junto al estado ("Detenido · 6 min · Batería 64%"). */
const withBattery = (label: string, p: Position, portable: boolean) =>
  portable && p.deviceBattery !== undefined ? `${label} · Batería ${p.deviceBattery}%` : label;

/**
 * El equipo dejó de reportar (sin datos recientes o sin GPS). No se dice "Apagado": el vehículo puede
 * estar encendido en un subterráneo o el equipo sin batería; lo seguro es que no hay señal.
 */
export const OFFLINE_LABEL = 'Sin señal del equipo';

/** "Sin señal · hace 2 h" (con el último reporte) o "Sin señal del equipo" si nunca reportó. */
const offlineLabel = (p: Position | undefined, now: number) =>
  p ? `Sin señal · ${formatAgo(p.timestamp, now)}` : OFFLINE_LABEL;

export function stateLabel(
  p: Position | undefined,
  state: VehicleState,
  now = Date.now(),
  portable = false,
) {
  if (!p || state === 'offline') return offlineLabel(p, now);
  if (state === 'alert') return 'Motor bloqueado';
  if (state === 'moving')
    return withBattery(`En movimiento · ${Math.round(p.speedKmh)} km/h`, p, portable);
  const since = formatAgo(p.timestamp, now).replace('hace ', '');
  // Un portátil no tiene motor: solo "Detenido".
  if (portable) return withBattery(`Detenido hace ${since}`, p, true);
  return p.ignition ? `Detenido con motor encendido` : `Detenido hace ${since}`;
}

/** Estado corto para la etiqueta del mapa: "Detenido · 6 min", "En movimiento · 52 km/h". */
export function shortStateLabel(
  p: Position | undefined,
  state: VehicleState,
  now = Date.now(),
  portable = false,
) {
  if (!p || state === 'offline')
    return p ? `Sin señal · ${formatAgo(p.timestamp, now).replace('hace ', '')}` : OFFLINE_LABEL;
  if (state === 'alert') return 'Motor bloqueado';
  if (state === 'moving')
    return withBattery(`En movimiento · ${Math.round(p.speedKmh)} km/h`, p, portable);
  return withBattery(`Detenido · ${formatAgo(p.timestamp, now).replace('hace ', '')}`, p, portable);
}

/* ---------- Teléfonos por país ---------- */

export const COUNTRIES: Record<
  Country,
  { name: string; dial: string; flag: string; digits: number }
> = {
  CL: { name: 'Chile', dial: '+56', flag: '🇨🇱', digits: 9 },
  PE: { name: 'Perú', dial: '+51', flag: '🇵🇪', digits: 9 },
  CO: { name: 'Colombia', dial: '+57', flag: '🇨🇴', digits: 10 },
  EC: { name: 'Ecuador', dial: '+593', flag: '🇪🇨', digits: 9 },
};

/** Formatea mientras se escribe: Chile 9 4467 7659 · Colombia 300 123 4567. */
export function formatPhone(country: Country, raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, COUNTRIES[country].digits);
  if (country === 'CO') return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
  if (country === 'CL') return [d.slice(0, 1), d.slice(1, 5), d.slice(5)].filter(Boolean).join(' ');
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
}

export const isValidPhone = (country: Country, raw: string) =>
  raw.replace(/\D/g, '').length === COUNTRIES[country].digits;

export const toE164 = (country: Country, raw: string) =>
  `${COUNTRIES[country].dial}${raw.replace(/\D/g, '')}`;

export const isValidEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());
