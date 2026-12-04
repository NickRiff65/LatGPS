# Vehículo: panel, acciones y corte de corriente

## Hoja del vehículo (sobre el mapa)
- **Peek:** nombre, patente, estado ("En movimiento · 43 km/h", "Detenido · 2 h", "Sin señal · hace 3 h") y
  dirección.
- **Medio y completo:** mantención más urgente (por ejemplo "Cambio de aceite en 480 km"), km y viajes de hoy,
  última actualización, motor, equipo GPS (alimentación y señal) y las acciones.
- **Acciones:** Cómo llegar, Compartir ubicación (enlace que caduca), Recorridos, Corta corriente / Bloqueo seguro,
  Geocercas y Vista de calle. Íconos bicolor en `src/components/DuoIcons.tsx`.
- **Sin señal del equipo:** tarjeta con desde cuándo no reporta y botón "Avisar a LATGPS por WhatsApp". Nunca se
  dice "Apagado": el vehículo puede estar en un subterráneo o el equipo sin batería.
- **Foto del vehículo** (opcional) desde el botón de cámara.

Archivos: `src/features/map/VehicleSheet.tsx`, `src/features/map/actions.ts`, `src/lib/format.ts`
(`vehicleState`, `stateLabel`, `OFFLINE_LABEL`), `src/app/vehicle/[id].tsx` (editar nombre, color, tipo y foto),
`src/app/vehicles.tsx` (lista).

## Corte de corriente / Bloqueo seguro
- En los planes **Lite** ("Corta corriente") y **Sistema Antirrobo** ("Bloqueo seguro").
- Se activa **manteniendo presionado 2 segundos** y luego pide **PIN o Face ID / huella** (uno de los dos).
- Es una acción crítica: **no se quita el mantener presionado**.
- El PIN del corte se configura en `src/app/engine-pin.tsx` (`src/lib/enginePin.ts`).

Archivos: `src/app/engine-cut.tsx`, `src/components/HoldToConfirm.tsx`, `src/features/auth/biometrics.ts`.

## Tipos y colores
- Tipos de carrocería y colores en `src/lib/vehicles.ts` (Rojo, Grafito, Azul, Verde, Amarillo, Café).
- Los **GPS portátiles** (remolques, maquinaria) usan el plan Seguimiento Activo y no tienen corte de corriente.

## Depende del backend
- `POST /vehicles/:id/engine/commands` (con `pin` si la clave está activa) y el estado en `/vehicles/:id/engine`. Ver [backend](../backend/backend.md).
