import type { Plan, VehicleFeatures } from '@/services/api/types';

export const PLAN_FEATURES: Record<Plan, VehicleFeatures> = {
  basic: { engineCut: false, historyDays: 15, geofences: true, sos: true },
  lite: { engineCut: true, historyDays: 30, geofences: true, sos: true },
  // GPS portátil sin cables (maquinaria, carros, cargas): no va conectado a un motor.
  seguimiento_activo: { engineCut: false, historyDays: 15, geofences: true, sos: true },
  // Sistema de seguridad: bloqueo seguro del motor y 90 días de historial (próximamente).
  antirrobo: { engineCut: true, historyDays: 90, geofences: true, sos: true },
};

/** En el orden de latgps.com. */
export const PLANS: Plan[] = ['basic', 'lite', 'seguimiento_activo', 'antirrobo'];

/** Plan de los GPS portátiles. */
export const PORTABLE_PLAN: Plan = 'seguimiento_activo';

/** Plan que es un sistema de seguridad: su bloqueo del motor se llama "Bloqueo seguro", no "Corta corriente". */
export const SECURITY_PLAN: Plan = 'antirrobo';

/** Nombre del bloqueo del motor según el plan: "Bloqueo seguro" en Antirrobo, "Corta corriente" en los demás. */
export function engineCutName(plan: Plan) {
  const name = plan === SECURITY_PLAN ? 'Bloqueo seguro' : 'Corta corriente';
  return { name, lower: name.charAt(0).toLowerCase() + name.slice(1) };
}

/**
 * Plan recibido del servidor o guardado de una versión anterior. "alma" fue el nombre que tuvo Antirrobo en la
 * app; uno desconocido se trata como Lite.
 */
export const normalizePlan = (p: string | undefined): Plan =>
  p === 'alma' ? 'antirrobo' : PLANS.includes(p as Plan) ? (p as Plan) : 'lite';

/**
 * Planes que incluyen la familia (mapa, zonas seguras, SOS familiar): hoy, todos. Si algún plan deja de
 * incluirla, basta con sacarlo de esta lista: la app y las rutas se ajustan solas.
 */
export const FAMILY_PLANS: Plan[] = PLANS;
export const hasFamily = (plan: Plan) => FAMILY_PLANS.includes(plan);

export const PLAN_INFO: Record<Plan, { name: string; tagline: string; available: boolean }> = {
  basic: {
    name: 'Plan Basic',
    tagline: 'Rastreo 24/7, alertas y 15 días de historial',
    available: true,
  },
  lite: {
    name: 'Plan Lite',
    tagline: 'Todo Basic + corta corriente y 30 días de historial',
    available: true,
  },
  seguimiento_activo: {
    name: 'Plan Seguimiento Activo',
    tagline: 'GPS portátil sin cables, batería de larga duración y 15 días de historial',
    available: true,
  },
  antirrobo: {
    name: 'Sistema Antirrobo',
    tagline: 'Bloqueo seguro, acción inmediata ante un robo y 90 días de historial',
    available: false,
  },
};

/**
 * Planes a la venta que guardan más historial que `days`, de menor a mayor. Solo del mismo tipo de equipo:
 * un GPS portátil no pasa a un plan de vehículo con equipo instalado, ni al revés.
 */
export function historyUpgrades(days: number, portable = false): { plan: Plan; days: number }[] {
  return PLANS.filter(
    (p) =>
      PLAN_INFO[p].available &&
      (p === PORTABLE_PLAN) === portable &&
      PLAN_FEATURES[p].historyDays > days,
  )
    .map((p) => ({ plan: p, days: PLAN_FEATURES[p].historyDays }))
    .sort((a, b) => a.days - b.days);
}

export type Feature = keyof Pick<VehicleFeatures, 'engineCut' | 'geofences' | 'sos'> | 'family';

/** Plan más barato que incluye la función, para el CTA "Mejorar plan". */
export function upgradeTarget(feature: Feature): Plan {
  if (feature === 'family') return FAMILY_PLANS[0] ?? 'basic';
  if (feature === 'engineCut') return 'lite';
  return 'basic';
}

/** Copys de las funciones bloqueadas: qué ganas, no qué te falta. */
export const LOCKED_COPY: Record<Feature, { title: string; body: string }> = {
  engineCut: {
    title: 'Inmoviliza tu vehículo desde el celular',
    body: 'Con corta corriente bloqueas el motor a distancia si algo no está bien. Viene en el Plan Lite.',
  },
  geofences: {
    title: 'Te avisamos si sale de la zona',
    body: 'Crea zonas como Casa o Trabajo y recibe un aviso al entrar o salir.',
  },
  sos: {
    title: 'Ayuda con un toque',
    body: 'Envía tu ubicación a tus contactos de emergencia.',
  },
  family: {
    title: 'Cuida a tu familia en el mismo mapa',
    body: 'Ve dónde están tus hijos y tus papás junto a tus vehículos, con zonas seguras, avisos de batería y un SOS que llega a todos.',
  },
};
