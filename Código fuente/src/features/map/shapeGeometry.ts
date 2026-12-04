/**
 * Geometría en puntos de pantalla → coordenadas del mapa, para los marcadores dibujados con
 * figuras (Polygon / Circle) en vez de vistas dentro de un Marker (que cierran la app en iOS).
 * x crece hacia la derecha e y hacia abajo, con el norte arriba.
 */

export type Coord = { latitude: number; longitude: number };

const M_PER_DEG = 111_320;
const SEGMENTS = 28;

export function offsetPx(c: Coord, xPx: number, yPx: number, metersPerPx: number): Coord {
  return {
    latitude: c.latitude - (yPx * metersPerPx) / M_PER_DEG,
    longitude:
      c.longitude + (xPx * metersPerPx) / (M_PER_DEG * Math.cos((c.latitude * Math.PI) / 180)),
  };
}

/** Círculo (como polígono, para que sea tocable) de radio `rPx` con centro desplazado (cx, cy). */
export function discPx(c: Coord, rPx: number, metersPerPx: number, cx = 0, cy = 0): Coord[] {
  const out: Coord[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    const t = (Math.PI * 2 * i) / SEGMENTS;
    out.push(offsetPx(c, cx + Math.cos(t) * rPx, cy + Math.sin(t) * rPx, metersPerPx));
  }
  return out;
}

/** Puntos [x0, y0, x1, y1, …] en puntos de pantalla, rotados `headingDeg` (0 = norte, horario). */
export function rotatedPx(
  c: Coord,
  flat: readonly number[],
  headingDeg: number,
  metersPerPx: number,
): Coord[] {
  const t = (headingDeg * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const out: Coord[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    const x = flat[i];
    const y = flat[i + 1];
    out.push(offsetPx(c, x * cos - y * sin, x * sin + y * cos, metersPerPx));
  }
  return out;
}

/* ---------- Figuras para Apple Maps ----------
 * Apple Maps (iPhone) no respeta zIndex en los polígonos: cada vez que uno cambia (el vehículo avanza)
 * se quita y se vuelve a agregar, y queda encima de los demás. Tampoco dibuja bien los polígonos con
 * hueco ni los rellenos negros semitransparentes (salen negros). Por eso las piezas de un marcador:
 * - no se enciman (anillos concéntricos y un disco con la flecha "recortada"), así el orden da igual;
 * - son polígonos simples: cada anillo o recorte se arma con dos mitades (derecha e izquierda);
 * - usan colores opacos.
 */

/** Traslape mínimo (en puntos) entre piezas vecinas, para que no se vea el mapa por la costura. */
export const SEAM_PX = 0.4;
const ARC_STEPS = 14;

type Pt = [number, number];

/** Puntos de un arco de radio `r` (en puntos), desde el ángulo a0 hasta a1 (0 = arriba, horario). */
function arc(r: number, a0: number, a1: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= ARC_STEPS; i++) {
    const a = a0 + ((a1 - a0) * i) / ARC_STEPS;
    out.push([r * Math.sin(a), -r * Math.cos(a)]);
  }
  return out;
}

/** Puntos locales (x derecha, y abajo, en puntos) rotados `headingDeg` y llevados al mapa. */
function toMap(c: Coord, pts: Pt[], headingDeg: number, metersPerPx: number): Coord[] {
  return rotatedPx(c, pts.flat(), headingDeg, metersPerPx);
}

const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y]);

/** Anillo entre dos radios, como dos mitades simples (derecha e izquierda). */
export function ringHalvesPx(
  c: Coord,
  outerPx: number,
  innerPx: number,
  metersPerPx: number,
): [Coord[], Coord[]] {
  // Cada mitad pasa un poco del eje (costura): las dos son del mismo color, así que da igual cuál quede encima.
  const e = SEAM_PX / Math.max(1, innerPx);
  const right: Pt[] = [...arc(outerPx, -e, Math.PI + e), ...arc(innerPx, Math.PI + e, -e)];
  return [toMap(c, right, 0, metersPerPx), toMap(c, mirror(right), 0, metersPerPx)];
}

/**
 * Disco de radio `rPx` con un recorte simétrico (la flecha o un punto), como dos mitades simples.
 * `cutRight` es el borde derecho del recorte, de abajo (sobre el eje) hacia arriba (sobre el eje),
 * en puntos y con el frente hacia arriba. Se rota `headingDeg`.
 */
export function discCutHalvesPx(
  c: Coord,
  rPx: number,
  cutRight: Pt[],
  headingDeg: number,
  metersPerPx: number,
): [Coord[], Coord[]] {
  const s = -SEAM_PX;
  const bottom = cutRight[0];
  const top = cutRight[cutRight.length - 1];
  const right: Pt[] = [
    ...arc(rPx, 0, Math.PI),
    [s, rPx],
    [s, bottom[1]],
    ...cutRight,
    [s, top[1]],
    [s, -rPx],
  ];
  return [
    toMap(c, right, headingDeg, metersPerPx),
    toMap(c, mirror(right), headingDeg, metersPerPx),
  ];
}

/** Borde derecho de un punto de radio `d` centrado (para el recorte del vehículo detenido). */
export const dotCutRight = (d: number): Pt[] => arc(d, Math.PI, 0);
