# Conexión de la app LATGPS con los GPS: guía para el equipo informático

Fecha: 27-11-2026. Contacto: contacto@latgps.com · WhatsApp +56 9 4467 7659.

## 1. Qué hay y qué falta

- **La app está hecha** (iPhone y Android, Expo / React Native). Hoy funciona completa con **datos simulados**.
- **Falta el servidor** que le entregue datos reales: vehículos y posiciones de los equipos GPS, recorridos, alertas,
  corte de corriente, y lo nuevo de la app (familia, SOS, vencimientos, notificaciones push).
- Los equipos GPS viven en la plataforma de **GPSCONTROL** (`heartgps.gpscontrol.cl`). La conexión consiste en que el
  servidor lea de GPSCONTROL y le entregue a la app lo que espera.

## 2. Cómo está armada la app (lo que importa para conectarla)

- Toda la app pide datos por **una sola interfaz**, `ApiClient` (`src/services/api/client.ts`), con tres
  implementaciones que se eligen con `EXPO_PUBLIC_API_MODE`:

  | Modo | Archivo | Para qué |
  | --- | --- | --- |
  | `mock` | `mockAdapter.ts` | Datos simulados (por defecto). Es la **referencia de comportamiento**. |
  | `http` | `httpAdapter.ts` | **Su servidor.** Cliente REST + WebSocket ya escrito: solo falta el backend. |
  | `gpscontrol` | `gpscontrolAdapter.ts` | Prueba real: login con GPSCONTROL y el teléfono como GPS; el resto simulado. |

- **Contrato de datos:** `src/services/api/types.ts` (cada campo de cada respuesta).
- **Especificación completa:** [backend.md](backend.md) (convenciones, errores, fases, reglas de la familia, tiempo
  real, avisos, SOS, privacidad, preguntas abiertas). Tabla de endpoints en el `README.md` de la app, sección 4.

## 3. Decisión de arquitectura (recomendada)

Un **servidor intermedio de LATGPS** (backend propio) entre la app y GPSCONTROL:

```
App LATGPS ──HTTPS/WSS──> Backend LATGPS ──> API GPSCONTROL (equipos, posiciones, recorridos, comandos)
                                  └────────> Base propia (familia, SOS, vencimientos, push, términos)
```

Por qué: la app necesita datos que GPSCONTROL no tiene (familia, SOS, mantenciones, push); las claves de integración
(`x-integration-key`) **nunca pueden ir en la app**; y así la app no depende de los formatos internos de GPSCONTROL.

La alternativa (que la app llame directo al portal de GPSCONTROL con el token del usuario) ya funciona para el
login y el teléfono como GPS (`gpscontrolAdapter.ts`), pero no cubre lo nuevo.

## 4. Mapa de endpoints: lo que pide la app ↔ lo que hay en GPSCONTROL

Lo de GPSCONTROL sale de su Swagger (`/api/docs`, leído el 17-11-2026). Casi ninguna respuesta trae esquema: los
formatos de salida hay que verlos con una llamada real. Detalle en [gpscontrol-api.md](gpscontrol-api.md).

| La app pide (backend LATGPS) | Fuente en GPSCONTROL |
| --- | --- |
| `POST /auth/login`, `/auth/logout`, `/auth/password-reset` | `POST /portal/auth/login` (+ `/login/2fa`, `/refresh`, `/logout`, `/forgot-password`) |
| `GET /me` | `GET /portal/me` (sesión y empresas) |
| `GET /vehicles`, `PATCH /vehicles/:id` | `GET /portal/vehicles` o `/portal/fleets/full-vehicles`, `PATCH /portal/vehicles/{id}` |
| `GET /vehicles/:id/position` | `GET /portal/fleet/positions?updatedSince=` |
| WebSocket `/realtime` (posiciones en vivo) | `GET /portal/fleet/positions/stream` |
| `GET /vehicles/:id/trips`, `/activity-days` | `GET /portal/history/track`, `/portal/history/calendar`, `/portal/reports/trips` |
| `GET /alerts` | `GET /portal/alerts/feed`, `/portal/alerts/stream` |
| Reglas de alertas `/vehicles/:id/alert-rules` | `/portal/alerts/config/*` |
| Corte de corriente `/vehicles/:id/engine/commands` | `GET/POST /portal/vehicles/{id}/remote-io`, `…/remote-io/cancel` |
| Geocercas `/vehicles/:id/geofences` | `GET /portal/geofences/geojson` |
| Compartir ubicación | `GET /portal/share-links/vehicles` |
| Ubicación del teléfono (familia) | `POST /mobile/telemetry` (+ `/batch`, `/mobile/events`, `/mobile/heartbeat`) |
| Odómetro `GET /vehicles/:id/odometer` | Por confirmar: odómetro del equipo o suma del historial |
| **Nuevo (sin equivalente):** familia, invitaciones, zonas seguras, SOS, contactos de emergencia, vencimientos, mantenciones, tokens push, aceptación de términos, eliminación de cuenta, rutas y búsqueda de lugares | Base propia del backend LATGPS |

## 5. Orden de trabajo sugerido

1. **Login y vehículos** con datos reales (fase 1 de [backend.md](backend.md)): sesión, `/me`, `/vehicles`,
   posición y tiempo real. Con esto la app ya reemplaza a panel.latgps.cl para ver los autos.
2. **Recorridos, alertas y geocercas.**
3. **Corte de corriente** con confirmación del equipo (acción crítica: la app ya pide mantener presionado y PIN o
   huella; el servidor valida el PIN y el plan).
4. **Notificaciones push** (sección 7).
5. **Familia, SOS y lo nuevo** (fase 2 de [backend.md](backend.md)).
6. **Rutas y búsqueda de lugares** por el servidor (hoy la demo usa servicios públicos que no sirven en producción).

## 6. Cómo conectar la app a su servidor y probar

1. Pedir acceso al repositorio de la app (o usar el código de la carpeta "Código fuente"). Requisitos: Node.js 20 o superior (probado con 24) y
   Git.
2. `npm install`
3. Crear un archivo `.env` a partir de `.env.example` (no viene con claves):
   ```
   EXPO_PUBLIC_API_MODE=http
   EXPO_PUBLIC_API_URL=https://<su-servidor>/v1
   EXPO_PUBLIC_WS_URL=wss://<su-servidor>/v1/realtime
   ```
   Fuera de desarrollo la app no arranca con `http://` ni `ws://`.
4. `npx expo start --dev-client` y abrir la app de desarrollo en un Android (pedir el `.apk` de desarrollo a LATGPS)
   o `npx expo start --web` para probar en el navegador.
5. Para ver cómo debería verse todo con datos: modo `mock`, cuenta `familia@latgps.cl` (cualquier contraseña de 4+
   caracteres).

Ante una duda de comportamiento, **lo que hace `mockAdapter.ts` es lo que la app espera**.

## 7. Notificaciones push

- La app registra su token en `POST /me/push-tokens` (`{ token, platform }`, token de Expo).
- Textos, prioridad, canal de Android y botones de cada alerta: `src/features/alerts/notificationCatalog.ts`. Toda push
  lleva `data: { type, lat, lng, vehicleId | memberId }` para abrir el mapa en ese punto.
- **Widget con la app cerrada:** push silenciosa solo con `data: { "type": "widget_refresh" }`, sin título ni texto,
  `_contentAvailable: true` y `priority: "high"`, cuando un auto cambia de estado (máximo una cada 2 min por cuenta).

## 8. Seguridad y datos personales

- Solo HTTPS/WSS. `Authorization: Bearer <token>`; `401` solo para token inválido o vencido (la app cierra sesión).
- La clave de integración de GPSCONTROL y cualquier otra clave van **solo en el servidor**.
- `422` con `{ "message": "..." }`: la app muestra ese texto tal cual al usuario (escribirlo en español de Chile).
- Conservación de datos según la Política de privacidad: historial de ubicaciones, recorridos y alertas por plan
  (15, 30 o 90 días); SOS y corte de corriente, 6 meses. Ver la carpeta "Legal y privacidad".
- Guardar la versión de Términos aceptada (`POST /me/terms-acceptance`) y atender la eliminación de cuenta
  (`POST /me/deletion-request`).

## 9. Por definir con LATGPS / GPSCONTROL

- Dónde quedan los servidores (país) y qué proveedor de rutas y lugares se usa (Google, Mapbox u otro).
- Formatos reales de respuesta del portal de GPSCONTROL (posiciones, recorridos, alertas).
- Preguntas abiertas en [backend.md](backend.md), sección 10.
