import { maintenanceHeadline, maintenanceStatus, mostUrgent } from '../maintenance';
import type { MaintenanceItem } from '@/services/api/types';

const oil: MaintenanceItem = {
  id: 'm1',
  vehicleId: 'v1',
  kind: 'oil',
  everyKm: 10_000,
  lastDoneKm: 74_800,
  notifyBeforeKm: 500,
};

describe('mantención por kilometraje', () => {
  it('lejos: al día, con su avance', () => {
    const s = maintenanceStatus(oil, 79_800);
    expect(s).toMatchObject({ nextKm: 84_800, leftKm: 5_000, level: 'ok' });
    expect(s.progress).toBeCloseTo(0.5);
  });

  it('a menos de 500 km: avisa', () => {
    expect(maintenanceStatus(oil, 84_320).level).toBe('soon');
    expect(maintenanceHeadline(oil, 84_320)).toBe('Cambio de aceite en 480 km');
  });

  it('pasada: vencida', () => {
    expect(maintenanceStatus(oil, 85_000).level).toBe('due');
    expect(maintenanceHeadline(oil, 85_000)).toBe('Cambio de aceite: pasado por 200 km');
    expect(maintenanceHeadline(oil, 84_820)).toBe('Cambio de aceite: toca ahora');
  });

  it('la más urgente entre varias', () => {
    const tires: MaintenanceItem = { ...oil, id: 'm2', kind: 'tires', lastDoneKm: 75_000 };
    expect(mostUrgent([tires, oil], 84_600)?.m.id).toBe('m1');
    expect(mostUrgent([tires, oil], 80_000)).toBeUndefined();
  });
});
