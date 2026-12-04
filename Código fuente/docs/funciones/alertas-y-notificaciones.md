# Alertas y notificaciones

## Pestaña Alertas
- Lista de alertas del vehículo y de la familia, con filtros por tipo. Al tocar una, el mapa va al punto del evento.
- Archivos: `src/app/(tabs)/alerts.tsx`, `src/features/family/FamilyAlertsList.tsx`, textos en
  `src/features/alerts/copy.ts`.

## Configurar alertas (Cuenta › Configurar alertas)
Por vehículo, cada alerta se enciende o apaga:

| Alerta | Detalle |
| --- | --- |
| Movimiento con motor apagado | Posible grúa o robo |
| Encendido y apagado del motor | |
| Exceso de velocidad | Límite con marcas cada 20 km/h |
| Entrada y salida de geocercas | |
| Desconexión del equipo | Alguien desconectó el GPS o la batería |
| Batería baja | Solo GPS portátiles |
| Uso en horario no permitido | Horarios rápidos (00–06, 22–06, 23–07) o personalizados |

**¿Cómo te avisamos?** Notificaciones en el celular, WhatsApp (número con código de país) y correo.

Archivo: `src/app/alert-settings.tsx`.

## Cómo llegan al teléfono
- **Catálogo** con el título, el texto, el canal, la prioridad y los botones de cada alerta:
  `src/features/alerts/notificationCatalog.ts`. Es la referencia para el servidor que envía las push.
- **Canales de Android** (el usuario los ajusta en Ajustes): SOS de la familia, Seguridad del vehículo, Alertas del
  vehículo, Avisos de la familia y Recordatorios.
- **Botones:** "Ver en el mapa", "Bloquear motor" (si el plan lo incluye; solo abre la pantalla de corte, que sigue
  pidiendo mantener presionado y PIN o huella), "Llamar", "Lo estoy viendo".
- **Vista previa** en Configurar alertas y botón **"Probar en mi teléfono"**.
- Archivos: `src/services/push.ts` (canales, categorías, prueba), `src/features/alerts/NotificationResponses.tsx`
  (qué pasa al tocar), `src/features/alerts/NotificationPreview.tsx`.

## Avisos con la app abierta
- Banner animado propio arriba de la pantalla (`BannerHost` en `src/components/Overlays.tsx`).
- Batería baja de GPS portátiles: `src/features/alerts/useDeviceBatteryNotices.ts`.

## Depende del backend
- Generar las alertas y mandar las push reales con los textos del catálogo. Ver [backend](../backend/backend.md).
