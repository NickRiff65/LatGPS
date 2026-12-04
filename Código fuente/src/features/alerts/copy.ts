import {
  BatteryLow,
  Gauge,
  LogIn,
  LogOut,
  MoonStar,
  Power,
  PowerOff,
  TriangleAlert,
  Unplug,
  type LucideIcon,
} from 'lucide-react-native';

import type { Tone } from '@/components/primitives';
import { formatPlate } from '@/lib/format';
import { kindLabel } from '@/lib/vehicles';
import type { AlertItem, AlertType, Vehicle } from '@/services/api/types';

type Meta = { icon: LucideIcon; tone: Tone; label: string };

export const ALERT_META: Record<AlertType, Meta> = {
  ignition_on: { icon: Power, tone: 'success', label: 'Encendido' },
  ignition_off: { icon: PowerOff, tone: 'neutral', label: 'Apagado' },
  overspeed: { icon: Gauge, tone: 'warning', label: 'Velocidad' },
  geofence_in: { icon: LogIn, tone: 'neutral', label: 'Geocercas' },
  geofence_out: { icon: LogOut, tone: 'neutral', label: 'Geocercas' },
  movement_engine_off: { icon: TriangleAlert, tone: 'danger', label: 'Movimiento' },
  power_cut: { icon: Unplug, tone: 'danger', label: 'Equipo' },
  low_battery: { icon: BatteryLow, tone: 'warning', label: 'Equipo' },
  curfew: { icon: MoonStar, tone: 'warning', label: 'Horario' },
};

/** Cómo se nombra al vehículo: su alias si lo tiene ("Auto de la familia"), si no, tipo + patente. */
function vehicleName(v?: Vehicle) {
  if (!v) return 'Tu vehículo';
  if (v.alias?.trim()) return v.alias.trim();
  return `${kindLabel(v)} ${formatPlate(v.plate)}`;
}

/** Títulos claros, en lenguaje de despachador: qué pasó, con qué vehículo y la cifra exacta. */
export function alertTitle(
  a: Pick<AlertItem, 'type' | 'value' | 'limit' | 'geofenceName'>,
  v?: Vehicle,
) {
  const who = vehicleName(v);
  switch (a.type) {
    case 'ignition_on':
      return `${who} encendió el motor`;
    case 'ignition_off':
      return `${who} apagó el motor`;
    case 'overspeed':
      // Ej.: "Auto de la familia superó 113 km/h · tu límite 100"
      return `${who} superó ${a.value ?? a.limit ?? 100} km/h${a.limit ? ` · tu límite ${a.limit}` : ''}`;
    case 'geofence_in':
      return `${who} llegó a ${a.geofenceName ?? 'una zona'}`;
    case 'geofence_out':
      return `${who} salió de ${a.geofenceName ?? 'una zona'}`;
    case 'movement_engine_off':
      return `${who} se movió con el motor apagado`;
    case 'power_cut':
      return `${who} perdió la conexión a la batería`;
    case 'low_battery':
      return `${who} tiene batería baja (${a.value ?? 20}%)`;
    case 'curfew':
      return `${who} se usó fuera del horario permitido`;
  }
}

export const RULE_COPY: Record<AlertType, { title: string; body: string } | undefined> = {
  ignition_on: {
    title: 'Encendido y apagado del motor',
    body: 'Te avisamos cada vez que alguien enciende o apaga el motor.',
  },
  ignition_off: undefined,
  overspeed: {
    title: 'Exceso de velocidad',
    body: 'Si pasa del límite que elijas, te llega un aviso con el lugar exacto.',
  },
  geofence_in: undefined,
  geofence_out: {
    title: 'Entrada y salida de geocercas',
    body: 'Avisos al entrar o salir de zonas como Casa o Trabajo.',
  },
  movement_engine_off: {
    title: 'Movimiento con motor apagado',
    body: 'Puede ser una grúa o un intento de robo. Es la alerta más importante: te recomendamos dejarla activa.',
  },
  power_cut: {
    title: 'Desconexión del equipo',
    body: 'Si alguien desconecta el GPS o la batería del vehículo, lo sabrás.',
  },
  low_battery: {
    title: 'Batería baja del equipo portátil',
    body: 'Te avisamos con tiempo para que lo cargues.',
  },
  curfew: {
    title: 'Uso en horario no permitido',
    body: 'Por ejemplo, de 00:00 a 06:00. Ideal si el auto no debería salir de noche.',
  },
};
