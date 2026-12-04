# Pendientes app LATGPS

Revisión en iPhone del 2 de noviembre de 2026. Las prioridades 1, 2 y 3 ya están hechas
(el vehículo se dibuja con figuras del mapa en `src/features/map/VehicleShape.tsx`; también cubre la mejora de diseño 1).

## Correcciones que faltan (en este orden)

### Prioridad 4: pantallas puntuales (hecha, rama claude/charming-antonelli-45d3c5, 16-nov-2026)
Probada en la vista web; falta revisarla en iPhone y Android.
- 15. Switches: hecho (thumb blanco con check, riel gris claro apagado).
- 16. Hecho. Todas las pantallas con volver tienen una barra fija con desenfoque al bajar (`Screen`);
  "Otro horario" con desde/hasta; slider con marcas cada 20 km/h y háptico cada 10.
- 17. Hecho: la lista termina sobre el botón SOS (`SOS_OVERHANG` en `TabBar.tsx`).
- 18. Hecho: el día elegido se centra; cada viaje tiene un botón de reproducir y al tocarlo sube al mapa;
  "Viajes · paradas" ya estaba.
- 19. Hecho: miniatura con la forma de la zona, "Para <vehículo>" y selector de vehículo; en el editor,
  "Ubicación del auto" y "Mi ubicación". El buscador y el nombre automático ya estaban.
  El radio mín./máx. ya no aplica: las zonas se dibujan punto por punto.
- 20. Hecho: el borde y "Guardar" ya estaban; la hoja (modal) ya no deja el margen de la barra de estado.
- 21. Hecho: "Agregar" desactivado hasta tener nombre y número; "Elegir de mis contactos" (expo-contacts, no en web);
  mensaje de prueba por WhatsApp; quitar deslizando o con el botón, con "Deshacer".
  Nota: expo-contacts es nativo; el development build necesita uno nuevo.
- 22. Hecho: fecha sugerida (`src/lib/reminderDates.ts`, tabla editable) con "Usar esta fecha".
  Editar al tocar y no duplicar ya estaban. Quedó con confirmación al eliminar (sin deslizar) y sin bottom sheet.
- 23. Hecho: la tarjeta del plan es oscura en los dos temas.
- 24. Hecho: menos espacio arriba, correo como `username`, `associatedDomains` (webcredentials:latgps.cl y
  panel.latgps.cl). Falta publicar `/.well-known/apple-app-site-association` en esos dominios.

### Prioridad 5: funciones pendientes (revisada el 20-nov-2026)
- 25. Hecho. Splash animado y onboarding de 3 pasos funcionan; los textos ahora incluyen familia y "Cómo llegar".
- 26. Existe (Face ID / huella al abrir y al entrar, `faceIDPermission` en app.config). Falta probarlo en un
  development build: no funciona en Expo Go.
- 27. Hecho: play/pausa, 1x–8x, línea de tiempo y velocidad en vivo (revisado en la web).
- 28. Hecho: "Sin señal del equipo" (antes decía "Apagado") con "Sin señal · hace 2 h", "Última ubicación:",
  tarjeta con desde cuándo y "Avisar a LATGPS por WhatsApp"; el equipo dice "Sin conexión".

Al terminar: resumen por punto y probar en iPhone y Android.

## Conexión con los GPS (equipo informático)

Entrega del 27-11-2026: guía en `docs/backend/entrega-equipo-informatico.md` (qué construir, mapa de endpoints
app ↔ GPSCONTROL, cómo conectar y probar). La carpeta para enviar se arma con
`node scripts/build-entrega-ti.mjs <carpeta>` (documentos en HTML, contrato de datos y código fuente sin claves).

## Legal, seguridad y tiendas (antes de publicar)

Detalle en `docs/tiendas/cumplimiento.md`. Revisado el 20-11-2026.
- Términos y Política de privacidad: borradores en `docs/legal/` (actualizados con mantenciones, vencimientos,
  widget y rutas). Ya tienen razón social, RUT, domicilio, correo, planes y plazos de
  conservación. Falta: 17 datos entre corchetes (proveedor de rutas, país de los servidores, plazos de borrado y
  facturación, y lo que define el abogado), su revisión y publicarlos.
  Páginas listas para subir: `node scripts/build-legal.mjs` (borrador) o `--final` (falla si falta algo) →
  `web-legal/` (no se versiona).
- Página pública de eliminación de cuenta: la genera el mismo script (`web-legal/eliminar-cuenta/`, con botón de
  WhatsApp). Falta: publicarla y el borrado real en el backend (`POST /me/deletion-request`).
- Dominio (decidido 20-11-2026): las páginas públicas van en **latgps.com** (`/terminos`, `/privacidad`,
  `/eliminar-cuenta`; las preguntas frecuentes ya están en `/#faq`), igual que los enlaces de ubicación y las
  invitaciones. latgps.cl
  sigue para el panel web, los correos de las cuentas y el autocompletar de contraseñas.
- Aviso de consentimiento al rastrear personas (GPS portátil). Backend: guardar la versión de Términos aceptada.
- Cuenta de prueba para los revisores: la crea el backend (detalle y texto para las tiendas en
  `docs/tiendas/tiendas.md`). Fichas App Privacy y Data safety: respuestas listas en el mismo archivo.
- Restringir las claves de Google Maps: pasos en `docs/tiendas/google-maps-claves.md` (los hace el dueño de Google Cloud).
- Backend: aceptar `{type:"auth",token}` en el WebSocket.
- Sitio latgps.com (revisado el 23-11-2026), cosas que no calzan con la app:
  - Planes: la app ya usa los de la web (23-11): Basic, Lite, Seguimiento Activo (GPS portátil, 15 días) y
    Sistema Antirrobo (próximamente, 90 días; antes "Alma" en la app).
  - El enlace de App Store es de relleno (`id123456789`): cambiarlo cuando exista la ficha.
  - Falta enlazar Términos, Privacidad y Eliminar cuenta en el pie de la página.

## Mejoras de diseño (después de las correcciones)

1. Marcador del mapa: flecha/"A" del isotipo rotada según el rumbo, con halo de estado, en vez del círculo con auto.
   Notas: no llegó un SVG adjunto; se puede usar la flecha oficial que ya está en `src/components/Logo.tsx` (ISO_ARROW).
   Mismo riesgo de cierre en iOS que el punto 12.
2. Componente `<Plate>`: placa chilena estilizada (fondo blanco, borde fino, tipografía negra condensada, "CHILE" pequeño)
   en el header del panel, vehículos y recorridos.
3. Trapecio/diagonal solo para el CTA principal de cada pantalla; botones secundarios en píldora.
4. Color estricto: rojo = marca y acción principal; verde = solo en marcha/protegido; ámbar = solo advertencias.
   Switches y sliders con un único color activo. Íconos de alertas con fondo tintado al 15 % e ícono a color;
   relleno sólido solo para críticas sin leer.
5. Tres niveles de superficie (fondo, tarjeta, tarjeta elevada) con diferencias de tono y borde sutil.
6. Tarjeta de estado arriba del panel: escudo + "Protegido · Estacionado en Casa" / "En movimiento · 92 km/h" /
   "Alerta: movimiento con motor apagado", con color según estado.
7. Íconos Lucide con strokeWidth 2; versión rellena para la tab activa y acciones seleccionadas.
8. Cifras grandes (velocidad, km, minutos) en tipografía condensada, números tabulares y animación de conteo.
9. Recorridos: perfil de velocidad por viaje con línea del límite (hecho, 20-nov-2026: `SpeedChart`, tocar
   salta a ese momento); falta: barras de km por día de la semana.
10. Hecho (20-nov-2026): ilustraciones de línea por pantalla en `src/components/EmptyArt.tsx`.
11. Widget de iOS/Android (inicio y bloqueo) con patente, estado y última ubicación; Live Activity / Dynamic Island
    mientras se mueve, durante SOS o con corta corriente pendiente.
    Nota: requiere código nativo; no funciona en Expo Go, solo en un development build.
    Hecho (20 al 23-nov-2026) con `expo-widgets`: widget "Mi vehículo" (iPhone y Android; solo autos, tocar
    cambia de auto, mini mapa, se actualiza con la app cerrada cada ~15 min o con push silenciosa) y Live Activity
    de la navegación (iPhone), en `src/widgets/`. Detalle en `docs/funciones/widget.md`. Build de Android con todo
    esto listo el 23-nov (a5aea2f1). Falta: probarlo en el teléfono, la clave de Maps Static API para el mini mapa,
    la push silenciosa en el backend y la Live Activity durante SOS o con corta corriente pendiente.
