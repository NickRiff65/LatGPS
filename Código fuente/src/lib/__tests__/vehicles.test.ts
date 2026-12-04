import { bodyOf, isLightColor, kindLabel } from '../vehicles';

describe('carrocería y color del vehículo', () => {
  it('deduce la carrocería de vehículos antiguos según el tipo', () => {
    expect(bodyOf({ type: 'car' })).toBe('sedan');
    expect(bodyOf({ type: 'truck' })).toBe('pickup');
    expect(bodyOf({ type: 'portable' })).toBeUndefined();
    expect(bodyOf({ type: 'portable', body: 'trailer' })).toBe('trailer');
  });

  it('nombra al vehículo según su carrocería', () => {
    expect(kindLabel({ type: 'truck', body: 'pickup_double' })).toBe('Tu camioneta');
    expect(kindLabel({ type: 'truck', body: 'truck' })).toBe('Tu camión');
    expect(kindLabel({ type: 'portable' })).toBe('Tu equipo');
  });

  it('usa ícono oscuro sobre colores claros', () => {
    expect(isLightColor('#FFFFFF')).toBe(true);
    expect(isLightColor('#E8B10F')).toBe(true);
    expect(isLightColor('#CA181A')).toBe(false);
    expect(isLightColor('#1D1D1B')).toBe(false);
  });
});
