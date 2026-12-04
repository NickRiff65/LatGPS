# Backend de LATGPS 2.0: especificación

Para quien construya el servidor. La app ya está hecha y funciona completa con datos simulados; este documento
dice qué tiene que hacer el backend para que funcione con datos reales.

- **Contrato de datos:** `src/services/api/types.ts`. Es la fuente de verdad de cada campo; aquí no se repite.
- **Rutas:** tabla "Endpoints necesarios" del `README.md` (sección 4). Abajo se agrupan por fase y se explican
  las que tienen reglas.
- **Cliente HTTP ya escrito:** `src/services/api/httpAdapter.ts` (qué ruta llama cada pantalla y cómo trata los errores).
- **Implementación de referencia:** `src/services/api/mockAdapter.ts` simula cada endpoint. Ante una duda de
  comportamiento, lo que hace el mock es lo que la app espera.
- **Cumplimiento legal:** `docs/tiendas/cumplimiento.md`.

Las rutas son una propuesta: **no se conocen los endpoints actuales de panel.latgps.cl / GPSCONTROL**. Lo primero es
decidir con GPSCONTROL qué se reutiliza (vehículos, posiciones, recorridos, corta corriente) y qué es nuevo (familia).

---

## 1. Convenciones

| Tema | Regla |
| --- | --- |
| Base | `https://<host>/v1` (REST) y `wss://<host>/v1/realtime`. Fuera de desarrollo la app **no arranca** con `http://` ni `ws://`. |
| Autenticación | `Authorization: Bearer <token>`. El token lo entrega `POST /auth/login` o `POST /family/join` dentro de `Session`. |
| Fechas | ISO 8601 en UTC (`2026-11-13T14:05:00Z`). Días sueltos: `YYYY-MM-DD`. Horas de un horario: `HH:mm` en la zona del país. |
| Coordenadas | `lat`/`lng` en grados decimales. `LatLng` es `[lat, lng]`. |
| Teléfonos | Solo dígitos, sin prefijo (`912345678`), más `country` (`CL`, `PE`, `CO`, `EC`). La app arma el `+56`. |
| IDs | Strings opacos. |
| Respuesta vacía | `204` sin cuerpo. |

**Errores.** La app reacciona así (ver `request()` en `httpAdapter.ts`):

| Código | Qué hace la app |
| --- | --- |
| `401` | Cierra la sesión y vuelve al login. Usarlo solo para token inválido o vencido. |
| `404` | "No encontrado". |
| `422` + `{ "message": "..." }` | **Muestra `message` tal cual al usuario.** Escribirlo en español de Chile, claro y sin jerga ("Ya hay 2 administradores. Quítale el rol a uno primero."). |
| Otro | Mensaje genérico ("Algo salió mal. Inténtalo de nuevo."). |

---

## 2. Fases

### Fase 1: vehículos (reemplaza panel.latgps.cl)

Sin esto la app no sirve para nadie. Probablemente casi todo existe ya en GPSCONTROL y es cuestión de exponerlo.

- Sesión y perfil: `POST /auth/login`, `POST /auth/logout`, `POST /auth/password-reset`, `GET /me`, `PATCH /me`.
- Vehículos: `GET /vehicles`, `PATCH /vehicles/:id`, `GET /vehicles/:id/position`, `POST|DELETE /vehicles/:id/photo`.
- Tiempo real: WebSocket `/realtime` (sección 4).
- Recorridos: `GET /vehicles/:id/activity-days`, `GET /vehicles/:id/trips`.
- Alertas: `GET /alerts`, `POST /alerts/read`, reglas `/vehicles/:id/alert-rules`, canales `/me/alert-channels`.
- Geocercas: `/vehicles/:id/geofences`, `/geofences/:id`.

**Geocercas y zonas seguras dibujadas por puntos.** `Geofence` y `SafeZone` traen `points: [lat, lng][]` (3 a 30
puntos, en orden, sin cerrar: el último se une con el primero). Si vienen, la zona es ese polígono y manda sobre el
círculo; `center` (promedio de los puntos) y `radiusM` (el que contiene todo) llegan igual, de respaldo. Las zonas
antiguas sin `points` siguen siendo círculos. Validar: mínimo 3 y máximo 30 puntos, bordes que no se crucen → `422`.
Para saber si un punto está dentro: rayo (point-in-polygon) o `ST_Contains` si usan PostGIS. Las alertas
`geofence_in`/`geofence_out` y la entrada/salida de zonas seguras se calculan con el polígono.
- Corta corriente: `/vehicles/:id/engine`, `/vehicles/:id/engine/commands`, `/engine/commands/:id`, clave
  opcional `/me/engine-pin`.
- Compartir ubicación: `POST /vehicles/:id/share-links`.
- Buscar lugares: `GET /places/search?q=<texto>&country=CL` → `PlaceResult[]` (`id`, `name`, `address`, `lat`, `lng`;
  máximo 5). El servidor consulta el proveedor (Google Places, Mapbox o Nominatim propio) para que la clave no vaya en
  la app; cachear por texto y limitar consultas por usuario. En la demo, la app consulta Nominatim (OpenStreetMap)
  directo, que no sirve para producción por su límite de uso.
- Cómo llegar (navegación dentro de la app): `GET /routes?from=<lat>,<lng>&to=<lat>,<lng>&mode=driving` → `RouteResult`:
  `path` (`[lat,lng][]` para dibujar la línea), `distanceM`, `durationS` y `steps[]` con `instruction` (ya en español de
  Chile, p. ej. "Gira a la derecha en Av. Paicaví"), `distanceM`, `durationS`, `location` `[lat,lng]`, `maneuver` y
  `modifier` (tipos de OSRM/Mapbox: `turn`, `roundabout`, `arrive`…; la app elige el ícono con ellos). El servidor
  consulta Google Directions o Mapbox Directions con la clave guardada en el servidor (nunca en la app), pidiendo
  idioma `es`; si el proveedor no trae el texto en español, puede usar la misma traducción de `src/lib/route.ts`.
  La app vuelve a pedir la ruta cuando tú o el destino se mueven más de 100 m: cachear unos segundos por par de
  puntos redondeados y limitar consultas por usuario. `mode` hoy solo `driving` (`walking` queda reservado). En la
  demo, la app consulta directo el servidor público de OSRM (`router.project-osrm.org`), que no sirve para producción.
- "Voy en camino": `POST /family/members/:id/on-the-way {eta}` → `OnTheWay` (`id`, `memberId`, `byName`, `eta`,
  `status: active|arrived|cancelled`, `updatedAt`). Uno activo por integrante: uno nuevo cierra el anterior. Mandar
  push al teléfono del integrante ("Diego va en camino, llega a las 20:40"). `PATCH /family/on-the-way/:id {eta}`:
  la app lo manda si la hora cambió 2 min o más (máximo uno por minuto); push de nuevo solo si cambió 5 min o más.
  `POST /family/on-the-way/:id/end {status}` al llegar o terminar. `GET /me/on-the-way` (integrante) devuelve los
  activos; si la app de quien maneja se cerró sin avisar, dejar de mostrarlo 30 min después de la hora de llegada.
- Cuenta: `/me/emergency-contacts`, `/me/reminders`, `POST /me/deletion-request`, `POST /me/push-tokens`, `POST /me/terms-acceptance` (`{ version }` → `User` con `termsVersion`; guardar fecha, versión e IP), `PATCH /me` (`name`, `phone`, `profile`), `GET/PUT/DELETE /me/maintenance[/:id]` (mantenciones por km) y `GET /vehicles/:id/odometer` (km totales sumando el recorrido del GPS; el servidor avisa por push cuando faltan `notifyBeforeKm`).
- Vencimientos (`/me/reminders`): `vehicleId` es opcional (sin vehículo = licencia de conducir, que es de la persona).
  Un recordatorio por vehículo y documento: si llega otro igual, actualizar la fecha. Mandar el push N días antes
  diciendo el vehículo ("Camioneta · EF·GH·34: vence en 15 días").
- SOS sin familia: `POST /me/sos`, `POST /sos/:id/location`, `POST /sos/:id/cancel`, `GET /me/sos`.

### Fase 2: familia (todos los planes)

Todo nuevo. Se apoya en la fase 1 para el SOS y las notificaciones push.

- Administración: `GET /family/members`, `PATCH /family/members/:id`, `PUT /family/members/:id/controls`,
  `PUT /family/members/:id/admin`, `DELETE /family/members/:id`.
- Mapa: `GET /family/positions`, zonas seguras `/family/safe-zones[/:id]`.
- Avisos: `GET /family/alerts`, `POST /family/alerts/:id/handle`.
- "¿Estás bien?": `POST /family/members/:id/check-ins`, `GET /family/check-ins/:id`.
- Invitaciones: `/family/invites[/:id]`, `GET /family/invites/code/:code`, `POST /family/join`.
- Teléfono del integrante: `POST /me/position`, `PUT /me/sharing`, `GET /me/check-ins`,
  `POST /me/check-ins/:id/answer`, `GET /me/family-member`.

---

## 3. Planes

`User.plan` decide qué puede hacer la cuenta. **El servidor tiene que validar lo mismo que la app oculta**: un
cliente modificado no debe poder usar funciones que no pagó.

| Plan | Vehículos (`Vehicle.features`) | Familia |
| --- | --- | --- |
| `basic` | Sin corta corriente, 15 días de historial | **Sí** |
| `lite` | Corta corriente, 30 días | **Sí** |
| `seguimiento_activo` | GPS portátil sin cables: sin corta corriente, 15 días | **Sí** |
| `antirrobo` | Sistema de seguridad (próximamente): bloqueo seguro del motor, 90 días | **Sí** |

Son los planes de latgps.com. Cada vehículo trae sus `features` (un GPS portátil, las de `seguimiento_activo`).
`alma` (nombre anterior de Antirrobo en la app) se lee como `antirrobo`; cualquier otro valor, como `lite`.

- **Todos los planes incluyen la familia.** Si en el futuro algún plan no la incluye, las rutas `/family/*` (salvo
  las de invitación sin sesión) deben responder **`403`** para ese plan; la app ya oculta la familia en ese caso.
- Si el plan vence: los integrantes dejan de poder enviar ubicación (`POST /me/position` → `403`)
  y la familia queda guardada, no se borra, por si renueva. Definir cuánto tiempo se guarda (ver sección 9).
- Historial de recorridos: `GET /vehicles/:id/trips` no entrega días más antiguos que `historyDays`.
- Corta corriente: `POST /vehicles/:id/engine/commands` → `422` si el plan no la incluye.

**Clave del corta corriente (opcional).** El cliente puede activar una clave de 4 números en Corta corriente ›
Clave. Si está activa, cada `POST …/engine/commands` trae `pin` y el servidor la valida antes de enviar el comando
al equipo (la app sigue exigiendo mantener presionado). Reglas:
- Guardar solo un hash (bcrypt o argon2), nunca la clave.
- Rechazar claves obvias: repetidas (`0000`) o en escalera (`1234`, `9876`), igual que `enginePinProblem` en
  `src/lib/enginePin.ts`.
- Clave incorrecta → `422` "Clave incorrecta. Te quedan N intentos.". A los **5 fallos**, bloquearla **15 minutos**
  (`lockedUntil`) y avisar al titular por push y correo: puede ser alguien probando con su teléfono.
- Cambiarla exige la actual; si la olvidó, se desactiva con la contraseña de la cuenta
  (`POST /me/engine-pin/remove {password}`).

---

## 4. Tiempo real de vehículos

1. La app abre `wss://<host>/v1/realtime`.
2. Envía `{ "type": "auth", "token": "<token>" }`. **El token nunca va en la URL** (queda en los registros de proxies).
3. Envía `{ "type": "subscribe", "vehicleIds": ["v_1", "v_2"] }`. Rechazar ids que no sean de la cuenta.
4. El servidor manda `{ "type": "position", "data": Position }` cada vez que llega un punto.

Si el socket se cae, la app reintenta con espera creciente (hasta 30 s) y mientras tanto pide
`GET /vehicles/:id/position` cada 5 s (en movimiento) o 15 s (detenido). Con la app en segundo plano no pide nada.

**Equipo apagado.** Si el equipo no reporta hace 30 min (o no tiene GPS), la app lo muestra como "Apagado".

**GPS portátil (`type: "portable"`).** Va con batería: `Position.deviceBattery` es obligatorio y la app lo muestra
junto al estado ("Detenido · 6 min · Batería 64%"). Cuando baja de **20 %**, crear una alerta `low_battery`
(`value` = porcentaje) y mandar push, **una vez por descarga** (vuelve a avisar solo después de cargarse sobre 30 %),
y solo si la regla `low_battery` del equipo está activa. Con la app abierta, la app revisa `GET /alerts` cada 30 s y
muestra el aviso en pantalla.

---

## 5. Familia: quién ve qué

Hay dos tipos de cuenta (`User.role`):

- **`admin`**: el titular (quien contrató) y, como máximo, **un** integrante adulto marcado como administrador.
- **`member`**: quien entró con una invitación. Solo comparte su ubicación, usa el SOS y responde "¿Estás bien?".

| Dato | Administradores | El propio integrante | Otros integrantes |
| --- | --- | --- | --- |
| Ubicación y batería | Todos | La suya | No |
| Ficha (`profile`: salud, colegio, notas) | Todos | La suya (`GET /me/family-member`) | **No** |
| Controles (`controls`) | Todos | Los suyos | No |
| Lista de la familia | Completa | Solo `id`, `name`, `relation`, `color` | — |

`GET /family/members` llamado por un `member` devuelve la lista **recortada** (la app la usa para mostrar
"quién ve tu ubicación"). Nunca devolver `profile`, `phone` ni `controls` de otros a un `member`.

**Administradores** (`PUT /family/members/:id/admin`):
- Máximo 2 en total, contando al titular, que siempre lo es y no se puede quitar.
- Un menor (`minor: true`) no puede serlo → `422` "Un menor de edad no puede administrar la familia."
- Si ya hay 2 → `422` "Ya hay 2 administradores. Quítale el rol a uno primero."
- **Coadministrador** (integrante adulto con `admin: true`): su sesión y `GET /me` traen `role: "admin"`, su `memberId`
  y `familyAdminName`/`familyAdminPhone`. Ve el mapa de la familia del titular y los vehículos de la cuenta (con el plan de la cuenta).
  En `GET /family/members` no aparece él mismo (la app lo dibuja como "Tú" con su posición de
  `GET /family/positions`), y **sí aparece el titular** como un integrante más (`relation` desde su punto de vista).
  Los datos y controles del titular no los puede cambiar → `422`.
- **Contactos de emergencia por persona:** `GET/PUT /me/emergency-contacts` devuelve los de quien llama, no los del titular.
- **SOS de un integrante o coadministrador:** avisa también al titular (en `familyNotified`), nunca a los contactos
  de emergencia del titular.

**Quitar a alguien** (`DELETE /family/members/:id`): revocar sus tokens, dejar de aceptar su ubicación, borrar su
ubicación guardada y su ficha (o anonimizarlas según la política de retención). Avisarle por push que ya no
comparte ubicación.

**Celular del titular:** `PATCH /me { phone }` (cadena vacía lo quita). Los integrantes lo reciben en su sesión y
en `GET /me` como `familyAdminPhone` (junto con `familyAdminName`). Sale primero en "a quién llamar" de las fichas.

---

## 6. Invitaciones y alta de integrantes

`POST /family/invites { name, relation, minor }` → `FamilyInvite`:

- Código de **6 caracteres** del alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin O/0 ni I/1, para dictarlo por
  teléfono). Generar con un generador criptográfico.
- **Un solo uso**, vence a las **48 h**. `url` abre la app en "Unirse a una familia" con el código.
- `GET /family/invites` lista solo las pendientes y vigentes. `DELETE /family/invites/:id` la anula.

`GET /family/invites/code/:code` (**sin sesión**) → `InvitePreview`: quién invita, como qué y quiénes verán la
ubicación. La app normaliza el código (mayúsculas, sin espacios ni guiones). **Limitar intentos por IP y por
dispositivo**: son ~1.000 millones de combinaciones y es lo único que protege una ruta pública.

`POST /family/join { code, consent: true, guardianName? }` (**sin sesión**) → `Session` con `role: "member"`:

- Rechazar sin `consent: true`. Si la invitación es de un menor, exigir `guardianName` (adulto que autoriza).
- **Guardar el consentimiento** como registro: quién, cuándo, versión de los términos, IP y, si aplica, apoderado.
  Es la prueba legal de que el integrante (o su apoderado) aceptó compartir la ubicación.
- Marcar la invitación como `accepted`, crear el `FamilyMember` con `DEFAULT_CONTROLS` (en `src/lib/family.ts`:
  avisos de zona, batería y teléfono apagado activos; horario de regreso e inactividad apagados; `lockSharing`
  según lo que decida el administrador) y devolver la sesión.

---

## 7. Ubicación de la familia y avisos

**Lo más importante de esta sección:** hoy los avisos de la familia ("Sofía salió del colegio", "batería baja") los
calcula la app del administrador **mientras está abierta** (`detectFamilyAlerts` en `src/lib/family.ts`). Con el
backend real **los tiene que generar el servidor**, para que lleguen como push aunque nadie tenga la app abierta.
La función del cliente sirve como especificación: está probada en `src/lib/__tests__/family.test.ts`.

**Entrada:** el teléfono del integrante envía `POST /me/position` (`PositionReport`) en primer y segundo plano.
- Si `controls.lockSharing` y el integrante intenta pausar: `PUT /me/sharing` → `422`.
- Con `paused: true`, no guardar la ubicación pero sí el estado "pausado" (la familia ve que pausó).

**Lo que calcula el servidor** para cada `MemberPosition` (`GET /family/positions`, la app lo pide cada 10 s):
- `zoneId`: la zona segura que contiene el punto (dentro del polígono `points`; si la zona no tiene `points`,
  distancia al centro ≤ `radiusM`), si aplica a ese integrante
  (`memberIds` vacío = toda la familia).
- `vehicleId`: si va en un vehículo LATGPS (misma ruta y velocidad durante unos minutos). Opcional en la primera versión.
- `address`: dirección legible (geocodificación inversa; cachearla).

**Avisos** (`FamilyAlert`), solo **en el cambio de estado**, nunca repetidos mientras el estado se mantiene:

| Tipo | Cuándo | Control que lo activa |
| --- | --- | --- |
| `zone_in` / `zone_out` | Cambia `zoneId` | `safeZoneAlerts` |
| `low_battery` | Baja de **20 %** (antes estaba sobre) | `lowBatteryAlert` |
| `phone_off` | **20 min** sin reportes, o pausó | `phoneOffAlert` |
| `curfew` | Fuera de casa (zona segura con `icon: "home"`) dentro del horario `from`–`to`, que puede cruzar medianoche | `curfew.enabled` |
| `inactivity` | Sin movimiento durante `hours` (12, 24, 36 o 48); `value` = horas | `inactivity.enabled` |
| `checkin_ok` / `checkin_help` | Respondió "¿Estás bien?" | Siempre |
| `sos` | El integrante activó el SOS | Siempre |

- Con el teléfono apagado o pausado no generar `low_battery` ni avisos de zona (los datos ya no son confiables).
- `sos` y `checkin_help` nacen con `active: true` y quedan fijos arriba del mapa hasta que alguien toca
  "Lo estoy viendo" (`POST /family/alerts/:id/handle`), que guarda `handledBy` y avisa al resto.

**Notificaciones push** (`POST /me/push-tokens` registra el token de Expo/APNs/FCM):
- `sos` y `checkin_help`: prioridad máxima, canal `sos` en Android; en iOS evaluar "alertas críticas" (requiere
  permiso especial de Apple). Van a todos los administradores.
- Los demás avisos de familia: prioridad normal, sin sonido insistente. Respetar los controles de cada integrante.
- Toda push lleva `data: { type, lat, lng, memberId | vehicleId }` para que al tocarla se abra el mapa en ese punto.
- **Widget "Mi vehículo" con la app cerrada:** cuando un auto cambia de estado (enciende, se detiene, se queda sin
  señal, alerta) mandar una push **silenciosa** a los teléfonos del titular: solo `data: { "type": "widget_refresh" }`,
  **sin** `title` ni `body`; con la API de Expo, `_contentAvailable: true` y `priority: "high"`. La app lee las
  posiciones y redibuja el widget (`src/widgets/background.ts`). Máximo una cada 2 min por cuenta. Sin esto el widget
  se actualiza cada ~15 min (tarea de fondo de la app) o al abrir la app.

**Llegadas esperadas** (avisar cuando alguien **no** llega, no solo cuando entra o sale). Lógica de referencia en
`src/lib/arrivals.ts`, con tests.
- **Horario de una zona:** `SafeZone.arriveBy = { time: "08:15", days: [1..5] }` (0 = domingo). Entre esa hora y 3 horas
  después, a cada integrante de la zona (`memberIds`; vacío = toda la familia) que no esté dentro → aviso `late`
  (`zoneName`, `expectedAt`), una vez por zona, integrante y día.
- **"Avísame cuando llegue" / "Voy a…"** (`ArrivalWatch`), por única vez. Destino: una zona guardada (`zoneId`) o
  **cualquier lugar** (`place: {name, lat, lng, radiusM}`, buscado con `/places/search`; llega si está a `radiusM`,
  150 m por defecto). `deadline` es **opcional**. Rutas: `GET /family/arrival-watches` (un integrante recibe solo las
  suyas), `POST /family/arrival-watches {memberId, zoneId | place, deadline?}` (administrador), `POST
  /me/arrival-watches {zoneId | place, deadline?}` (el propio integrante), `DELETE /family/arrival-watches/:id`. Una
  activa por persona: la nueva reemplaza a la anterior. Al llegar → `status: "arrived"` y aviso `arrived`. Con
  `deadline` vencido sin llegar → `status: "late"` y aviso `late` a los administradores (push prioridad alta: puede
  ser una encerrona). Sin `deadline`, a las 12 horas → `status: "expired"`, sin aviso. `deadline` en el pasado → `422`.

---

## 8. SOS

`POST /me/sos { vehicleId?, vehicle?, phone?, notifyFamily }` → `SosEvent`:

1. Avisar a los **contactos de emergencia** (`/me/emergency-contacts`, máx. 3) por SMS o WhatsApp con un enlace
   de ubicación en vivo. Ver con GPSCONTROL qué proveedor de SMS/WhatsApp usan hoy.
2. Si `notifyFamily` y la cuenta tiene familia: push urgente a todos (salvo a quien lo activó) y un `FamilyAlert`
   `sos` activo. Llenar `notified` y `familyNotified` con los nombres avisados.
3. La app envía `POST /sos/:id/location` cada **10 s** mientras el SOS sigue activo; el servidor actualiza la
   ubicación del enlace y responde con `acknowledgedBy` ("Diego vio tu SOS").
4. Si **en 2 minutos nadie lo vio**, derivar a la central de monitoreo LATGPS y marcar `escalated: true`.
5. `POST /sos/:id/cancel` ("Estoy bien"): cerrar el evento y avisar a todos los que recibieron la alerta.

El SOS es la función más delicada: tiene que funcionar aunque falle todo lo demás (colas con reintentos, alerta
interna si un SMS no sale, monitoreo).

---

## 9. Seguridad, privacidad y retención

- **Datos de salud** (`profile`: alergias, enfermedades, remedios) y **ubicación de menores** son datos sensibles
  (Ley 19.628 y Ley 21.719). Cifrarlos en reposo, mostrarlos solo a quien corresponde (sección 5) y registrar quién
  los consulta.
- **Retención propuesta, a confirmar con legal:** posiciones de la familia, 30 días (la app solo muestra la última);
  avisos de la familia, 90 días; registro de consentimiento, mientras exista la cuenta más el plazo legal.
- **Eliminar cuenta** (`POST /me/deletion-request`): borra la cuenta, recorridos, alertas, geocercas, contactos,
  recordatorios y, si es titular de una familia, la familia completa (avisando a los integrantes). Responder con
  `completesBy` (la app muestra la fecha).
- **Login:** limitar intentos, bloquear temporalmente tras varios fallos. Revocar todos los tokens al cambiar la
  contraseña y al quitar a un integrante.
- **Enlaces de ubicación compartida:** tokens largos e impredecibles; dejan de funcionar al vencer.

---

## 10. Preguntas abiertas

Para GPSCONTROL:
1. ¿Qué endpoints existen hoy (login, vehículos, posiciones, recorridos, corta corriente) y en qué formato?
2. Corta corriente: el mock solo bloquea bajo **20 km/h** (`scheduled` si va más rápido). ¿Cuál es la regla real del equipo?
3. ¿Cuándo un equipo se considera "sin señal"? La app usa 30 min para vehículos (`OFFLINE_AFTER_MS`).
4. ¿Qué proveedor usan para SMS y WhatsApp? ¿Hay central de monitoreo que reciba el SOS escalado?

Para el negocio:
5. ¿Cómo se contrata o se cambia de plan? Hoy la app manda a WhatsApp. ¿Habrá pago en la app?
6. ¿Cuánto tiempo se guarda una familia si el plan vence?
7. Un integrante convertido en administrador: ¿pasa a tener cuenta de administrador con su propio correo y
   contraseña, o sigue entrando con la cuenta de integrante y gana permisos?
8. ¿Cuántos integrantes puede tener una familia? La app no tiene límite.

---

## 11. Cómo probar contra el backend

```bash
# .env (no subir al repositorio)
EXPO_PUBLIC_API_MODE=http
EXPO_PUBLIC_API_URL=https://<backend>/v1
EXPO_PUBLIC_WS_URL=wss://<backend>/v1/realtime
```

```bash
npx expo start
```

Recorrido mínimo para dar por buena cada fase, comparando con el modo simulado (`EXPO_PUBLIC_API_MODE=mock`):

- **Fase 1:** ingresar, ver los vehículos moviéndose en el mapa, abrir un recorrido del día, recibir una alerta,
  crear una geocerca, bloquear y desbloquear el motor, enviar y cancelar un SOS.
- **Fase 2:** con cualquier cuenta, invitar a un integrante, unirse desde otro teléfono con el código, verlo en el
  mapa, recibir el push al salir de una zona segura con la app cerrada, preguntar "¿Estás bien?", activar el SOS
  desde el teléfono del integrante y atenderlo desde el del administrador.
