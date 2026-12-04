/**
 * Perfil de velocidad de un viaje: curva de km/h en el tiempo, lista para dibujar en un SVG. Se reduce a
 * `buckets` puntos tomando la máxima de cada tramo (así un exceso corto no desaparece al achicar).
 */
export type SpeedProfile = {
  /** Trazo de la curva (path SVG). */
  line: string;
  /** Relleno bajo la curva, cerrado contra el eje. */
  area: string;
  /** Tope del eje vertical (km/h), redondeado a 20 y siempre sobre el límite. */
  top: number;
  /** Altura (px) de la línea del límite, si hay. */
  limitY?: number;
  /** Minutos sobre el límite (aprox., según los puntos). */
  overMin: number;
};

export function speedProfile(
  times: number[],
  speeds: number[],
  w: number,
  h: number,
  limit?: number,
  buckets = 90,
): SpeedProfile | undefined {
  const n = Math.min(times.length, speeds.length);
  if (n < 2 || w <= 0 || h <= 0) return undefined;
  const t0 = times[0];
  const span = times[n - 1] - t0;
  if (!(span > 0)) return undefined;

  // Máxima por tramo de tiempo.
  const k = Math.max(2, Math.min(buckets, n));
  const pts: [number, number][] = [];
  for (let b = 0; b < k; b++) {
    const from = t0 + (span * b) / k;
    const to = t0 + (span * (b + 1)) / k;
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (times[i] >= from && (times[i] < to || (b === k - 1 && times[i] <= to)))
        best = Math.max(best, speeds[i]);
    }
    if (best >= 0) pts.push([((from + to) / 2 - t0) / span, best]);
  }
  // Empieza y termina detenido, en los bordes.
  pts.unshift([0, speeds[0]]);
  pts.push([1, speeds[n - 1]]);

  const max = Math.max(...pts.map((p) => p[1]), limit ?? 0);
  const top = Math.max(40, Math.ceil((max + 10) / 20) * 20);
  const y = (v: number) => h - (v / top) * h;
  const xy = pts.map(([fx, v]) => `${(fx * w).toFixed(1)} ${y(v).toFixed(1)}`);
  const line = `M${xy.join(' L')}`;
  const area = `${line} L${w} ${h} L0 ${h} Z`;

  let overMs = 0;
  if (limit) for (let i = 1; i < n; i++) if (speeds[i] > limit) overMs += times[i] - times[i - 1];

  return {
    line,
    area,
    top,
    limitY: limit ? y(limit) : undefined,
    overMin: Math.round(overMs / 60000),
  };
}
