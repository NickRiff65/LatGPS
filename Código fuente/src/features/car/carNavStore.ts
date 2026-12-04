import { create } from 'zustand';

import type { LatLng } from '@/services/api';

/**
 * Lo que dibuja el mapa de la pantalla del auto. Lo escribe el controlador (`carNavigation.ts`) y lo
 * lee `CarMap`: el mapa del auto es otro árbol de React, sin los proveedores de la app del teléfono.
 */
export type CarNavState = {
  /** Línea de la ruta activa. */
  path?: LatLng[];
  /** Tu posición (GPS del teléfono, o la simulada). */
  me?: LatLng;
  /** Rumbo de tu flecha, en grados. */
  heading: number;
  dest?: LatLng;
  destName?: string;
  /** Hay una ruta en curso: la cámara te sigue. Sin ruta, el mapa muestra dónde estás. */
  navigating: boolean;
};

export const useCarNav = create<CarNavState>()(() => ({ heading: 0, navigating: false }));
