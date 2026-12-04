/**
 * Voces de la guía por voz: las que trae el teléfono en español (dependen del equipo; en iPhone se
 * pueden descargar más en Ajustes). Sin dependencias de `expo-speech` para poder probarlo.
 */

export type DeviceVoice = { identifier: string; name: string; language: string; quality?: string };

export type GuideVoice = {
  id: string;
  /** "Paulina". */
  name: string;
  /** "es-MX". */
  language: string;
  /** "México". */
  region: string;
  /** Voz mejorada (más natural; en iPhone se descarga aparte). */
  enhanced: boolean;
};

export type GuideRate = 'slow' | 'normal' | 'fast';

/** Velocidad de `expo-speech` (1 = la normal del teléfono). */
export const GUIDE_RATES: Record<GuideRate, number> = { slow: 0.85, normal: 1, fast: 1.15 };

const REGIONS: Record<string, string> = {
  CL: 'Chile',
  '419': 'Latinoamérica',
  MX: 'México',
  US: 'Estados Unidos',
  AR: 'Argentina',
  CO: 'Colombia',
  PE: 'Perú',
  EC: 'Ecuador',
  ES: 'España',
};

/** Primero las de Chile y Latinoamérica (suenan más cercanas); España al final. */
const ORDER = ['CL', '419', 'MX', 'US', 'AR', 'CO', 'PE', 'EC'];
const rank = (region: string) => {
  const i = ORDER.indexOf(region);
  return i >= 0 ? i : region === 'ES' ? ORDER.length + 1 : ORDER.length;
};

/** Nombre corto: "Microsoft Sabina - Spanish (Mexico)" → "Sabina"; "Google español" queda igual. */
function shortName(name: string) {
  const base = name.split(' - ')[0].split(' (')[0].trim();
  return base.replace(/^Microsoft\s+/, '');
}

/** Voces en español del teléfono, ordenadas y sin repetir. */
export function spanishVoices(voices: DeviceVoice[]): GuideVoice[] {
  const seen = new Set<string>();
  return voices
    .map((v) => {
      const language = v.language.replace('_', '-');
      const [lang, region = ''] = language.split('-');
      return { v, lang: lang.toLowerCase(), region: region.toUpperCase(), language };
    })
    .filter(({ v, lang }) => lang === 'es' && !seen.has(v.identifier) && seen.add(v.identifier))
    .map(({ v, region, language }) => ({
      id: v.identifier,
      name: shortName(v.name),
      language,
      region: REGIONS[region] ?? region,
      enhanced: v.quality === 'Enhanced',
      rank: rank(region),
    }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(b.enhanced) - Number(a.enhanced) ||
        a.name.localeCompare(b.name, 'es'),
    )
    .map(({ rank: _rank, ...g }) => g);
}

/** "Paulina · México". */
export const voiceLabel = (v: Pick<GuideVoice, 'name' | 'region'>) =>
  v.region ? `${v.name} · ${v.region}` : v.name;

/** Frase para probar la voz: la misma forma que dice la guía. */
export const VOICE_SAMPLE = 'En 300 metros, gira a la derecha en Avenida Paicaví.';
