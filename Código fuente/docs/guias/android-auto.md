# LATGPS en el auto (prototipo Android Auto)

Estado: **prototipo**. El código compila (typecheck, lint, tests y el paquete de JavaScript de Android),
pero todavía no se ha probado en un auto ni en el emulador de Android Auto.

## Qué hace

Al conectar el teléfono Android al auto aparece LATGPS:

1. **Mapa** con tu posición (GPS del teléfono).
2. Botón **pin** (arriba): "¿A dónde vas?" con los integrantes de la familia que tienen ubicación y
   los vehículos de la cuenta.
3. Al elegir uno: **ruta guiada** con las tarjetas del propio auto (maniobra, calle, distancia al giro,
   la siguiente maniobra) y el tiempo, los km y la hora de llegada. La voz lee las indicaciones en
   español; el botón del parlante la silencia.
4. Si el destino se mueve (un integrante, un vehículo), se consulta cada 10 s y la ruta se recalcula
   si se movió más de 100 m. También se recalcula si te sales de la ruta.
5. Al llegar: aviso "Llegaste" y termina la navegación.

Sin sesión en el teléfono, bloqueada con Face ID/huella, o con la cuenta de un integrante, el auto
muestra un aviso en vez del mapa.

## Guía con la pantalla bloqueada (teléfono)

La ruta del teléfono parte siempre de la **ubicación del teléfono** (nunca del GPS del vehículo; el del
vehículo solo se usa cuando el destino es ese vehículo). Al iniciar la ruta:

- El GPS pasa a una tarea de segundo plano (`src/features/route/backgroundNav.ts`, cada 1 s o 3 m), así la
  guía sigue avanzando y hablando con la pantalla bloqueada o con otra app abierta. iPhone muestra el
  indicador azul; Android, la notificación fija "LATGPS te está guiando". Se apaga al llegar, al terminar
  o al salir de la ruta.
- Necesita el permiso de ubicación **"Siempre"** (se pide al iniciar la primera ruta; el texto del permiso
  cubre la familia y la ruta). Sin él, la guía sigue solo con LATGPS abierta y se avisa con un mensaje.
- La voz en iPhone usa su propia sesión de audio y el modo `audio` de segundo plano (`app.config.ts`).
- **No funciona en Expo Go** (ni en web): hace falta un development build. En Expo Go la guía funciona
  igual con la app abierta.
- Tu flecha se desliza entre lecturas del GPS (`useInterpolatedPosition`), en el teléfono y en el auto.

Pendiente de probar en un teléfono real: que la voz suene con la pantalla bloqueada y que la ruta avance
en segundo plano (la pantalla de la ruta sigue montada; React procesa las lecturas aunque no se vea).

## Cómo está hecho

- Librería [`@iternio/react-native-auto-play`](https://github.com/Iternio-Planning-AB/react-native-auto-play)
  (Android Auto y CarPlay, nueva arquitectura, sobre `react-native-nitro-modules`).
- `index.js` es la entrada de la app: carga primero los timers de la librería (para que la ruta siga
  con el teléfono bloqueado) y registra la pantalla del auto; después, Expo Router. Si la parte nativa
  no está (Expo Go, web, iPhone) falla en silencio y la app sigue igual.
- `src/features/car/`
  - `registerCar.ts`: qué se muestra al conectar (mapa, lista de destinos, avisos).
  - `carNavigation.ts`: GPS → avance por la ruta → maniobras y tiempo de llegada para el auto, y voz.
    Usa la misma lógica que la ruta del teléfono (`src/lib/route.ts`) y el mismo endpoint
    (`api.routes.directions`).
  - `CarMap.tsx`: el mapa dentro del `MapTemplate` (react-native-maps con Google Maps).
  - `glyphs.ts`: íconos (fuente de Lucide, `assets/fonts/lucide.ttf`, la registra `expo-font` en
    `app.config.ts`).
- `src/lib/carManeuver.ts`: pasos de la ruta → tipos de maniobra del auto (con tests).
- `react-native.config.js`: la librería solo se enlaza en Android hasta tener CarPlay.

## Cómo probarlo

No funciona en Expo Go: hace falta un **development build de Android** y un **teléfono Android** o el
emulador.

1. Compilar (en la nube con EAS):
   ```bash
   npx eas-cli@latest build --profile development --platform android
   ```
   Instalar el APK en el teléfono Android (o en un emulador de Android Studio).
2. Abrir LATGPS en el teléfono, iniciar sesión (`familia@latgps.cl` / `demo1234`) y **permitir la
   ubicación**.
3. Probar sin auto con el **Desktop Head Unit (DHU)** de Google (necesita Android Studio → SDK Manager
   → "Android Auto Desktop Head Unit Emulator"):
   - En el teléfono: Android Auto → tocar 10 veces "Versión" para activar el modo desarrollador →
     menú ⋮ → "Iniciar servidor de unidad principal". Activar también "Fuentes desconocidas".
   - En el computador: `adb forward tcp:5277 tcp:5277` y abrir `desktop-head-unit.exe` (en
     `Android/Sdk/extras/google/auto/`).
   - Docs: https://developer.android.com/training/cars/testing/dhu
4. En el DHU: abrir LATGPS → pin → elegir a alguien → seguir la ruta. Para simular el viaje sin
   moverse, el DHU tiene el modo "auto drive" (`onAutoDriveEnabled` recorre la ruta solo).

## Pendiente antes de publicar

- **Probar** en el DHU y en un auto real; en especial que el mapa (Google Maps dentro de la pantalla del
  auto) se dibuje. Si no, la librería permite poner un mapa nativo debajo (`NativeBackdropRegistry`).
- **Clave de Google Maps para Android**: lista. `GOOGLE_MAPS_API_KEY_ANDROID` está en EAS (development,
  preview, production; sensible). En Google Cloud (proyecto `latgps`) la clave "LATGPS Android" está
  limitada a Maps SDK for Android y a `com.latgps.app` con la SHA-1 del keystore de EAS. Al publicar en
  Google Play hay que agregar también la SHA-1 de "firma de apps de Google Play" (Play Console → Integridad).
- **Revisión de Google Play**: como app de navegación debe cumplir
  [los requisitos de calidad para autos](https://developer.android.com/docs/quality-guidelines/car-app-quality).
- **Permiso de micrófono**: la librería declara `RECORD_AUDIO` (dictado por voz). Si no se usa, quitarlo
  con un config plugin para no tener que justificarlo en Play.
- **Ruta en producción**: hoy el modo simulado usa el servidor demo de OSRM; en producción, `GET /routes`
  del backend (ver `docs/backend/backend.md`).

## CarPlay (siguiente paso)

1. Pedir a Apple el permiso **CarPlay Navigation** (`com.apple.developer.carplay-maps`) en
   https://developer.apple.com/carplay/ con la cuenta de LATGPS.
2. Con el permiso: quitar `ios: null` en `react-native.config.js` y escribir un config plugin que
   agregue el entitlement, las escenas de CarPlay en `Info.plist` y `getRootViewForAutoplay` en el
   `AppDelegate` (ver el README de la librería).
3. Compilar con Xcode 27 (la librería lo exige) vía EAS.
