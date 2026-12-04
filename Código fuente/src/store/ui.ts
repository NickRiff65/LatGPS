import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { GuideRate } from '@/lib/voices';

import { normalizePlan } from '@/lib/plans';
import type { Plan, SosEvent } from '@/services/api/types';

export type ThemePref = 'system' | 'light' | 'dark';
export type MapLayer = 'standard' | 'satellite' | 'hybrid';
/** Qué se ve en el mapa: todo, solo vehículos o solo la familia. */
export type MapFilter = 'all' | 'vehicles' | 'family';

/** `quiet`: avisos de la familia (zonas, batería, teléfono): discretos, sin animación. */
export type ChoiceOption = {
  label: string;
  /** `cancel`: cierra sin hacer nada. `destructive`: acción que borra o apaga algo. */
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};
export type Choice = { id: number; title: string; message?: string; options: ChoiceOption[] };

type Toast = { id: number; message: string; tone: 'success' | 'error' | 'info' | 'quiet' };
type Banner = { id: number; title: string; body: string; lat?: number; lng?: number };

/** Destino buscado (lo mínimo para volver a trazar la ruta). */
export type RecentPlace = { name: string; address?: string; lat: number; lng: number };

interface UiState {
  // Persistido (preferencias del equipo, no datos sensibles)
  themePref: ThemePref;
  onboardingSeen: boolean;
  biometricEnabled: boolean;
  mapLayer: MapLayer;
  traffic: boolean;
  mapFilter: MapFilter;
  /** Mensajes discretos con los avisos de la familia (zonas, batería, teléfono apagado). */
  familyNotices: boolean;
  selectedVehicleId?: string;
  /** Solo modo mock: cambia el plan para revisar las pantallas bloqueadas. */
  demoPlan: Plan;
  /** Voz de la guía (una del teléfono). Sin elegir: la voz en español del sistema. */
  guideVoice?: { id: string; language: string; label: string };
  /** Últimos destinos buscados para "Cómo llegar" (el más reciente primero, máximo 5). */
  recentPlaces: RecentPlace[];
  guideRate: GuideRate;

  // Efímero
  toast?: Toast;
  /** Solo web: diálogo de confirmación u opciones (en el teléfono se usa el del sistema). */
  choice?: Choice;
  banner?: Banner;
  sosOpen: boolean;
  /** SOS propio en curso: sigue activo (y enviando la ubicación) aunque se cierre la hoja. */
  activeSos?: SosEvent;
  focusPoint?: { lat: number; lng: number; at: number };
  /** Integrante tocado en el mapa: muestra su tarjeta. */
  selectedMemberId?: string;

  setThemePref: (p: ThemePref) => void;
  setOnboardingSeen: () => void;
  setBiometricEnabled: (v: boolean) => void;
  setMapLayer: (l: MapLayer) => void;
  toggleTraffic: () => void;
  setMapFilter: (f: MapFilter) => void;
  setFamilyNotices: (v: boolean) => void;
  selectMember: (id?: string) => void;
  selectVehicle: (id: string) => void;
  setDemoPlan: (p: Plan) => void;
  setGuideVoice: (v?: UiState['guideVoice']) => void;
  addRecentPlace: (p: RecentPlace) => void;
  setGuideRate: (r: GuideRate) => void;
  showToast: (message: string, tone?: Toast['tone']) => void;
  hideToast: () => void;
  setChoice: (c?: Choice) => void;
  showBanner: (b: Omit<Banner, 'id'>) => void;
  hideBanner: () => void;
  setSosOpen: (v: boolean) => void;
  /** Sube al completar los 3 segundos del botón SOS de la barra. */
  sosRequest: number;
  askSos: () => void;
  setActiveSos: (e?: SosEvent) => void;
  focusOn: (lat: number, lng: number) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      themePref: 'system',
      onboardingSeen: false,
      biometricEnabled: false,
      mapLayer: 'standard',
      traffic: false,
      mapFilter: 'all',
      familyNotices: true,
      demoPlan: 'lite',
      guideRate: 'normal',
      sosOpen: false,
      sosRequest: 0,

      setThemePref: (themePref) => set({ themePref }),
      setOnboardingSeen: () => set({ onboardingSeen: true }),
      setBiometricEnabled: (biometricEnabled) => set({ biometricEnabled }),
      setMapLayer: (mapLayer) => set({ mapLayer }),
      toggleTraffic: () => set((s) => ({ traffic: !s.traffic })),
      setMapFilter: (mapFilter) => set({ mapFilter }),
      setFamilyNotices: (familyNotices) => set({ familyNotices }),
      selectMember: (selectedMemberId) => set({ selectedMemberId }),
      selectVehicle: (selectedVehicleId) => set({ selectedVehicleId }),
      setDemoPlan: (demoPlan) => set({ demoPlan }),
      setGuideVoice: (guideVoice) => set({ guideVoice }),
      recentPlaces: [],
      addRecentPlace: (p) =>
        set((s) => ({
          recentPlaces: [
            p,
            ...s.recentPlaces.filter(
              (r) => r.name !== p.name || r.lat !== p.lat || r.lng !== p.lng,
            ),
          ].slice(0, 5),
        })),
      setGuideRate: (guideRate) => set({ guideRate }),
      showToast: (message, tone = 'success') => set({ toast: { id: Date.now(), message, tone } }),
      hideToast: () => set({ toast: undefined }),
      setChoice: (choice) => set({ choice }),
      showBanner: (b) => set({ banner: { ...b, id: Date.now() } }),
      hideBanner: () => set({ banner: undefined }),
      setSosOpen: (sosOpen) => set({ sosOpen }),
      askSos: () => set((s) => ({ sosOpen: true, sosRequest: s.sosRequest + 1 })),
      setActiveSos: (activeSos) => set({ activeSos }),
      focusOn: (lat, lng) => set({ focusPoint: { lat, lng, at: Date.now() } }),
    }),
    {
      name: 'latgps-ui',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        themePref: s.themePref,
        onboardingSeen: s.onboardingSeen,
        biometricEnabled: s.biometricEnabled,
        // mapLayer no se guarda: el mapa siempre abre en estándar; satélite e híbrido son capas opcionales.
        traffic: s.traffic,
        mapFilter: s.mapFilter,
        familyNotices: s.familyNotices,
        selectedVehicleId: s.selectedVehicleId,
        demoPlan: s.demoPlan,
        guideVoice: s.guideVoice,
        recentPlaces: s.recentPlaces,
        guideRate: s.guideRate,
      }),
      // Un plan guardado con un nombre antiguo ("alma" = Antirrobo) o desconocido se normaliza.
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<UiState>;
        return { ...current, ...s, demoPlan: normalizePlan(s.demoPlan ?? current.demoPlan) };
      },
    },
  ),
);

export const toast = (message: string, tone?: Toast['tone']) =>
  useUiStore.getState().showToast(message, tone);
