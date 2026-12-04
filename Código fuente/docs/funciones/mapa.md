# Mapa (pestaña principal)

Pantalla de inicio: los vehículos y la familia en el mismo mapa, con la hoja del vehículo elegido abajo.

## Qué ve el usuario
- **Arriba:** logo, selector de vehículo (lista desplegable), filtros **Todo · Vehículos · Familia** y la barra
  **"¿A dónde vas?"** (abre la navegación). En escritorio, en vez de la barra hay un botón de ruta.
- **Botones laterales:** centrar en el vehículo, mi ubicación y capas (estándar, satélite, híbrido, tráfico).
- **Fila de la familia** (con familia activa): toca a alguien y el mapa vuela hacia él, con su tarjeta.
- **Etiqueta flotante** sobre el vehículo elegido: patente y estado ("En movimiento · 46 km/h").
- **Hoja del vehículo** abajo, con 3 alturas. Al subirla del todo, los controles de arriba se desvanecen al ritmo
  del dedo. Detalle en [vehiculo.md](vehiculo.md).
- **Sin conexión:** aviso con la última ubicación conocida.

## Dónde está
| Qué | Archivo |
| --- | --- |
| Pantalla | `src/app/(tabs)/index.tsx` |
| Barra superior, selector, filtros, búsqueda | `src/features/map/MapOverlays.tsx` |
| Hoja del vehículo | `src/features/map/VehicleSheet.tsx` |
| Etiqueta flotante | `src/features/map/SelectedOverlay.tsx` |
| Marcadores de vehículos | `VehicleShape.tsx` → `MinimalMarker.tsx`, geometría en `shapeGeometry.ts` |
| Marcadores de la familia | `src/features/family/MemberShape.tsx` |
| Movimiento suave del vehículo | `useInterpolatedPosition.ts` |
| Proveedor del mapa | `src/features/map/provider.ts` |
| Mapa en la web | `src/web/react-native-maps.tsx` (OpenStreetMap) |
| Escritorio (≥ 1024 px) | `src/features/map/DesktopPanel.tsx` |

## Reglas importantes
- **Marcadores con figuras del mapa** (polígonos), nunca vistas dentro de un `<Marker>`: eso cierra la app en iOS.
- **Color del vehículo:** todos los estilos de marcador toman el color elegido para el vehículo (`markerPaint.ts`).
- **Proveedor:** Google Maps en Android y en los builds de iPhone; Apple Maps solo en Expo Go para iPhone. En
  Apple Maps el relleno de los polígonos sale negro, así que ahí los marcadores van solo con trazos
  (`appleShapes.tsx`) y sin animación cuadro a cuadro.
- **Tamaño de los marcadores (Android):** sale del zoom real de la cámara (`getCamera`), y las figuras se recrean al
  cambiar el zoom (`zoomKey`), porque Android no redibuja una figura ya creada. Antes quedaban gigantes.
- **No pedir datos al mapa antes de `onMapReady`** (`getMapBoundaries`, `pointForCoordinate`): cierra la app en
  Android.
- **Expo Go** va liviano (`LITE_MAP`, `FORCE_MINIMAL`): solo el marcador minimalista y sin etiqueta flotante.
- `markerShapes.ts` es generado: no se edita (`node scripts/build-markers.mjs <carpeta>`).

## Depende del backend
- Posiciones en vivo por WebSocket (`useLivePositions` en `src/services/queries.ts`). Ver
  [backend](../backend/backend.md), sección "Tiempo real de vehículos".
