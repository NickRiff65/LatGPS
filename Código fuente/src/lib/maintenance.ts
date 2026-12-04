import type { MaintenanceItem, MaintenanceKind } from '@/services/api/types';

/**
 * Mantenciones por kilometraje: el odómetro lo calcula el GPS (km recorridos) y cada mantención se repite
 * cada `everyKm`. Intervalos típicos de un auto particular en Chile; el cliente los puede cambiar.
 */
export const MAINTENANCE_PRESETS: Record<MaintenanceKind, { label: string; everyKm: number }> = {
  oil: { label: 'Cambio de aceite', everyKm: 10_000 },
  tires: { label: 'Rotación de neumáticos', everyKm: 10_000 },
  air_filter: { label: 'Filtro de aire', everyKm: 15_000 },
  brakes: { label: 'Revisión de frenos', everyKm: 20_000 },
  service: { label: 'Mantención general', everyKm: 10_000 },
  other: { label: 'Otra mantención', everyKm: 10_000 },
};

export const MAINTENANCE_KINDS = Object.keys(MAINTENANCE_PRESETS) as MaintenanceKind[];

/** Intervalos que se ofrecen al elegir cada cuánto (km). */
export const INTERVAL_OPTIONS = [5_000, 10_000, 15_000, 20_000, 40_000];

/** Aviso por defecto: cuando faltan 500 km. */
export const DEFAULT_NOTIFY_BEFORE_KM = 500;

export type MaintenanceLevel = 'ok' | 'soon' | 'due';

export type MaintenanceStatus = {
  /** Odómetro en que toca la próxima. */
  nextKm: number;
  /** Lo que falta (negativo = ya se pasó). */
  leftKm: number;
  /** Avance desde la última (0–1). */
  progress: number;
  level: MaintenanceLevel;
};

export const maintenanceLabel = (m: Pick<MaintenanceItem, 'kind' | 'label'>) =>
  m.label?.trim() || MAINTENANCE_PRESETS[m.kind].label;

export function maintenanceStatus(m: MaintenanceItem, odometerKm: number): MaintenanceStatus {
  const nextKm = m.lastDoneKm + m.everyKm;
  const leftKm = nextKm - odometerKm;
  const progress = Math.min(1, Math.max(0, (odometerKm - m.lastDoneKm) / Math.max(1, m.everyKm)));
  const level: MaintenanceLevel = leftKm <= 0 ? 'due' : leftKm <= m.notifyBeforeKm ? 'soon' : 'ok';
  return { nextKm, leftKm, progress, level };
}

const kmFmt = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
/** "84.320 km". */
export const formatKmTotal = (km: number) => `${kmFmt.format(Math.round(km))} km`;

/** "Cambio de aceite en 480 km" · "Cambio de aceite: pasado por 120 km" · "Cambio de aceite: toca ahora". */
export function maintenanceHeadline(m: MaintenanceItem, odometerKm: number): string {
  const { leftKm } = maintenanceStatus(m, odometerKm);
  const name = maintenanceLabel(m);
  if (leftKm > 0) return `${name} en ${formatKmTotal(leftKm)}`;
  if (leftKm > -50) return `${name}: toca ahora`;
  return `${name}: pasado por ${formatKmTotal(-leftKm)}`;
}

/** La mantención más urgente de un vehículo (la que menos km le quedan), si alguna ya avisa. */
export function mostUrgent(items: MaintenanceItem[], odometerKm: number) {
  return items
    .map((m) => ({ m, s: maintenanceStatus(m, odometerKm) }))
    .filter((x) => x.s.level !== 'ok')
    .sort((a, b) => a.s.leftKm - b.s.leftKm)[0];
}
