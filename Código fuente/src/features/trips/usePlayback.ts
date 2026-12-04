import { useCallback, useEffect, useState } from 'react';

import { bearing, lerp } from '@/lib/geo';
import type { Trip } from '@/services/api/types';

export const RATES = [1, 2, 4, 8] as const;
export type Rate = (typeof RATES)[number];

/**
 * A 1x, cada segundo de reproducción equivale a 10 segundos reales: un viaje de 5 min dura 30 s y se alcanza
 * a seguir el auto por las calles. 2x, 4x y 8x lo aceleran (8x: 80 s reales por segundo).
 */
const BASE_SPEEDUP = 10;

export type PlaybackFrame = { latitude: number; longitude: number; heading: number; speedKmh: number; time: number };

function frameAt(trip: Trip, time: number): PlaybackFrame {
  const ts = trip.pathTimes;
  let lo = 0;
  let hi = ts.length - 1;
  if (time <= ts[0]) lo = hi = 0;
  else if (time >= ts[hi]) lo = hi;
  else {
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ts[mid] <= time) lo = mid;
      else hi = mid;
    }
  }
  const a = trip.path[lo];
  const b = trip.path[hi];
  const span = ts[hi] - ts[lo];
  const raw = hi === lo || !Number.isFinite(span) || span === 0 ? 0 : (time - ts[lo]) / span;
  const f = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0;
  const next = trip.path[Math.min(trip.path.length - 1, lo + 1)];
  return {
    latitude: lerp(a[0], b[0], f),
    longitude: lerp(a[1], b[1], f),
    heading: bearing(a, next[0] === a[0] && next[1] === a[1] ? b : next),
    speedKmh: lerp(trip.pathSpeeds[lo], trip.pathSpeeds[hi], f),
    time,
  };
}

/** Reproductor de recorrido: play/pausa, 1x–8x y línea de tiempo arrastrable. */
export function usePlayback(trip: Trip | undefined) {
  // El estado recuerda a qué viaje pertenece: al cambiar de viaje vuelve al inicio, en pausa.
  const [s, setS] = useState<{ id?: string; time: number; playing: boolean }>({ time: 0, playing: false });
  const [rate, setRate] = useState<Rate>(1);

  const start = trip?.pathTimes[0] ?? 0;
  const end = trip?.pathTimes[trip.pathTimes.length - 1] ?? 0;
  const fresh = s.id !== trip?.id;
  const time = fresh ? start : s.time;
  const playing = !fresh && s.playing;

  useEffect(() => {
    if (!playing || !trip) return;
    let last = Date.now();
    let raf = 0;
    const step = () => {
      const now = Date.now();
      const dt = (now - last) * BASE_SPEEDUP * rate;
      last = now;
      // Al llegar al final, playing pasa a false y la limpieza del efecto corta el bucle.
      setS((prev) => {
        const base = Number.isFinite(prev.time) ? prev.time : start;
        const next = Math.min(end, base + dt);
        if (!Number.isFinite(next)) return { ...prev, time: start, playing: false };
        return { ...prev, time: next, playing: next < end };
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, rate, trip, end, start]);

  const toggle = useCallback(() => {
    if (!trip) return;
    const origin = Number.isFinite(time) ? time : start;
    const restart = !playing && origin >= end;
    setS({ id: trip.id, time: restart ? start : origin, playing: !playing });
  }, [trip, playing, time, start, end]);

  const seek = useCallback(
    (frac: number) => {
      if (!trip || !Number.isFinite(frac) || !(end > start)) return;
      const clamped = Math.max(0, Math.min(1, frac));
      setS({ id: trip.id, time: start + (end - start) * clamped, playing: false });
    },
    [trip, start, end],
  );

  const span = end - start;
  const progress =
    span > 0 && Number.isFinite(time) ? Math.max(0, Math.min(1, (time - start) / span)) : 0;

  return {
    frame: trip ? frameAt(trip, Number.isFinite(time) ? time : start) : undefined,
    progress,
    playing,
    rate,
    setRate,
    toggle,
    seek,
    pause: () => setS((prev) => ({ ...prev, playing: false })),
  };
}
