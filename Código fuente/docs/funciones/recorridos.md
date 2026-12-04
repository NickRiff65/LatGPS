# Recorridos

Historial de viajes del vehículo elegido, por día o por rango.

## Qué ve el usuario
- **Calendario de días** arriba (los días con actividad tienen un punto). Modo **Día** o **Rango** (hasta 7 días).
- **Resumen:** km, tiempo en marcha, viajes, velocidad máxima.
- **Mapa** con los viajes del día. Al tocar un viaje se reproduce:
  - **Play / pausa** y velocidades **1x, 2x, 4x y 8x**. A 1x cada segundo son 10 segundos reales (un viaje de 5 min
    dura 30 s); parte en 1x.
  - **Gráfico de velocidad** con la línea del límite y los tramos de exceso en ámbar; tocarlo salta a ese momento.
  - Línea de tiempo arrastrable.
- **Lista de viajes** con hora, origen, destino, duración, km y "Máx. N km/h" si hubo exceso.
- **Compartir en PDF.**
- **Historial según el plan:** 15 días (Basic y Seguimiento Activo), 30 (Lite), 90 (Antirrobo). Más atrás aparece
  "¿Necesitas ver más de N días?" con el plan que guarda más.

## Dónde está
| Qué | Archivo |
| --- | --- |
| Pantalla | `src/app/(tabs)/trips.tsx` |
| Calendario | `src/features/trips/DateStrip.tsx` |
| Mapa del viaje | `src/features/trips/TripMap.tsx` |
| Reproductor | `src/features/trips/usePlayback.ts` (`BASE_SPEEDUP`) |
| Gráfico de velocidad | `src/features/trips/SpeedChart.tsx`, `src/lib/speedProfile.ts` |
| PDF | `src/features/trips/exportTrip.ts` |

## Depende del backend
- `GET /vehicles/:id/activity-days` y `GET /vehicles/:id/trips` (con `path`, `pathTimes` y `pathSpeeds` por punto y los
  eventos del viaje), sin días más antiguos que el historial del plan.

## Pendiente
- Barras de km por día de la semana.
