import type { RouteStep } from '@/services/api/types';

import {
  formatRouteDistance,
  formatRouteDuration,
  maneuverText,
  alongPath,
  osrmToRoute,
  pathAhead,
  pointAlong,
  routeProgress,
  shouldSendEta,
  shouldReroute,
  spokenDistance,
  spokenInstruction,
  type OsrmResponse,
} from '../route';

describe('maneuverText', () => {
  it('giros con y sin calle', () => {
    expect(maneuverText({ type: 'turn', modifier: 'right', name: 'Av. Paicaví' })).toBe(
      'Gira a la derecha en Av. Paicaví',
    );
    expect(maneuverText({ type: 'turn', modifier: 'left' })).toBe('Gira a la izquierda');
    expect(maneuverText({ type: 'turn', modifier: 'slight left', name: 'Los Carrera' })).toBe(
      'Gira levemente a la izquierda en Los Carrera',
    );
    expect(maneuverText({ type: 'turn', modifier: 'sharp right' })).toBe(
      'Gira cerrado a la derecha',
    );
    expect(maneuverText({ type: 'turn', modifier: 'uturn', name: 'O’Higgins' })).toBe(
      'Da la vuelta en U en O’Higgins',
    );
    expect(maneuverText({ type: 'turn', modifier: 'straight', name: 'Colo Colo' })).toBe(
      'Sigue derecho por Colo Colo',
    );
  });

  it('salida y llegada', () => {
    expect(maneuverText({ type: 'depart', name: 'Barros Arana', bearingAfter: 2 })).toBe(
      'Dirígete al norte por Barros Arana',
    );
    expect(maneuverText({ type: 'depart', bearingAfter: 268 })).toBe('Dirígete al oeste');
    expect(maneuverText({ type: 'depart', name: 'Barros Arana' })).toBe('Sal por Barros Arana');
    expect(maneuverText({ type: 'depart' })).toBe('Comienza el recorrido');
    expect(maneuverText({ type: 'arrive' })).toBe('Llegas a tu destino');
    expect(maneuverText({ type: 'arrive', modifier: 'left' })).toBe(
      'Llegas a tu destino, a tu izquierda',
    );
  });

  it('rotondas', () => {
    expect(maneuverText({ type: 'roundabout', exit: 2, name: 'Av. Los Carrera' })).toBe(
      'En la rotonda, toma la segunda salida hacia Av. Los Carrera',
    );
    expect(maneuverText({ type: 'rotary', exit: 12 })).toBe('En la rotonda, toma la 12.ª salida');
    expect(maneuverText({ type: 'roundabout' })).toBe('Entra a la rotonda');
    expect(maneuverText({ type: 'roundabout turn', modifier: 'right', name: 'Chacabuco' })).toBe(
      'En la rotonda, gira a la derecha en Chacabuco',
    );
    expect(maneuverText({ type: 'exit roundabout', name: 'Chacabuco' })).toBe(
      'Sal de la rotonda por Chacabuco',
    );
  });

  it('autopistas, bifurcaciones y otros', () => {
    expect(maneuverText({ type: 'continue', name: 'Ruta 160' })).toBe('Sigue derecho por Ruta 160');
    expect(maneuverText({ type: 'continue', modifier: 'left', name: 'Ruta 160' })).toBe(
      'Gira a la izquierda para seguir por Ruta 160',
    );
    expect(maneuverText({ type: 'new name', name: 'Av. Pedro de Valdivia' })).toBe(
      'Continúa por Av. Pedro de Valdivia',
    );
    expect(
      maneuverText({ type: 'merge', modifier: 'slight right', name: 'Autopista del Itata' }),
    ).toBe('Incorpórate por la derecha a Autopista del Itata');
    expect(maneuverText({ type: 'on ramp', modifier: 'right', name: 'Ruta 150' })).toBe(
      'Toma el acceso a la derecha hacia Ruta 150',
    );
    expect(maneuverText({ type: 'off ramp', modifier: 'slight left' })).toBe(
      'Toma la salida a la izquierda',
    );
    expect(maneuverText({ type: 'fork', modifier: 'slight left', name: 'Talcahuano' })).toBe(
      'En la bifurcación, mantente a la izquierda hacia Talcahuano',
    );
    expect(maneuverText({ type: 'end of road', modifier: 'left', name: 'Prat' })).toBe(
      'Al final de la calle, gira a la izquierda en Prat',
    );
    expect(maneuverText({ type: 'use lane', modifier: 'right' })).toBe(
      'Mantente en el carril de la derecha',
    );
    expect(maneuverText({ type: 'notification', name: 'Freire' })).toBe('Continúa por Freire');
    expect(maneuverText({ type: 'algo nuevo' })).toBe('Continúa derecho');
  });
});

describe('cifras', () => {
  it('distancia y duración', () => {
    expect(formatRouteDistance(347)).toBe('350 m');
    expect(formatRouteDistance(3)).toBe('10 m');
    expect(formatRouteDistance(1240)).toBe('1,2 km');
    expect(formatRouteDistance(12_400)).toBe('12 km');
    expect(formatRouteDuration(20)).toBe('Menos de 1 min');
    expect(formatRouteDuration(720)).toBe('12 min');
    expect(formatRouteDuration(3900)).toBe('1 h 5 min');
    expect(formatRouteDuration(7200)).toBe('2 h');
  });

  it('voz', () => {
    expect(spokenDistance(312)).toBe('300 metros');
    expect(spokenDistance(48)).toBe('50 metros');
    expect(spokenDistance(1000)).toBe('1 kilómetro');
    expect(spokenDistance(1540)).toBe('1,5 kilómetros');
    expect(spokenInstruction({ instruction: 'Gira a la derecha en Av. Paicaví' }, 310)).toBe(
      'En 300 metros, gira a la derecha en Av. Paicaví',
    );
    expect(spokenInstruction({ instruction: 'Llegas a tu destino' }, 10)).toBe(
      'Llegas a tu destino',
    );
  });
});

describe('seguimiento', () => {
  const step = (lat: number, lng: number): RouteStep => ({
    instruction: '',
    distanceM: 0,
    durationS: 0,
    location: [lat, lng],
    maneuver: 'turn',
  });

  it('recalcula si el destino se mueve más de 100 m o si te sales de la ruta', () => {
    const last = {
      from: [-36.82, -73.05] as [number, number],
      to: [-36.8, -73.04] as [number, number],
    };
    const moved: [number, number] = [-36.8205, -73.05]; // ~55 m desde el último cálculo
    expect(shouldReroute(undefined, last.from, last.to)).toBe(true);
    expect(shouldReroute(last, moved, last.to, 10)).toBe(false); // vas por la ruta
    expect(shouldReroute(last, last.from, [-36.8005, -73.04])).toBe(false); // destino ~55 m
    expect(shouldReroute(last, last.from, [-36.8, -73.0425])).toBe(true); // destino ~220 m
    expect(shouldReroute(last, moved, last.to, 60)).toBe(true); // tomaste otra calle
    expect(shouldReroute(last, last.from, last.to, 60)).toBe(false); // lejos de la calle, sin moverte
  });

  it('próxima maniobra y lo que falta, medido por la ruta', () => {
    // Recta al norte de ~222 m: salida, giro a los ~111 m y llegada.
    const path: [number, number][] = [
      [-36.82, -73.05],
      [-36.819, -73.05],
      [-36.818, -73.05],
    ];
    const steps = [
      { ...step(-36.82, -73.05), distanceM: 111 },
      { ...step(-36.819, -73.05), distanceM: 111 },
      { ...step(-36.818, -73.05), distanceM: 0 },
    ];
    const route = { path, steps, distanceM: 222, durationS: 60 };
    const start = routeProgress(route, path[0]);
    expect(start.stepIdx).toBe(1);
    expect(Math.round(start.toNextM)).toBe(111);
    expect(Math.round(start.remainingS)).toBe(60);
    // Un poco al costado de la línea, a mitad del primer tramo.
    const mid = routeProgress(route, [-36.8195, -73.0499]);
    expect(Math.round(mid.toNextM / 10)).toBe(6);
    expect(Math.round(mid.remainingM / 10)).toBe(17);
    expect(Math.round(mid.offM)).toBe(9); // ~9 m al costado
    // Encima del giro: ya muestra la llegada.
    expect(routeProgress(route, path[1]).stepIdx).toBe(2);
    expect(Math.abs(alongPath(path, path[2]) - 222)).toBeLessThan(2);
  });
});

describe('osrmToRoute', () => {
  it('convierte la línea (lng,lat → lat,lng) y los pasos', () => {
    const res: OsrmResponse = {
      code: 'Ok',
      routes: [
        {
          distance: 1500,
          duration: 300,
          geometry: {
            coordinates: [
              [-73.05, -36.82],
              [-73.04, -36.81],
            ],
          },
          legs: [
            {
              steps: [
                {
                  distance: 800,
                  duration: 150,
                  name: 'Barros Arana',
                  maneuver: { type: 'depart', location: [-73.05, -36.82], bearing_after: 90 },
                },
                {
                  distance: 700,
                  duration: 150,
                  name: '',
                  ref: 'CH 150',
                  maneuver: { type: 'turn', modifier: 'left', location: [-73.045, -36.82] },
                },
                {
                  distance: 0,
                  duration: 0,
                  name: '',
                  maneuver: { type: 'arrive', location: [-73.04, -36.81] },
                },
              ],
            },
          ],
        },
      ],
    };
    const r = osrmToRoute(res)!;
    expect(r.path).toEqual([
      [-36.82, -73.05],
      [-36.81, -73.04],
    ]);
    expect(r.distanceM).toBe(1500);
    expect(r.steps.map((s) => s.instruction)).toEqual([
      'Dirígete al este por Barros Arana',
      'Gira a la izquierda en CH 150',
      'Llegas a tu destino',
    ]);
    expect(r.steps[1].location).toEqual([-36.82, -73.045]);
  });

  it('sin ruta', () => {
    expect(osrmToRoute({ code: 'NoRoute' })).toBeUndefined();
  });

  it('alternativas: cada una por la calle que la distingue', () => {
    const route = (distance: number, roads: [string, number][]) => ({
      distance,
      duration: distance / 10,
      geometry: { coordinates: [[-73.05, -36.82] as [number, number]] },
      legs: [
        {
          steps: roads.map(([name, d]) => ({
            distance: d,
            duration: d / 10,
            name,
            maneuver: {
              type: 'turn',
              modifier: 'left',
              location: [-73.05, -36.82] as [number, number],
            },
          })),
        },
      ],
    });
    const r = osrmToRoute({
      code: 'Ok',
      routes: [
        route(5000, [
          ['Puente Llacolén', 3000],
          ['Víctor Lamas', 2000],
        ]),
        route(5400, [
          ['Puente Llacolén', 3000],
          ['Los Carrera', 2400],
        ]),
      ],
    })!;
    expect(r.via).toBe('Víctor Lamas');
    expect(r.alternatives).toHaveLength(1);
    expect(r.alternatives![0].via).toBe('Los Carrera');
  });
});

describe('pointAlong', () => {
  const path: [number, number][] = [
    [-36.82, -73.05],
    [-36.819, -73.05], // ~111 m al norte
    [-36.819, -73.04875], // ~111 m al este
  ];
  it('avanza por los tramos con su rumbo', () => {
    const start = pointAlong(path, 0);
    expect(start.point).toEqual(path[0]);
    expect(Math.round(start.heading)).toBe(0);
    const mid = pointAlong(path, 150);
    expect(Math.round(mid.heading)).toBe(90);
    expect(mid.done).toBe(false);
    expect(pointAlong(path, 5000)).toMatchObject({ point: path[2], done: true });
  });
});

describe('pathAhead', () => {
  const path: [number, number][] = [
    [-36.82, -73.05],
    [-36.819, -73.05], // ~111 m al norte
    [-36.819, -73.04875], // ~111 m al este
  ];
  it('deja solo lo que falta, partiendo en tu punto', () => {
    expect(pathAhead(path, 0)).toBe(path);
    const mid = pathAhead(path, 55);
    expect(mid).toHaveLength(3);
    expect(mid[0][0]).toBeCloseTo(-36.8195, 4);
    expect(mid.slice(1)).toEqual(path.slice(1));
    expect(pathAhead(path, 150)).toHaveLength(2);
    expect(pathAhead(path, 5000)).toEqual([path[2]]);
  });
});

describe('shouldSendEta', () => {
  const t0 = Date.UTC(2026, 10, 15, 20, 0);
  const last = { eta: t0 + 15 * 60_000, at: t0 };
  it('manda la primera, y después solo si cambió 2 min o más y pasó 1 min', () => {
    expect(shouldSendEta(undefined, last.eta, t0)).toBe(true);
    expect(shouldSendEta(last, last.eta + 60_000, t0 + 5 * 60_000)).toBe(false); // cambió 1 min
    expect(shouldSendEta(last, last.eta + 3 * 60_000, t0 + 30_000)).toBe(false); // muy seguido
    expect(shouldSendEta(last, last.eta + 3 * 60_000, t0 + 90_000)).toBe(true); // se atrasó 3 min
    expect(shouldSendEta(last, last.eta - 2 * 60_000, t0 + 90_000)).toBe(true); // llega antes
  });
});
