import { toDateKey } from '@/lib/format';
import { PLAN_FEATURES } from '@/lib/plans';
import { mockVehicles, tripsFor } from '../data';
import { simulatePosition } from '../simulator';

describe('datos simulados', () => {
  const evening = new Date();
  evening.setHours(23, 0, 0, 0);
  const today = toDateKey(evening);

  it('genera los viajes de hoy con encendido, apagado y un exceso de velocidad', () => {
    const trips = tripsFor('v_abcd12', today, evening.getTime());
    expect(trips).toHaveLength(4);
    for (const t of trips) {
      expect(t.events[0].type).toBe('ignition_on');
      expect(t.events[t.events.length - 1].type).toBe('ignition_off');
      expect(t.path).toHaveLength(t.pathTimes.length);
      // Los tiempos siempre avanzan: el playback depende de esto.
      for (let i = 1; i < t.pathTimes.length; i++) expect(t.pathTimes[i]).toBeGreaterThan(t.pathTimes[i - 1]);
    }
    expect(trips.some((t) => t.events.some((e) => e.type === 'overspeed' && (e.value ?? 0) > 100))).toBe(true);
  });

  it('la alerta de exceso informa la misma velocidad máxima que el resumen del viaje', () => {
    const trips = tripsFor('v_abcd12', today, evening.getTime());
    const withOverspeed = trips.filter((t) => t.events.some((e) => e.type === 'overspeed'));
    expect(withOverspeed.length).toBeGreaterThan(0);
    for (const t of withOverspeed) {
      const peaks = t.events.filter((e) => e.type === 'overspeed').map((e) => e.value);
      expect(Math.max(...(peaks as number[]))).toBe(t.maxSpeed);
      expect(t.events.find((e) => e.type === 'overspeed')?.limit).toBe(100);
    }
  });

  it('no muestra viajes que aún no terminan', () => {
    const morning = new Date(evening);
    morning.setHours(9, 0, 0, 0);
    expect(tripsFor('v_abcd12', today, morning.getTime())).toHaveLength(1);
  });

  it('es determinístico: el mismo día da el mismo recorrido', () => {
    const y = new Date(evening);
    y.setDate(y.getDate() - 3);
    const key = toDateKey(y);
    expect(tripsFor('v_abcd12', key)).toEqual(tripsFor('v_abcd12', key));
  });

  it('asigna funciones según el plan', () => {
    expect(mockVehicles('basic')[0].features).toEqual(PLAN_FEATURES.basic);
    expect(mockVehicles('lite')[0].features.engineCut).toBe(true);
    expect(mockVehicles('basic')[0].features.engineCut).toBe(false);
  });

  it('el simulador entrega posiciones en el Gran Concepción', () => {
    const p = simulatePosition('v_abcd12');
    expect(p.lat).toBeGreaterThan(-36.9);
    expect(p.lat).toBeLessThan(-36.7);
    expect(p.address).toBeTruthy();
  });
});
