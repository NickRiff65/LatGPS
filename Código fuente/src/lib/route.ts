import { bearing, distanceM } from '@/lib/geo';
import type { LatLng, RouteResult, RouteStep } from '@/services/api/types';

/**
 * Navegación dentro de la app: convierte las maniobras de un motor de rutas (OSRM, Mapbox; Google trae
 * algo parecido) en indicaciones en español de Chile, y decide cuándo recalcular la ruta.
 */

export type Maneuver = {
  /** `turn`, `new name`, `depart`, `arrive`, `merge`, `on ramp`, `off ramp`, `fork`, `end of road`,
   * `continue`, `roundabout`, `rotary`, `roundabout turn`, `exit roundabout`, `use lane`, `notification`… */
  type: string;
  /** `uturn`, `sharp right`, `right`, `slight right`, `straight`, `slight left`, `left`, `sharp left`. */
  modifier?: string;
  /** Nombre de la calle (o su número de ruta) por la que sigues después de la maniobra. */
  name?: string;
  /** Salida de la rotonda (1 = la primera). */
  exit?: number;
  /** Rumbo al salir, en grados (solo para `depart`). */
  bearingAfter?: number;
};

const SIDE: Record<string, string> = {
  uturn: 'la vuelta en U',
  'sharp right': 'cerrado a la derecha',
  right: 'a la derecha',
  'slight right': 'levemente a la derecha',
  straight: 'derecho',
  'slight left': 'levemente a la izquierda',
  left: 'a la izquierda',
  'sharp left': 'cerrado a la izquierda',
};

/** Lado simple ("a la derecha") para incorporaciones, bifurcaciones y llegadas. */
const simpleSide = (modifier?: string) =>
  modifier?.includes('right')
    ? 'a la derecha'
    : modifier?.includes('left')
      ? 'a la izquierda'
      : undefined;

const ORDINAL = ['primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava'];
const ordinal = (n: number) => ORDINAL[n - 1] ?? `${n}.ª`;

const CARDINAL = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
const cardinal = (deg: number) => CARDINAL[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** "Gira a la derecha", "Da la vuelta en U", "Sigue derecho". */
function turnPhrase(modifier?: string) {
  if (modifier === 'uturn') return 'Da la vuelta en U';
  if (!modifier || modifier === 'straight') return 'Sigue derecho';
  return `Gira ${SIDE[modifier] ?? 'a la derecha'}`;
}

/** Texto de una maniobra: "Gira a la derecha en Av. Paicaví". */
export function maneuverText({ type, modifier, name, exit, bearingAfter }: Maneuver): string {
  const street = name?.trim() || undefined;
  const en = street ? ` en ${street}` : '';
  const por = street ? ` por ${street}` : '';
  const hacia = street ? ` hacia ${street}` : '';
  const side = simpleSide(modifier);

  switch (type) {
    case 'depart':
      return bearingAfter !== undefined
        ? `Dirígete al ${cardinal(bearingAfter)}${por}`
        : street
          ? `Sal por ${street}`
          : 'Comienza el recorrido';
    case 'arrive':
      return side ? `Llegas a tu destino, ${side.replace('a la', 'a tu')}` : 'Llegas a tu destino';
    case 'new name':
      return street ? `Continúa por ${street}` : 'Continúa derecho';
    case 'continue':
      if (!modifier || modifier === 'straight') return `Sigue derecho${por}`;
      if (modifier === 'uturn') return `Da la vuelta en U${por}`;
      return `Gira ${SIDE[modifier] ?? side} para seguir${por}`;
    case 'merge':
      return `Incorpórate${side ? ` ${side.replace('a la', 'por la')}` : ''}${street ? ` a ${street}` : ''}`;
    case 'on ramp':
      return `Toma el acceso${side ? ` ${side}` : ''}${hacia}`;
    case 'off ramp':
      return `Toma la salida${side ? ` ${side}` : ''}${hacia}`;
    case 'fork':
      return `En la bifurcación, mantente ${side ?? 'derecho'}${hacia}`;
    case 'end of road':
      return `Al final de la calle, gira ${side ?? 'a la derecha'}${en}`;
    case 'use lane':
      return side
        ? `Mantente en el carril de ${side.replace('a la ', 'la ')}${por}`
        : `Sigue derecho${por}`;
    case 'roundabout':
    case 'rotary':
      return exit
        ? `En la rotonda, toma la ${ordinal(exit)} salida${hacia}`
        : `Entra a la rotonda${hacia}`;
    case 'roundabout turn':
      return `En la rotonda, ${turnPhrase(modifier).toLowerCase()}${en}`;
    case 'exit roundabout':
    case 'exit rotary':
      return `Sal de la rotonda${por}`;
    case 'turn':
      if (modifier === 'straight') return `Sigue derecho${por}`;
      return `${turnPhrase(modifier)}${en}`;
    default:
      // `notification` y cualquier tipo nuevo: no inventamos un giro.
      return street ? `Continúa por ${street}` : 'Continúa derecho';
  }
}

/* ---------- Cifras ---------- */

/** "350 m", "1,2 km", "12 km". */
export function formatRouteDistance(m: number) {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  const km = m / 1000;
  return `${km.toLocaleString('es-CL', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

/** "Menos de 1 min", "12 min", "1 h 5 min". */
export function formatRouteDuration(s: number) {
  const min = Math.round(s / 60);
  if (min < 1) return 'Menos de 1 min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Distancia para leer en voz alta: "300 metros", "1,5 kilómetros". */
export function spokenDistance(m: number) {
  if (m < 1000) {
    const r = m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50;
    return `${r} metros`;
  }
  const km = Math.round(m / 100) / 10;
  return km === 1 ? '1 kilómetro' : `${km.toLocaleString('es-CL')} kilómetros`;
}

/** Lo que dice la voz: "En 300 metros, gira a la derecha en Av. Paicaví". */
export function spokenInstruction(step: Pick<RouteStep, 'instruction'>, distanceToM: number) {
  if (distanceToM < 30) return step.instruction;
  const first = step.instruction.charAt(0).toLowerCase() + step.instruction.slice(1);
  return `En ${spokenDistance(distanceToM)}, ${first}`;
}

/* ---------- Seguimiento ---------- */

/** Recalcular si el destino se movió más de esto desde el último cálculo. */
export const DEST_MOVED_M = 100;
/** Recalcular si te alejaste de la línea más de esto (tomaste otra calle). */
export const OFF_ROUTE_M = 40;
/** A esta distancia (por la ruta) de una maniobra ya la damos por hecha y mostramos la siguiente. */
const STEP_DONE_M = 15;

/**
 * ¿Hay que pedir la ruta de nuevo? Al empezar, si el destino se movió (un integrante que camina) o si te
 * saliste de la ruta. Mientras vas por ella no: el avance se mide sobre la misma línea. Para "te saliste"
 * además tienes que haberte movido desde el último cálculo: si el GPS te deja lejos de la calle (dentro de
 * un edificio), no se pide la misma ruta una y otra vez.
 */
export function shouldReroute(
  last: { from: LatLng; to: LatLng } | undefined,
  from: LatLng,
  to: LatLng,
  offRouteM = 0,
) {
  if (!last) return true;
  if (distanceM(last.to, to) > DEST_MOVED_M) return true;
  return offRouteM > OFF_ROUTE_M && distanceM(last.from, from) > OFF_ROUTE_M;
}

/** Punto de la línea más cercano a `p`: metros recorridos hasta él (`along`) y a cuánto quedas (`offM`). */
export function projectOnPath(path: LatLng[], p: LatLng): { along: number; offM: number } {
  // Plano local (equirectangular): sobra para tramos de ciudad.
  const kx = 111_320 * Math.cos((p[0] * Math.PI) / 180);
  const ky = 110_540;
  let best = Infinity;
  let bestAlong = 0;
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const ax = (path[i - 1][1] - p[1]) * kx;
    const ay = (path[i - 1][0] - p[0]) * ky;
    const bx = (path[i][1] - p[1]) * kx;
    const by = (path[i][0] - p[0]) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0;
    const d2 = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
    const len = Math.sqrt(len2);
    if (d2 < best) {
      best = d2;
      bestAlong = acc + t * len;
    }
    acc += len;
  }
  return { along: bestAlong, offM: path.length > 1 ? Math.sqrt(best) : 0 };
}

/** Metros recorridos por la línea hasta el punto de ella más cercano a `p`. */
export const alongPath = (path: LatLng[], p: LatLng) => projectOnPath(path, p).along;

/**
 * Dónde vas en la ruta: la próxima maniobra, cuánto falta para ella (por la calle, no en línea recta),
 * cuánto queda en total y si te saliste de la línea. El paso 0 es la salida; cada paso empieza donde
 * terminó el tramo anterior.
 */
export function routeProgress(
  route: Pick<RouteResult, 'path' | 'steps' | 'distanceM' | 'durationS'>,
  me: LatLng,
) {
  const { along, offM } = projectOnPath(route.path, me);
  const { steps } = route;
  let i = Math.min(1, steps.length - 1);
  let at = steps[0]?.distanceM ?? 0;
  while (i < steps.length - 1 && at - along < STEP_DONE_M) {
    at += steps[i].distanceM;
    i++;
  }
  const remainingM = Math.max(0, route.distanceM - along);
  return {
    stepIdx: Math.max(0, i),
    toNextM: Math.max(0, at - along),
    remainingM,
    remainingS: route.distanceM ? (route.durationS * remainingM) / route.distanceM : 0,
    along,
    offM,
  };
}

/* ---------- OSRM (modo simulado) ---------- */

type OsrmStep = {
  distance: number;
  duration: number;
  name?: string;
  ref?: string;
  rotary_name?: string;
  maneuver: {
    type: string;
    modifier?: string;
    exit?: number;
    location: [number, number];
    bearing_after?: number;
  };
};

export type OsrmResponse = {
  code: string;
  routes?: {
    distance: number;
    duration: number;
    geometry: { coordinates: [number, number][] };
    legs: { steps: OsrmStep[] }[];
  }[];
};

/** Respuesta de OSRM (`geometries=geojson&steps=true`) → `RouteResult` con los pasos en español. */
export function osrmToRoute(res: OsrmResponse): RouteResult | undefined {
  const routes = res.code === 'Ok' ? (res.routes ?? []) : [];
  if (!routes.length) return undefined;
  const [main, ...rest] = routes.slice(0, 3).map(oneRoute);
  if (!rest.length) return main;
  // Cada ruta se describe por la calle que la distingue de las otras (si todas pasan por la misma, no sirve).
  const all = [main, ...rest];
  const named = all.map((r, i) => ({
    ...r,
    via:
      mainRoad(
        r.steps,
        new Set(all.filter((_, j) => j !== i).flatMap((o) => o.steps.map((st) => st.road))),
      ) ?? r.via,
  }));
  return { ...named[0], alternatives: named.slice(1) };
}

type OsrmRoute = NonNullable<OsrmResponse['routes']>[number];

/** La calle donde más se maneja en la ruta ("por Av. Paicaví"). */
function mainRoad(steps: RouteStep[], exclude?: Set<string | undefined>): string | undefined {
  const byRoad = new Map<string, number>();
  for (const s of steps)
    if (s.road && !exclude?.has(s.road))
      byRoad.set(s.road, (byRoad.get(s.road) ?? 0) + s.distanceM);
  let best: string | undefined;
  let bestM = 0;
  for (const [road, m] of byRoad) if (m > bestM) [best, bestM] = [road, m];
  return best;
}

function oneRoute(r: OsrmRoute): RouteResult {
  const steps = r.legs.flatMap((leg) =>
    leg.steps.map((s): RouteStep => {
      const m = s.maneuver;
      return {
        instruction: maneuverText({
          type: m.type,
          modifier: m.modifier,
          exit: m.exit,
          name: s.rotary_name && m.type === 'rotary' ? undefined : s.name || s.ref,
          bearingAfter: m.type === 'depart' ? m.bearing_after : undefined,
        }),
        distanceM: s.distance,
        durationS: s.duration,
        location: [m.location[1], m.location[0]],
        maneuver: m.type,
        modifier: m.modifier,
        road: s.name || s.ref || undefined,
        exit: m.exit,
      };
    }),
  );
  return {
    path: r.geometry.coordinates.map(([lng, lat]): LatLng => [lat, lng]),
    distanceM: r.distance,
    durationS: r.duration,
    steps,
    via: mainRoad(steps),
  };
}

/* ---------- Posición sobre la ruta ---------- */

/**
 * Punto a `meters` del inicio de la línea, con el rumbo del tramo. Sirve para el recorrido de demostración
 * (modo simulado) y para orientar la flecha de tu posición. `done` = llegó al final.
 */
export function pointAlong(
  path: LatLng[],
  meters: number,
): { point: LatLng; heading: number; done: boolean } {
  if (path.length < 2) return { point: path[0] ?? [0, 0], heading: 0, done: true };
  let left = Math.max(0, meters);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = distanceM(a, b);
    if (left <= seg && seg > 0) {
      const t = left / seg;
      return {
        point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        heading: bearing(a, b),
        done: false,
      };
    }
    left -= seg;
  }
  const n = path.length;
  return { point: path[n - 1], heading: bearing(path[n - 2], path[n - 1]), done: true };
}

/**
 * Lo que falta de la ruta desde `meters` recorridos: como Google Maps y Mapas de Apple, al navegar solo
 * se dibuja el camino por delante. Parte justo en tu punto de la línea.
 */
export function pathAhead(path: LatLng[], meters: number): LatLng[] {
  if (path.length < 2 || meters <= 0) return path;
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const seg = distanceM(path[i - 1], path[i]);
    if (acc + seg > meters) return [pointAlong(path, meters).point, ...path.slice(i)];
    acc += seg;
  }
  return [path[path.length - 1]];
}

/* ---------- "Voy en camino" ---------- */

/** Se avisa una nueva hora de llegada si cambió al menos esto… */
export const ETA_RESEND_MS = 2 * 60_000;
/** …y pasó al menos esto desde el último aviso (no llenar el teléfono del integrante de avisos). */
export const ETA_MIN_GAP_MS = 60_000;

/** ¿Hay que mandar la nueva hora de llegada al integrante? */
export function shouldSendEta(
  last: { eta: number; at: number } | undefined,
  eta: number,
  now: number,
) {
  if (!last) return true;
  return Math.abs(eta - last.eta) >= ETA_RESEND_MS && now - last.at >= ETA_MIN_GAP_MS;
}
