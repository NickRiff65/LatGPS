import { bearing, distanceM, lerp } from '@/lib/geo';
import type { LatLng, Position } from '@/services/api/types';
import { addressFor, ROUTES, speedProfile, type RouteKey } from './routes';
import { seeded } from './data';

/**
 * Simulador de equipos GPS: mueve el auto de prueba por calles reales del Gran Concepción
 * (San Pedro de la Paz → Concepción → Talcahuano → vuelta), con detenciones con motor apagado.
 */

const LEGS: RouteKey[] = ['conceToThno', 'thnoLoop', 'thnoToSp', 'spToConce'];
const STOP_MS = 45_000;

type SimState = {
  leg: number;
  index: number; // segmento actual dentro de la ruta
  t: number; // avance 0–1 dentro del segmento
  speed: number;
  stoppedUntil: number;
  blocked: boolean;
  lastTick: number;
  battery: number;
};

const MOVING: Record<string, { leg: number; at: number }> = {
  v_abcd12: { leg: 0, at: 0.18 },
  v_efgh34: { leg: 2, at: 0.35 },
};

const rand = seeded('sim');
const states = new Map<string, SimState>();

function stateOf(vehicleId: string): SimState {
  let s = states.get(vehicleId);
  if (!s) {
    // Autos que andan: el auto de la familia parte en Concepción y la camioneta (cuenta familia) en Talcahuano.
    const start = MOVING[vehicleId];
    s = {
      leg: start?.leg ?? 0,
      index: start ? Math.floor(ROUTES[LEGS[start.leg]].length * start.at) : 0,
      t: 0,
      speed: 0,
      stoppedUntil: start ? 0 : Number.POSITIVE_INFINITY,
      blocked: false,
      lastTick: Date.now(),
      // El portátil parte cerca del umbral para que el aviso de batería baja se vea en la demo.
      battery: vehicleId === 'v_port01' ? 22 : 100,
    };
    states.set(vehicleId, s);
  }
  return s;
}

function advance(s: SimState, now: number) {
  const dt = Math.min(60_000, now - s.lastTick);
  s.lastTick = now;
  if (s.blocked || now < s.stoppedUntil) {
    s.speed = Math.max(0, s.speed - (dt / 1000) * 12);
    return;
  }
  const route = ROUTES[LEGS[s.leg]];
  const target = speedProfile(LEGS[s.leg], s.index, route.length - 1, rand);
  s.speed = lerp(s.speed, target, Math.min(1, dt / 4000));
  let meters = (s.speed / 3.6) * (dt / 1000);

  while (meters > 0) {
    if (s.index >= route.length - 1) {
      // Fin del tramo: se detiene y apaga el motor un rato.
      s.leg = (s.leg + 1) % LEGS.length;
      s.index = 0;
      s.t = 0;
      s.speed = 0;
      s.stoppedUntil = now + STOP_MS;
      return;
    }
    const seg = distanceM(route[s.index], route[s.index + 1]);
    const left = seg * (1 - s.t);
    if (meters < left) {
      s.t += meters / seg;
      meters = 0;
    } else {
      meters -= left;
      s.index += 1;
      s.t = 0;
    }
  }
}

const SIM_START = Date.now();

export function simulatePosition(vehicleId: string, now = Date.now()): Position {
  const s = stateOf(vehicleId);
  advance(s, now);
  const route = ROUTES[LEGS[s.leg]];
  const a = route[Math.min(s.index, route.length - 1)];
  const b = route[Math.min(s.index + 1, route.length - 1)];
  const p: LatLng = [lerp(a[0], b[0], s.t), lerp(a[1], b[1], s.t)];
  const stopped = s.blocked || now < s.stoppedUntil;

  if (vehicleId === 'v_port01') {
    // Baja 1 % por minuto desde que se abrió la app (sin cargar, como un portátil real).
    s.battery = Math.max(5, 22 - (now - SIM_START) / 60_000);
    return {
      vehicleId,
      lat: -36.7195,
      lng: -73.1215,
      speedKmh: 0,
      heading: 90,
      timestamp: new Date(now - 6 * 60_000).toISOString(),
      ignition: false,
      address: addressFor([-36.7195, -73.1215]),
      deviceBattery: Math.round(s.battery),
      gsmSignal: 2,
      gpsFix: true,
    };
  }

  return {
    vehicleId,
    lat: p[0],
    lng: p[1],
    speedKmh: Math.round(s.speed),
    heading: bearing(a, b),
    timestamp: new Date(now).toISOString(),
    ignition: !stopped || s.speed > 0.5,
    address: addressFor(p),
    deviceBattery: 100,
    gsmSignal: s.index % 37 < 3 ? 2 : 4,
    gpsFix: true,
  };
}

export function setSimulatedBlocked(vehicleId: string, blocked: boolean) {
  const s = stateOf(vehicleId);
  s.blocked = blocked;
  if (!blocked) s.stoppedUntil = Date.now() + 5_000;
}
