import { distanceM } from '@/lib/geo';
import type { LatLng } from '@/services/api/types';

/**
 * Geocercas y zonas seguras dibujadas punto por punto (polígono), más exactas que un círculo: siguen el
 * contorno real de la casa, el colegio o la parcela. Las zonas antiguas sin `points` siguen siendo un
 * círculo (`center` + `radiusM`).
 */
export type ZoneShape = { center: LatLng; radiusM: number; points?: LatLng[] };

/** Puntos mínimos para cerrar una zona. */
export const MIN_ZONE_POINTS = 3;
/** Máximo de puntos: de sobra para cualquier contorno y liviano para el servidor. */
export const MAX_ZONE_POINTS = 30;

const M_PER_DEG_LAT = 111_320;
const mPerDegLng = (lat: number) => M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);

export const isPolygon = (z: ZoneShape): z is ZoneShape & { points: LatLng[] } =>
  !!z.points && z.points.length >= MIN_ZONE_POINTS;

/** ¿El punto está dentro del polígono? (rayo horizontal; sirve a escala de ciudad). */
export function pointInPolygon([lat, lng]: LatLng, points: LatLng[]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [yi, xi] = points[i];
    const [yj, xj] = points[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** ¿El punto está dentro de la zona? Polígono si tiene puntos; si no, el círculo de siempre. */
export function insideZone(p: LatLng, z: ZoneShape) {
  return isPolygon(z) ? pointInPolygon(p, z.points) : distanceM(p, z.center) <= z.radiusM;
}

/** Superficie en m² (fórmula del área de Gauss sobre una proyección local en metros). */
export function zoneAreaM2(z: ZoneShape) {
  if (!isPolygon(z)) return Math.PI * z.radiusM * z.radiusM;
  const lat0 = z.points[0][0];
  const xy = z.points.map(([lat, lng]) => [lng * mPerDegLng(lat0), lat * M_PER_DEG_LAT]);
  let sum = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++)
    sum += xy[j][0] * xy[i][1] - xy[i][0] * xy[j][1];
  return Math.abs(sum) / 2;
}

/** Centro del polígono (promedio de los puntos): para centrar el mapa y como `center` en el servidor. */
export function zoneCenter(points: LatLng[]): LatLng {
  const n = points.length || 1;
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
}

/** Radio que contiene todo el polígono: para el zoom del mapa y como `radiusM` de respaldo. */
export function zoneRadiusM(points: LatLng[], center = zoneCenter(points)) {
  return Math.round(points.reduce((m, p) => Math.max(m, distanceM(center, p)), 0));
}

/** "Área 1,2 ha" o "Área 3.400 m²"; los círculos antiguos, "Radio 300 m". */
export function zoneSizeLabel(z: ZoneShape) {
  if (!isPolygon(z)) {
    const r = z.radiusM;
    return `Radio ${r >= 1000 ? `${(r / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km` : `${r} m`}`;
  }
  const a = zoneAreaM2(z);
  if (a >= 10_000)
    return `Área ${(a / 10_000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} ha`;
  return `Área ${(Math.round(a / 10) * 10).toLocaleString('es-CL')} m²`;
}

/**
 * Agrega un punto donde menos deforma el contorno: entre los dos vecinos que menos alargan el borde.
 * Así se puede tocar en cualquier orden sin que la zona se cruce sobre sí misma.
 */
export function insertPoint(points: LatLng[], p: LatLng): LatLng[] {
  if (points.length < MIN_ZONE_POINTS) return [...points, p];
  let best = 0;
  let bestCost = Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cost = distanceM(a, p) + distanceM(p, b) - distanceM(a, b);
    if (cost < bestCost) {
      bestCost = cost;
      best = i;
    }
  }
  return [...points.slice(0, best + 1), p, ...points.slice(best + 1)];
}

/** Círculo antiguo convertido a polígono de `n` puntos, para editarlo punto por punto. */
export function circleToPoints(center: LatLng, radiusM: number, n = 8): LatLng[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [
      center[0] + (radiusM * Math.cos(a)) / M_PER_DEG_LAT,
      center[1] + (radiusM * Math.sin(a)) / mPerDegLng(center[0]),
    ] as LatLng;
  });
}

/** ¿Algún borde cruza a otro? (una zona en forma de "8" no sirve para saber si alguien está dentro). */
export function selfIntersects(points: LatLng[]) {
  const n = points.length;
  if (n < 4) return false;
  const cross = (o: LatLng, a: LatLng, b: LatLng) =>
    (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  for (let i = 0; i < n; i++) {
    const a1 = points[i];
    const a2 = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Bordes vecinos comparten un punto: no cuentan.
      if (j === i || (j + 1) % n === i || (i + 1) % n === j) continue;
      const b1 = points[j];
      const b2 = points[(j + 1) % n];
      const d1 = cross(b1, b2, a1);
      const d2 = cross(b1, b2, a2);
      const d3 = cross(a1, a2, b1);
      const d4 = cross(a1, a2, b2);
      if (d1 * d2 < 0 && d3 * d4 < 0) return true;
    }
  }
  return false;
}
