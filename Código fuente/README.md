# LATGPS — App móvil (iOS + Android)

App nativa de rastreo GPS para personas y familias. *Protegemos lo que más valoras.*

React Native + **Expo SDK 58** + TypeScript · Expo Router · react-native-maps · Reanimated 4 · Gesture Handler 3 · @gorhom/bottom-sheet · TanStack Query · Zustand.

---

## 1. Instalación y ejecución

Requisitos: Node 20+ y la app **Expo Go** en tu teléfono (o un emulador).

```bash
npm install
cp .env.example .env          # por defecto usa datos simulados (mock)
npx expo start
```

Escanea el QR con Expo Go. Con datos simulados (`EXPO_PUBLIC_API_MODE=mock`, por defecto) puedes ingresar con **cualquier correo y una contraseña de 4 caracteres o más**. La app no muestra ninguna ayuda de demo; las cuentas de prueba son:

| Cuenta | Qué ves |
| --- | --- |
| `familia@latgps.cl` | Sistema Antirrobo: 2 autos, 1 remolque y la familia (3 hijos, pareja y abuelos) |
| `demo@latgps.cl` (o cualquier otro correo) | Plan Lite, solo vehículos |
| `diego@latgps.cl`, `sofia@latgps.cl`, `tomas@latgps.cl` | Modo integrante (pareja e hijos de la cuenta familia) |
| Código de invitación `FAM234` | "Tengo una invitación familiar" como Rosa (abuela) |

> El proyecto vive fuera de OneDrive (`C:\Users\benma\dev\latgps-app`) a propósito: `node_modules` tiene miles de archivos y la sincronización lo vuelve lento. Para respaldarlo, usa git en vez de OneDrive.

### Comandos

| Comando | Qué hace |
| --- | --- |
| `npm start` | Servidor de desarrollo |
| `npm run typecheck` | Revisión de tipos (`tsc --noEmit`) |
| `npm run lint` | ESLint (config de Expo + reglas del React Compiler) |
| `npm test` | Tests (Jest + Testing Library) |
| `npx expo-doctor` | Revisa dependencias y configuración |

---

## 2. Qué incluye

| Sección del brief | Dónde está |
| --- | --- |
| Splash animado (la A se dibuja, la flecha sube) | `src/features/onboarding/AnimatedSplash.tsx` |
| Onboarding 3 slides + permiso de notificaciones con contexto | `src/app/onboarding.tsx` |
| Login (labels flotantes, shake, spinner → check, Face ID / huella) | `src/app/login.tsx`, `src/features/auth/` |
| **Mapa en vivo** (marcador interpolado con halo, hoja de 3 alturas, capas, tráfico) | `src/app/(tabs)/index.tsx`, `src/features/map/` |
| Multi-vehículo (carrusel + vuelo de cámara) | `src/features/map/MapOverlays.tsx` |
| Recorridos (calendario, rango, resumen, ruta animada, playback 1–8x, línea de tiempo, PDF) | `src/app/(tabs)/trips.tsx`, `src/features/trips/` |
| Alertas (feed por día, filtros, deslizar para leer) | `src/app/(tabs)/alerts.tsx` |
| Configuración de alertas (guardado automático, slider con háptico cada 10 km/h, WhatsApp por país) | `src/app/alert-settings.tsx` |
| Geocercas (lista + editor sobre el mapa) | `src/app/geofences.tsx`, `src/app/geofence-editor.tsx` |
| Corta corriente (mantener 2 s + biometría + confirmación del equipo + registro) | `src/app/engine-cut.tsx` |
| SOS (mantener 3 s con cuenta regresiva, emergencias por país, compartir) | `src/features/sos/SosSheet.tsx` |
| Cuenta (plan, vehículos, contactos, vencimientos, apariencia, seguridad, ayuda) | `src/app/(tabs)/account.tsx` y pantallas hijas |
| Vitrina del design system | `src/app/design-system.tsx` (Cuenta → Design system) |

**Funciones por plan.** Cada vehículo trae `features` (corta corriente, días de historial, geocercas). Lo que el plan no incluye se muestra bloqueado con su beneficio y un CTA a WhatsApp, sin cortar la navegación. Con datos simulados el plan lo define la cuenta (ver tabla de cuentas de prueba).

---

## 3. Design system

Todo sale del **Manual de marca LATGPS v1.0** (`OneDrive\Documentos\latgps redes\manual-de-marca\`).

- **Color** (`src/theme/colors.ts`): Rojo LATGPS `#CA181A`, Negro GPS `#1D1D1B`, Hueso `#F4F3F0`, Rojo profundo `#9E1214`, con escalas 50–900 derivadas. Semánticos: éxito `#16A34A`, advertencia `#F59E0B`, peligro = rojo de marca, sin señal = gris. Para texto se usan variantes más oscuras (`successText`, `warningText`) y así cumplir contraste AA.
- **Tipografía** (`src/theme/typography.ts`): **Archivo**, como pide el manual (el brief proponía Inter/Manrope, pero el manual manda). Títulos en ExtraBold condensada al 75 % (`assets/fonts/Archivo-CondensedExtraBold.ttf`, instancia estática de Google Fonts), texto en Regular y datos en SemiBold con cifras tabulares. Seis niveles: display, title, headline, body, label, caption.
- **Motivo de la A**: el botón primario y el indicador de la tab bar usan el trapecio en V del isotipo (pendiente 0.64, la misma del manual). Tarjetas y hojas usan radios de 16–24 px.
- **Movimiento** (`src/theme/tokens.ts → motion`): duraciones y curvas de la tabla del brief. Las animaciones corren en el UI thread con Reanimated y respetan **Reducir movimiento**.
- **Mapas**: estilo claro (hueso) y oscuro (negro cálido) en `src/theme/mapStyles.ts`. En iOS con Apple Maps se usa `userInterfaceStyle`.
- **Vehículos**: 24 carrocerías con vista superior para el mapa y 6 marcadores de flecha/isotipo, a partir de los SVG de `marcadores_detallados_30`. Se pintan con el color del vehículo y se dibujan con figuras del mapa (no con vistas dentro de un `Marker`, que cierran la app en iOS). Si cambian los SVG: `node scripts/build-markers.mjs <carpeta>` regenera `src/features/map/markerShapes.ts`. Los íconos lineales y el avatar están en `src/components/VehicleIcon.tsx`.
- **Componentes** (`src/components/`): `Button`, `Card`, `Chip`, `IconButton`, `ListRow`, `Segmented`, `Toggle`, `Slider`, `TextField`, `Toast`/`Banner`, `EmptyState`/`ErrorState`/`OfflineState`, `Skeleton`, `VehicleMarker`, `HoldToConfirm`, `AnimatedNumber`, `Screen`, `LockedFeature`, `Logo` (logotipo e isotipo con los vectores oficiales).

---

## 4. De mock a la API real

Toda la app habla con **una sola interfaz**, `ApiClient` (`src/services/api/client.ts`). Hay dos adaptadores:

- `mockAdapter.ts`: datos simulados en Concepción, San Pedro de la Paz y Talcahuano. Incluye el vehículo **ABCD12**, un portátil **PORT01**, recorridos con encendidos y apagados, un exceso de velocidad y un **simulador en vivo** que mueve el auto por las calles (`src/mocks/simulator.ts`).
- `httpAdapter.ts`: REST + WebSocket (con polling de respaldo y reconexión exponencial).

Para cambiar al backend real:

```bash
# .env
EXPO_PUBLIC_API_MODE=http
EXPO_PUBLIC_API_URL=https://<backend>/v1
EXPO_PUBLIC_WS_URL=wss://<backend>/v1/realtime
```

Los tipos del contrato están en `src/services/api/types.ts`. El token de sesión se guarda solo en el llavero del equipo (`expo-secure-store`). Si el servidor responde 401, la app cierra la sesión.

**Refresco adaptativo** (`useLivePositions` en `src/services/queries.ts`): 5 s con la app abierta y el vehículo en movimiento, 15 s si está detenido, y pausa en segundo plano. TanStack Query vuelve a pedir datos cuando la app regresa al primer plano.

### Endpoints necesarios (propuesta, **por validar con GPSCONTROL**)

No se conocen los endpoints actuales de panel.latgps.cl. Esta es la API mínima que necesita la app:

> Documentación por tema (funciones de la app, producto, backend, legal y tiendas): [docs/README.md](docs/README.md).
>
> Especificación completa para quien construya el servidor (fases, reglas de la familia, avisos, SOS, privacidad y preguntas abiertas): [docs/backend/backend.md](docs/backend/backend.md).

| Método | Ruta | Uso |
| --- | --- | --- |
| POST | `/auth/login` `{email,password}` → `Session` | Ingreso |
| POST | `/auth/logout` | Cierre de sesión |
| POST | `/auth/password-reset` `{email}` | Recuperar contraseña |
| GET | `/me` → `User` | Perfil, país, plan (`basic`, `lite`, `seguimiento_activo` o `antirrobo`; todos incluyen la familia) y vencimiento |
| PATCH | `/me` `{phone}` → `User` | Celular del titular (`""` lo quita). Va primero en "a quién llamar" de las fichas de emergencia; los integrantes lo reciben como `familyAdminPhone` |
| GET | `/vehicles` → `Vehicle[]` | Vehículos con `features` según plan |
| PATCH | `/vehicles/:id` `{alias,type,body,color,marker,photoUrl}` | Editar vehículo (carrocería, color y marcador del mapa) |
| GET | `/vehicles/:id/position` → `Position` | Última posición (y fallback de polling) |
| POST | `/vehicles/:id/photo` (multipart, campo `photo`) → `Vehicle` | Subir la foto del vehículo (devuelve `photoUrl`) |
| DELETE | `/vehicles/:id/photo` → `Vehicle` | Quitar la foto del vehículo |
| WS | `/realtime` → `{type:"position",data:Position}` | Posición en vivo. Al conectar, el cliente envía `{type:"auth",token}` y luego `{type:"subscribe",vehicleIds}` (el token **no** va en la URL). Solo `wss://` en producción. |
| GET | `/vehicles/:id/activity-days?from&to` → `string[]` | Días con recorridos (calendario) |
| GET | `/vehicles/:id/trips?date=YYYY-MM-DD` → `Trip[]` | Viajes del día, con `path`, `pathTimes`, `pathSpeeds`, `events` |
| GET | `/alerts?limit=` → `AlertItem[]` | Bandeja de alertas |
| POST | `/alerts/read` `{ids}` | Marcar como leídas |
| GET/PUT | `/vehicles/:id/alert-rules[/:type]` → `AlertRule` | Reglas por vehículo |
| GET/PUT | `/me/alert-channels` → `AlertChannels` | Push / WhatsApp / correo |
| GET/POST | `/vehicles/:id/geofences` | Listar / crear geocercas |
| PATCH/DELETE | `/geofences/:id` | Editar / eliminar geocerca |
| GET | `/vehicles/:id/engine` → `EngineCutState` | Estado de corta corriente |
| POST | `/vehicles/:id/engine/commands` `{action:"block"\|"unblock", pin?}` → `EngineCommand` | Enviar comando. Con la clave activada, `pin` es obligatorio (422 si no coincide) |
| GET | `/me/engine-pin` → `{enabled, lockedUntil?}` | Estado de la clave opcional del corta corriente |
| PUT | `/me/engine-pin` `{pin, currentPin?}` | Crear la clave, o cambiarla con la actual. Guardar solo un hash |
| POST | `/me/engine-pin/remove` `{currentPin?\|password?}` | Desactivar con la clave actual, o con la contraseña de la cuenta si se olvidó |
| GET | `/engine/commands/:id` → `EngineCommand` | Estado del comando (`sending` → `scheduled` si va a más de 20 km/h → `confirmed`/`failed`) |
| GET | `/vehicles/:id/engine/commands` | Registro de comandos |
| POST | `/vehicles/:id/share-links` `{minutes}` → `{url,expiresAt}` | Enlace temporal de ubicación |
| GET | `/places/search?q=&country=` → `PlaceResult[]` | Buscar dirección o lugar para ubicar una zona (máx. 5) |
| GET | `/routes?from=lat,lng&to=lat,lng&mode=driving` → `RouteResult` | Cómo llegar dentro de la app: línea (`path`), `distanceM`, `durationS` y `steps` con la indicación ya en español. El servidor consulta Google Directions o Mapbox con su clave (nunca va en la app) |
| POST | `/family/members/:id/on-the-way` `{eta}` → `OnTheWay` | "Voy en camino": quien maneja avisa al integrante que va a buscarlo; push "Diego va en camino, llega a las 20:40". Uno activo por integrante |
| PATCH | `/family/on-the-way/:id` `{eta}` → `OnTheWay` | Nueva hora de llegada (la app la manda si cambió 2 min o más; push solo si cambió 5 min o más) |
| POST | `/family/on-the-way/:id/end` `{status: arrived|cancelled}` | Llegó o terminó la ruta antes |
| GET | `/me/on-the-way` → `OnTheWay[]` | Integrante: quién viene a buscarlo (activos) |
| POST | `/me/sos` `{vehicleId?, vehicle?:{lat,lng}, phone?:{lat,lng}, notifyFamily}` → `SosEvent` | SOS: el backend avisa a los contactos (SMS/WhatsApp) y a la familia (push canal `sos`) |
| POST | `/sos/:id/location` `{phone?:{lat,lng}}` → `SosEvent` | Ubicación en vivo cada 10 s mientras el SOS sigue activo; devuelve `acknowledgedBy` y `escalated` (nadie respondió en 2 min → central LATGPS) |
| POST | `/sos/:id/cancel` → `SosEvent` | "Estoy bien": avisa que se canceló la alerta |
| GET | `/me/sos` → `SosEvent[]` | Historial de SOS |
| GET | `/family/members` → `FamilyMember[]` | Integrantes de la familia con sus controles |
| PUT | `/family/members/:id/controls` `FamilyControls` → `FamilyMember` | Control parental y avisos por integrante |
| PUT | `/family/members/:id/admin` `{admin}` → `FamilyMember` | Dar o quitar administrador (máx. 2: titular + 1 adulto; 422 si se excede o es menor) |
| DELETE | `/family/members/:id` | Quitar de la familia (deja de compartir y pierde el acceso) |
| PATCH | `/family/members/:id` `MemberPatch` → `FamilyMember` | Editar nombre, teléfono y ficha (`profile`: nacimiento, sangre, alergias, condiciones, remedios, previsión, médico, colegio, notas). Datos sensibles: cifrar y mostrar solo a administradores |
| GET | `/family/positions` → `MemberPosition[]` | Última ubicación de cada teléfono de la familia (la app la pide cada 10 s) |
| GET | `/family/safe-zones` → `SafeZone[]` | Zonas seguras (casa, colegio…) |
| POST | `/family/safe-zones` `{name, icon, center, radiusM, memberIds}` → `SafeZone` | Crear zona segura (`memberIds` vacío = toda la familia) |
| PATCH/DELETE | `/family/safe-zones/:id` | Editar o eliminar zona segura |
| GET | `/family/alerts?limit=` → `FamilyAlert[]` | Llegadas, salidas, batería baja, SOS de un integrante (`active: true` queda fijo en el mapa) |
| POST | `/family/alerts/:id/handle` → `FamilyAlert` | "Lo estoy viendo": avisa al resto que alguien se hizo cargo |
| POST | `/family/members/:id/check-ins` → `CheckIn` | "¿Estás bien?" al teléfono del integrante |
| GET | `/family/check-ins/:id` → `CheckIn` | Respuesta (`pending` → `ok` / `help`) |
| GET/POST/DELETE | `/family/arrival-watches[/:id]` → `ArrivalWatch` | "Avísame cuando llegue" a una zona o a un lugar (administrador) |
| POST | `/me/arrival-watches` `{zoneId | place, deadline?}` → `ArrivalWatch` | "Voy a…" desde el teléfono del integrante |
| POST | `/family/invites` `{name, relation, minor}` → `FamilyInvite` | Crear invitación de un solo uso (código de 6 caracteres, vence en 48 h) |
| GET | `/family/invites` → `FamilyInvite[]` | Invitaciones pendientes |
| DELETE | `/family/invites/:id` | Anular invitación |
| GET | `/family/invites/code/:code` → `InvitePreview` | Sin sesión: quién invita, como qué y quién verá la ubicación |
| POST | `/family/join` `{code, consent: true, guardianName?}` → `Session` | Sin sesión: aceptar y crear la cuenta del integrante (`role: "member"`). Guardar el consentimiento |
| POST | `/me/position` `PositionReport` | Integrante: su teléfono envía la ubicación (primer y segundo plano) |
| PUT | `/me/sharing` `{paused}` | Integrante: pausar o reanudar (rechazar con 422 si `lockSharing`) |
| GET | `/me/check-ins?status=pending` → `CheckIn[]` | Integrante: "¿Estás bien?" pendientes |
| POST | `/me/check-ins/:id/answer` `{status: "ok"\|"help"}` → `CheckIn` | Integrante: responder (help genera una alerta activa para la familia) |
| GET | `/me/family-member` → `FamilyMember` | Integrante: su ficha y controles |
| POST | `/me/deletion-request` → `{id,requestedAt,completesBy?}` | Eliminar cuenta y datos (derecho de supresión; requisito de Google Play) |
| GET/PUT | `/me/emergency-contacts` | Contactos de emergencia |
| GET/PUT/DELETE | `/me/reminders[/:id]` | Recordatorios de vencimientos |
| POST | `/me/push-tokens` `{token,platform}` | Registro del token push (Expo/APNs/FCM) |

**Reglas de negocio por confirmar con el backend:**
1. Corta corriente: el mock solo bloquea bajo **20 km/h**. Hay que confirmar la regla real del equipo.
2. Tiempo para considerar un equipo "sin señal" (hoy 30 min, en `OFFLINE_AFTER_MS`).
3. Las notificaciones push deben incluir `data: { lat, lng, vehicleId }` para que al tocarlas se abra el mapa en ese punto.

---

## 5. Builds y publicación (EAS)

```bash
npm i -g eas-cli            # o usa: npx eas-cli@latest <comando>
eas login
eas init                    # crea el proyecto y agrega extra.eas.projectId (lo necesita el push)
```

1. **Google Maps API keys** (Android, y también iOS si usas el proveedor Google): crea una por plataforma en Google Cloud, activa *Maps SDK for Android / iOS*, restrínge cada una al paquete o bundle `com.latgps.app` y cárgalas como secretos de EAS: `GOOGLE_MAPS_API_KEY_ANDROID` y `GOOGLE_MAPS_API_KEY_IOS`.
2. **Push**: `eas credentials` configura APNs (iOS) y FCM v1 (Android, con `google-services.json`).
3. **Build de desarrollo** (necesario para probar push remoto, biometría real y módulos nativos fuera de Expo Go):
   `eas build --profile development --platform all`
4. **Producción**: `eas build --profile production --platform all` (usa `EXPO_PUBLIC_API_MODE=http`).
5. **Publicar**: `eas submit --platform ios` y `eas submit --platform android`. Completa `ascAppId` en `eas.json`.
6. **Fichas de tienda**: política de privacidad (ubicación, notificaciones, biometría), texto de uso de ubicación ya definido en `app.config.ts`, capturas y la declaración de *Data safety* (Google) y *App Privacy* (Apple).

Íconos y splash generados desde el isotipo oficial en `assets/`: `icon.png` (color sobre blanco), `android-icon-foreground.png` sobre fondo `#CA181A` (blanco sobre rojo), `splash-icon.png` y `splash-icon-dark.png`, y `notification-icon.png`.

### Versión web con Docker

`Dockerfile` compila la web con `npx expo export --platform web` (Node 22) y la sirve con nginx
(`deploy/nginx.conf`: todas las rutas cargan `index.html`, caché larga para `/_expo/static/`, `/healthz` para el
healthcheck). `docker-compose.yml` la levanta en el puerto 8080:

```bash
docker compose up -d --build
```

Las variables `EXPO_PUBLIC_*` (`API_MODE`, `API_URL`, `WS_URL`) se leen de un `.env` junto al compose y quedan
**dentro del JavaScript** al compilar: cambiarlas exige `--build`, y no deben llevar secretos. Sin `.env` se compila
en modo `mock` (demo). Detrás de un proxy con HTTPS (necesario para la ubicación del navegador).

---

## 6. Calidad y accesibilidad

- Todos los controles tienen `accessibilityLabel`, rol y estado. Los sliders son *adjustable* y el hold-to-confirm ofrece una confirmación alternativa para VoiceOver y TalkBack.
- Áreas táctiles de 44 px o más. El texto escala hasta 1.6× y las cifras usan dígitos tabulares.
- Las acciones críticas (corta corriente, SOS) exigen mantener presionado. La corta corriente además pide biometría y espera la confirmación del equipo.
- Cada pantalla tiene estados de carga (skeleton), vacío, error con reintento y sin conexión.

---

## 7. Pendientes conocidos

- **Lottie**: las ilustraciones del onboarding y el check de éxito están hechas con SVG + Reanimated a partir del isotipo, así que no hay archivos externos. Cuando diseño entregue animaciones Lottie, se pueden reemplazar en `src/features/onboarding/Illustrations.tsx`.
- **Pinch para el radio de la geocerca**: hoy el radio se ajusta con el slider y el centro arrastrando el pin. El pinch choca con el zoom del mapa; se puede agregar con un modo de edición dedicado.
- **Street View**: react-native-maps no lo incluye, así que "Vista calle" abre Google Maps en ese punto.
- **Foto del vehículo**: el modelo ya trae `photoUrl`, pero falta el endpoint para subir archivos.
- **i18n**: textos en español (es-CL). Los formatos de fecha, teléfono y números de emergencia ya están separados por país (`src/lib/format.ts`, `src/lib/links.ts`); falta pasar los textos a un diccionario si se abre otro idioma.
- **Términos, privacidad y FAQ** hoy abren latgps.com. Hay que reemplazarlos por las URLs definitivas.
- **Tests de componentes**: Reanimated 4.7 no logra inicializarse en Jest, así que `jest.setup.js` usa un doble liviano. Esos tests validan comportamiento y accesibilidad, no animaciones.
