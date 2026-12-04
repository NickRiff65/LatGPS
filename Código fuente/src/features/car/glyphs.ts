/**
 * Íconos de la pantalla del auto: la fuente de Lucide (`assets/fonts/lucide.ttf`, de `lucide-static`
 * 1.66.0, licencia ISC), los mismos íconos que usa la app en el teléfono. El nombre → punto de código
 * sale de `font/codepoints.json` de ese paquete. Para agregar uno: busca su código ahí y súmalo aquí.
 */
export const LUCIDE_FONT = 'lucide';

export const LUCIDE_GLYPHS = {
  'arrow-up': 57418,
  'arrow-up-left': 57419,
  'arrow-up-right': 57421,
  'corner-up-left': 57511,
  'corner-up-right': 57512,
  'undo-2': 58017,
  'rotate-ccw': 57672,
  'git-fork': 57997,
  merge: 58431,
  navigation: 57635,
  flag: 57553,
  users: 57764,
  car: 57813,
  'map-pin': 57617,
  house: 57589,
  briefcase: 57442,
  school: 58339,
  'circle-stop': 57475,
  'volume-2': 57771,
  'volume-x': 57772,
} as const;

export type CarGlyphName = keyof typeof LUCIDE_GLYPHS;
