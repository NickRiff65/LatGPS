# Fichas de privacidad y revisión: App Store y Google Play

Respuestas para copiar en App Store Connect y Play Console, según lo que la app hace hoy (rama
`claude/charming-antonelli-45d3c5`, revisadas el 20-11-2026: mantenciones, vencimientos, notificaciones con
botones, widget y Live Activity). Si se agrega analítica, reporte de errores o publicidad,
hay que actualizarlas.

---

## Apple: App Privacy (App Store Connect → App Privacy)

**¿Recopilan datos?** Sí. **¿Rastreo (tracking) para publicidad?** No. No hay SDK de publicidad ni analítica,
así que **no** hace falta App Tracking Transparency.

Para cada tipo: *Linked to user* = Sí; *Used for tracking* = No.

| Categoría (Apple) | Tipo | Propósito |
| --- | --- | --- |
| Location | Precise Location | App Functionality |
| Location | Coarse Location | App Functionality |
| Contact Info | Name | App Functionality |
| Contact Info | Email Address | App Functionality |
| Contact Info | Phone Number | App Functionality |
| Health & Fitness | Health | App Functionality (fichas de emergencia: alergias, enfermedades, remedios, grupo sanguíneo) |
| Contacts | Contacts | App Functionality (solo el contacto que se elige como contacto de emergencia) |
| User Content | Photos or Videos | App Functionality (foto del vehículo, opcional) |
| User Content | Other User Content | App Functionality (nombres de vehículos, geocercas, notas, mantenciones y vencimientos) |
| Identifiers | User ID | App Functionality |
| Identifiers | Device ID | App Functionality (token de notificaciones push) |

No se declara: Financial Info, Browsing History, Purchases, Diagnostics, Usage Data (no hay analítica).

**Search History:** las búsquedas de "¿A dónde vas?" pasan por el servidor solo para responder; los lugares
recientes se guardan **solo en el teléfono**. Si el backend guarda las búsquedas (por ejemplo, en registros por
más tiempo del necesario), hay que declarar *Search History · App Functionality*. Confirmarlo con backend.

**Widget y Live Activity:** no agregan tipos de datos (muestran en el teléfono lo mismo que la app). Los datos
del widget quedan en el grupo de la app (`group.com.latgps.app`), dentro del teléfono.

**Notas de Apple a revisar:**
- Ubicación en segundo plano (`isIosBackgroundLocationEnabled`): la usan el modo integrante (compartir con la
  familia con la app cerrada) y la guía de navegación. La revisión puede pedir explicarlo: ver notas abajo.
- `UIBackgroundModes: audio` es para la voz de la guía con la pantalla bloqueada. Explicarlo en las notas.
- Si al subir el build llega un correo de "missing required reason API", declarar en `ios.privacyManifests`.

---

## Google Play: Data safety (Play Console → Contenido de la app → Seguridad de los datos)

**Preguntas generales**
- ¿Recopila o comparte datos de usuario de los tipos requeridos? **Sí**.
- ¿Todos los datos se cifran en tránsito? **Sí** (HTTPS/WSS obligatorio fuera de desarrollo).
- ¿Ofrecen una forma de pedir que se borren los datos? **Sí** → URL: `https://latgps.com/eliminar-cuenta`.
- Cuentas: la app **no permite crear cuentas**; se crean al contratar ("Inicio de sesión con nombre de usuario
  y contraseña").

**Datos recopilados** (ninguno se "comparte" con terceros en el sentido de Google: los encargados que procesan
por cuenta de LATGPS no cuentan como compartir). Todos: *Recopilado*, *No es opcional* salvo donde se indica,
*Procesado de forma efímera* = No.

| Tipo (Google) | Recopilado | Opcional | Propósito |
| --- | --- | --- | --- |
| Ubicación aproximada | Sí | No | Funcionalidad de la app |
| Ubicación precisa | Sí | No | Funcionalidad de la app |
| Info personal: Nombre | Sí | No | Funcionalidad de la app, Administración de la cuenta |
| Info personal: Dirección de correo | Sí | No | Administración de la cuenta, Comunicaciones del desarrollador |
| Info personal: Número de teléfono | Sí | Sí | Funcionalidad de la app |
| Salud y actividad física: Información de salud | Sí | Sí | Funcionalidad de la app |
| Contactos | Sí | Sí | Funcionalidad de la app |
| Fotos y videos: Fotos | Sí | Sí | Funcionalidad de la app |
| Archivos y docs / Otro contenido del usuario (incluye mantenciones y vencimientos) | Sí | Sí | Funcionalidad de la app |
| Identificadores de dispositivo u otros (token push) | Sí | Sí | Funcionalidad de la app |

### Ubicación en segundo plano (Google Play: declaración de permisos)
`ACCESS_BACKGROUND_LOCATION` está en el manifiesto (expo-location con `isAndroidBackgroundLocationEnabled`),
así que Play Console pide el **formulario de declaración de ubicación en segundo plano** con un **video**:

- **Función principal:** compartir la ubicación de un integrante con su familia con la app cerrada (seguridad
  familiar), y la guía de navegación por voz con la pantalla bloqueada.
- **Aviso destacado en la app (ya está):**
  - Familia: la pantalla "Antes de unirte" dice que se comparte la ubicación "también con la app cerrada" y
    pide aceptar antes de pedir el permiso.
  - Navegación: antes de pedir "Permitir siempre" aparece "Guía con la pantalla bloqueada" con la explicación
    (`src/features/route/backgroundNav.ts`).
- **Video (30 s):** unirse a una familia con un código → pantalla "Antes de unirte" → aceptar → permiso del
  sistema "Permitir siempre" → notificación fija "LATGPS comparte tu ubicación". Y en "Cómo llegar": iniciar →
  aviso → permiso → bloquear la pantalla y oír la indicación.
- Si Google lo rechaza, alternativa: quitar el segundo plano de la navegación y dejarlo solo en familia.

---

## Notas para los revisores (en inglés, para ambas tiendas)

Crear antes en el **backend real** una cuenta de prueba que no venza, con:
- **Sistema Antirrobo** (todas las funciones; si aún no está a la venta, Lite), **2 vehículos** con el simulador moviéndose (uno en marcha, uno detenido).
- Una **familia** con 2 integrantes simulados que se mueven, una zona segura y una ficha de emergencia.
- Términos ya aceptados **no**: que el revisor vea la pantalla de aceptación.
- El corte de corriente debe ir a un equipo de prueba (no a un auto real) o simularse.

Texto para pegar (cambiar usuario y contraseña):

```
LATGPS is a GPS tracking app for customers who have a LATGPS GPS device installed in their vehicle.
Accounts are created by LATGPS when the service is contracted, so the app has no sign-up.

Demo account:
  Email: [DEMO EMAIL]
  Password: [DEMO PASSWORD]

The demo account has two simulated vehicles (one moving) and a family with two simulated members.

What to try:
1. Accept the Terms and Privacy Policy (shown on first login).
2. Map tab: tap a vehicle to see its live position, speed and actions. Tap a family member in the row
   at the bottom of the map to see their location.
3. "Cómo llegar" (Directions) starts turn-by-turn voice guidance to the vehicle.
4. "Bloqueo seguro" (engine cut) requires press-and-hold and Face ID or fingerprint. In the demo
   account it is connected to a test device, not a real car.
5. SOS (red button in the tab bar): hold to send an alert with the location to the family and
   emergency contacts. In the demo account no real messages are sent.

Background location: a family member who joins with an invitation code shares their location with
the family also when the app is closed (family safety). The app explains this before asking for the
"Always" permission, and the member can see it in a persistent notification (Android) or the blue
indicator (iOS). Turn-by-turn guidance also uses background location and audio so voice directions
continue with the screen locked, only during an active trip.

Home screen widget (iOS and Android) and Live Activity (iOS): they show the selected vehicle's status and
last location, and the next turn during navigation. They need the app to be opened once after login.

Notifications: in "Configurar alertas" (Account > Alert settings), "Probar en mi teléfono" sends a sample
notification so you can see how alerts arrive, including the action buttons.

Health data: the optional "emergency card" (allergies, conditions, medications, blood type) is only
visible to family admins and shown to the family during an SOS. It is not used for any other purpose.

Contact: contacto@latgps.com · WhatsApp +56 9 4467 7659
```
