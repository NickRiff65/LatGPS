# LATGPS app

App móvil (iOS + Android) de rastreo GPS para personas y familias, reemplaza la web panel.latgps.cl.
Textos en español de Chile (es-CL). Responde en español.

@AGENTS.md

## Stack
Expo SDK 58 · React Native 0.88 · TypeScript estricto · Expo Router (rutas en `src/app/`) ·
react-native-maps · Reanimated 4 · Gesture Handler 3 · @gorhom/bottom-sheet · TanStack Query · Zustand.
Alias `@/` = `src/`.

## Dónde está cada cosa
- `src/app/` pantallas. Tabs: `(tabs)/index.tsx` (mapa), `trips.tsx`, `alerts.tsx`, `account.tsx`.
- `src/features/<área>/` lógica y componentes por función (map, family, trips, alerts, sos, geofences, auth, onboarding, navigation).
- Familia (2.0): `src/app/family.tsx`, `src/app/member/[id].tsx`, `src/lib/family.ts`, `src/mocks/family.ts`. Resumen en `docs/producto/app-2-0.md`.
- Navegación: pantalla `src/app/route.tsx`, lógica en `src/lib/route.ts`. En el auto (Android Auto, prototipo):
  `src/features/car/`, entrada en `index.js`, guía en `docs/guias/android-auto.md` (no funciona en Expo Go).
- `src/components/` design system compartido (Button, Card, Toggle, Slider, TextField, Screen, HoldToConfirm, Plate…).
- `src/theme/` colores, tipografía, tokens de movimiento, estilos de mapa. No uses colores sueltos: sale todo de aquí.
- `src/services/api/` interfaz única `ApiClient` (`client.ts`) con `mockAdapter.ts` y `httpAdapter.ts`; tipos en `types.ts`.
- `src/services/queries.ts` hooks de TanStack Query (incluye `useLivePositions`).
- `src/store/` estado global con Zustand (`session.ts`, `ui.ts`).
- `src/lib/` utilidades: `format.ts` (fechas, teléfonos por país), `links.ts`, `plans.ts`, `vehicles.ts`, `geo.ts`.
- `src/mocks/` datos simulados y simulador en vivo.
- `docs/README.md` índice de documentos: `docs/funciones/` un documento por parte de la app (mapa, vehículo, recorridos,
  alertas, familia, SOS, navegación, geocercas, vencimientos, widget, cuenta, planes); `docs/producto/`, `docs/backend/`,
  `docs/legal/`, `docs/tiendas/`, `docs/guias/`. Lee solo el de la tarea; al cambiar una función, actualiza su documento.
- `docs/pendientes.md` lista de tareas pendientes en orden. Léela solo si la tarea es "seguir con los pendientes".
- `README.md` es largo: léelo solo si necesitas endpoints, builds EAS o detalles del design system.

## Reglas del proyecto
- Datos siempre a través de `api` (`src/services/api/index.ts`). Modo por `EXPO_PUBLIC_API_MODE` (`mock` por defecto, `http` en producción).
  Si agregas un endpoint: tipo en `types.ts` + método en `client.ts` + ambos adaptadores.
- Marcadores del mapa: se dibujan con figuras del mapa (`VehicleShape.tsx` → por defecto `MinimalMarker.tsx`; familia en `MemberShape.tsx`), nunca con vistas dentro de un `<Marker>` (cierra la app en iOS).
  Mapa: Google Maps en Android y en los builds de iPhone; Apple Maps solo en Expo Go para iPhone (`APPLE_MAPS`/`MAP_PROVIDER` en `src/features/map/provider.ts`).
  En Apple Maps el relleno de los polígonos sale negro y cada figura que cambia se recrea al frente: ahí los marcadores van solo con trazos (`appleShapes.tsx`) y sin animación cuadro a cuadro.
  En Expo Go el mapa va liviano (vehículos solo con el marcador minimalista, sin etiqueta flotante); en un development build va todo activo (`LITE_MAP` / `FORCE_MINIMAL` en `(tabs)/index.tsx`).
- `src/features/map/markerShapes.ts` es generado: no lo leas ni lo edites; se regenera con `node scripts/build-markers.mjs <carpeta>`.
- Color: rojo `#CA181A` = marca y acción principal; verde solo en marcha/protegido; ámbar solo advertencias.
- Tipografía Archivo (títulos condensados, cifras tabulares). CTA principal con trapecio de la "A"; secundarios en píldora.
- Animaciones con Reanimated en el UI thread y respetando "Reducir movimiento".
- Accesibilidad: `accessibilityLabel`/rol/estado en todo control, áreas táctiles ≥ 44 px.
- Acciones críticas (corta corriente, SOS) requieren mantener presionado; no lo quites.
- Biometría, push remoto y widgets no funcionan en Expo Go: requieren development build.
- Nunca leas ni muestres `.env` (tiene API keys).

## Antes de terminar una tarea
`npm run typecheck`, `npm run lint` y `npm test` (los tests de Reanimated usan un doble en `jest.setup.js`).

## Para ahorrar contexto
- No explores todo `src/`: ve directo a los archivos de la tarea.
- Una tarea por sesión; al terminar, actualiza `docs/pendientes.md` si corresponde.
