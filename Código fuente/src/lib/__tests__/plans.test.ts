import {
  engineCutName,
  hasFamily,
  historyUpgrades,
  normalizePlan,
  PLANS,
  upgradeTarget,
} from '../plans';

describe('aviso de historial según el plan', () => {
  it('con Basic (15 días) ofrece Lite; Seguimiento Activo no cuenta (es para GPS portátil)', () => {
    expect(historyUpgrades(15)).toEqual([{ plan: 'lite', days: 30 }]);
  });

  it('con Lite (30 días) no ofrece Antirrobo mientras no esté a la venta', () => {
    expect(historyUpgrades(30)).toEqual([]);
  });

  it('un GPS portátil no ofrece planes de vehículo', () => {
    expect(historyUpgrades(15, true)).toEqual([]);
  });

  it('los 4 planes de latgps.com; "alma" era Antirrobo y uno desconocido es Lite', () => {
    expect(PLANS).toEqual(['basic', 'lite', 'seguimiento_activo', 'antirrobo']);
    expect(normalizePlan('alma')).toBe('antirrobo');
    expect(normalizePlan('seguimiento_activo')).toBe('seguimiento_activo');
    expect(normalizePlan('otro')).toBe('lite');
    expect(normalizePlan('basic')).toBe('basic');
  });
});

describe('Familia en los planes', () => {
  it('todos los planes incluyen la familia', () => {
    for (const p of PLANS) expect(hasFamily(p)).toBe(true);
  });

  it('el aviso "Mejorar plan" de la familia lleva al plan más simple que la incluye', () => {
    expect(upgradeTarget('family')).toBe('basic');
  });
});

describe('nombre del bloqueo del motor', () => {
  it('Antirrobo lo llama Bloqueo seguro; Basic y Lite, Corta corriente', () => {
    expect(engineCutName('antirrobo')).toEqual({ name: 'Bloqueo seguro', lower: 'bloqueo seguro' });
    expect(engineCutName('lite').name).toBe('Corta corriente');
    expect(engineCutName('basic').lower).toBe('corta corriente');
  });
});
