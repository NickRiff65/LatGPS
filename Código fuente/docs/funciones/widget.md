# Widget "Mi vehículo" y Live Activity

Requieren un **development build** o la app de la tienda (no funcionan en Expo Go). Se hacen con `expo-widgets`.

## Widget de inicio (iPhone y Android)
- **Solo autos** (sin remolques ni GPS portátiles): nombre, patente, estado en color, dirección y hora del último
  reporte.
- **Mini mapa** a la derecha con el auto al centro, en su color (si hay clave de Maps Static API).
- **Con más de un auto:** tocarlo pasa al siguiente sin abrir la app (en iPhone desde iOS 17). Puntos ● ○ arriba
  indican cuál es. Parte en el auto elegido en la app.
- **iPhone:** tamaños chico y mediano en inicio, y rectangular y en línea en la pantalla bloqueada.

## Cómo se actualiza
- **Con la app abierta:** cada vez que cambia la posición (`WidgetSync` en `src/widgets/index.tsx`).
- **Con la app cerrada:** una tarea cada ~15 min (mínimo de Android; en iPhone cuando el sistema decida). No corre si
  el usuario cerró la app a la fuerza.
- **Al instante:** push silenciosa del servidor con `{ "type": "widget_refresh" }`.

## Dónde está
| Qué | Archivo |
| --- | --- |
| Diseño Android / iPhone | `src/widgets/VehicleWidget.android.tsx`, `VehicleWidget.ios.tsx` |
| Datos, mini mapa, auto mostrado | `src/widgets/data.ts` |
| Tarea de fondo y push | `src/widgets/background.ts` (se carga desde `index.js`) |
| Sincronización con la app | `src/widgets/index.tsx` |
| Configuración | plugins `expo-widgets` y `expo-background-task` en `app.config.ts` |

## Live Activity de la navegación (solo iPhone)
- Próxima maniobra, distancia, hora de llegada, barra de progreso y lo que falta, en la pantalla bloqueada y la
  Dynamic Island. Se cierra sola al llegar. `src/widgets/NavActivity.ios.tsx`.

## Configuración pendiente
- Clave `EXPO_PUBLIC_GOOGLE_STATIC_MAPS_KEY` para el mini mapa: ver
  [claves de Google Maps](../tiendas/google-maps-claves.md), sección 3.
- Push silenciosa desde el backend: ver [backend](../backend/backend.md), "Notificaciones push".
- Live Activity durante un SOS o con un corte de corriente pendiente.
