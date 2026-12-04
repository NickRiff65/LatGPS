import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { gpscontrolPost, refreshGpscontrol } from '@/services/api/gpscontrolAdapter';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';

/**
 * Con la sesión del portal abierta, el teléfono manda su ubicación cada 15 s:
 * `POST /mobile/client-user-position` `{ lat, lng, ts, batteryPct? }` y `Authorization: Bearer`.
 * `batteryPct` es un entero de 0 a 100. Si el teléfono no lo informa, no se manda y el portal conserva el anterior.
 * Solo con la app en primer plano.
 */

const EVERY_MS = 15_000;
const DEVICE_KEY = 'latgps.gpscontrol.deviceId';

type TelemetryState = {
  deviceId?: string;
  lastSentAt?: number;
  lastError?: string;
  sent: number;
};

/** Estado del envío, para mostrarlo en Cuenta (último envío o el error del portal). */
export const usePhoneTelemetry = create<TelemetryState>(() => ({ sent: 0 }));

async function deviceId(): Promise<string> {
  const saved = await AsyncStorage.getItem(DEVICE_KEY).catch(() => null);
  if (saved) return saved;
  const rnd = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const id = `mob-${Platform.OS === 'ios' ? 'ios' : 'and'}-${rnd}`;
  await AsyncStorage.setItem(DEVICE_KEY, id).catch(() => undefined);
  return id;
}

async function batteryPct(): Promise<number | undefined> {
  try {
    const level = await Battery.getBatteryLevelAsync();
    if (typeof level !== 'number' || !Number.isFinite(level) || level < 0) return undefined;
    return Math.max(0, Math.min(100, Math.round(level * 100)));
  } catch {
    return undefined;
  }
}

async function sendOnce() {
  const session = useSession.getState().session;
  if (!session) return;
  const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const pct = await batteryPct();
  const body = {
    lat: fix.coords.latitude,
    lng: fix.coords.longitude,
    ts: new Date(fix.timestamp).toISOString(),
    ...(pct != null ? { batteryPct: pct } : {}),
  };
  let res = await gpscontrolPost<{ message?: string | string[]; error?: string }>(
    '/mobile/client-user-position',
    body,
    session.token,
  );
  // Token vencido (dura unos minutos): se renueva una vez y se reintenta.
  if (res.status === 401) {
    const fresh = await refreshGpscontrol(session);
    if (fresh) {
      await useSession.getState().signIn(fresh);
      res = await gpscontrolPost('/mobile/client-user-position', body, fresh.token);
    }
  }
  if (res.status >= 200 && res.status < 300) {
    const first = usePhoneTelemetry.getState().sent === 0;
    usePhoneTelemetry.setState((s) => ({
      lastSentAt: Date.now(),
      lastError: undefined,
      sent: s.sent + 1,
    }));
    if (first) toast('Tu teléfono ya envía su ubicación a GPSCONTROL');
    return;
  }
  const m = res.data?.message;
  const detail = res.data?.error ?? (Array.isArray(m) ? m[0] : m);
  const error = `GPSCONTROL respondió ${res.status}${detail ? `: ${detail}` : ''}`;
  // Avisa solo cuando cambia el error, para no repetir el mismo aviso cada 15 s.
  if (usePhoneTelemetry.getState().lastError !== error) toast(error, 'error');
  usePhoneTelemetry.setState({ lastError: error });
}

/** Se monta en la raíz con la sesión iniciada (solo modo `gpscontrol`). No dibuja nada. */
export function PhoneTelemetry() {
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | undefined;

    const tick = async () => {
      if (busy.current || AppState.currentState !== 'active') return;
      busy.current = true;
      try {
        await sendOnce();
      } catch (e) {
        const error = e instanceof Error ? e.message : 'No pudimos enviar la ubicación.';
        if (usePhoneTelemetry.getState().lastError !== error) toast(error, 'error');
        usePhoneTelemetry.setState({ lastError: error });
      } finally {
        busy.current = false;
      }
    };

    void (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!alive) return;
      if (status !== 'granted') {
        usePhoneTelemetry.setState({ lastError: 'Sin permiso de ubicación' });
        toast('Activa la ubicación de LATGPS para enviar tu posición al portal.', 'info');
        return;
      }
      const id = await deviceId();
      if (!alive) return;
      usePhoneTelemetry.setState({ deviceId: id });
      void tick();
      timer = setInterval(() => void tick(), EVERY_MS);
    })();

    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, []);

  return null;
}
