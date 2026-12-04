# SOS

Botón rojo al centro de la barra inferior.

## Cómo funciona
- Se envía **manteniendo presionado 3 segundos** (no hay cuenta regresiva después). Es una acción crítica: no se
  quita el mantener presionado.
- Avisa a los **contactos de emergencia** (WhatsApp/SMS con la ubicación) y, si está activado "Avisar también a mi
  familia", a toda la familia con una push urgente.
- Recuerda que **no reemplaza a emergencias**: muestra los números del país (Chile: 133, 131, 132).
- **SOS de un integrante:** aviso rojo fijo arriba del mapa con vibración fuerte, "Ver" y "Llamar", y la ficha de
  emergencia visible para la familia.

## Dónde está
| Qué | Archivo |
| --- | --- |
| Hoja del SOS | `src/features/sos/SosSheet.tsx` |
| Mantener presionado | `src/components/HoldToConfirm.tsx` (`motion.holdSos` = 3000 ms) |
| Contactos de emergencia | `src/app/emergency-contacts.tsx` |
| Números por país | `EMERGENCY_NUMBERS` en `src/lib/links.ts` |
| Aviso en el mapa | `FamilyEmergencyBanner` en `src/app/(tabs)/index.tsx` |

## Depende del backend
- Ver [backend](../backend/backend.md), sección "SOS".
