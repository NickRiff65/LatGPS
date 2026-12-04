import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Battery from 'expo-battery';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { gpscontrolPost, refreshGpscontrol } from '@/services/api/gpscontrolAdapter';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';

/**
 * Prueba real (modo `gpscontrol`): mientras la app está abierta, el teléfono manda su ubicación a
 * `POST /mobile/telemetry` cada 15 s, con el token del login. En GPSCONTROL aparece en Móviles con un
 * `deviceId` fijo por instalación; si se asigna como "GPS padre" de un vehículo, ese vehículo se mueve
 * con el teléfono. Con la app cerrada no envía (eso llega con el development build).
 */

const EVERY_MS = 15_000;
const DEVICE_KEY = 'latgps.gpscontrol.deviceId';

type TelemetryState = {
  deviceId?: string;
  lastSentAt?: number;
  lastError?: string;
  sent: number;
};

/** Estado del envío, para mostrarlo en Cuenta (ID del teléfono, último envío, error). */
export const usePhoneTelemetry = create<TelemetryState>(() => ({ sent: 0 }));

async function deviceId(): Promise<string> {
  const saved = await AsyncStorage.getItem(DEVICE_KEY).catch(() => null);
  if (saved) return saved;
  const rnd = Array.from({ length: 8 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  const id = `mob-${Platform.OS === 'ios' ? 'ios' : 'and'}-${rnd}`;
  await AsyncStorage.setItem(DEVICE_KEY, id).catch(() => undefined);
  return id;
}

async function battery() {
  try {
    const [level, state] = await Promise.all([
      Battery.getBatteryLevelAsync(),
      Battery.getBatteryStateAsync(),
    ]);
    return {
      battery: level >= 0 ? Math.round(level * 100) : undefined,
      charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
    };
  } catch {
    return {};
  }
}

async function sendOnce(id: string) {
  const session = useSession.getState().session;
  if (!session) return;
  const fix = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const body = {
    deviceId: id,
    ts: new Date(fix.timestamp).toISOString(),
    lat: fix.coords.latitude,
    lng: fix.coords.longitude,
    // El GPS entrega m/s; GPSCONTROL espera km/h. Sin dato (detenido o sin señal): 0.
    speed:
      fix.coords.speed != null && fix.coords.speed >= 0
        ? Math.round(fix.coords.speed * 3.6 * 10) / 10
        : 0,
    heading:
      fix.coords.heading != null && fix.coords.heading >= 0
        ? Math.round(fix.coords.heading)
        : undefined,
    accuracy: fix.coords.accuracy ?? undefined,
    ...(await battery()),
    appVersion: Constants.expoConfig?.version ?? '1.0.0',
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
  };
  let res = await gpscontrolPost<{ message?: string | string[]; error?: string }>(
    '/mobile/telemetry',
    body,
    session.token,
  );
  // Token vencido (dura 1 hora): se renueva una vez y se reintenta.
  if (res.status === 401) {
    const fresh = await refreshGpscontrol(session);
    if (fresh) {
      await useSession.getState().signIn(fresh);
      res = await gpscontrolPost('/mobile/telemetry', body, fresh.token);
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

    const tick = async (id: string) => {
      if (busy.current || AppState.currentState !== 'active') return;
      busy.current = true;
      try {
        await sendOnce(id);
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
        toast('Activa la ubicación de LATGPS para la prueba con GPSCONTROL.', 'info');
        return;
      }
      const id = await deviceId();
      if (!alive) return;
      usePhoneTelemetry.setState({ deviceId: id });
      void tick(id);
      timer = setInterval(() => void tick(id), EVERY_MS);
    })();

    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, []);

  return null;
}
