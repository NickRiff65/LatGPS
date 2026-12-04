import type { Reminder, ReminderKind } from '@/services/api';

/** Avisos que se pueden elegir para un vencimiento (días antes). */
export const NOTICE_OPTIONS = [30, 15, 7, 1];
/** Por defecto, todos: 30, 15, 7 y 1 día antes. */
export const DEFAULT_NOTICE_DAYS = [30, 15, 7, 1];

/** Días de aviso de un recordatorio, de mayor a menor (los antiguos solo traen uno). */
export const noticeDays = (r: Pick<Reminder, 'notifyDays' | 'notifyDaysBefore'>) =>
  [...(r.notifyDays?.length ? r.notifyDays : [r.notifyDaysBefore])].sort((a, b) => b - a);

/** "30, 15, 7 y 1 día antes" · "7 días antes". */
export function noticeLabel(days: number[]): string {
  const d = [...days].sort((a, b) => b - a);
  const unit = d[d.length - 1] === 1 ? 'día' : 'días';
  if (d.length === 1) return `${d[0]} ${unit} antes`;
  return `${d.slice(0, -1).join(', ')} y ${d[d.length - 1]} ${unit} antes`;
}

/**
 * Fechas sugeridas para los vencimientos en Chile. Es configuración: si cambia el calendario
 * (lo fija el Ministerio de Transportes), se edita aquí y nada más.
 */
export const REMINDER_CALENDAR = {
  /** Permiso de circulación de autos particulares: se paga hasta el 31 de marzo. Mes 1–12. */
  permisoCirculacion: { month: 3, day: 31 },
  /** El SOAP se compra junto al permiso y vence el 31 de marzo. */
  soap: { month: 3, day: 31 },
  /**
   * Revisión técnica de vehículos particulares: el mes depende del último dígito de la patente.
   * Vence el último día de ese mes. (Marzo y diciembre no tienen dígito.)
   */
  revisionTecnicaPorDigito: {
    9: 1,
    0: 2,
    1: 4,
    2: 5,
    3: 6,
    4: 7,
    5: 8,
    6: 9,
    7: 10,
    8: 11,
  } as Record<number, number>,
};

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Próxima vez (hoy o después) que cae esa fecha; día 0 = último día del mes. */
function next(month: number, day: number, today: Date): Date {
  for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
    const d = day === 0 ? new Date(year, month, 0) : new Date(year, month - 1, day);
    if (d >= new Date(today.getFullYear(), today.getMonth(), today.getDate())) return d;
  }
  return new Date(today.getFullYear() + 1, month - 1, day || 1);
}

/** Último dígito de la patente ("ABCD12" → 2, "AB·1234" → 4). */
export function plateDigit(plate?: string): number | undefined {
  const m = plate?.match(/(\d)\D*$/);
  return m ? Number(m[1]) : undefined;
}

/**
 * Fecha sugerida y por qué ("31 de marzo", "fin de abril: patente terminada en 1").
 * La licencia no tiene fecha fija: sin sugerencia.
 */
export function suggestedDueDate(
  kind: ReminderKind,
  plate?: string,
  today = new Date(),
): { date: Date; reason: string } | undefined {
  const cal = REMINDER_CALENDAR;
  if (kind === 'permiso_circulacion' || kind === 'soap') {
    const { month, day } = kind === 'soap' ? cal.soap : cal.permisoCirculacion;
    return { date: next(month, day, today), reason: `${day} de ${MONTHS[month - 1]}` };
  }
  if (kind === 'revision_tecnica') {
    const digit = plateDigit(plate);
    if (digit === undefined) return undefined;
    const month = cal.revisionTecnicaPorDigito[digit];
    if (!month) return undefined;
    return {
      date: next(month, 0, today),
      reason: `fin de ${MONTHS[month - 1]}: patente terminada en ${digit}`,
    };
  }
  return undefined;
}
