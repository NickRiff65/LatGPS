import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useUiStore } from '@/store/ui';
import { useSession } from '@/store/session';
import { engineCutName, hasFamily, normalizePlan } from '@/lib/plans';
import {
  api,
  API_MODE,
  type AlertChannels,
  type AlertRule,
  type EmergencyContact,
  type FamilyAlert,
  type FamilyControls,
  type FamilyInviteInput,
  type FamilyMember,
  type MemberPatch,
  type Geofence,
  type Position,
  type Reminder,
  type MaintenanceItem,
  type SafeZone,
} from './api';
import type { VehiclePatch } from './api/client';

export const keys = {
  vehicles: ['vehicles'] as const,
  position: (id: string) => ['position', id] as const,
  activity: (id: string, from: string, to: string) => ['activity', id, from, to] as const,
  trips: (id: string, date: string) => ['trips', id, date] as const,
  alerts: ['alerts'] as const,
  rules: (id: string) => ['rules', id] as const,
  channels: ['channels'] as const,
  geofences: (id: string) => ['geofences', id] as const,
  engine: (id: string) => ['engine', id] as const,
  commands: (id: string) => ['commands', id] as const,
  contacts: ['contacts'] as const,
  reminders: ['reminders'] as const,
  maintenance: ['maintenance'] as const,
  odometer: (id: string) => ['odometer', id] as const,
  sos: ['sos'] as const,
};

/** El plan de demo (o la empresa activa) forma parte de la clave: al cambiarlo, los vehículos se recargan. */
export function useVehicles() {
  const demoPlan = useUiStore((s) => s.demoPlan);
  const companyId = useSession((s) => s.session?.user.companyId);
  const signedIn = useSession((s) => s.status === 'signedIn');
  return useQuery({
    queryKey: [...keys.vehicles, API_MODE === 'gpscontrol' ? companyId : demoPlan],
    queryFn: api.vehicles.list,
    enabled: signedIn,
  });
}

export function useSelectedVehicle() {
  const { data: vehicles, ...rest } = useVehicles();
  const selectedId = useUiStore((s) => s.selectedVehicleId);
  const vehicle = vehicles?.find((v) => v.id === selectedId) ?? vehicles?.[0];
  return { vehicle, vehicles, ...rest };
}

export const usePosition = (id?: string) =>
  useQuery({
    queryKey: keys.position(id ?? ''),
    queryFn: () => api.vehicles.lastPosition(id!),
    enabled: !!id,
    staleTime: Infinity,
  });

/**
 * Posición en vivo con refresco adaptativo:
 * primer plano + en movimiento → 5 s · primer plano detenido → 15 s · segundo plano → pausa.
 */
export function useLivePositions(vehicleIds: string[]) {
  const qc = useQueryClient();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [moving, setMoving] = useState(true);
  const idsKey = vehicleIds.join(',');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!foreground || !idsKey) return;
    const ids = idsKey.split(',');
    return api.realtime.subscribe(
      ids,
      (p: Position) => {
        qc.setQueryData(keys.position(p.vehicleId), p);
        if (p.vehicleId === ids[0]) setMoving(p.speedKmh > 2);
      },
      { intervalMs: moving ? 5_000 : 15_000 },
    );
  }, [foreground, idsKey, moving, qc]);
}

export const useActivityDays = (id: string | undefined, from: string, to: string) =>
  useQuery({
    queryKey: keys.activity(id ?? '', from, to),
    queryFn: () => api.trips.activityDays(id!, from, to),
    enabled: !!id,
  });

export const useTrips = (id: string | undefined, date: string) =>
  useQuery({
    queryKey: keys.trips(id ?? '', date),
    queryFn: () => api.trips.list(id!, date),
    enabled: !!id,
  });

/** `refetchInterval`: quien necesita enterarse de alertas nuevas con la app abierta (batería baja). */
export const useAlerts = (refetchInterval?: number) =>
  useQuery({ queryKey: keys.alerts, queryFn: api.alerts.feed, refetchInterval });

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.alerts.markRead,
    onMutate: (ids) => {
      qc.setQueryData(keys.alerts, (old: Awaited<ReturnType<typeof api.alerts.feed>> | undefined) =>
        old?.map((a) => (ids.includes(a.id) ? { ...a, read: true } : a)),
      );
    },
  });
}

export const useRules = (id?: string) =>
  useQuery({ queryKey: keys.rules(id ?? ''), queryFn: () => api.alerts.rules(id!), enabled: !!id });

/** Guardado automático con actualización optimista: el toggle responde al instante. */
export function useSaveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.alerts.saveRule,
    onMutate: async (rule: AlertRule) => {
      const key = keys.rules(rule.vehicleId);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<AlertRule[]>(key);
      qc.setQueryData<AlertRule[]>(key, (old) =>
        old?.map((r) => (r.type === rule.type ? rule : r)),
      );
      return { prev, key };
    },
    onError: (_e, _r, ctx) => ctx && qc.setQueryData(ctx.key, ctx.prev),
  });
}

export const useChannels = () =>
  useQuery({ queryKey: keys.channels, queryFn: api.alerts.channels });

export function useSaveChannels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.alerts.saveChannels,
    onSuccess: (c: AlertChannels) => qc.setQueryData(keys.channels, c),
  });
}

export const useGeofences = (id?: string) =>
  useQuery({
    queryKey: keys.geofences(id ?? ''),
    queryFn: () => api.geofences.list(id!),
    enabled: !!id,
  });

export function useGeofenceMutations(vehicleId?: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: keys.geofences(vehicleId ?? '') });
  return {
    create: useMutation({
      mutationFn: (g: Omit<Geofence, 'id'>) => api.geofences.create(g),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({
        id,
        patch,
      }: {
        id: string;
        patch: Partial<Omit<Geofence, 'id' | 'vehicleId'>>;
      }) => api.geofences.update(id, patch),
      onMutate: ({ id, patch }) =>
        qc.setQueryData<Geofence[]>(keys.geofences(vehicleId ?? ''), (old) =>
          old?.map((g) => (g.id === id ? { ...g, ...patch } : g)),
        ),
      onSettled: invalidate,
    }),
    remove: useMutation({ mutationFn: api.geofences.remove, onSuccess: invalidate }),
  };
}

export const useEnginePin = () =>
  useQuery({ queryKey: ['engine-pin'], queryFn: api.engine.pinStatus });

export const useEngineState = (id?: string) =>
  useQuery({
    queryKey: keys.engine(id ?? ''),
    queryFn: () => api.engine.state(id!),
    enabled: !!id,
  });

export const useEngineHistory = (id?: string) =>
  useQuery({
    queryKey: keys.commands(id ?? ''),
    queryFn: () => api.engine.history(id!),
    enabled: !!id,
  });

export function useUpdateVehicle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: VehiclePatch }) =>
      api.vehicles.update(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.vehicles }),
  });
}

export const useContacts = () =>
  useQuery({ queryKey: keys.contacts, queryFn: api.account.contacts });

export function useSaveContacts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (c: EmergencyContact[]) => api.account.saveContacts(c),
    onSuccess: (c) => qc.setQueryData(keys.contacts, c),
  });
}

export const useSosHistory = () => useQuery({ queryKey: keys.sos, queryFn: api.sos.history });

export const useReminders = () =>
  useQuery({ queryKey: keys.reminders, queryFn: api.account.reminders });

export const useMaintenance = () =>
  useQuery({ queryKey: keys.maintenance, queryFn: api.account.maintenance });

/** Odómetro del vehículo (se refresca cada minuto mientras se mira). */
export const useOdometer = (id?: string) =>
  useQuery({
    queryKey: keys.odometer(id ?? ''),
    queryFn: () => api.vehicles.odometer(id!),
    enabled: !!id,
    refetchInterval: 60_000,
  });

export function useMaintenanceMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: keys.maintenance });
  return {
    save: useMutation({
      mutationFn: (m: MaintenanceItem) => api.account.saveMaintenance(m),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: api.account.removeMaintenance, onSuccess: invalidate }),
  };
}

export function useReminderMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: keys.reminders });
  return {
    save: useMutation({
      mutationFn: (r: Reminder) => api.account.saveReminder(r),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: api.account.removeReminder, onSuccess: invalidate }),
  };
}

/* ---------- Familia ---------- */

export const familyKeys = {
  members: ['family', 'members'] as const,
  positions: ['family', 'positions'] as const,
  zones: ['family', 'zones'] as const,
  alerts: ['family', 'alerts'] as const,
  checkIn: (id: string) => ['family', 'check-in', id] as const,
};

/** Plan de la cuenta. En modo mock sale del selector de demo (Cuenta › Ver plan). */
export function useCurrentPlan() {
  const demoPlan = useUiStore((s) => s.demoPlan);
  const userPlan = useSession((s) => s.session?.user.plan);
  return normalizePlan(API_MODE === 'mock' || !userPlan ? demoPlan : userPlan);
}

/**
 * La familia va en todos los planes. Un integrante invitado también entra, aunque su rol no sea el titular.
 */
export function useFamilyEnabled() {
  const plan = useCurrentPlan();
  const isMember = useSession((s) => s.session?.user.role === 'member');
  return isMember || hasFamily(plan);
}

/** Con sesión iniciada y la familia incluida en el plan. */
function useFamilyQueriesOn() {
  const signedIn = useSession((s) => s.status === 'signedIn');
  const enabled = useFamilyEnabled();
  return signedIn && enabled;
}

/** Integrantes: solo con sesión iniciada y un plan con familia. */
export function useFamilyMembers() {
  const on = useFamilyQueriesOn();
  return useQuery({
    queryKey: familyKeys.members,
    queryFn: api.family.members,
    enabled: on,
    refetchInterval: API_MODE === 'gpscontrol' ? 10_000 : undefined,
    staleTime: API_MODE === 'gpscontrol' ? 0 : undefined,
  });
}

/**
 * Ubicación de toda la familia: cada 10 s con la app en primer plano (TanStack Query pausa el
 * intervalo en segundo plano). Los teléfonos de la familia reportan con su propio ritmo.
 */
export function useFamilyPositions() {
  const on = useFamilyQueriesOn();
  return useQuery({
    queryKey: familyKeys.positions,
    queryFn: api.family.positions,
    enabled: on,
    refetchInterval: 10_000,
    staleTime: API_MODE === 'gpscontrol' ? 0 : 5_000,
  });
}

export function useSafeZones() {
  const on = useFamilyQueriesOn();
  return useQuery({ queryKey: familyKeys.zones, queryFn: api.family.safeZones, enabled: on });
}

/** Alertas de la familia: cada 8 s, para que un SOS de un integrante aparezca rápido. */
export function useFamilyAlerts() {
  const on = useFamilyQueriesOn();
  return useQuery({
    queryKey: familyKeys.alerts,
    queryFn: api.family.alerts,
    enabled: on,
    refetchInterval: 8_000,
  });
}

export function useMarkFamilyAlerts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api.family.markAlertsRead(ids),
    onSettled: () => qc.invalidateQueries({ queryKey: familyKeys.alerts }),
  });
}

export function useHandleFamilyAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.family.handleAlert,
    onMutate: (id: string) =>
      qc.setQueryData<FamilyAlert[]>(familyKeys.alerts, (old) =>
        old?.map((a) => (a.id === id ? { ...a, active: false, handledBy: 'Tú' } : a)),
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: familyKeys.alerts }),
  });
}

export function useUpdateControls() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, controls }: { id: string; controls: FamilyControls }) =>
      api.family.updateControls(id, controls),
    onMutate: ({ id, controls }) =>
      qc.setQueryData<FamilyMember[]>(familyKeys.members, (old) =>
        old?.map((m) => (m.id === id ? { ...m, controls } : m)),
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: familyKeys.members }),
  });
}

/** Consulta "¿Estás bien?": se revisa cada 2 s mientras esté pendiente. */
export const useCheckIn = (id?: string) =>
  useQuery({
    queryKey: familyKeys.checkIn(id ?? ''),
    queryFn: () => api.family.checkIn(id!),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.status === 'pending' || !q.state.data ? 2_000 : false),
  });

/* ---------- Invitaciones y modo integrante ---------- */

export const memberKeys = {
  invites: ['family', 'invites'] as const,
  myCheckIns: ['me', 'check-ins'] as const,
  myOnTheWay: ['me', 'on-the-way'] as const,
  me: ['me', 'family-member'] as const,
};

export function useInvites() {
  const on = useFamilyQueriesOn();
  return useQuery({ queryKey: memberKeys.invites, queryFn: api.family.invites, enabled: on });
}

export function useInviteMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: memberKeys.invites });
  return {
    create: useMutation({
      mutationFn: (i: FamilyInviteInput) => api.family.createInvite(i),
      onSuccess: invalidate,
    }),
    cancel: useMutation({ mutationFn: api.family.cancelInvite, onSuccess: invalidate }),
  };
}

/** Integrante: "¿Estás bien?" pendientes (cada 8 s, para responder rápido). */
export const useMyCheckIns = () =>
  useQuery({
    queryKey: memberKeys.myCheckIns,
    queryFn: api.family.myCheckIns,
    refetchInterval: 8_000,
  });

/** Integrante: quién viene a buscarlo ("Voy en camino") y a qué hora llega (cada 15 s). */
export const useMyOnTheWay = () =>
  useQuery({
    queryKey: memberKeys.myOnTheWay,
    queryFn: api.family.myOnTheWay,
    refetchInterval: 15_000,
  });

export const useMyMember = () => useQuery({ queryKey: memberKeys.me, queryFn: api.family.me });

/** Crear, editar y borrar zonas seguras de la familia (refresca zonas, ubicaciones y avisos). */
export function useZoneMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: familyKeys.zones });
    void qc.invalidateQueries({ queryKey: familyKeys.positions });
  };
  return {
    create: useMutation({
      mutationFn: (z: Omit<SafeZone, 'id'>) => api.family.createZone(z),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Partial<Omit<SafeZone, 'id'>> }) =>
        api.family.updateZone(id, patch),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: api.family.removeZone, onSuccess: invalidate }),
  };
}

/** Administradores y quitar integrantes (refresca la familia y sus ubicaciones). */
export function useMemberAdminMutations() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: familyKeys.members });
    void qc.invalidateQueries({ queryKey: familyKeys.positions });
    void qc.invalidateQueries({ queryKey: familyKeys.zones });
  };
  return {
    setAdmin: useMutation({
      mutationFn: ({ id, admin }: { id: string; admin: boolean }) => api.family.setAdmin(id, admin),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: api.family.removeMember, onSuccess: invalidate }),
  };
}

/** Editar nombre, teléfono y ficha de un integrante (actualiza la lista al instante). */
export function useUpdateMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: MemberPatch }) =>
      api.family.updateMember(id, patch),
    onSuccess: (m) => {
      qc.setQueryData<FamilyMember[]>(familyKeys.members, (old) =>
        old?.map((x) => (x.id === m.id ? m : x)),
      );
      void qc.invalidateQueries({ queryKey: familyKeys.members });
    },
  });
}

/** Búsqueda de lugares para ubicar una zona: desde 3 letras; el texto llega ya con espera (debounce). */
export function usePlaceSearch(query: string) {
  const country = useSession((s) => s.session?.user.country ?? 'CL');
  const q = query.trim();
  return useQuery({
    queryKey: ['places', country, q.toLowerCase()],
    queryFn: () => api.places.search(q, country),
    enabled: q.length >= 3,
    staleTime: 10 * 60_000,
    retry: false,
  });
}

/** "Bloqueo seguro" (Antirrobo) o "Corta corriente" (Basic y Lite), con su versión en minúscula. */
export const useEngineCutName = () => engineCutName(useCurrentPlan());

/** "Avísame si no llega" y "Voy a…": se revisan cada 15 s para mostrar "llegó" o "aún no llega". */
export function useArrivalWatches() {
  const on = useFamilyQueriesOn();
  return useQuery({
    queryKey: ['family', 'arrival-watches'],
    queryFn: api.family.arrivalWatches,
    enabled: on,
    refetchInterval: 15_000,
  });
}

export function useArrivalWatchMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['family', 'arrival-watches'] });
    void qc.invalidateQueries({ queryKey: familyKeys.alerts });
  };
  return {
    create: useMutation({ mutationFn: api.family.createArrivalWatch, onSuccess: refresh }),
    cancel: useMutation({ mutationFn: api.family.cancelArrivalWatch, onSuccess: refresh }),
  };
}
