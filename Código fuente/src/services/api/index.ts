import type { ApiClient } from './client';
import { gpscontrolApi } from './gpscontrolAdapter';
import { httpApi } from './httpAdapter';
import { mockApi } from './mockAdapter';

const MODE = process.env.EXPO_PUBLIC_API_MODE;
/**
 * `mock`: todo simulado. `http`: backend propio. `gpscontrol`: la misma app, con el portal real.
 */
export const API_MODE: 'mock' | 'http' | 'gpscontrol' =
  MODE === 'http' ? 'http' : MODE === 'gpscontrol' ? 'gpscontrol' : 'mock';

/** Punto único de acceso al backend. Cambia de mock a real con EXPO_PUBLIC_API_MODE=http. */
export const api: ApiClient =
  API_MODE === 'http' ? httpApi : API_MODE === 'gpscontrol' ? gpscontrolApi : mockApi;

export * from './client';
export * from './types';
