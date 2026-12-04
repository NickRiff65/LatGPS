#!/usr/bin/env node
/**
 * Convierte los SVG de "marcadores_detallados_30" (vista superior + flechas) en polígonos para el
 * mapa: src/features/map/markerShapes.ts. En iOS con Expo Go no se pueden usar vistas dentro de un
 * Marker, así que cada marcador se dibuja con Polygon / Polyline de react-native-maps.
 *
 * Uso:  node scripts/build-markers.mjs <carpeta marcadores_detallados_30>
 *
 * - Toma los vehículos de vehiculos/rojo_latgps y los compara con vehiculos/verde: los rellenos que
 *   cambian entre colores son la carrocería ("body") o su tono 20 % más oscuro ("shade"), y se pintan
 *   con el color del vehículo. El resto (vidrios, luces, carga) se copia tal cual.
 * - Solo soporta lo que usan esos SVG: path (M L H V Q Z absolutos), rect con rx, circle, polygon y
 *   transform translate/scale en <g>.
 */
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
if (!src) {
  console.error('Uso: node scripts/build-markers.mjs <carpeta marcadores_detallados_30>');
  process.exit(1);
}
const out = path.resolve('src/features/map/markerShapes.ts');
const BODY_RED = '#CA181A';
const r2 = (n) => Math.round(n * 100) / 100;

function attrs(s) {
  const a = {};
  for (const m of s.matchAll(/([\w-]+)="([^"]*)"/g)) a[m[1]] = m[2];
  return a;
}

function parseTransform(t) {
  let tx = 0;
  let ty = 0;
  let sc = 1;
  const tr = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(t ?? '');
  const s = /scale\(([-\d.]+)\)/.exec(t ?? '');
  if (tr) [tx, ty] = [+tr[1], +tr[2]];
  if (s) sc = +s[1];
  const f = ([x, y]) => [tx + x * sc, ty + y * sc];
  f.scale = sc;
  return f;
}

/** path → subtrayectos [{ pts, closed }]. Curvas cuadráticas en 5 tramos. */
function flattenPath(d) {
  const toks = d.match(/[MLHVQZ]|-?\d*\.?\d+/g);
  const subs = [];
  let cur = null;
  let x = 0;
  let y = 0;
  let cmd = '';
  let i = 0;
  const num = () => +toks[i++];
  while (i < toks.length) {
    if (/[MLHVQZ]/.test(toks[i])) cmd = toks[i++];
    switch (cmd) {
      case 'M':
        x = num();
        y = num();
        cur = { pts: [[x, y]], closed: false };
        subs.push(cur);
        cmd = 'L';
        break;
      case 'L':
        x = num();
        y = num();
        cur.pts.push([x, y]);
        break;
      case 'H':
        x = num();
        cur.pts.push([x, y]);
        break;
      case 'V':
        y = num();
        cur.pts.push([x, y]);
        break;
      case 'Q': {
        const [cx, cy, ex, ey] = [num(), num(), num(), num()];
        for (let k = 1; k <= 5; k++) {
          const t = k / 5;
          const u = 1 - t;
          cur.pts.push([u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey]);
        }
        [x, y] = [ex, ey];
        break;
      }
      case 'Z':
        cur.closed = true;
        break;
      default:
        throw new Error(`Comando no soportado: ${cmd}`);
    }
  }
  return subs;
}

function rectPts({ x = 0, y = 0, width, height, rx = 0 }) {
  [x, y, width, height, rx] = [+x, +y, +width, +height, Math.min(+rx, +width / 2, +height / 2)];
  if (!rx) return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
  const pts = [];
  const corners = [
    [x + width - rx, y + rx, -90],
    [x + width - rx, y + height - rx, 0],
    [x + rx, y + height - rx, 90],
    [x + rx, y + rx, 180],
  ];
  for (const [cx, cy, a0] of corners)
    for (let k = 0; k <= 3; k++) {
      const a = ((a0 + k * 30) * Math.PI) / 180;
      pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * rx]);
    }
  return pts;
}

const circlePts = ({ cx, cy, r }) =>
  Array.from({ length: 24 }, (_, k) => {
    const a = (k / 24) * 2 * Math.PI;
    return [+cx + Math.cos(a) * +r, +cy + Math.sin(a) * +r];
  });

function withOpacity(color, opacity) {
  if (opacity === undefined || +opacity >= 1) return color;
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${+opacity})`;
}

/** SVG → lista de figuras { fill, pts, closed, stroke, strokeWidth } en coordenadas del viewBox. */
function shapes(svg) {
  const vb = /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number);
  const list = [];
  const identity = (p) => p;
  identity.scale = 1;
  const stack = [identity];
  for (const m of svg.matchAll(/<(\/?)(\w+)([^>]*?)(\/?)>/g)) {
    const [, close, tag, rest, selfClose] = m;
    if (tag === 'g') {
      if (close) stack.pop();
      else {
        const t = parseTransform(attrs(rest).transform);
        const parent = stack[stack.length - 1];
        const composed = (p) => parent(t(p));
        composed.scale = parent.scale * t.scale;
        stack.push(composed);
      }
      continue;
    }
    if (close || !['path', 'rect', 'circle', 'polygon'].includes(tag)) continue;
    const a = attrs(rest);
    const tf = stack[stack.length - 1];
    let subs;
    if (tag === 'path') subs = flattenPath(a.d);
    else if (tag === 'rect') subs = [{ pts: rectPts(a), closed: true }];
    else if (tag === 'circle') subs = [{ pts: circlePts(a), closed: true }];
    else {
      const n = a.points.trim().split(/[\s,]+/).map(Number);
      const pts = [];
      for (let k = 0; k < n.length; k += 2) pts.push([n[k], n[k + 1]]);
      subs = [{ pts, closed: true }];
    }
    void selfClose;
    for (const s of subs)
      list.push({
        fill: a.fill === 'none' ? undefined : a.fill ? withOpacity(a.fill, a.opacity) : s.closed ? '#000000' : undefined,
        stroke: a.stroke,
        // El grosor del trazo también se escala con el transform del <g>.
        strokeWidth: a['stroke-width'] ? r2(+a['stroke-width'] * tf.scale) : undefined,
        closed: s.closed,
        pts: s.pts.map(tf),
      });
  }
  return { w: vb[2], h: vb[3], list };
}

/** Centra en el viewBox (el GPS queda al medio) y aplana a [x0, y0, x1, y1, …]. */
const flat = (pts, w, h) => pts.flatMap(([x, y]) => [r2(x - w / 2), r2(y - h / 2)]);

function build(file, refFile) {
  const { w, h, list } = shapes(fs.readFileSync(file, 'utf8'));
  const ref = refFile && fs.existsSync(refFile) ? shapes(fs.readFileSync(refFile, 'utf8')).list : null;
  return list.map((s, i) => {
    let fill = s.fill;
    // Lo que cambia de color entre variantes es carrocería (rojo LATGPS) o su tono oscuro.
    if (fill && ref && ref[i]?.fill && ref[i].fill.toUpperCase() !== fill.toUpperCase()) fill = fill.toUpperCase() === BODY_RED ? 'body' : 'shade';
    const part = { points: flat(s.pts, w, h) };
    if (s.closed && fill) part.fill = fill;
    if (s.stroke && s.stroke !== 'none') {
      part.stroke = s.stroke;
      part.strokeWidth = s.strokeWidth ?? 1;
    }
    if (!s.closed) part.line = true;
    return part;
  });
}

const vehDir = path.join(src, 'vehiculos', 'rojo_latgps');
const refDir = path.join(src, 'vehiculos', 'verde');
const vehicles = {};
for (const f of fs.readdirSync(vehDir).filter((f) => f.endsWith('.svg')).sort())
  vehicles[f.replace(/^\d+_|\.svg$/g, '')] = build(path.join(vehDir, f), path.join(refDir, f));
const arrows = {};
for (const f of fs.readdirSync(path.join(src, 'flechas')).filter((f) => f.endsWith('.svg')).sort())
  arrows[f.replace(/^\d+_|\.svg$/g, '')] = build(path.join(src, 'flechas', f));

const ts = `// Generado por scripts/build-markers.mjs a partir de "marcadores_detallados_30". No editar a mano.

/**
 * Figuras de un marcador en unidades del SVG original, centradas en el GPS, con el frente hacia arriba.
 * \`points\` = [x0, y0, x1, y1, …]. \`fill\`: color fijo, "body" (color del vehículo) o "shade" (20 % más oscuro).
 * \`line\`: trazo abierto (Polyline) en vez de figura.
 */
export type MarkerPart = { points: number[]; fill?: string; stroke?: string; strokeWidth?: number; line?: true };

/** Vistas superiores: 40 × 64 unidades. */
export const VEHICLE_MARKERS = ${JSON.stringify(vehicles)} as const satisfies Record<string, readonly MarkerPart[]>;

/** Flechas e isotipo: 64 × 64 unidades. */
export const ARROW_MARKERS = ${JSON.stringify(arrows)} as const satisfies Record<string, readonly MarkerPart[]>;

export type VehicleMarkerId = keyof typeof VEHICLE_MARKERS;
export type ArrowMarkerId = keyof typeof ARROW_MARKERS;
`;
fs.writeFileSync(out, ts);
console.log(`${Object.keys(vehicles).length} vehículos y ${Object.keys(arrows).length} flechas → ${path.relative(process.cwd(), out)} (${(ts.length / 1024).toFixed(0)} KB)`);
