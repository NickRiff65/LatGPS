# LATGPS 2.0 (rama `app-2-0`)

Prueba de la versión 2.0: todo lo de la 1.0 (incluidos los cambios que estaban sin commit: eliminación de cuenta,
términos al ingresar, token del WebSocket fuera de la URL, cambio de capa sin destello) más tres cosas nuevas.

## 1. Familia en el mismo mapa

- **En todos los planes** (Basic, Lite, Seguimiento Activo y Antirrobo). La lista está en `FAMILY_PLANS` (`src/lib/plans.ts`): si un plan
  deja de incluir la familia, basta con sacarlo de ahí y la app no pide datos de la familia, el mapa no muestra el
  filtro ni integrantes, Alertas no tiene la pestaña Familia, el menú oculta Zonas seguras y "Mi familia" explica
  el plan. `useFamilyEnabled()` (`src/services/queries.ts`) aplica la regla. Un integrante invitado siempre ve su
  modo. Con datos simulados, `familia@latgps.cl` entra con Antirrobo.
- **A quién llamar:** el celular del titular (Cuenta › Mi celular, `src/app/my-phone.tsx`) sale primero en las
  fichas de emergencia, también en las que comparten los integrantes (`familyAdminPhone`). Sin él, la ficha del
  integrante ofrece agregarlo.

- Filtro arriba del mapa: **Todo · Vehículos · Familia**. Con "Familia" se ven también las zonas seguras.
- Marcadores minimalistas: el vehículo es un punto de su color con borde blanco y una flecha hacia donde va
  (detenido, un punto blanco; `src/features/map/MinimalMarker.tsx`). Los otros estilos siguen en Editar vehículo.
- Cada integrante es un punto más chico de su color con borde blanco, sin flecha, dibujado con figuras del mapa
  (`src/features/family/MemberShape.tsx`), sin vistas dentro de un `<Marker>` y sin animaciones en bucle.
- Al tocarlo: tarjeta con estado ("En Colegio", "En Auto de la familia · 54 km/h", "Sin señal · hace 2 h"),
  batería, precisión, **Llamar**, **Cómo llegar**, **¿Estás bien?** y sus controles.
- Cuenta › **Mi familia** (`src/app/family.tsx`): lista con estado, zonas seguras, actividad reciente,
  "Preguntar a todos si están bien" e "Invitar a un familiar".
- Controles por integrante (`src/app/member/[id].tsx`): llegadas/salidas de zonas, batería baja, horario de regreso,
  sin movimiento (adultos mayores) y, para menores,
  "no puede pausar su ubicación".
- Datos simulados: Diego (va en el auto), Sofía (colegio ↔ plaza), Tomás (liceo, batería baja),
  Rosa y Hernán (abuelos; él sale a caminar y entra y sale de la zona). Ver `src/mocks/family.ts`.
- **Cuenta de prueba familia:** ingresa con `familia@latgps.cl` (cualquier contraseña de 4+ caracteres).
  Trae 2 autos (Auto de la familia y Camioneta, ambos en movimiento), 1 remolque y la familia Diego
  (pareja) + 3 hijos: Tomás (17, liceo), Sofía (11) y Martina (7), las dos en el colegio. Con cualquier otro
  correo se ve la familia de siempre (con abuelos).

## 2. SOS más fuerte

- Avisa a los contactos de emergencia **y a toda la familia** (interruptor en la hoja, encendido por defecto).
- Funciona sin vehículo: basta la ubicación del teléfono.
- Sigue activo aunque se cierre la hoja: píldora roja "SOS activo · 02:13" arriba de todas las pantallas.
- Reenvía la ubicación del teléfono cada 10 s, muestra quién ya lo vio ("Diego · Lo vio hace 5 s") y,
  si nadie responde en 2 minutos, lo deriva a la central LATGPS.
- Cancelar pide confirmación ("¿Estás bien?") para que un toque accidental no apague un SOS real.
- **SOS de un integrante**: aviso rojo fijo arriba del mapa con vibración fuerte, "Ver", "Llamar" y
  "Lo estoy viendo" (avisa al resto que alguien se hizo cargo). Para probarlo, entra con `sofia@latgps.cl`
  y activa el SOS desde su inicio.
- Android: canal de notificación `sos` con prioridad máxima y paso por "No molestar".

## 3. Listo para development build

- En **Expo Go** el mapa va liviano: los vehículos se ven, pero siempre con el marcador minimalista (los detallados eran los que cerraban la app), y sin etiqueta flotante.
- En un **development build** se activa todo (vehículos, etiqueta flotante, mapa apagado): así sabemos si
  el cierre en iOS era de Expo Go. Si la app se vuelve a cerrar, `EXPO_PUBLIC_MAP_SAFE=1` oculta los vehículos.
- La familia se muestra en ambos.
- `app.config.ts`: `owner: 'latgps'`, `version: '2.0.0'` y el proyecto de EAS `@latgps/latgps` ya vinculado (`extra.eas.projectId`).

### Cómo probar

**En Expo Go (lo que usamos hoy; `npm start` ya abre en modo Expo Go):**
```bash
npm start
```
Escanea el QR con la cámara del iPhone.

**Development build en el iPhone (todo activo, Face ID y push):**
Requiere una cuenta de **Apple Developer Program** (pago) para instalar en un iPhone físico.
```bash
npx eas-cli@latest login
# El proyecto ya está vinculado (eas init hecho el 6/11/2026).
npx eas-cli@latest device:create        # registra tu iPhone (abre un enlace en el teléfono)
npx eas-cli@latest build --profile development --platform ios
```
Instala el build desde el enlace o QR que entrega EAS, activa el **Modo de desarrollador** en el iPhone
(Ajustes › Privacidad y seguridad) y luego:
```bash
npm run start:dev-client
```

### Qué revisar en el development build
1. Abrir el mapa varias veces: ¿se cierra la app con los vehículos dibujados? Si no, el cierre era de Expo Go.
2. Face ID: Cuenta › Ingresar con Face ID, cerrar y volver a abrir.
3. Push: activar notificaciones y comprobar que se registra el token (las credenciales APNs se crean en el primer build).
4. Familia: filtro, tarjeta, "¿Estás bien?" (responde a los ~5 s), controles.
5. SOS: activarlo, cerrar la hoja (debe quedar la píldora), ver que Diego y Tomás lo "ven", cancelarlo.
6. SOS desde el teléfono de un integrante → aviso rojo en el mapa del administrador.

## Pendiente para producción

- Backend: endpoints de familia y SOS (README → Endpoints) y envío real de push al canal `sos`.
- Ubicación de los teléfonos de la familia en segundo plano (expo-location + expo-task-manager,
  `UIBackgroundModes: location`): necesita development build y el backend que la reciba.
- Invitación real de un solo uso, editor de zonas seguras y respuesta "¿Estás bien?" en el teléfono del integrante.
- iOS: alertas críticas (suenan en silencio) requieren pedir el permiso especial a Apple.
- Consentimiento visible para los menores y adultos rastreados (ver `docs/tiendas/cumplimiento.md`).

## Ver la app en el navegador (web)

```bash
npm run web
```
Abre http://localhost:8081 (o el puerto que indique). En pantallas anchas la app se muestra en una
columna del ancho de un teléfono, centrada (`src/components/WebFrame.tsx`). También puedes usar el modo
dispositivo del navegador (F12 › ícono de celular).

- `react-native-maps` no existe en web: Metro lo reemplaza por `src/web/react-native-maps.tsx`
  (ver `metro.config.js`), un mapa propio con teselas de OpenStreetMap (Esri en satelital) que dibuja
  los mismos autos, familia, zonas y recorridos. Se arrastra, hace zoom con la rueda o con + / −.
- La sesión de prueba se guarda en `localStorage` (en el teléfono va en el llavero).
- No funcionan en web: Face ID, notificaciones push, vibración, bloqueo de capturas ni la capa de tráfico.
- Es para revisar la app en el computador, no para publicar: las teselas públicas de OpenStreetMap no
  admiten tráfico de producción.

### Versión de escritorio (responsiva)

Según el ancho de la ventana del navegador:
- **Menos de 1024 px:** la app de teléfono en una columna centrada.
- **1024 px o más:** diseño de escritorio. Barra lateral (Mapa, Recorridos, Alertas, Cuenta, Mi familia y SOS),
  mapa a pantalla completa con un panel izquierdo de vehículos y familia (`src/features/map/DesktopPanel.tsx`),
  el detalle del vehículo en una columna a la derecha y botones de zoom. Las demás pantallas van en una
  columna legible de 760 px y la hoja SOS se centra. La lista y el detalle se ocultan con la pestaña de flecha
  de su borde (quedan visibles en el borde de la pantalla para volver a abrirlos).
- En iPhone y Android no cambia nada (`useIsDesktop()` en `src/components/WebFrame.tsx` es siempre false).

## Avisos de la familia (batería, teléfono apagado, zonas seguras)

- Se detectan comparando la ubicación anterior y la nueva de cada integrante (`detectFamilyAlerts` en
  `src/lib/family.ts`): batería bajo el 20 % (sin cargar), teléfono apagado o sin enviar ubicación, y
  entrada o salida de una zona segura. Cada uno avisa una vez por cambio.
- Se activan o desactivan **por integrante** en su ficha (Llegadas y salidas, Batería baja, Teléfono apagado).
- No son invasivos: un mensaje breve abajo, sin sonido ni vibración, y quedan en Mi familia › Actividad reciente.
  Mi familia › "Mostrar avisos en pantalla" los apaga todos. Los SOS siguen con su aviso fijo en el mapa.
- Con datos simulados las zonas cambian solas (Sofía sale del colegio cada 4 min).
- Backend: debe generar estos avisos con la misma regla y enviarlos como push de prioridad baja (sin sonido).

## Modo integrante e invitaciones

- **Invitar** (administrador): Mi familia › Invitar a un familiar (`src/app/family-invite.tsx`). Nombre, relación
  y si es menor; entrega un código de 6 caracteres (sin O/0/I/1) que vence en 48 h y sirve una vez.
- **Unirse** (sin cuenta): login › "Tengo una invitación familiar" (`src/app/join.tsx`), o el enlace
  `/join?code=…`. Antes de aceptar se ve qué se comparte y quién lo ve; un menor necesita el nombre del adulto
  responsable que autoriza. Con datos simulados: código **FAM234** (Rosa, abuela).
- **Inicio del integrante** (`src/app/member-home.tsx`): estado de "compartiendo tu ubicación", responder
  "¿Estás bien?", botón SOS (sin vehículo), quién ve su ubicación y pausar (bloqueado si es menor con
  "no puede pausar"). Con datos simulados: `sofia@latgps.cl` o `tomas@latgps.cl`.
- **Ubicación** (`src/features/family/locationSharing.ts`): con la app abierta en Expo Go y web; con la app
  cerrada solo en development build (tarea `latgps-share-location`, permiso "Siempre", indicador azul en iOS y
  notificación fija en Android). Envía también la batería (expo-battery).
- Rutas por rol en `src/app/_layout.tsx`: el integrante solo ve su inicio; al cerrar sesión vuelve al login.
- Los datos simulados viven en la memoria del mismo teléfono: para ver al integrante y al administrador hay que
  entrar y salir en el mismo dispositivo (en producción lo une el backend).

## Zonas seguras: crear y editar

- Zonas seguras (barra lateral en escritorio, o Mi familia) › **Nueva**, o tocar una zona para editarla
  (`src/app/safe-zone-editor.tsx`): nombre, ícono, centro en el mapa (tocar o arrastrar el pin), radio de
  50 m a 1 km y a quién aplica (toda la familia o algunos). También se puede eliminar.
- En escritorio el editor se abre como ventana sobre el mapa (`DesktopDialog` en `src/components/Screen.tsx`).

## Administradores y quitar integrantes

- Ficha del integrante › **Administración**: "Administra la familia" (máximo 2 administradores: el titular de
  la cuenta, que no se puede quitar, y un adulto más; un menor no puede) y "Quitar de la familia" (con
  confirmación). Reglas en `adminBlockReason` (`src/lib/family.ts`, con tests).
- Mi familia muestra la insignia **Administra** junto a quien tiene el rol.

## Ficha del integrante

- Ficha del integrante › **Ficha › Editar** (`src/app/member-edit.tsx`): nombre, relación, fecha de nacimiento
  (la edad se calcula), celular, menor de edad, grupo sanguíneo, alergias, enfermedades, remedios, previsión,
  médico, colegio o trabajo y notas.
- La edad aparece en Mi familia y en la ficha; lo urgente (alergias, condiciones, sangre) aparece en el aviso
  rojo del mapa si esa persona activa el SOS.
- Son datos de salud (sensibles): el backend debe cifrarlos y mostrarlos solo a quienes administran.

## Compartir la ficha de emergencia

- Ficha del integrante › **Compartir ficha** (mensaje para WhatsApp, SMS o correo) y **PDF** (para imprimir o
  enviar; en web abre la impresión del navegador). El integrante también la comparte desde su inicio
  (Mi ficha de emergencia). En un computador sin menú de compartir, la ficha se copia al portapapeles.
- Contenido (`emergencyCardText` en `src/lib/family.ts`): primero alergias, enfermedades, remedios y sangre;
  después edad, previsión, médico, colegio y notas; al final a quién llamar (administradores con teléfono y
  el celular del integrante).
