import { paintOf } from '../markerPaint';

describe('color de los marcadores', () => {
  const blue = '#1E4FB0';
  it('el rojo de marca toma el color del vehículo', () => {
    expect(paintOf('#CA181A', blue)).toBe('#1e4fb0');
  });
  it('un rojo oscuro queda como sombra del color', () => {
    const out = paintOf('#8E1012', blue)!;
    expect(out).not.toBe('#8E1012');
    expect(parseInt(out.slice(5, 7), 16)).toBeLessThan(0xb0);
  });
  it('un halo rosado semitransparente queda del color, con su alfa', () => {
    expect(paintOf('rgba(202,24,26,0.25)', blue)).toBe('rgba(30,79,176,0.25)');
  });
  it('blancos, negros y grises no cambian', () => {
    expect(paintOf('#FFFFFF', blue)).toBe('#FFFFFF');
    expect(paintOf('#1D1D1B', blue)).toBe('#1D1D1B');
    expect(paintOf('#9A9A9A', blue)).toBe('#9A9A9A');
  });
});
