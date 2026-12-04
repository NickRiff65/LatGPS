import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { Session } from '@/services/api/types';

const KEY = 'latgps.session';

/**
 * Llavero del sistema (Keychain / Keystore). En web no existe: la versión de navegador (solo para
 * revisar la app en el computador) guarda la sesión de prueba en localStorage.
 */
const store =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
        setItemAsync: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
        deleteItemAsync: async (k: string) => globalThis.localStorage?.removeItem(k),
      }
    : SecureStore;

type Status = 'loading' | 'signedOut' | 'signedIn';

interface SessionState {
  status: Status;
  session?: Session;
  /** Hay una sesión guardada pero bloqueada hasta pasar Face ID / huella. */
  locked: boolean;
  hydrate: (requireBiometric: boolean) => Promise<void>;
  signIn: (s: Session) => Promise<void>;
  unlock: () => void;
  /** Actualiza los datos del usuario guardados con la sesión (p. ej. después de editar el perfil). */
  updateUser: (patch: Partial<Session['user']>) => Promise<void>;
  signOut: () => Promise<void>;
}

/** El token vive solo en el llavero (Keychain / Keystore) vía expo-secure-store. */
export const useSession = create<SessionState>()((set, get) => ({
  status: 'loading',
  locked: false,

  hydrate: async (requireBiometric) => {
    try {
      const raw = await store.getItemAsync(KEY);
      if (!raw) return set({ status: 'signedOut' });
      const session = JSON.parse(raw) as Session;
      set({ status: 'signedIn', session, locked: requireBiometric });
    } catch {
      set({ status: 'signedOut' });
    }
  },

  signIn: async (session) => {
    await store.setItemAsync(KEY, JSON.stringify(session));
    set({ status: 'signedIn', session, locked: false });
  },

  unlock: () => set({ locked: false }),

  updateUser: async (patch) => {
    const current = get().session;
    if (!current) return;
    const session = { ...current, user: { ...current.user, ...patch } };
    await store.setItemAsync(KEY, JSON.stringify(session));
    set({ session });
  },

  signOut: async () => {
    await store.deleteItemAsync(KEY);
    set({ status: 'signedOut', session: undefined, locked: false });
  },
}));

export const getToken = () => useSession.getState().session?.token;
