# Cuenta y acceso

## Entrada a la app
- **Pantalla de carga:** la A del logo se dibuja; si la carga demora, ondas de ubicación salen de la A, la flecha
  late y aparece "Cargando…". Respeta "Reducir movimiento". `src/features/onboarding/AnimatedSplash.tsx`.
- **Bienvenida** de 3 pasos la primera vez: `src/app/onboarding.tsx`.
- **Inicio de sesión:** correo y contraseña (la cuenta la crea LATGPS al contratar; **no hay registro** en la app),
  "¿Olvidaste tu contraseña?", "Tengo una invitación familiar". `src/app/login.tsx`, `forgot-password.tsx`,
  `join.tsx`.
- **Face ID / huella** al abrir, si se activa: `src/features/auth/biometrics.ts`. No funciona en Expo Go para iPhone.
- **Términos:** antes de usar la app (y cada vez que cambian) se aceptan los Términos y la Política de privacidad,
  que se leen completos en paneles desplegables. Ver [legal](#legal).

## Pestaña Cuenta
| Opción | Archivo |
| --- | --- |
| Mis datos (nombre, contacto, ficha) | `src/app/profile.tsx`, `src/app/my-card.tsx` |
| Mi celular (a quién llama la familia) | `src/app/my-phone.tsx` |
| Mis vehículos | `src/app/vehicles.tsx`, `src/app/vehicle/[id].tsx` |
| Configurar alertas | `src/app/alert-settings.tsx` → [alertas](alertas-y-notificaciones.md) |
| Contactos de emergencia | `src/app/emergency-contacts.tsx` → [SOS](sos.md) |
| Vencimientos y mantenciones | [vencimientos-y-mantenciones.md](vencimientos-y-mantenciones.md) |
| Voz de la guía | `src/app/nav-voice.tsx` |
| Planes | `src/app/plan.tsx` → [planes](planes.md) |
| Mi familia | [familia.md](familia.md) |
| Cerrar sesión | (no hay "Eliminar mi cuenta" en la app: se pide por la página pública) |

Pantalla: `src/app/(tabs)/account.tsx`. Sesión en el llavero del teléfono: `src/store/session.ts`.

## Legal
- Textos en `docs/legal/` (Términos, Privacidad, Eliminar cuenta). `node scripts/build-legal.mjs` genera las páginas
  web (`web-legal/`) y el texto de la app (`src/features/auth/legalText.ts`).
- Versión vigente: `TERMS_VERSION` en `src/lib/legal.ts`. Pantalla: `src/features/auth/TermsGate.tsx` y
  `LegalAccordion.tsx`.
- Enlaces públicos (latgps.com): `LEGAL_URLS` en `src/lib/links.ts`.

## Modos de datos
- `EXPO_PUBLIC_API_MODE`: `mock` (datos simulados, por defecto), `http` (backend propio) o `gpscontrol` (prueba
  real con GPSCONTROL y el teléfono como GPS). Ver [GPSCONTROL](../backend/gpscontrol-api.md).
