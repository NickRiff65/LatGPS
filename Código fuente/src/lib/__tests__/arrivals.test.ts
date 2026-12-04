import type { ArrivalWatch, FamilyMember, MemberPosition, SafeZone } from '@/services/api/types';

import { DEFAULT_CONTROLS } from '../family';
import { checkArrivalWatches, daysLabel, scheduledLateArrivals } from '../arrivals';

const member = (id: string, name: string): FamilyMember => ({
  id,
  name,
  relation: 'hija',
  color: '#7C3AED',
  admin: false,
  minor: true,
  country: 'CL',
  controls: { ...DEFAULT_CONTROLS },
});
const pos = (memberId: string, zoneId?: string): MemberPosition =>
  ({
    memberId,
    lat: -36.82,
    lng: -73.05,
    accuracyM: 10,
    timestamp: new Date().toISOString(),
    batteryPct: 80,
    zoneId,
  }) as MemberPosition;

const SOFIA = member('m_sofia', 'Sofía');
const SCHOOL: SafeZone = {
  id: 'z_school',
  name: 'Colegio',
  icon: 'school',
  center: [-36.82, -73.05],
  radiusM: 150,
  memberIds: ['m_sofia'],
  arriveBy: { time: '08:15', days: [1, 2, 3, 4, 5] },
};

/** Lunes 16 de noviembre de 2026 a la hora indicada (hora local). */
const monday = (h: number, m = 0) => new Date(2026, 10, 16, h, m).getTime();

describe('horario de llegada de una zona', () => {
  it('avisa una vez si a la hora no está en la zona', () => {
    const alerted = new Set<string>();
    const out = scheduledLateArrivals([SCHOOL], [SOFIA], [pos('m_sofia')], alerted, monday(8, 20));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ memberId: 'm_sofia', type: 'late', zoneName: 'Colegio' });
    // Mismo día: no se repite.
    expect(
      scheduledLateArrivals([SCHOOL], [SOFIA], [pos('m_sofia')], alerted, monday(8, 40)),
    ).toEqual([]);
  });

  it('no avisa si llegó, antes de la hora, ni un día que no corresponde', () => {
    expect(
      scheduledLateArrivals(
        [SCHOOL],
        [SOFIA],
        [pos('m_sofia', 'z_school')],
        new Set(),
        monday(8, 20),
      ),
    ).toEqual([]);
    expect(
      scheduledLateArrivals([SCHOOL], [SOFIA], [pos('m_sofia')], new Set(), monday(8, 0)),
    ).toEqual([]);
    const sunday = new Date(2026, 10, 15, 8, 20).getTime();
    expect(scheduledLateArrivals([SCHOOL], [SOFIA], [pos('m_sofia')], new Set(), sunday)).toEqual(
      [],
    );
  });

  it('describe los días', () => {
    expect(daysLabel([1, 2, 3, 4, 5])).toBe('de lunes a viernes');
    expect(daysLabel([0, 6])).toBe('los fines de semana');
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('todos los días');
    expect(daysLabel([1, 3])).toBe('lunes y miércoles');
  });
});

describe('Avísame si no llega', () => {
  const watch: ArrivalWatch = {
    id: 'aw_1',
    memberId: 'm_sofia',
    zoneId: 'z_home',
    zoneName: 'Casa',
    deadline: new Date(monday(18, 30)).toISOString(),
    createdBy: 'member',
    status: 'waiting',
    createdAt: new Date(monday(18, 0)).toISOString(),
  };

  it('llegó a tiempo: aviso "llegó" y se cierra', () => {
    const r = checkArrivalWatches([watch], [pos('m_sofia', 'z_home')], monday(18, 20));
    expect(r.watches[0].status).toBe('arrived');
    expect(r.alerts[0]).toMatchObject({ type: 'arrived', zoneName: 'Casa' });
  });

  it('venció sin llegar: aviso "aún no llega"', () => {
    const r = checkArrivalWatches([watch], [pos('m_sofia')], monday(18, 31));
    expect(r.watches[0].status).toBe('late');
    expect(r.alerts[0]).toMatchObject({ type: 'late' });
  });

  it('todavía en camino: no hace nada', () => {
    const r = checkArrivalWatches([watch], [pos('m_sofia')], monday(18, 10));
    expect(r.watches[0].status).toBe('waiting');
    expect(r.alerts).toEqual([]);
  });
});

describe('Avísame cuando llegue a un lugar temporal', () => {
  const place = { name: 'Casa de la Antonia', lat: -36.83, lng: -73.06, radiusM: 150 };
  const watch: ArrivalWatch = {
    id: 'aw_2',
    memberId: 'm_sofia',
    place,
    zoneName: place.name,
    createdBy: 'admin',
    status: 'waiting',
    createdAt: new Date(monday(17, 0)).toISOString(),
  };
  const at = (lat: number, lng: number) => ({ ...pos('m_sofia'), lat, lng });

  it('llega a menos de 150 m del lugar: aviso "llegó"', () => {
    const r = checkArrivalWatches([watch], [at(-36.8305, -73.0605)], monday(17, 30));
    expect(r.watches[0].status).toBe('arrived');
    expect(r.alerts[0]).toMatchObject({ type: 'arrived', zoneName: 'Casa de la Antonia' });
  });

  it('sin hora límite no avisa "no llega"; a las 12 horas se cierra sola', () => {
    const lejos = at(-36.8, -73.0);
    expect(checkArrivalWatches([watch], [lejos], monday(23, 0)).alerts).toEqual([]);
    const r = checkArrivalWatches([watch], [lejos], monday(17, 0) + 12 * 3_600_000 + 1);
    expect(r.watches[0].status).toBe('expired');
    expect(r.alerts).toEqual([]);
  });
});
