# Planes

Los mismos de [latgps.com](https://latgps.com/#planes). **Todos incluyen la familia.**

| Plan | Precio (web) | Historial | Corte de corriente | Notas |
| --- | --- | --- | --- | --- |
| Basic | $89.990/año + dispositivo | 15 días | No | Instalación autogestionada |
| Lite | $150.000/año + dispositivo | 30 días | Sí ("Corta corriente") | |
| Seguimiento Activo | $150.000/año + dispositivo | 15 días | No | GPS portátil sin cables |
| Sistema Antirrobo | Próximamente | 90 días | Sí ("Bloqueo seguro") | Antes se llamaba "Alma" en la app |

## Reglas
- Funciones por plan: `PLAN_FEATURES` en `src/lib/plans.ts`. Nombres y descripciones: `PLAN_INFO` (Antirrobo con
  `available: false` aparece como "Próximamente").
- El servidor manda `basic`, `lite`, `seguimiento_activo` o `antirrobo`. `alma` se lee como `antirrobo`; cualquier
  otro valor, como `lite` (`normalizePlan`).
- "¿Necesitas ver más días?" en Recorridos solo ofrece planes a la venta y del mismo tipo de equipo
  (`historyUpgrades`).
- El nombre del corte depende del plan: `engineCutName`.

Pantalla: `src/app/plan.tsx`. Si cambian precios o días en la web, actualizar `plans.ts`, los Términos y la
Política (`docs/legal/`).
