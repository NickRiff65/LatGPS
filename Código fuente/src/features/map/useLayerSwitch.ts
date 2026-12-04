import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Platform } from 'react-native';
import type MapView from 'react-native-maps';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { MapLayer } from '@/store/ui';

/**
 * Cambio de capa del mapa (estándar ↔ satélite) sin destello blanco.
 *
 * El mapa nativo se pinta en blanco mientras baja las teselas de la nueva capa. Para taparlo:
 * 1. Se toma una foto del mapa actual (takeSnapshot) y se pone encima.
 * 2. Solo cuando la foto YA se ve (onLoad de la imagen), se cambia la capa debajo.
 * 3. La foto se desvanece cuando el mapa terminó de cargar: en Android avisa con onMapLoaded; en
 *    iOS (Apple Maps) la librería no avisa, así que se espera un margen fijo.
 * Si la foto falla, el velo es un color plano. Con "Reducir movimiento" se cambia directo.
 */
const SNAPSHOT_TIMEOUT_MS = 700;
/** Si la imagen no avisa que cargó, se cambia igual tras este tiempo. */
const IMAGE_TIMEOUT_MS = 400;
/** iOS no avisa cuándo terminan de cargar las teselas: margen fijo antes de desvanecer. */
const IOS_HOLD_MS = 1100;
/** Android avisa con onMapLoaded; este es el máximo por si no llega. */
const ANDROID_MAX_HOLD_MS = 2000;
/** Pequeño margen tras onMapLoaded para que las teselas se terminen de pintar. */
const AFTER_LOADED_MS = 150;
const FADE_MS = 350;

export type LayerVeil = { uri?: string; color: string };

export function useLayerSwitch(
  map: RefObject<MapView | null>,
  current: MapLayer,
  setLayer: (l: MapLayer) => void,
  /** Color del velo si la foto falla (el del mapa actual). */
  fallbackColor: string,
) {
  const reduceMotion = useReducedMotion();
  const [veil, setVeil] = useState<LayerVeil | null>(null);
  const opacity = useSharedValue(0);
  const veilStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const pending = useRef<MapLayer | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const fadeOut = useCallback(() => {
    clearTimers();
    opacity.set(
      withTiming(0, { duration: FADE_MS }, (done) => {
        if (done) scheduleOnRN(setVeil, null);
      }),
    );
  }, [opacity]);

  /** Cambia la capa debajo del velo (una sola vez) y programa su salida. */
  const commit = useCallback(() => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    clearTimers();
    setLayer(next);
    timers.current.push(setTimeout(fadeOut, Platform.OS === 'android' ? ANDROID_MAX_HOLD_MS : IOS_HOLD_MS));
  }, [setLayer, fadeOut]);

  const change = useCallback(
    async (next: MapLayer) => {
      if (next === current || pending.current) return;
      if (reduceMotion) return setLayer(next);
      const uri = await Promise.race([
        map.current?.takeSnapshot({ format: 'jpg', quality: 0.85, result: 'file' }).catch(() => undefined),
        new Promise<undefined>((r) => setTimeout(() => r(undefined), SNAPSHOT_TIMEOUT_MS)),
      ]);
      pending.current = next;
      opacity.set(1);
      setVeil({ uri, color: fallbackColor });
      // Sin foto, el velo de color se ve de inmediato: se puede cambiar ya. Con foto, se espera su onLoad.
      if (!uri) commit();
      else timers.current.push(setTimeout(commit, IMAGE_TIMEOUT_MS));
    },
    [current, reduceMotion, setLayer, map, opacity, fallbackColor, commit],
  );

  /** Para el onLoad de la imagen del velo. */
  const onVeilShown = commit;

  /** Para el onMapLoaded del MapView (solo Android lo emite con Apple Maps desactivado). */
  const onMapLoaded = useCallback(() => {
    if (!veil || pending.current) return;
    clearTimers();
    timers.current.push(setTimeout(fadeOut, AFTER_LOADED_MS));
  }, [veil, fadeOut]);

  return { change, veil, veilStyle, onVeilShown, onMapLoaded };
}
