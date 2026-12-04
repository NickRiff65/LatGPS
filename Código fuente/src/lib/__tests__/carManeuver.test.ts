import {
  CAR_FORK,
  CAR_KEEP,
  CAR_MANEUVER,
  CAR_RAMP,
  CAR_TURN,
  carManeuverKind,
} from '../carManeuver';
import { osrmToRoute } from '../route';

describe('carManeuverKind', () => {
  it('salida, llegada y giros', () => {
    expect(carManeuverKind({ maneuver: 'depart' })).toEqual({
      maneuverType: CAR_MANEUVER.Depart,
      glyph: 'navigation',
    });
    expect(carManeuverKind({ maneuver: 'arrive' }).maneuverType).toBe(CAR_MANEUVER.Arrive);
    expect(carManeuverKind({ maneuver: 'arrive', modifier: 'left' }).maneuverType).toBe(
      CAR_MANEUVER.ArriveLeft,
    );
    expect(carManeuverKind({ maneuver: 'turn', modifier: 'right' })).toEqual({
      maneuverType: CAR_MANEUVER.Turn,
      turnType: CAR_TURN.NormalRight,
      glyph: 'corner-up-right',
    });
    expect(carManeuverKind({ maneuver: 'end of road', modifier: 'sharp left' }).turnType).toBe(
      CAR_TURN.SharpLeft,
    );
    expect(carManeuverKind({ maneuver: 'turn', modifier: 'slight right' }).turnType).toBe(
      CAR_TURN.SlightRight,
    );
    // Se maneja por la derecha: vuelta en U hacia la izquierda.
    expect(carManeuverKind({ maneuver: 'continue', modifier: 'uturn' })).toMatchObject({
      turnType: CAR_TURN.UTurnLeft,
      glyph: 'undo-2',
    });
    expect(carManeuverKind({ maneuver: 'turn', modifier: 'straight' }).maneuverType).toBe(
      CAR_MANEUVER.Straight,
    );
  });

  it('rotondas, rampas, bifurcaciones y carriles', () => {
    expect(carManeuverKind({ maneuver: 'roundabout', exit: 2 })).toEqual({
      maneuverType: CAR_MANEUVER.Roundabout,
      exitNumber: 2,
      glyph: 'rotate-ccw',
    });
    expect(carManeuverKind({ maneuver: 'off ramp', modifier: 'slight left' }).offRampType).toBe(
      CAR_RAMP.SlightLeft,
    );
    expect(carManeuverKind({ maneuver: 'off ramp' }).offRampType).toBe(CAR_RAMP.SlightRight);
    expect(carManeuverKind({ maneuver: 'on ramp', modifier: 'right' }).onRampType).toBe(
      CAR_RAMP.NormalRight,
    );
    expect(carManeuverKind({ maneuver: 'fork', modifier: 'slight left' }).forkType).toBe(
      CAR_FORK.Left,
    );
    expect(carManeuverKind({ maneuver: 'merge', modifier: 'slight right' })).toMatchObject({
      maneuverType: CAR_MANEUVER.Keep,
      keepType: CAR_KEEP.Right,
      glyph: 'merge',
    });
    expect(carManeuverKind({ maneuver: 'use lane' }).keepType).toBe(CAR_KEEP.FollowRoad);
  });

  it('tipos sin giro: seguir derecho', () => {
    for (const maneuver of ['new name', 'notification', 'exit roundabout', 'algo nuevo']) {
      expect(carManeuverKind({ maneuver })).toEqual({
        maneuverType: CAR_MANEUVER.Straight,
        glyph: 'arrow-up',
      });
    }
  });

  it('la ruta de OSRM trae la calle y la salida de la rotonda para el auto', () => {
    const r = osrmToRoute({
      code: 'Ok',
      routes: [
        {
          distance: 100,
          duration: 20,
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
                  distance: 100,
                  duration: 20,
                  name: '',
                  ref: 'CH 150',
                  maneuver: { type: 'roundabout', exit: 3, location: [-73.05, -36.82] },
                },
              ],
            },
          ],
        },
      ],
    })!;
    expect(r.steps[0]).toMatchObject({ road: 'CH 150', exit: 3 });
    expect(carManeuverKind(r.steps[0]).exitNumber).toBe(3);
  });
});
