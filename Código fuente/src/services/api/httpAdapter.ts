import { Platform } from 'react-native';

import { getToken, useSession } from '@/store/session';
import { ApiError, type ApiClient, type PhotoFile } from './client';
import type {
  AccountDeletionRequest,
  ArrivalWatch,
  AlertChannels,
  AlertItem,
  AlertRule,
  CheckIn,
  EmergencyContact,
  EngineCommand,
  EngineCutState,
  EnginePinStatus,
  FamilyAlert,
  FamilyMember,
  FamilyInvite,
  InvitePreview,
  Geofence,
  MemberPosition,
  Position,
  Reminder,
  MaintenanceItem,
  Odometer,
  SafeZone,
  Session,
  OnTheWay,
  PlaceResult,
  RouteResult,
  ShareLink,
  SosEvent,
  Trip,
  User,
  Vehicle,
} from './types';

/**
 * Adaptador para el backend real (hoy panel.latgps.cl / GPSCONTROL).
 * Ningún endpoint está confirmado: las rutas de abajo son la propuesta documentada en el README.
 * Activar con EXPO_PUBLIC_API_MODE=http y EXPO_PUBLIC_API_URL.
 */

const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';
const WS = process.env.EXPO_PUBLIC_WS_URL ?? '';

// Fuera de desarrollo, solo conexiones cifradas: un build de producción con http:// o ws:// no arranca.
if (!__DEV__) {
  if (BASE && !BASE.startsWith('https://'))
    throw new Error('EXPO_PUBLIC_API_URL debe usar https:// en producción.');
  if (WS && !WS.startsWith('wss://'))
    throw new Error('EXPO_PUBLIC_WS_URL debe usar wss:// en producción.');
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('No pudimos conectarnos. Revisa tu conexión.', 'network');
  }
  if (res.status === 401) {
    await useSession.getState().signOut();
    throw new ApiError('Tu sesión expiró. Vuelve a ingresar.', 'unauthorized');
  }
  if (res.status === 404) throw new ApiError('No encontrado', 'not_found');
  if (!res.ok) {
    const msg = await res
      .json()
      .then((j: { message?: string }) => j.message)
      .catch(() => undefined);
    throw new ApiError(
      msg ?? 'Algo salió mal. Inténtalo de nuevo.',
      res.status === 422 ? 'rejected' : 'unknown',
    );
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const get = <T>(p: string) => request<T>('GET', p);
const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b);
const put = <T>(p: string, b?: unknown) => request<T>('PUT', p, b);
const patch = <T>(p: string, b?: unknown) => request<T>('PATCH', p, b);
const del = (p: string) => request<void>('DELETE', p);
const q = encodeURIComponent;

/**
 * Tiempo real: WebSocket con reconexión; si no conecta, polling al endpoint de última posición.
 * Al abrir, el cliente envía { type: "auth", token } y luego { type: "subscribe", vehicleIds }.
 * El token no va en la URL: las URL quedan en los registros de servidores y proxies.
 * Mensaje esperado del servidor: { type: "position", data: Position }.
 */
function subscribe(vehicleIds: string[], onPosition: (p: Position) => void, intervalMs: number) {
  let ws: WebSocket | undefined;
  let poll: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let attempts = 0;

  const startPolling = () => {
    if (poll) return;
    const tick = () =>
      vehicleIds.forEach((id) =>
        get<Position>(`/vehicles/${q(id)}/position`)
          .then(onPosition)
          .catch(() => undefined),
      );
    tick();
    poll = setInterval(tick, intervalMs);
  };
  const stopPolling = () => {
    if (poll) clearInterval(poll);
    poll = undefined;
  };

  const connect = () => {
    if (!WS || closed) return startPolling();
    ws = new WebSocket(WS);
    ws.onopen = () => {
      attempts = 0;
      stopPolling();
      ws?.send(JSON.stringify({ type: 'auth', token: getToken() ?? '' }));
      ws?.send(JSON.stringify({ type: 'subscribe', vehicleIds }));
    };
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(String(e.data)) as { type: string; data: Position };
        if (msg.type === 'position') onPosition(msg.data);
      } catch {
        // Mensaje inválido: lo ignoramos.
      }
    };
    ws.onclose = () => {
      if (closed) return;
      startPolling();
      attempts += 1;
      retry = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempts));
    };
  };

  connect();
  return () => {
    closed = true;
    stopPolling();
    if (retry) clearTimeout(retry);
    ws?.close();
  };
}

/** POST multipart /vehicles/:id/photo con el campo `photo`. En web la foto llega como blob: hay que leerla. */
async function uploadVehiclePhoto(id: string, photo: PhotoFile): Promise<Vehicle> {
  const name = photo.fileName ?? 'vehiculo.jpg';
  const type = photo.mimeType ?? 'image/jpeg';
  const form = new FormData();
  if (Platform.OS === 'web') {
    form.append('photo', await (await fetch(photo.uri)).blob(), name);
  } else {
    // React Native acepta { uri, name, type } como archivo en FormData.
    form.append('photo', { uri: photo.uri, name, type } as unknown as Blob);
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}/vehicles/${q(id)}/photo`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: form,
    });
  } catch {
    throw new ApiError('No pudimos conectarnos. Revisa tu conexión.', 'network');
  }
  if (!res.ok)
    throw new ApiError(
      'No pudimos subir la foto. Inténtalo de nuevo.',
      res.status === 422 ? 'rejected' : 'unknown',
    );
  return (await res.json()) as Vehicle;
}

export const httpApi: ApiClient = {
  auth: {
    login: (email, password) => post<Session>('/auth/login', { email, password }),
    requestPasswordReset: (email) => post<void>('/auth/password-reset', { email }),
    me: () => get<User>('/me'),
    logout: () => post<void>('/auth/logout'),
  },
  vehicles: {
    list: () => get<Vehicle[]>('/vehicles'),
    update: (id, body) => patch<Vehicle>(`/vehicles/${q(id)}`, body),
    lastPosition: (id) => get<Position>(`/vehicles/${q(id)}/position`),
    uploadPhoto: (id, photo) => uploadVehiclePhoto(id, photo),
    removePhoto: (id) => request<Vehicle>('DELETE', `/vehicles/${q(id)}/photo`),
    odometer: (id) => get<Odometer>(`/vehicles/${q(id)}/odometer`),
  },
  realtime: {
    subscribe: (ids, cb, { intervalMs }) => subscribe(ids, cb, intervalMs),
  },
  trips: {
    activityDays: (id, from, to) =>
      get<string[]>(`/vehicles/${q(id)}/activity-days?from=${from}&to=${to}`),
    list: (id, date) => get<Trip[]>(`/vehicles/${q(id)}/trips?date=${date}`),
  },
  alerts: {
    feed: () => get<AlertItem[]>('/alerts?limit=100'),
    markRead: (ids) => post<void>('/alerts/read', { ids }),
    rules: (id) => get<AlertRule[]>(`/vehicles/${q(id)}/alert-rules`),
    saveRule: (rule) =>
      put<AlertRule>(`/vehicles/${q(rule.vehicleId)}/alert-rules/${rule.type}`, rule),
    channels: () => get<AlertChannels>('/me/alert-channels'),
    saveChannels: (c) => put<AlertChannels>('/me/alert-channels', c),
  },
  geofences: {
    list: (id) => get<Geofence[]>(`/vehicles/${q(id)}/geofences`),
    create: (g) => post<Geofence>(`/vehicles/${q(g.vehicleId)}/geofences`, g),
    update: (id, body) => patch<Geofence>(`/geofences/${q(id)}`, body),
    remove: (id) => del(`/geofences/${q(id)}`),
  },
  engine: {
    state: (id) => get<EngineCutState>(`/vehicles/${q(id)}/engine`),
    send: (id, action, pin) =>
      post<EngineCommand>(`/vehicles/${q(id)}/engine/commands`, { action, pin }),
    pinStatus: () => get<EnginePinStatus>('/me/engine-pin'),
    setPin: (input) => put<EnginePinStatus>('/me/engine-pin', input),
    removePin: (input) => post<EnginePinStatus>('/me/engine-pin/remove', input),
    command: (id) => get<EngineCommand>(`/engine/commands/${q(id)}`),
    history: (id) => get<EngineCommand[]>(`/vehicles/${q(id)}/engine/commands`),
  },
  share: {
    createLink: (id, minutes) => post<ShareLink>(`/vehicles/${q(id)}/share-links`, { minutes }),
  },
  places: {
    // El servidor consulta el proveedor de mapas (Google Places o similar): la clave nunca va en la app.
    search: (query, country) =>
      get<PlaceResult[]>(`/places/search?q=${q(query)}&country=${q(country)}`),
  },
  routes: {
    // El servidor consulta Google Directions o Mapbox con su clave y devuelve los pasos ya en español.
    directions: (from, to, mode = 'driving') =>
      get<RouteResult>(
        `/routes?from=${from.lat},${from.lng}&to=${to.lat},${to.lng}&mode=${q(mode)}`,
      ),
  },
  sos: {
    trigger: (input) => post<SosEvent>('/me/sos', input),
    ping: (id, phone) => post<SosEvent>(`/sos/${q(id)}/location`, { phone }),
    cancel: (id) => post<SosEvent>(`/sos/${q(id)}/cancel`, {}),
    history: () => get<SosEvent[]>('/me/sos'),
  },
  family: {
    members: () => get<FamilyMember[]>('/family/members'),
    updateControls: (id, controls) =>
      put<FamilyMember>(`/family/members/${q(id)}/controls`, controls),
    setAdmin: (id, admin) => put<FamilyMember>(`/family/members/${q(id)}/admin`, { admin }),
    removeMember: (id) => del(`/family/members/${q(id)}`),
    updateMember: (id, body) => patch<FamilyMember>(`/family/members/${q(id)}`, body),
    positions: () => get<MemberPosition[]>('/family/positions'),
    safeZones: () => get<SafeZone[]>('/family/safe-zones'),
    createZone: (input) => post<SafeZone>('/family/safe-zones', input),
    updateZone: (id, body) => patch<SafeZone>(`/family/safe-zones/${q(id)}`, body),
    removeZone: (id) => del(`/family/safe-zones/${q(id)}`),
    alerts: () => get<FamilyAlert[]>('/family/alerts?limit=50'),
    handleAlert: (id) => post<FamilyAlert>(`/family/alerts/${q(id)}/handle`, {}),
    markAlertsRead: (ids) =>
      post<void>('/family/inbox/read', ids?.length ? { ids: ids.map((id) => (/^\d+$/.test(id) ? Number(id) : id)) } : {}),
    // Un integrante ve y crea solo las suyas ("Voy a…"): /me/arrival-watches.
    arrivalWatches: () => get<ArrivalWatch[]>('/family/arrival-watches'),
    createArrivalWatch: (input) =>
      input.memberId
        ? post<ArrivalWatch>('/family/arrival-watches', input)
        : post<ArrivalWatch>('/me/arrival-watches', input),
    cancelArrivalWatch: (id) => del(`/family/arrival-watches/${q(id)}`),
    startOnTheWay: (memberId, eta) =>
      post<OnTheWay>(`/family/members/${q(memberId)}/on-the-way`, { eta }),
    updateOnTheWay: (id, eta) => patch<OnTheWay>(`/family/on-the-way/${q(id)}`, { eta }),
    endOnTheWay: (id, status) => post<void>(`/family/on-the-way/${q(id)}/end`, { status }),
    requestCheckIn: (id) => post<CheckIn>(`/family/members/${q(id)}/check-ins`, {}),
    checkIn: (id) => get<CheckIn>(`/family/check-ins/${q(id)}`),
    createInvite: (input) => post<FamilyInvite>('/family/invites', input),
    invites: () => get<FamilyInvite[]>('/family/invites'),
    cancelInvite: (id) => del(`/family/invites/${q(id)}`),
    previewInvite: (code) =>
      get<InvitePreview>(`/family/invites/code/${q(code.trim().toUpperCase())}`),
    joinFamily: (input) =>
      post<Session>('/family/join', { ...input, code: input.code.trim().toUpperCase() }),
    reportPosition: (report) => post<void>('/me/position', report),
    setSharingPaused: (paused) => put<void>('/me/sharing', { paused }),
    myCheckIns: () => get<CheckIn[]>('/me/check-ins?status=pending'),
    myOnTheWay: () => get<OnTheWay[]>('/me/on-the-way'),
    answerCheckIn: (id, status) => post<CheckIn>(`/me/check-ins/${q(id)}/answer`, { status }),
    me: () => get<FamilyMember>('/me/family-member'),
  },
  account: {
    updateProfile: (body) => patch<User>('/me', body),
    requestDeletion: () => post<AccountDeletionRequest>('/me/deletion-request'),
    acceptTerms: (version) => post<User>('/me/terms-acceptance', { version }),
    contacts: () => get<EmergencyContact[]>('/me/emergency-contacts'),
    saveContacts: (c) => put<EmergencyContact[]>('/me/emergency-contacts', c),
    reminders: () => get<Reminder[]>('/me/reminders'),
    saveReminder: (r) => put<Reminder>(`/me/reminders/${q(r.id)}`, r),
    removeReminder: (id) => del(`/me/reminders/${q(id)}`),
    maintenance: () => get<MaintenanceItem[]>('/me/maintenance'),
    saveMaintenance: (m) => put<MaintenanceItem>(`/me/maintenance/${q(m.id)}`, m),
    removeMaintenance: (id) => del(`/me/maintenance/${q(id)}`),
  },
  push: {
    registerToken: (token, platform) => post<void>('/me/push-tokens', { token, platform }),
  },
};
