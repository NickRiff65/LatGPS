import type { AlertType, FamilyAlertType } from '@/services/api/types';

/**
 * Cómo se ve cada alerta como notificación del teléfono (la que aparece arriba, en la pantalla bloqueada y
 * en el centro de notificaciones). Es la referencia para el servidor que envía las push: mismos títulos,
 * textos, prioridad, canal y botones. Texto corto: el título dice qué pasó y con quién; el cuerpo, dónde
 * y cuándo, o qué hacer.
 */

/** Canales de Android (el usuario los ve en Ajustes → Notificaciones de LATGPS y puede ajustar cada uno). */
export type ChannelId = 'sos' | 'security' | 'alerts' | 'family' | 'reminders';
export type Priority = 'critical' | 'high' | 'normal';

export const CHANNELS: Record<
  ChannelId,
  { name: string; description: string; priority: Priority; sound: boolean }
> = {
  sos: {
    name: 'SOS de la familia',
    description: 'Emergencias: suenan aunque el teléfono esté en No molestar (si lo permites).',
    priority: 'critical',
    sound: true,
  },
  security: {
    name: 'Seguridad del vehículo',
    description: 'Movimiento con motor apagado y desconexión del GPS: posible robo.',
    priority: 'critical',
    sound: true,
  },
  alerts: {
    name: 'Alertas del vehículo',
    description: 'Velocidad, geocercas, horario no permitido y batería del equipo.',
    priority: 'high',
    sound: true,
  },
  family: {
    name: 'Avisos de la familia',
    description: 'Llegadas, salidas, atrasos y batería de los teléfonos de la familia.',
    priority: 'high',
    sound: true,
  },
  reminders: {
    name: 'Recordatorios',
    description: 'Vencimientos de documentos y mantenciones por kilometraje.',
    priority: 'normal',
    sound: false,
  },
};

/** Botones que aparecen bajo la notificación (al mantenerla presionada o deslizarla). */
export type ActionId = 'map' | 'block' | 'call' | 'seen';
export const ACTIONS: Record<ActionId, string> = {
  map: 'Ver en el mapa',
  block: 'Bloquear motor',
  call: 'Llamar',
  seen: 'Lo estoy viendo',
};

/** Grupos de botones (categorías en iOS / acciones en Android). */
export type CategoryId = 'vehicle_security' | 'vehicle' | 'family_sos' | 'family';
export const CATEGORIES: Record<CategoryId, ActionId[]> = {
  vehicle_security: ['map', 'block'],
  vehicle: ['map'],
  family_sos: ['seen', 'call'],
  family: ['map'],
};

export type PhoneNotification = {
  title: string;
  body: string;
  channel: ChannelId;
  priority: Priority;
  category?: CategoryId;
};

/** Datos del evento que llegan con la alerta. */
export type VehicleCtx = {
  /** "Auto de la familia" o "Camioneta EF·GH·34". */
  who: string;
  address?: string;
  /** "14:32". */
  time?: string;
  value?: number;
  limit?: number;
  zone?: string;
  /** Horario no permitido: "00:00–06:00". */
  schedule?: string;
  /** El corte de corriente está en el plan (muestra el botón "Bloquear motor"). */
  canBlock?: boolean;
};

const where = (c: { address?: string; time?: string }) =>
  [c.address, c.time].filter(Boolean).join(' · ');

export function vehicleNotification(type: AlertType, c: VehicleCtx): PhoneNotification {
  const security = c.canBlock ? 'vehicle_security' : 'vehicle';
  switch (type) {
    case 'movement_engine_off':
      return {
        title: `${c.who} se está moviendo con el motor apagado`,
        body: `Puede ser una grúa o un intento de robo. ${where(c)}`.trim(),
        channel: 'security',
        priority: 'critical',
        category: security,
      };
    case 'power_cut':
      return {
        title: `${c.who}: se desconectó el GPS`,
        body: `Alguien desconectó el equipo o la batería. Última ubicación: ${where(c) || 'en el mapa'}`,
        channel: 'security',
        priority: 'critical',
        category: security,
      };
    case 'overspeed':
      return {
        title: `${c.who} va a ${c.value ?? c.limit ?? 100} km/h`,
        body: [c.limit ? `Tu límite es ${c.limit} km/h` : undefined, where(c)]
          .filter(Boolean)
          .join(' · '),
        channel: 'alerts',
        priority: 'high',
        category: 'vehicle',
      };
    case 'geofence_out':
      return {
        title: `${c.who} salió de ${c.zone ?? 'una zona'}`,
        body: where(c),
        channel: 'alerts',
        priority: 'high',
        category: 'vehicle',
      };
    case 'geofence_in':
      return {
        title: `${c.who} llegó a ${c.zone ?? 'una zona'}`,
        body: where(c),
        channel: 'alerts',
        priority: 'normal',
        category: 'vehicle',
      };
    case 'curfew':
      return {
        title: `${c.who} se está usando fuera de horario`,
        body: [c.schedule ? `Horario no permitido: ${c.schedule}` : undefined, where(c)]
          .filter(Boolean)
          .join(' · '),
        channel: 'alerts',
        priority: 'high',
        category: security,
      };
    case 'low_battery':
      return {
        title: `${c.who}: batería del GPS al ${c.value ?? 20} %`,
        body: 'Cárgalo pronto para no perder su ubicación.',
        channel: 'alerts',
        priority: 'high',
        category: 'vehicle',
      };
    case 'ignition_on':
      return {
        title: `${c.who} encendió el motor`,
        body: where(c),
        channel: 'alerts',
        priority: 'normal',
        category: 'vehicle',
      };
    case 'ignition_off':
      return {
        title: `${c.who} apagó el motor`,
        body: where(c),
        channel: 'alerts',
        priority: 'normal',
        category: 'vehicle',
      };
  }
}

export type FamilyCtx = {
  name: string;
  zone?: string;
  /** Hora en que debía llegar ("08:15"). */
  expectedAt?: string;
  value?: number;
  minutes?: number;
  hours?: number;
  address?: string;
  time?: string;
};

export function familyNotification(type: FamilyAlertType, c: FamilyCtx): PhoneNotification {
  switch (type) {
    case 'sos':
      return {
        title: `SOS de ${c.name}`,
        body: `Necesita ayuda. ${where(c) || 'Toca para ver dónde está.'}`,
        channel: 'sos',
        priority: 'critical',
        category: 'family_sos',
      };
    case 'checkin_help':
      return {
        title: `${c.name} necesita ayuda`,
        body: `Respondió "Necesito ayuda" a tu "¿Estás bien?". ${where(c)}`.trim(),
        channel: 'sos',
        priority: 'critical',
        category: 'family_sos',
      };
    case 'late':
      return {
        title: `${c.name} no ha llegado a ${c.zone ?? 'su destino'}`,
        body: c.expectedAt
          ? `Debía llegar a las ${c.expectedAt}. Toca para ver dónde está.`
          : 'Toca para ver dónde está.',
        channel: 'family',
        priority: 'high',
        category: 'family',
      };
    case 'phone_off':
      return {
        title: `No sabemos de ${c.name} hace ${c.minutes ?? 20} min`,
        body: 'Su teléfono dejó de enviar la ubicación: puede estar apagado o sin señal.',
        channel: 'family',
        priority: 'high',
        category: 'family',
      };
    case 'curfew':
      return {
        title: `${c.name} está fuera de casa`,
        body: `Es su horario de estar en casa. ${where(c)}`.trim(),
        channel: 'family',
        priority: 'high',
        category: 'family',
      };
    case 'inactivity':
      return {
        title: `${c.name} no se ha movido en ${c.hours ?? 12} h`,
        body: 'Puede que haya dejado el teléfono. Toca para ver dónde está.',
        channel: 'family',
        priority: 'high',
        category: 'family',
      };
    case 'zone_out':
      return {
        title: `${c.name} salió de ${c.zone ?? 'una zona'}`,
        body: where(c),
        channel: 'family',
        priority: 'normal',
        category: 'family',
      };
    case 'zone_in':
    case 'arrived':
      return {
        title: `${c.name} llegó a ${c.zone ?? 'su destino'}`,
        body: where(c),
        channel: 'family',
        priority: 'normal',
        category: 'family',
      };
    case 'low_battery':
      return {
        title: `A ${c.name} le queda ${c.value ?? 20} % de batería`,
        body: 'Si se apaga, no sabrás dónde está.',
        channel: 'family',
        priority: 'normal',
        category: 'family',
      };
    case 'checkin_ok':
      return {
        title: `${c.name} está bien`,
        body: 'Respondió a tu "¿Estás bien?".',
        channel: 'family',
        priority: 'normal',
      };
    case 'checkin':
      return {
        title: '¿Estás bien?',
        body: `${c.name} te pregunta si estás bien.`,
        channel: 'family',
        priority: 'high',
        category: 'family',
      };
    case 'checkin_reply':
      return {
        title: `${c.name} respondió`,
        body: 'Respondió a tu «¿Estás bien?».',
        channel: 'family',
        priority: 'normal',
        category: 'family',
      };
  }
}

/** Ejemplo realista de cada alerta del vehículo, para la vista previa y la prueba. */
export function sampleVehicleNotification(
  type: AlertType,
  who: string,
  canBlock: boolean,
  limit?: number,
) {
  return vehicleNotification(type, {
    who,
    address: 'Av. Paicaví 2900, Concepción',
    time: '14:32',
    value: type === 'overspeed' ? (limit ?? 100) + 13 : type === 'low_battery' ? 18 : undefined,
    limit,
    zone: 'Casa',
    schedule: '00:00–06:00',
    canBlock,
  });
}
