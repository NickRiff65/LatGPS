import { densify, distanceM } from '@/lib/geo';
import type { LatLng } from '@/services/api/types';

/**
 * Trazados aproximados sobre calles reales del Gran Concepción (Biobío).
 * Son datos de prueba: siguen los ejes viales a grandes rasgos, no al metro.
 */

/** Villa en San Pedro de la Paz → Av. Pedro Aguirre Cerda → Puente Llacolén → centro de Concepción. */
const SP_TO_CONCE: LatLng[] = [
  [-36.8612, -73.109],
  [-36.858, -73.1035],
  [-36.8545, -73.0975],
  [-36.85, -73.0905],
  [-36.8462, -73.085],
  [-36.843, -73.079],
  [-36.8405, -73.0738],
  [-36.8378, -73.069],
  [-36.835, -73.0645],
  [-36.8322, -73.06],
  [-36.8298, -73.056],
  [-36.828, -73.0525],
  [-36.8268, -73.05],
];

/** Centro de Concepción → Av. Paicaví → Autopista Concepción–Talcahuano → Av. Colón. */
const CONCE_TO_THNO: LatLng[] = [
  [-36.8268, -73.05],
  [-36.823, -73.0478],
  [-36.818, -73.0462],
  [-36.812, -73.05],
  [-36.804, -73.056],
  [-36.796, -73.0625],
  [-36.788, -73.07],
  [-36.78, -73.078],
  [-36.772, -73.085],
  [-36.764, -73.091],
  [-36.756, -73.0975],
  [-36.748, -73.103],
  [-36.74, -73.108],
  [-36.732, -73.112],
  [-36.7255, -73.116],
];

/** Vuelta corta por el centro de Talcahuano. */
const THNO_LOOP: LatLng[] = [
  [-36.7255, -73.116],
  [-36.7225, -73.119],
  [-36.7195, -73.1215],
  [-36.721, -73.125],
  [-36.724, -73.1225],
  [-36.7255, -73.116],
];

export const ROUTES = {
  spToConce: densify(SP_TO_CONCE),
  conceToThno: densify(CONCE_TO_THNO),
  thnoLoop: densify(THNO_LOOP, 30),
  thnoToSp: densify([...CONCE_TO_THNO].reverse().concat([...SP_TO_CONCE].reverse().slice(1))),
} as const;

export type RouteKey = keyof typeof ROUTES;

export const HOME: LatLng = SP_TO_CONCE[0];

/** Tramos de autopista: ahí el perfil de velocidad sube (y aparece algún exceso). */
export function speedProfile(route: RouteKey, i: number, n: number, rand: () => number) {
  const t = i / n;
  const base =
    route === 'conceToThno' && t > 0.3 && t < 0.85
      ? 88
      : route === 'thnoToSp' && t > 0.15 && t < 0.6
        ? 84
        : route === 'thnoLoop'
          ? 32
          : 46;
  const rampIn = Math.min(1, i / 6);
  const rampOut = Math.min(1, (n - i) / 6);
  return Math.max(6, base * rampIn * rampOut + (rand() - 0.5) * 14);
}

/* ---------- Direcciones legibles (geocodificación inversa simulada) ---------- */

const PLACES: { at: LatLng; label: string }[] = [
  { at: [-36.8612, -73.109], label: 'Los Canelos 245, San Pedro de la Paz' },
  { at: [-36.8545, -73.0975], label: 'Av. Pedro Aguirre Cerda 1480, San Pedro de la Paz' },
  { at: [-36.85, -73.0905], label: 'Av. Pedro Aguirre Cerda 1050, San Pedro de la Paz' },
  { at: [-36.8405, -73.0738], label: 'Puente Llacolén, San Pedro de la Paz' },
  { at: [-36.8322, -73.06], label: 'Av. Los Carrera 120, Concepción' },
  { at: [-36.8268, -73.05], label: 'Barros Arana 650, Concepción' },
  { at: [-36.818, -73.0462], label: 'Av. Paicaví 1350, Concepción' },
  { at: [-36.804, -73.056], label: 'Av. Paicaví 2900, Concepción' },
  { at: [-36.788, -73.07], label: 'Autopista Concepción–Talcahuano km 4' },
  { at: [-36.764, -73.091], label: 'Autopista Concepción–Talcahuano km 8' },
  { at: [-36.74, -73.108], label: 'Av. Colón 3400, Talcahuano' },
  { at: [-36.7255, -73.116], label: 'Av. Colón 1100, Talcahuano' },
  { at: [-36.7195, -73.1215], label: 'Blanco Encalada 450, Talcahuano' },
  { at: [-36.721, -73.125], label: 'Colo Colo 380, Talcahuano' },
];

export function addressFor(p: LatLng) {
  let best = PLACES[0];
  let bestD = Infinity;
  for (const place of PLACES) {
    const d = distanceM(p, place.at);
    if (d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return best.label;
}
