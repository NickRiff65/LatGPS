# API de GPSCONTROL (heartgps): lo que se sabe

Fuente: documentación "Móviles — contrato de integración" en `heartgps.gpscontrol.cl/moviles/documentacion`
(leída el 17-11-2026). Falta la especificación completa del Swagger (`/api/docs`, protegida con clave aparte).

## Conexión
- Base: `https://heartgps.gpscontrol.cl/api/v1` (API Nest, HTTPS JSON).
- Swagger: `https://heartgps.gpscontrol.cl/api/docs` (pide usuario y contraseña del navegador).

## Autenticación (sirve para el login de la app)
- `POST /portal/auth/login` `{ usernameOrEmail, password, companyId? }` → `{ accessToken (JWT), refreshToken,
  expiresIn: 3600, activeCompanyId, user: { id, username }, memberships }`.
  Mismas credenciales que `tracking.gpscontrol.cl/login`.
- `POST /portal/auth/refresh` `{ refreshToken }`.
- Después: `Authorization: Bearer <accessToken>`.
- Alternativa máquina a máquina: header `x-integration-key` (clave de la empresa). **Nunca va en la app.**

## Lo que cubre esta página: el celular como GPS (modo familia)
- `POST /mobile/telemetry` `{ deviceId, ts, lat, lng, speed, heading, battery, charging, accuracy, gsm?,
  satellites?, hdop?, phoneImei?, iccid?, gpsImei?, appVersion, platform }`. `deviceId` = ID estable de la
  instalación. Si el teléfono está bloqueado en la empresa: `403 { error: "device_ingest_blocked" }`.
- `POST /mobile/telemetry/batch`, `POST /mobile/events` (paleta: `low_battery`, `heartbeat_lost`… o los 64
  códigos canónicos: `SOS`, `GEOFENCE_ENTER/EXIT`, `OVERSPEED`, `IGNITION_ON/OFF`, `POWER_DISCONNECT`…).
- `POST /mobile/heartbeat` (fase 2) y `POST /mobile/media` (fotos/clips, fase 3).
- Catálogo de eventos: `GET /ext/v1/catalog/event-codes` (con integration key).

Encaja con `api.family.reportPosition` del modo integrante (`src/features/family/locationSharing.ts`).

## Lo que falta para ver los vehículos en la app
Endpoints de **consulta** con el JWT del usuario: lista de vehículos de la empresa, última posición,
historial/recorridos por fecha, eventos/alertas, y comandos (corte de corriente) con su confirmación.
Se esperan en el Swagger completo (`/api/docs`).

## Swagger completo (leído el 17-11-2026)
`GET /api/docs-json` (OpenAPI 3, ~1.300 endpoints; protegido con usuario del navegador). Casi ninguna respuesta
trae esquema: los formatos de salida hay que verlos con una llamada real.

Para la app (portal de clientes, `Authorization: Bearer` del login):
- Auth: `POST /portal/auth/login` `{ usernameOrEmail, password, companyId? }`, `POST /portal/auth/login/2fa`,
  `POST /portal/auth/refresh`, `POST /portal/auth/logout`, `POST /portal/auth/forgot-password`,
  `POST /portal/auth/select-company`, `GET /portal/me` (sesión + membresías).
- Vehículos: `GET /portal/vehicles`, `GET/PATCH /portal/vehicles/{id}`, `GET /portal/fleets/full-vehicles`.
- Posiciones: `GET /portal/fleet/positions?updatedSince=` (obligatorio) y `GET /portal/fleet/positions/stream`
  (tiempo real), `GET /portal/fleet/trail`.
- Recorridos: `GET /portal/history/track?vehicleId&from&to&fromTime&toTime`, `GET /portal/history/calendar`,
  `GET /portal/reports/trips`.
- Alertas: `GET /portal/alerts/feed`, `GET /portal/alerts/stream`, configuración en `/portal/alerts/config/*`.
- Corte de corriente / salidas: `GET|POST /portal/vehicles/{id}/remote-io`, `POST …/remote-io/cancel`.
- Geocercas: `GET /portal/geofences/geojson`. Compartir: `GET /portal/share-links/vehicles`.
- Celular como GPS: `POST /mobile/telemetry` (header `x-integration-key` según el Swagger; la página Móviles dice
  que también acepta `Bearer`), `/mobile/telemetry/batch`, `/mobile/events`, `/mobile/heartbeat`.

## Prueba real en la app (modo `gpscontrol`)
- Activar en `.env`: `EXPO_PUBLIC_API_MODE=gpscontrol` y reiniciar `npx expo start`.
- Login real con el usuario del portal (`src/services/api/gpscontrolAdapter.ts`); el resto sigue simulado.
- Con la app abierta, el teléfono manda su ubicación cada 15 s a `/mobile/telemetry` con el token
  (`src/features/gpscontrol/phoneTelemetry.tsx`). Renueva el token si vence. ID fijo `mob-ios-…`/`mob-and-…`.
- Cuenta → "Prueba con GPSCONTROL" muestra el ID del teléfono, el último envío o el error que respondió el servidor.
