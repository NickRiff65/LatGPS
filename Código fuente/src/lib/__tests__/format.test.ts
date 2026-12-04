import {
  formatAgo,
  formatDuration,
  formatPhone,
  formatPlate,
  isValidEmail,
  isValidPhone,
  shortStateLabel,
  stateLabel,
  toDateKey,
  toE164,
  vehicleState,
} from '../format';
import type { Position } from '@/services/api/types';

const base: Position = {
  vehicleId: 'v',
  lat: -36.82,
  lng: -73.05,
  speedKmh: 42,
  heading: 0,
  timestamp: new Date(1_000_000).toISOString(),
  ignition: true,
  gpsFix: true,
};

describe('format', () => {
  it('formatea patentes chilenas', () => {
    expect(formatPlate('abcd12')).toBe('AB·CD·12');
    expect(formatPlate('AB1234')).toBe('AB·12·34');
    expect(formatPlate('XY123')).toBe('XY123');
  });

  it('muestra tiempos relativos legibles', () => {
    const t = new Date(0).toISOString();
    expect(formatAgo(t, 2_000)).toBe('ahora');
    expect(formatAgo(t, 8_000)).toBe('hace 8 s');
    expect(formatAgo(t, 3 * 60_000)).toBe('hace 3 min');
    expect(formatAgo(t, 2 * 3_600_000)).toBe('hace 2 h');
  });

  it('formatea duraciones', () => {
    expect(formatDuration(25 * 60_000)).toBe('25 min');
    expect(formatDuration(60 * 60_000)).toBe('1 h');
    expect(formatDuration(95 * 60_000)).toBe('1 h 35 min');
  });

  it('usa la fecha local para las claves de día', () => {
    expect(toDateKey(new Date(2026, 10, 2, 23, 59))).toBe('2026-11-02');
  });

  it('formatea y valida teléfonos por país', () => {
    expect(formatPhone('CL', '944677659')).toBe('9 4467 7659');
    expect(formatPhone('CO', '3001234567')).toBe('300 123 4567');
    expect(isValidPhone('CL', '9 4467 7659')).toBe(true);
    expect(isValidPhone('CL', '94467')).toBe(false);
    expect(toE164('EC', '991234567')).toBe('+593991234567');
  });

  it('valida correos', () => {
    expect(isValidEmail('demo@latgps.cl')).toBe(true);
    expect(isValidEmail('demo@latgps')).toBe(false);
  });
});

describe('estado del vehículo', () => {
  const now = 1_000_000 + 5_000;

  it('en movimiento con velocidad', () => {
    expect(vehicleState(base, now)).toBe('moving');
    expect(stateLabel(base, 'moving', now)).toBe('En movimiento · 42 km/h');
  });

  it('detenido con motor apagado', () => {
    const p = { ...base, speedKmh: 0, ignition: false };
    expect(vehicleState(p, now)).toBe('stopped');
    expect(stateLabel(p, 'stopped', now + 12 * 60_000)).toBe('Detenido hace 12 min');
  });

  it('apagado si no hay datos recientes o no hay GPS', () => {
    expect(vehicleState(undefined, now)).toBe('offline');
    expect(vehicleState({ ...base, gpsFix: false }, now)).toBe('offline');
    expect(vehicleState(base, now + 31 * 60_000)).toBe('offline');
  });

  it('alerta cuando el motor está bloqueado', () => {
    expect(vehicleState(base, now, true)).toBe('alert');
  });
});

describe('etiqueta de estado', () => {
  const now = 1_000_000 + 5_000;

  it('sin datos recientes dice "Sin señal" (no "Apagado") y desde cuándo', () => {
    expect(stateLabel(undefined, 'offline', now)).toBe('Sin señal del equipo');
    expect(stateLabel(base, 'offline', now)).toMatch(/^Sin señal · hace /);
    expect(shortStateLabel(base, 'offline', now)).toMatch(/^Sin señal · /);
  });

  it('el GPS portátil muestra su batería', () => {
    const p = { ...base, speedKmh: 0, ignition: false, deviceBattery: 18 };
    expect(shortStateLabel(p, 'stopped', now + 6 * 60_000, true)).toBe(
      'Detenido · 6 min · Batería 18%',
    );
    expect(stateLabel(p, 'stopped', now + 6 * 60_000)).toBe('Detenido hace 6 min');
  });
});
