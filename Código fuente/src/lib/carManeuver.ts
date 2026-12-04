import type { RouteStep } from '@/services/api/types';

/**
 * Maniobras de la ruta en el formato de la pantalla del auto (Android Auto / CarPlay, vía
 * `@iternio/react-native-auto-play`). Va aparte y sin importar la librería para poder probarlo:
 * los números son los mismos de sus enums `ManeuverType`, `TurnType`, `OffRampType`, `OnRampType`,
 * `ForkType` y `KeepType`.
 */
export const CAR_MANEUVER = {
  Depart: 0,
  Arrive: 10,
  ArriveLeft: 11,
  ArriveRight: 12,
  Straight: 20,
  Turn: 30,
  Roundabout: 40,
  OffRamp: 50,
  OnRamp: 60,
  Fork: 70,
  Keep: 90,
} as const;

export const CAR_TURN = {
  NoTurn: 0,
  SlightLeft: 1,
  SlightRight: 2,
  NormalLeft: 3,
  NormalRight: 4,
  SharpLeft: 5,
  SharpRight: 6,
  UTurnLeft: 7,
  UTurnRight: 8,
} as const;

/** Rampas de salida y de entrada usan los mismos 4 primeros valores. */
export const CAR_RAMP = { SlightLeft: 0, SlightRight: 1, NormalLeft: 2, NormalRight: 3 } as const;
export const CAR_FORK = { Left: 0, Right: 1 } as const;
export const CAR_KEEP = { Left: 0, Right: 1, FollowRoad: 2 } as const;

/** Íconos de la fuente Lucide (`assets/fonts/lucide.ttf`), los mismos que usa la app en el teléfono. */
export type CarGlyph =
  | 'arrow-up'
  | 'arrow-up-left'
  | 'arrow-up-right'
  | 'corner-up-left'
  | 'corner-up-right'
  | 'undo-2'
  | 'rotate-ccw'
  | 'git-fork'
  | 'merge'
  | 'navigation'
  | 'flag';

export type CarManeuverKind = {
  maneuverType: number;
  turnType?: number;
  exitNumber?: number;
  offRampType?: number;
  onRampType?: number;
  forkType?: number;
  keepType?: number;
  glyph: CarGlyph;
};

const isLeft = (m?: string) => !!m?.includes('left');
const isRight = (m?: string) => !!m?.includes('right');

function turn(modifier?: string): CarManeuverKind {
  switch (modifier) {
    case 'slight left':
      return {
        maneuverType: CAR_MANEUVER.Turn,
        turnType: CAR_TURN.SlightLeft,
        glyph: 'arrow-up-left',
      };
    case 'slight right':
      return {
        maneuverType: CAR_MANEUVER.Turn,
        turnType: CAR_TURN.SlightRight,
        glyph: 'arrow-up-right',
      };
    case 'left':
      return {
        maneuverType: CAR_MANEUVER.Turn,
        turnType: CAR_TURN.NormalLeft,
        glyph: 'corner-up-left',
      };
    case 'right':
      return {
        maneuverType: CAR_MANEUVER.Turn,
        turnType: CAR_TURN.NormalRight,
        glyph: 'corner-up-right',
      };
    case 'sharp left':
      return {
        maneuverType: CAR_MANEUVER.Turn,
        turnType: CAR_TURN.SharpLeft,
        glyph: 'corner-up-left',
      };
    case 'sharp right':
      return {
        maneuverType: CAR_MANEUVER.Turn,
        turnType: CAR_TURN.SharpRight,
        glyph: 'corner-up-right',
      };
    // En Chile se maneja por la derecha: la vuelta en U es hacia la izquierda.
    case 'uturn':
      return { maneuverType: CAR_MANEUVER.Turn, turnType: CAR_TURN.UTurnLeft, glyph: 'undo-2' };
    default:
      return straight();
  }
}

const straight = (): CarManeuverKind => ({
  maneuverType: CAR_MANEUVER.Straight,
  glyph: 'arrow-up',
});

function ramp(modifier?: string) {
  const slight = !!modifier?.includes('slight');
  if (isLeft(modifier)) return slight ? CAR_RAMP.SlightLeft : CAR_RAMP.NormalLeft;
  if (isRight(modifier) && !slight) return CAR_RAMP.NormalRight;
  return CAR_RAMP.SlightRight;
}

/**
 * Paso de la ruta (tipos de OSRM / Mapbox: `turn`, `roundabout`, `fork`…) → maniobra del auto.
 * El texto ("Gira a la derecha en…") sale aparte, de `step.instruction`.
 */
export function carManeuverKind(
  step: Pick<RouteStep, 'maneuver' | 'modifier' | 'exit'>,
): CarManeuverKind {
  const { maneuver: type, modifier } = step;
  switch (type) {
    case 'depart':
      return { maneuverType: CAR_MANEUVER.Depart, glyph: 'navigation' };
    case 'arrive':
      return {
        maneuverType: isLeft(modifier)
          ? CAR_MANEUVER.ArriveLeft
          : isRight(modifier)
            ? CAR_MANEUVER.ArriveRight
            : CAR_MANEUVER.Arrive,
        glyph: 'flag',
      };
    case 'turn':
    case 'end of road':
    case 'continue':
    case 'roundabout turn':
      return turn(modifier);
    case 'roundabout':
    case 'rotary':
      return { maneuverType: CAR_MANEUVER.Roundabout, exitNumber: step.exit, glyph: 'rotate-ccw' };
    case 'off ramp':
      return {
        maneuverType: CAR_MANEUVER.OffRamp,
        offRampType: ramp(modifier),
        glyph: isLeft(modifier) ? 'arrow-up-left' : 'arrow-up-right',
      };
    case 'on ramp':
      return {
        maneuverType: CAR_MANEUVER.OnRamp,
        onRampType: ramp(modifier),
        glyph: isLeft(modifier) ? 'arrow-up-left' : 'arrow-up-right',
      };
    case 'fork':
      return {
        maneuverType: CAR_MANEUVER.Fork,
        forkType: isLeft(modifier) ? CAR_FORK.Left : CAR_FORK.Right,
        glyph: 'git-fork',
      };
    case 'merge':
    case 'use lane':
      return {
        maneuverType: CAR_MANEUVER.Keep,
        keepType: isLeft(modifier)
          ? CAR_KEEP.Left
          : isRight(modifier)
            ? CAR_KEEP.Right
            : CAR_KEEP.FollowRoad,
        glyph:
          type === 'merge'
            ? 'merge'
            : isLeft(modifier)
              ? 'arrow-up-left'
              : isRight(modifier)
                ? 'arrow-up-right'
                : 'arrow-up',
      };
    default:
      // `new name`, `notification`, `exit roundabout` y cualquier tipo nuevo: seguir derecho.
      return straight();
  }
}
