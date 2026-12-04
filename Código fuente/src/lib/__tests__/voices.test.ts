import { GUIDE_RATES, spanishVoices, voiceLabel } from '../voices';

describe('spanishVoices', () => {
  const device = [
    { identifier: 'en1', name: 'Samantha', language: 'en-US', quality: 'Default' },
    { identifier: 'es-es-1', name: 'Mónica', language: 'es-ES', quality: 'Default' },
    { identifier: 'es-mx-1', name: 'Paulina', language: 'es-MX', quality: 'Default' },
    { identifier: 'es-mx-2', name: 'Paulina (mejorada)', language: 'es-MX', quality: 'Enhanced' },
    { identifier: 'es-us-1', name: 'Microsoft Sabina - Spanish (United States)', language: 'es_US' },
    { identifier: 'es-cl-1', name: 'Google español de Chile', language: 'es-CL' },
    { identifier: 'es-mx-1', name: 'Paulina', language: 'es-MX', quality: 'Default' }, // repetida
  ];

  it('solo español, sin repetir, Chile primero y España al final; mejoradas antes', () => {
    const v = spanishVoices(device);
    expect(v.map((x) => x.id)).toEqual(['es-cl-1', 'es-mx-2', 'es-mx-1', 'es-us-1', 'es-es-1']);
    expect(v[0]).toMatchObject({ region: 'Chile', language: 'es-CL', enhanced: false });
    expect(v[1].enhanced).toBe(true);
  });

  it('nombres cortos y etiqueta', () => {
    const v = spanishVoices(device);
    expect(v.find((x) => x.id === 'es-us-1')).toMatchObject({
      name: 'Sabina',
      region: 'Estados Unidos',
      language: 'es-US',
    });
    expect(voiceLabel(v[0])).toBe('Google español de Chile · Chile');
    expect(voiceLabel({ name: 'Paulina', region: '' })).toBe('Paulina');
  });

  it('sin voces en español: lista vacía', () => {
    expect(spanishVoices([device[0]])).toEqual([]);
  });

  it('velocidades', () => {
    expect(GUIDE_RATES.slow).toBeLessThan(GUIDE_RATES.normal);
    expect(GUIDE_RATES.fast).toBeGreaterThan(GUIDE_RATES.normal);
  });
});
