import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { lerp, lerpAngle } from '@/lib/geo';

export type Pose = { latitude: number; longitude: number; heading: number };

/**
 * Interpola la posición y el rumbo del marcador entre dos lecturas del GPS, en línea recta y con
 * duración igual al intervalo de actualización: el auto se desliza, nunca salta.
 * (Las coordenadas de un Marker nativo solo se pueden cambiar desde JS; el halo sí corre en el UI thread.)
 */
export function useInterpolatedPosition(target: Pose | undefined, durationMs: number, frameMs = 0) {
  const reduce = useReducedMotion();
  const [pose, setPose] = useState<Pose | undefined>(target);
  const from = useRef<Pose | undefined>(target);
  const current = useRef<Pose | undefined>(target);
  const raf = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!target) return;
    if (!current.current || reduce) {
      current.current = target;
      setPose(target);
      return;
    }
    from.current = current.current;
    const start = Date.now();
    let last = 0;
    let finished = false;
    let frames = 0;
    const step = () => {
      frames++;
      const now = Date.now();
      const t = Math.min(1, (now - start) / durationMs);
      // frameMs limita cuántas veces por segundo se actualiza (las figuras del mapa son más caras que una vista).
      if (t < 1 && now - last < frameMs) {
        raf.current = requestAnimationFrame(step);
        return;
      }
      last = now;
      const f = from.current!;
      const next = {
        latitude: lerp(f.latitude, target.latitude, t),
        longitude: lerp(f.longitude, target.longitude, t),
        heading: lerpAngle(f.heading, target.heading, Math.min(1, t * 2)),
      };
      current.current = next;
      setPose(next);
      if (t < 1) raf.current = requestAnimationFrame(step);
      else finished = true;
    };
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(step);
    // Respaldo: si no corre ningún cuadro (app en segundo plano, pestaña oculta), salta a la posición nueva.
    const snap = setTimeout(
      () => {
        if (finished || frames > 0) return;
        if (raf.current) cancelAnimationFrame(raf.current);
        current.current = target;
        setPose(target);
      },
      Math.min(300, durationMs),
    );
    return () => {
      clearTimeout(snap);
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [target?.latitude, target?.longitude, target?.heading, durationMs, frameMs, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  return pose;
}
