/**
 * Pinta las figuras de markerShapes con el color del vehículo: "body" es la carrocería y "shade" su
 * tono 20 % más oscuro (el techo en los SVG originales). Cualquier otro valor es un color fijo.
 */
export function shade(hex: string, factor = 0.8) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const c = (v: number) =>
    Math.round(v * factor)
      .toString(16)
      .padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

type Rgb = [number, number, number];

function parse(color: string): { rgb: Rgb; alpha?: number } | undefined {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255] };
  }
  const rgba = /^rgba?\((\d+),(\d+),(\d+)(?:,([\d.]+))?\)$/.exec(color.replace(/\s/g, ''));
  if (rgba) return { rgb: [+rgba[1], +rgba[2], +rgba[3]], alpha: rgba[4] ? +rgba[4] : undefined };
  return undefined;
}

const toHex = ([r, g, b]: Rgb) =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Mezcla con blanco (0 = el color, 1 = blanco). */
const lighten = ([r, g, b]: Rgb, t: number): Rgb => [
  r + (255 - r) * t,
  g + (255 - g) * t,
  b + (255 - b) * t,
];

/**
 * Las flechas e isotipos de la lámina vienen con el rojo de la marca fijo. Para que tomen el color
 * del vehículo, todo tono rojo se cambia por ese color conservando su luminosidad relativa:
 * rojo pleno → el color; rojo oscuro → su sombra; rosado (halo) → el color aclarado. Blancos,
 * negros y grises quedan igual.
 */
function recolorRed(color: string, body: string): string {
  const c = parse(color);
  const b = parse(body);
  if (!c || !b) return color;
  const [r, g, bl] = c.rgb;
  // Rojo o rosado: el rojo domina claramente y el verde y el azul van parejos (no naranjo ni café).
  const isRed = r >= 140 && r - Math.max(g, bl) >= 25 && Math.abs(g - bl) < 40;
  if (!isRed) return color;
  // Cuánto se acerca al blanco (rosados) o al negro (rojos oscuros), respecto del rojo de marca.
  const light = Math.min(g, bl) / 255;
  const dark = 1 - r / 202;
  let out: Rgb = b.rgb;
  if (light > 0.25) out = lighten(b.rgb, light);
  else if (dark > 0.08) out = b.rgb.map((v) => v * (1 - dark)) as Rgb;
  if (c.alpha !== undefined) return `rgba(${out.map(Math.round).join(',')},${c.alpha})`;
  return toHex(out);
}

export function paintOf(fill: string | undefined, body: string) {
  if (fill === 'body') return body;
  if (fill === 'shade') return shade(body);
  return fill === undefined ? fill : recolorRed(fill, body);
}

/** Figura que proyecta la sombra: el primer relleno opaco (no el halo translúcido de algunas flechas). */
export function shadowOf<P extends { fill?: string; line?: true }>(parts: readonly P[]): P {
  return parts.find((p) => !p.line && p.fill && !p.fill.startsWith('rgba')) ?? parts[0];
}
