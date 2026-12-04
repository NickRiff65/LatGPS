# Vencimientos y mantenciones

Una sola pantalla (Cuenta › Vencimientos) con los documentos del vehículo y sus mantenciones por kilometraje.

## Vencimientos
- **Documentos:** permiso de circulación, SOAP, revisión técnica y licencia.
- **Fecha sugerida:** permiso y SOAP al 31 de marzo; revisión técnica al fin del mes que toca según el último dígito
  de la patente; la licencia la ingresa el usuario.
- **Avisos configurables:** 30, 15, 7 y 1 día antes (se pueden quitar; siempre queda al menos uno). Cada aviso es una
  notificación programada en el teléfono, por el canal "Recordatorios".

Archivos: `src/app/reminders.tsx`, `src/lib/reminderDates.ts` (`NOTICE_OPTIONS`, `noticeLabel`),
`scheduleReminder` en `src/services/push.ts`.

## Mantenciones por kilometraje
- **Odómetro** que suma lo recorrido por el GPS.
- **Mantenciones** con plantillas (aceite, neumáticos, frenos, filtros) cada N km, con aviso antes.
- La más urgente aparece en la hoja del vehículo ("Cambio de aceite en 480 km").

Archivos: `src/app/maintenance.tsx`, `src/lib/maintenance.ts` (`MAINTENANCE_PRESETS`, `mostUrgent`),
`src/features/maintenance/MaintenanceSummary.tsx`.

## Depende del backend
- `GET /vehicles/:id/odometer` y `/me/maintenance`; `/me/reminders`. Que el servidor también mande las push como
  respaldo (hoy las programa el teléfono). Ver [backend](../backend/backend.md).
