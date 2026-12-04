# Navegación ("¿A dónde vas?" y "Cómo llegar")

Guía paso a paso dentro de la app, con voz, hacia el vehículo, un integrante o un lugar buscado.

## Qué ve el usuario
- **Vista previa:** ruta completa, tiempo, distancia, hora de llegada y **rutas alternativas** ("Más rápida",
  "+N min"). Botón **"Ir"**.
- **Guiando:** tarjeta oscura con la próxima maniobra, **velocidad actual y límite de la vía** (señal roja), barra
  inferior expandible al estilo de Mapas de Apple (llegada, restante, distancia y "Finalizar").
- **Llegada:** tarjeta "Llegaste" al estar a 30 m o al final de la ruta (el destino puede quedar dentro de un
  edificio).
- **Voz** configurable (Cuenta › Voz de la guía, `src/app/nav-voice.tsx`).
- **Con la pantalla bloqueada:** sigue hablando (pide "Permitir siempre" con aviso antes) y en iPhone muestra una
  **Live Activity** (pantalla bloqueada y Dynamic Island).
- **"Voy en camino"** a un integrante: le avisa la hora de llegada (`src/features/route/onTheWay.ts`).
- Abrir en Google Maps o Waze.

## Dónde está
| Qué | Archivo |
| --- | --- |
| Pantalla | `src/app/route.tsx` |
| Ruta, progreso, desvíos | `src/lib/route.ts` |
| GPS durante la guía | `src/features/route/useNavLocation.ts` |
| Voz | `src/features/route/voice.ts`, `src/lib/voices.ts` |
| Segundo plano | `src/features/route/backgroundNav.ts` |
| Live Activity (iPhone) | `src/widgets/NavActivity.ios.tsx`, `useNavActivity` en `src/widgets/index.tsx` |
| Android Auto (prototipo) | `src/features/car/`, ver [guía](../guias/android-auto.md) |

## Depende del backend
- Rutas, búsqueda de lugares y límites de velocidad deben venir del servidor (`GET /routes`, `GET /places/search`). En la demo la
  app consulta directo OSRM y Nominatim, que **no sirven para producción**. Ver [backend](../backend/backend.md).
