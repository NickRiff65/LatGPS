import {
  activeEmergencies,
  adminBlockReason,
  adminCount,
  ageFrom,
  criticalInfo,
  emergencyCardText,
  formatBirthDate,
  parseBirthDate,
  detectFamilyAlerts,
  familyAlertTitle,
  formatInviteCode,
  initials,
  isLowBattery,
  isValidInviteCode,
  memberStatus,
  newInviteCode,
  normalizeInviteCode,
  sortMembers,
  zoneAt,
} from '@/lib/family';
import { formatClock } from '@/lib/format';
import { mockVehicles, profileFor } from '@/mocks/data';
import { mockMembers, mockSafeZones, simulateMember } from '@/mocks/family';
import type { FamilyAlert, MemberPosition } from '@/services/api/types';

const zones = mockSafeZones();
const NOW = Date.UTC(2026, 10, 6, 15, 0, 0);

const pos = (over: Partial<MemberPosition> = {}): MemberPosition => ({
  memberId: 'm_sofia',
  lat: zones[1].center[0],
  lng: zones[1].center[1],
  accuracyM: 15,
  timestamp: new Date(NOW - 30_000).toISOString(),
  batteryPct: 60,
  charging: false,
  activity: 'still',
  speedKmh: 0,
  paused: false,
  ...over,
});

describe('family', () => {
  it('iniciales', () => {
    expect(initials('Sofía')).toBe('S');
    expect(initials('  rosa  maría pérez ')).toBe('RM');
  });

  it('zona segura según integrante', () => {
    const [lat, lng] = zones[1].center; // Colegio, solo para Sofía
    expect(zoneAt(lat, lng, zones, 'm_sofia')?.name).toBe('Colegio');
    expect(zoneAt(lat, lng, zones, 'm_tomas')).toBeUndefined();
    expect(zoneAt(lat + 0.01, lng, zones, 'm_sofia')).toBeUndefined();
  });

  it('estado corto del integrante', () => {
    expect(memberStatus(pos(), zones, [], NOW)).toEqual({ label: 'En Colegio', tone: 'success' });
    expect(
      memberStatus(pos({ timestamp: new Date(NOW - 2 * 3_600_000).toISOString() }), zones, [], NOW)
        .tone,
    ).toBe('offline');
    expect(memberStatus(pos({ paused: true }), zones, [], NOW).label).toMatch(
      /^Pausó su ubicación/,
    );
    expect(
      memberStatus(
        pos({ activity: 'vehicle', vehicleId: 'v1', speedKmh: 54.4 }),
        zones,
        [{ id: 'v1', alias: 'Auto', plate: 'AB12' }],
        NOW,
      ).label,
    ).toBe('En Auto · 54 km/h');
    expect(memberStatus(pos(), zones, [], NOW, true)).toEqual({
      label: 'SOS activo',
      tone: 'danger',
    });
    expect(memberStatus(undefined, zones, [], NOW).tone).toBe('offline');
  });

  it('batería baja salvo cargando', () => {
    expect(isLowBattery(pos({ batteryPct: 15 }))).toBe(true);
    expect(isLowBattery(pos({ batteryPct: 15, charging: true }))).toBe(false);
  });

  it('solo los SOS activos interrumpen, el más nuevo primero', () => {
    const base = { memberId: 'm_sofia', lat: 0, lng: 0 };
    const alerts: FamilyAlert[] = [
      { ...base, id: 'a', type: 'sos', timestamp: '2026-11-06T10:00:00Z', active: true },
      { ...base, id: 'b', type: 'sos', timestamp: '2026-11-06T11:00:00Z', active: true },
      { ...base, id: 'c', type: 'sos', timestamp: '2026-11-06T12:00:00Z', active: false },
      { ...base, id: 'd', type: 'low_battery', timestamp: '2026-11-06T13:00:00Z', active: true },
    ];
    expect(activeEmergencies(alerts).map((a) => a.id)).toEqual(['b', 'a']);
    expect(familyAlertTitle(alerts[0], 'Sofía')).toBe('Sofía activó el SOS');
  });

  it('adultos primero', () => {
    const order = sortMembers(mockMembers()).map((m) => m.minor);
    expect(order.indexOf(true)).toBeGreaterThan(order.lastIndexOf(false));
  });

  it('simulador: posiciones válidas y Sofía en su zona al inicio del ciclo', () => {
    for (const m of mockMembers()) {
      const p = simulateMember(m.id, zones, NOW);
      expect(Number.isFinite(p.lat) && Number.isFinite(p.lng)).toBe(true);
      expect(p.batteryPct).toBeGreaterThan(0);
    }
    const cycleStart = NOW - (NOW % (8 * 60_000));
    expect(simulateMember('m_sofia', zones, cycleStart).zoneId).toBe('z_school');
  });

  it('cronómetro del SOS', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(127_400)).toBe('02:07');
    expect(formatClock(3_727_000)).toBe('1:02:07');
  });
});

describe('cuenta de prueba familia', () => {
  it('2 autos, 1 remolque y 3 hijos', () => {
    expect(profileFor(' Familia@LATGPS.cl ')).toBe('familia');
    expect(profileFor('demo@latgps.cl')).toBe('base');
    const vehicles = mockVehicles('lite', 'familia');
    expect(vehicles.filter((v) => v.type === 'car')).toHaveLength(2);
    expect(vehicles.filter((v) => v.body === 'trailer')).toHaveLength(1);
    const members = mockMembers('familia');
    expect(members.filter((m) => m.relation === 'hijo' || m.relation === 'hija')).toHaveLength(3);
    const zones = mockSafeZones('familia');
    for (const m of members)
      expect(Number.isFinite(simulateMember(m.id, zones, NOW).lat)).toBe(true);
  });
});

describe('avisos de la familia', () => {
  const members = mockMembers('familia');
  const prevOf = (p: MemberPosition) => new Map([[p.memberId, p]]);
  const school = zones.find((z) => z.id === 'z_school')!;
  const inSchool = pos({ zoneId: 'z_school' });
  const outside = pos({ zoneId: undefined, lat: school.center[0] + 0.01 });

  it('entrar y salir de una zona segura', () => {
    expect(
      detectFamilyAlerts(prevOf(outside), [inSchool], members, zones, NOW).map((a) => [
        a.type,
        a.zoneName,
      ]),
    ).toEqual([['zone_in', 'Colegio']]);
    expect(
      detectFamilyAlerts(prevOf(inSchool), [outside], members, zones, NOW).map((a) => [
        a.type,
        a.zoneName,
      ]),
    ).toEqual([['zone_out', 'Colegio']]);
    expect(detectFamilyAlerts(prevOf(inSchool), [inSchool], members, zones, NOW)).toEqual([]);
  });

  it('batería baja una sola vez, al cruzar el 20 %', () => {
    const low = { ...inSchool, batteryPct: 18 };
    expect(
      detectFamilyAlerts(prevOf(inSchool), [low], members, zones, NOW).map((a) => [
        a.type,
        a.value,
      ]),
    ).toEqual([['low_battery', 18]]);
    expect(
      detectFamilyAlerts(prevOf(low), [{ ...low, batteryPct: 15 }], members, zones, NOW),
    ).toEqual([]);
    expect(
      detectFamilyAlerts(prevOf(inSchool), [{ ...low, charging: true }], members, zones, NOW),
    ).toEqual([]);
  });

  it('teléfono apagado: avisa y no informa batería ni zona sin señal', () => {
    const off = {
      ...outside,
      batteryPct: 5,
      timestamp: new Date(NOW - 2 * 3_600_000).toISOString(),
    };
    expect(
      detectFamilyAlerts(prevOf(inSchool), [off], members, zones, NOW).map((a) => a.type),
    ).toEqual(['phone_off']);
    expect(detectFamilyAlerts(prevOf(off), [off], members, zones, NOW)).toEqual([]);
  });

  it('respeta los avisos que el administrador desactivó', () => {
    const quiet = members.map((m) =>
      m.id === 'm_sofia'
        ? {
            ...m,
            controls: {
              ...m.controls,
              safeZoneAlerts: false,
              lowBatteryAlert: false,
              phoneOffAlert: false,
            },
          }
        : m,
    );
    const off = { ...outside, timestamp: new Date(NOW - 2 * 3_600_000).toISOString() };
    expect(detectFamilyAlerts(prevOf(inSchool), [outside], quiet, zones, NOW)).toEqual([]);
    expect(
      detectFamilyAlerts(prevOf(inSchool), [{ ...inSchool, batteryPct: 10 }], quiet, zones, NOW),
    ).toEqual([]);
    expect(detectFamilyAlerts(prevOf(inSchool), [off], quiet, zones, NOW)).toEqual([]);
  });
});

describe('invitaciones', () => {
  it('códigos de 6 caracteres sin letras confusas', () => {
    const code = newInviteCode();
    expect(code).toHaveLength(6);
    expect(isValidInviteCode(code)).toBe(true);
    expect(isValidInviteCode('fam-234')).toBe(true);
    expect(normalizeInviteCode(' abc 234 ')).toBe('ABC234');
    expect(isValidInviteCode('ABC10O')).toBe(false); // 1, 0 y O no se usan
    expect(isValidInviteCode('ABC23')).toBe(false);
    expect(formatInviteCode('ABC234')).toBe('ABC 234');
  });
});

describe('administradores', () => {
  const members = mockMembers('familia'); // Diego ya administra junto al titular
  const tomas = members.find((m) => m.id === 'm_tomas')!;

  it('máximo 2: el titular y un integrante adulto', () => {
    expect(adminCount(members)).toBe(2);
    const sinDiego = members.map((m) => ({ ...m, admin: false }));
    const adulto = { ...tomas, minor: false };
    expect(adminBlockReason(adulto, members)).toMatch(/Ya hay 2 administradores \(tú y Diego\)/);
    expect(adminBlockReason(adulto, sinDiego)).toBeUndefined();
  });

  it('un menor no puede administrar', () => {
    expect(adminBlockReason(tomas, members.map((m) => ({ ...m, admin: false })))).toMatch(/menor de edad/);
  });
});

describe('ficha del integrante', () => {
  const today = new Date(2026, 10, 12); // 12 nov 2026
  it('edad en años cumplidos', () => {
    expect(ageFrom('2015-03-07', today)).toBe(11);
    expect(ageFrom('2015-11-13', today)).toBe(10); // cumple mañana
    expect(ageFrom('2015-11-12', today)).toBe(11); // cumple hoy
    expect(ageFrom('2030-01-01', today)).toBeUndefined();
    expect(ageFrom('2015-02-30', today)).toBeUndefined();
  });
  it('fecha como se escribe en Chile', () => {
    expect(parseBirthDate('7-3-2015')).toBe('2015-03-07');
    expect(parseBirthDate('07/03/2015')).toBe('2015-03-07');
    expect(parseBirthDate('31-02-2015')).toBeUndefined();
    expect(formatBirthDate('2015-03-07')).toBe('07-03-2015');
  });
  it('lo urgente en una línea', () => {
    expect(criticalInfo({ allergies: 'Penicilina', bloodType: 'O+', conditions: 'Asma' })).toBe('Alergias: Penicilina · Asma · Sangre O+');
    expect(criticalInfo({ notes: 'x' })).toBeUndefined();
  });
});

describe('ficha de emergencia', () => {
  it('texto con lo urgente primero y los contactos', () => {
    const text = emergencyCardText(
      { name: 'Sofía', relation: 'hija', profile: { allergies: 'Penicilina', bloodType: 'O+', notes: 'Asmática' } },
      [{ name: 'Diego', role: 'Papá', phone: '+56 9 8765 4321' }],
    );
    expect(text.split('\n')[0]).toBe('FICHA DE EMERGENCIA · SOFÍA');
    expect(text.indexOf('Alergias: Penicilina')).toBeLessThan(text.indexOf('Grupo sanguíneo: O+'));
    expect(text).toContain('• Diego (Papá): +56 9 8765 4321');
  });
  it('sin datos lo dice', () => {
    expect(emergencyCardText({ name: 'Tomás', relation: 'hijo' })).toContain('Sin datos médicos registrados.');
  });
});
