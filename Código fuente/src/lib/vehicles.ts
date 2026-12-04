import type { LineIconId } from '@/components/VehicleIcon';
import type { VehicleMarkerId } from '@/features/map/markerShapes';
import type { Vehicle, VehicleBody, VehicleMarkerStyle, VehicleType } from '@/services/api/types';

/** Carrocerías en el orden de la lámina "marcadores_detallados_30". */
export const BODIES: { key: VehicleBody; label: string }[] = [
  { key: 'sedan', label: 'Sedán' },
  { key: 'hatchback', label: 'Hatchback' },
  { key: 'city_car', label: 'City car' },
  { key: 'wagon', label: 'Station wagon' },
  { key: 'sports', label: 'Deportivo' },
  { key: 'convertible', label: 'Convertible' },
  { key: 'taxi', label: 'Taxi' },
  { key: 'suv', label: 'SUV compacto' },
  { key: 'suv_large', label: 'SUV grande (7 asientos)' },
  { key: 'offroad', label: 'Todoterreno' },
  { key: 'minivan', label: 'Minivan' },
  { key: 'pickup', label: 'Camioneta cabina simple' },
  { key: 'pickup_double', label: 'Camioneta doble cabina' },
  { key: 'pickup_canopy', label: 'Camioneta con cúpula' },
  { key: 'van', label: 'Furgón' },
  { key: 'school_bus', label: 'Transporte escolar' },
  { key: 'minibus', label: 'Minibús / Van pasajeros' },
  { key: 'bus', label: 'Bus' },
  { key: 'truck', label: 'Camión 3/4' },
  { key: 'tractor', label: 'Tractocamión' },
  { key: 'motorcycle', label: 'Moto' },
  { key: 'scooter', label: 'Scooter' },
  { key: 'quad', label: 'Cuatrimoto' },
  { key: 'trailer', label: 'Carro de arrastre' },
];

/** Vista superior (markerShapes.ts) de cada carrocería. */
export const MARKER_OF: Record<VehicleBody, VehicleMarkerId> = {
  sedan: 'sedan',
  hatchback: 'hatchback',
  city_car: 'city_car',
  wagon: 'station',
  sports: 'deportivo',
  convertible: 'convertible',
  taxi: 'taxi',
  suv: 'suv',
  suv_large: 'suv_grande',
  offroad: 'todoterreno',
  minivan: 'minivan',
  pickup: 'pickup',
  pickup_double: 'pickup_doble',
  pickup_canopy: 'pickup_cupula',
  van: 'furgon',
  school_bus: 'escolar',
  minibus: 'minibus',
  bus: 'bus',
  truck: 'camion',
  tractor: 'tractor',
  motorcycle: 'moto',
  scooter: 'scooter',
  quad: 'cuatrimoto',
  trailer: 'carro_arrastre',
};

/** Ícono lineal (lámina de 12) más parecido, para el avatar de las carrocerías que no tienen uno propio. */
export const LINE_ICON_OF: Record<VehicleBody, LineIconId> = {
  sedan: 'sedan',
  hatchback: 'hatchback',
  city_car: 'hatchback',
  wagon: 'wagon',
  sports: 'sedan',
  convertible: 'sedan',
  taxi: 'sedan',
  suv: 'suv',
  suv_large: 'suv_large',
  offroad: 'suv',
  minivan: 'van',
  pickup: 'pickup',
  pickup_double: 'pickup_double',
  pickup_canopy: 'pickup',
  van: 'van',
  school_bus: 'minibus',
  minibus: 'minibus',
  bus: 'minibus',
  truck: 'truck',
  tractor: 'truck',
  motorcycle: 'motorcycle',
  scooter: 'motorcycle',
  quad: 'motorcycle',
  trailer: 'trailer',
};

/** Estilos de marcador del selector, en el orden de la lámina. */
export const MARKER_STYLES: { key: VehicleMarkerStyle; label: string }[] = [
  { key: 'minimal', label: 'Minimalista' },
  { key: 'vehicle', label: 'Mi vehículo' },
  { key: 'flecha_navegacion', label: 'Flecha' },
  { key: 'flecha_halo', label: 'Flecha con halo' },
  { key: 'punto_cono', label: 'Punto con cono' },
  { key: 'isotipo_circulo', label: 'Isotipo en círculo' },
  { key: 'isotipo_solo', label: 'Isotipo' },
  { key: 'chevron_negro', label: 'Chevron' },
];

export const BODY_LABEL = Object.fromEntries(BODIES.map((b) => [b.key, b.label])) as Record<VehicleBody, string>;

/** Vehículos antiguos sin carrocería: se deduce del tipo. Un portátil sin carrocería usa el isotipo. */
const DEFAULT_BODY: Record<VehicleType, VehicleBody | undefined> = {
  car: 'sedan',
  motorcycle: 'motorcycle',
  truck: 'pickup',
  portable: undefined,
};

export const bodyOf = (v: Pick<Vehicle, 'type' | 'body'>) => v.body ?? DEFAULT_BODY[v.type];

/** Cómo se nombra en los textos: "Tu camioneta AB·CD·12 encendió el motor". */
export function kindLabel(v: Pick<Vehicle, 'type' | 'body'>) {
  const body = bodyOf(v);
  if (!body) return 'Tu equipo';
  switch (body) {
    case 'motorcycle':
      return 'Tu moto';
    case 'scooter':
      return 'Tu scooter';
    case 'quad':
      return 'Tu cuatrimoto';
    case 'pickup':
    case 'pickup_double':
    case 'pickup_canopy':
      return 'Tu camioneta';
    case 'van':
      return 'Tu furgón';
    case 'minivan':
    case 'minibus':
      return 'Tu van';
    case 'school_bus':
    case 'bus':
      return 'Tu bus';
    case 'truck':
    case 'tractor':
      return 'Tu camión';
    case 'trailer':
      return 'Tu carro';
    default:
      return 'Tu auto';
  }
}

/** Colores de carrocería del selector. El rojo LATGPS es el valor por defecto. */
export const VEHICLE_COLORS: { hex: string; label: string }[] = [
  { hex: '#CA181A', label: 'Rojo' },
  { hex: '#4B4F54', label: 'Grafito' },
  { hex: '#1E4FA8', label: 'Azul' },
  { hex: '#1F6B3A', label: 'Verde' },
  { hex: '#E8B10F', label: 'Amarillo' },
  { hex: '#7A4A2A', label: 'Café' },
];

export const DEFAULT_VEHICLE_COLOR = VEHICLE_COLORS[0].hex;

/** Luminancia relativa (0–1) de un "#RRGGBB": decide si el ícono sobre ese color va blanco o negro. */
export function luminance(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return 0;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const isLightColor = (hex: string) => luminance(hex) > 0.45;
