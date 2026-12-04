# Documentos de LATGPS

Índice de todo lo escrito sobre la app. Cada carpeta agrupa un tema.

## Funciones de la app (`funciones/`)
Un documento por cada parte de la app: qué ve el usuario, en qué archivos está, reglas importantes y qué necesita
del backend.

| Documento | Qué cubre |
| --- | --- |
| [Mapa](funciones/mapa.md) | Pestaña principal, marcadores, filtros, "¿A dónde vas?", capas, escritorio |
| [Vehículo](funciones/vehiculo.md) | Hoja del vehículo, acciones, sin señal, corte de corriente / bloqueo seguro |
| [Recorridos](funciones/recorridos.md) | Calendario, reproducción 1x–8x, gráfico de velocidad, PDF |
| [Alertas y notificaciones](funciones/alertas-y-notificaciones.md) | Pestaña Alertas, configurar alertas, push y botones |
| [Familia](funciones/familia.md) | Integrantes en el mapa, invitaciones, fichas, llegadas esperadas |
| [SOS](funciones/sos.md) | Botón SOS, contactos de emergencia, aviso a la familia |
| [Navegación](funciones/navegacion.md) | Guía por voz, alternativas, velocidad y límite, Live Activity |
| [Geocercas y zonas seguras](funciones/geocercas.md) | Zonas de vehículos y de la familia, editor de círculo y polígono |
| [Vencimientos y mantenciones](funciones/vencimientos-y-mantenciones.md) | Documentos del vehículo y mantenciones por km |
| [Widget](funciones/widget.md) | Widget "Mi vehículo", mini mapa, actualización con la app cerrada |
| [Cuenta y acceso](funciones/cuenta-y-acceso.md) | Carga, login, Face ID, términos, pestaña Cuenta, modos de datos |
| [Planes](funciones/planes.md) | Basic, Lite, Seguimiento Activo y Sistema Antirrobo |

## Producto (`producto/`)
- [PRD de LATGPS](producto/prd-latgps.html): documento de producto completo (también publicado como artefacto).
- [App 2.0](producto/app-2-0.md): familia en el mapa, SOS, development build, web y escritorio.

## Backend (`backend/`)
- [Entrega al equipo informático](backend/entrega-equipo-informatico.md): qué construir para conectar la app con los
  GPS, mapa de endpoints app ↔ GPSCONTROL, cómo conectar y probar. **Empezar por aquí.**
- [Especificación del backend](backend/backend.md): endpoints, fases, reglas de la familia, avisos, SOS, privacidad.
- [API de GPSCONTROL](backend/gpscontrol-api.md): prueba real con la plataforma de los equipos.

## Legal (`legal/`)
Textos que se publican en latgps.com. `node scripts/build-legal.mjs` arma las páginas y el texto de la app.
- [Términos de uso](legal/terminos.md) · [Política de privacidad](legal/privacidad.md) ·
  [Eliminar cuenta](legal/eliminar-cuenta.md)

## Tiendas y cumplimiento (`tiendas/`)
- [Cumplimiento](tiendas/cumplimiento.md): lo que falta para publicar (legal, seguridad, tiendas).
- [Fichas de las tiendas](tiendas/tiendas.md): App Privacy, Data safety, ubicación en segundo plano, notas para
  revisores.
- [Claves de Google Maps](tiendas/google-maps-claves.md): restringirlas y la clave del mini mapa.

## Guías (`guias/`)
- [Android Auto](guias/android-auto.md): prototipo de la pantalla del auto.

## Tareas
- [Pendientes](pendientes.md): lista de tareas en orden.
