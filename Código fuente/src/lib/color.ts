/**
 * Mezcla un color "#RRGGBB" con blanco (`amount` 0 = el color, 1 = blanco) y devuelve un color opaco.
 * Sirve para tintes suaves en el mapa: en Apple Maps los rellenos semitransparentes pueden salir negros.
 */
export function mixWithWhite(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (shift: number) => {
    const v = (n >> shift) & 255;
    return Math.round(v + (255 - v) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}
