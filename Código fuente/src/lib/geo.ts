import type { LatLng } from '@/services/api/types';

const R = 6371000;
const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;

export function distanceM(a: LatLng, b: LatLng) {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function bearing(a: LatLng, b: LatLng) {
  const y = Math.sin(toRad(b[1] - a[1])) * Math.cos(toRad(b[0]));
  const x =
    Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) -
    Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(toRad(b[1] - a[1]));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Interpola el rumbo por el camino corto: de 359° a 1° gira 2°, no 358°. */
export function lerpAngle(a: number, b: number, t: number) {
  const diff = ((b - a + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

/** Agrega puntos intermedios cada `stepM` metros para que el movimiento simulado sea continuo. */
export function densify(points: LatLng[], stepM = 40): LatLng[] {
  const out: LatLng[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const n = Math.max(1, Math.round(distanceM(a, b) / stepM));
    for (let k = 0; k < n; k++) out.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
  }
  out.push(points[points.length - 1]);
  return out;
}

export function pathLengthKm(points: LatLng[]) {
  let m = 0;
  for (let i = 1; i < points.length; i++) m += distanceM(points[i - 1], points[i]);
  return m / 1000;
}

/**
 * Velocidad máxima (km/h, entera) de una serie de lecturas. Único cálculo para el resumen del viaje
 * y para las alertas de exceso, así siempre muestran la misma cifra.
 */
export const maxSpeedKmh = (speeds: number[]) => Math.round(speeds.reduce((m, v) => Math.max(m, v), 0));

export const toCoord = ([latitude, longitude]: LatLng) => ({ latitude, longitude });
