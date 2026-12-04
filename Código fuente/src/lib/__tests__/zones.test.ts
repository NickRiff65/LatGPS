import type { LatLng } from '@/services/api/types';

import {
  circleToPoints,
  insertPoint,
  insideZone,
  pointInPolygon,
  selfIntersects,
  zoneAreaM2,
  zoneCenter,
  zoneSizeLabel,
} from '../zones';

/** Cuadrado de ~111 m de lado en Concepción (~1,24 ha). */
const SQUARE: LatLng[] = [
  [-36.82, -73.05],
  [-36.82, -73.04875],
  [-36.819, -73.04875],
  [-36.819, -73.05],
];

describe('zonas por puntos', () => {
  it('sabe si un punto está dentro del polígono', () => {
    expect(pointInPolygon([-36.8195, -73.0494], SQUARE)).toBe(true);
    expect(pointInPolygon([-36.8185, -73.0494], SQUARE)).toBe(false);
  });

  it('usa el polígono si existe y el círculo si no', () => {
    const center: LatLng = [-36.8195, -73.0494];
    // Fuera del polígono pero dentro de un radio grande: manda el polígono.
    expect(insideZone([-36.8185, -73.0494], { center, radiusM: 500, points: SQUARE })).toBe(false);
    expect(insideZone([-36.8185, -73.0494], { center, radiusM: 500 })).toBe(true);
  });

  it('calcula el área y la muestra en m² o hectáreas', () => {
    const z = { center: SQUARE[0], radiusM: 0, points: SQUARE };
    expect(zoneAreaM2(z)).toBeGreaterThan(11_500);
    expect(zoneAreaM2(z)).toBeLessThan(13_000);
    expect(zoneSizeLabel(z)).toBe('Área 1,2 ha');
    expect(zoneSizeLabel({ center: SQUARE[0], radiusM: 300 })).toBe('Radio 300 m');
  });

  it('agrega un punto entre los vecinos más cercanos (no cruza bordes)', () => {
    const next = insertPoint(SQUARE, [-36.8205, -73.049375]);
    expect(next).toHaveLength(5);
    expect(next[1]).toEqual([-36.8205, -73.049375]);
    expect(selfIntersects(next)).toBe(false);
  });

  it('detecta una zona en forma de 8', () => {
    expect(selfIntersects([SQUARE[0], SQUARE[2], SQUARE[1], SQUARE[3]])).toBe(true);
    expect(selfIntersects(SQUARE)).toBe(false);
  });

  it('convierte un círculo antiguo en puntos alrededor del mismo centro', () => {
    const c: LatLng = [-36.82, -73.05];
    const pts = circleToPoints(c, 200);
    expect(pts).toHaveLength(8);
    const [lat, lng] = zoneCenter(pts);
    expect(lat).toBeCloseTo(c[0], 5);
    expect(lng).toBeCloseTo(c[1], 5);
    expect(insideZone(c, { center: c, radiusM: 0, points: pts })).toBe(true);
  });
});
