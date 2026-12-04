import { useSession } from '@/store/session';
import { ApiError, type ApiClient } from './client';
import { mockApi } from './mockAdapter';
import type { Session } from './types';

/**
 * Modo `gpscontrol` (prueba real): el login va a la API de GPSCONTROL (heartgps) y el teléfono le manda
 * su ubicación (ver `src/features/gpscontrol/phoneTelemetry.ts`). Todo lo demás sigue simulado mientras
 * se conocen los formatos de respuesta del portal (ver docs/backend/gpscontrol-api.md).
 */
export const GPSCONTROL_URL =
  process.env.EXPO_PUBLIC_GPSCONTROL_URL ?? 'https://heartgps.gpscontrol.cl/api/v1';

/** Respuesta de POST /portal/auth/login (lo que se usa de ella). */
type LoginResponse = {
  accessToken?: string;
  refreshToken?: string;
  activeCompanyId?: number;
  user?: {
    id?: string | number;
    username?: string;
    name?: string;
    fullName?: string;
    email?: string;
  };
  /** Si la cuenta tiene verificación en dos pasos, el primer paso no trae token. */
  requires2fa?: boolean;
  twoFactorRequired?: boolean;
  message?: string | string[];
};

const message = (m?: string | string[]) => (Array.isArray(m) ? m[0] : m);

export async function gpscontrolPost<T>(
  path: string,
  body: unknown,
  token?: string,
): Promise<{ status: number; data?: T }> {
  let res: Response;
  try {
    res = await fetch(`${GPSCONTROL_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('No pudimos conectarnos con GPSCONTROL. Revisa tu conexión.', 'network');
  }
  const data = (await res.json().catch(() => undefined)) as T | undefined;
  return { status: res.status, data };
}

/** Pide un token nuevo con el de renovación. Devuelve la sesión actualizada o undefined si no se pudo. */
export async function refreshGpscontrol(session: Session): Promise<Session | undefined> {
  if (!session.refreshToken) return undefined;
  const { status, data } = await gpscontrolPost<LoginResponse>('/portal/auth/refresh', {
    refreshToken: session.refreshToken,
  }).catch(() => ({ status: 0, data: undefined }));
  if (status < 200 || status >= 300 || !data?.accessToken) return undefined;
  return {
    ...session,
    token: data.accessToken,
    refreshToken: data.refreshToken ?? session.refreshToken,
  };
}

export const gpscontrolApi: ApiClient = {
  ...mockApi,
  auth: {
    ...mockApi.auth,
    async login(usernameOrEmail, password) {
      const { status, data } = await gpscontrolPost<LoginResponse>('/portal/auth/login', {
        usernameOrEmail: usernameOrEmail.trim(),
        password,
      });
      if (status === 401 || status === 400 || status === 403) {
        throw new ApiError(
          message(data?.message) ?? 'El usuario o la contraseña no coinciden.',
          'unauthorized',
        );
      }
      if (status < 200 || status >= 300) {
        throw new ApiError(message(data?.message) ?? `GPSCONTROL respondió ${status}.`, 'unknown');
      }
      if (!data?.accessToken) {
        throw new ApiError(
          data?.requires2fa || data?.twoFactorRequired
            ? 'Tu cuenta usa verificación en dos pasos: todavía no está disponible en la app.'
            : 'GPSCONTROL no devolvió la sesión. Inténtalo de nuevo.',
          'rejected',
        );
      }
      // Vehículos, familia y alertas siguen simulados: se parte de la sesión de prueba y se cambian
      // el token y los datos del usuario por los reales.
      const demo = await mockApi.auth.login('demo@latgps.cl', 'prueba');
      const u = data.user ?? {};
      return {
        token: data.accessToken,
        refreshToken: data.refreshToken,
        user: {
          ...demo.user,
          id: `gc_${u.id ?? usernameOrEmail}`,
          name: u.name ?? u.fullName ?? u.username ?? usernameOrEmail,
          email: u.email ?? (usernameOrEmail.includes('@') ? usernameOrEmail : demo.user.email),
          companyId: data.activeCompanyId,
        },
      };
    },
    async logout() {
      // Revoca el token de renovación en GPSCONTROL (si falla, igual se cierra la sesión en el teléfono).
      const session = useSession.getState().session;
      await gpscontrolPost(
        '/portal/auth/logout',
        { refreshToken: session?.refreshToken },
        session?.token,
      ).catch(() => undefined);
    },
  },
};
