import type { User } from '@/services/api/types';

/**
 * Versión vigente de los Términos de uso y la Política de privacidad (fecha de publicación).
 * Al publicar una versión nueva en latgps.com, se cambia aquí: todos deben aceptarla al abrir la app.
 */
export const TERMS_VERSION = '2026-11-17';

/** ¿Tiene que aceptar los Términos vigentes antes de usar la app? */
export const needsTerms = (user?: Pick<User, 'termsVersion'>) =>
  !!user && user.termsVersion !== TERMS_VERSION;
