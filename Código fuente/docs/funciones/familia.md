# Familia

Ubicación de la familia en el mismo mapa que los vehículos, en **todos los planes**. Detalle completo y decisiones
en [App 2.0](../producto/app-2-0.md).

## Qué incluye
- **Mapa:** integrantes con su color, fila para encontrarlos con un toque y tarjeta con estado, batería y acciones
  (llamar, cómo llegar, "¿Estás bien?", ver ficha).
- **Mi familia** (`src/app/family.tsx`): integrantes, administradores, invitar y quitar.
- **Invitar** (`src/app/family-invite.tsx`): código de un solo uso, con consentimiento del integrante o de su tutor.
- **Unirse** (`src/app/join.tsx`): "Tengo una invitación familiar" en el login.
- **Modo integrante** (`src/app/member-home.tsx`): comparte su ubicación, responde "¿Estás bien?", usa el SOS.
- **Ficha del integrante** (`src/app/member/[id].tsx`, `member-edit.tsx`) y **ficha de emergencia** (grupo
  sanguíneo, alergias, enfermedades, remedios, previsión): `src/features/family/EmergencyCardSection.tsx`. Solo la
  ven los administradores, y la familia durante un SOS.
- **Mi ficha** del titular: `src/app/my-card.tsx`.
- **Zonas seguras** (casa, colegio, trabajo): ver [geocercas.md](geocercas.md).
- **Llegadas esperadas:** aviso si alguien **no** llega a una hora (`src/features/family/ArrivalWatchCard.tsx`,
  `src/lib/arrivals.ts`).
- **Avisos:** batería baja, teléfono apagado, entradas y salidas (`src/features/family/useFamilyNotices.ts`).

## Ubicación en segundo plano
- `src/features/family/locationSharing.ts`. Con la app cerrada en un development build o en la tienda; se avisa
  antes de pedir "Permitir siempre" (aviso destacado que exige Google Play).
- Un menor no puede pausar su ubicación.

## Datos de prueba
- `familia@latgps.cl` (Sistema Antirrobo con toda la familia); integrantes `diego@`, `sofia@`, `tomas@latgps.cl`;
  código de invitación `FAM234`. Datos en `src/mocks/family.ts`.

## Depende del backend
- Ver [backend](../backend/backend.md), secciones 5 a 7 (quién ve qué, invitaciones, ubicación y avisos).
