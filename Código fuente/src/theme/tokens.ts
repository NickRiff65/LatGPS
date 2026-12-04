import { Easing } from 'react-native-reanimated';

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 16, lg: 24, pill: 999 } as const;

/** Pendiente de la A del isotipo (56.32 / 88). Se usa para los botones y pestañas en forma de A. */
export const A_SLOPE = 0.64;

export const touch = { min: 44 } as const;

export const shadow = {
  soft: {
    shadowColor: '#1D1D1B',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  lifted: {
    shadowColor: '#1D1D1B',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
} as const;

/** Sistema de movimiento (sección 9 del brief). */
export const motion = {
  splash: { duration: 2600, easing: Easing.out(Easing.cubic) },
  screen: { damping: 18, stiffness: 180, mass: 1 },
  halo: { duration: 1600, easing: Easing.inOut(Easing.ease) },
  sheet: { damping: 22, stiffness: 220, mass: 1 },
  camera: { duration: 600 },
  routeDraw: { duration: 1200 },
  toggle: { duration: 200 },
  press: { duration: 120, scale: 0.97 },
  list: { duration: 250, stagger: 40 },
  banner: { damping: 14, stiffness: 160 },
  holdEngineCut: 2000,
  holdSos: 3000,
  success: 700,
  shimmer: 1200,
  counter: 300,
  ease: Easing.bezier(0.2, 0.7, 0.2, 1),
} as const;
