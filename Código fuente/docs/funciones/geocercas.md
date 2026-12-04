# Geocercas y zonas seguras

Dos tipos de zona con el mismo editor:
- **Geocercas** del vehículo: avisan cuando el vehículo entra o sale.
- **Zonas seguras** de la familia (casa, colegio, trabajo): avisan llegadas y salidas de los integrantes.

## Qué ve el usuario
- **Lista** con una miniatura del mapa de cada zona (`src/features/geofences/ZoneThumb.tsx`).
- **Editor:** buscar un lugar o usar "Mi ubicación", y dibujar un **círculo** (radio ajustable) o un **polígono**
  tocando puntos en el mapa. Íconos por tipo de lugar.

## Dónde está
| Qué | Archivo |
| --- | --- |
| Geocercas (lista y editor) | `src/app/geofences.tsx`, `src/app/geofence-editor.tsx` |
| Zonas seguras (lista y editor) | `src/app/safe-zones.tsx`, `src/app/safe-zone-editor.tsx` |
| Editor de forma | `src/features/geofences/ZoneShapeEditor.tsx` |
| Buscar lugar | `src/features/geofences/PlaceSearch.tsx`, `src/features/family/PlacePicker.tsx` |
| Cálculos (dentro/fuera, área) | `src/lib/zones.ts` |

## Depende del backend
- Guardar las zonas y generar las alertas de entrada y salida aunque nadie tenga la app abierta.
