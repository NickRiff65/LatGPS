import { speedProfile } from '../speedProfile';

const min = 60_000;

describe('perfil de velocidad del viaje', () => {
  const times = [0, 1, 2, 3, 4, 5].map((m) => m * min);
  const speeds = [0, 60, 112, 118, 80, 0];

  it('tope del eje redondeado y sobre el límite', () => {
    const p = speedProfile(times, speeds, 300, 100, 100)!;
    expect(p.top).toBe(140);
    expect(p.limitY).toBeCloseTo(100 - (100 / 140) * 100);
  });

  it('cuenta los minutos sobre el límite', () => {
    expect(speedProfile(times, speeds, 300, 100, 100)!.overMin).toBe(2);
    expect(speedProfile(times, speeds, 300, 100)!.overMin).toBe(0);
  });

  it('el trazo va de borde a borde y el relleno se cierra', () => {
    const p = speedProfile(times, speeds, 300, 100)!;
    expect(p.line.startsWith('M0.0 100.0')).toBe(true);
    expect(p.line.endsWith('300.0 100.0')).toBe(true);
    expect(p.area.endsWith('L300 100 L0 100 Z')).toBe(true);
  });

  it('un exceso corto no se pierde al reducir puntos', () => {
    const t = Array.from({ length: 1000 }, (_, i) => i * 1000);
    const s = t.map((_, i) => (i === 500 ? 150 : 50));
    expect(speedProfile(t, s, 300, 100, 100, 20)!.top).toBe(160);
  });

  it('sin datos suficientes no dibuja', () => {
    expect(speedProfile([0], [0], 300, 100)).toBeUndefined();
  });
});
