# Cumplimiento legal, seguridad y tiendas: app LATGPS

Revisión del 3 de noviembre de 2026 sobre el código del repositorio y las reglas vigentes.
**No es asesoría legal**: los textos de Términos y Privacidad deben redactarlos o revisarlos un abogado.
Este documento dice qué falta, qué ya cumple el código y qué hay que pedirle a cada parte.

Leyenda: ❌ bloquea la publicación · ⚠️ hay que resolverlo antes o poco después de publicar · ✅ cumple

---

## 1. Lo que bloquea la publicación (resumen)

1. ❌ **No hay Términos ni Política de privacidad publicados.** Borradores listos para el abogado en `docs/legal/terminos.md` y `docs/legal/privacidad.md`. La app ya enlaza a `latgps.com/terminos` y `latgps.com/privacidad` (`LEGAL_URLS`), pero esas páginas deben existir. Apple y Google exigen una URL pública de privacidad en la ficha y dentro de la app.
2. ⚠️ **Eliminación de la cuenta**: se quitó el botón de la app (Cuenta solo tiene "Cerrar sesión"). Como la app no permite registrarse, las tiendas no exigen borrarla desde la app, pero Google Play sí pide la **página web pública** `LEGAL_URLS.deleteAccount` (borrador en `docs/legal/eliminar-cuenta.md`). `api.account.requestDeletion()` sigue disponible por si se vuelve a poner. Ver punto 4.
3. ❌ **Falta una cuenta de prueba para la revisión.** La app no permite registrarse: Apple y Google necesitan usuario y contraseña de prueba (con un vehículo simulado) en las notas de revisión. Qué debe tener y el texto en inglés: `docs/tiendas/tiendas.md`.
4. ❌ **Declaraciones de privacidad de las tiendas**: "App Privacy" (Apple) y "Data safety" (Google). Respuestas listas para copiar en `docs/tiendas/tiendas.md`, incluido el formulario de **ubicación en segundo plano** de Google Play (pide un video).
5. ✅ **Consentimiento de las personas rastreadas**: la app pide aceptar los Términos vigentes al entrar (y declarar que solo se rastrea a quien lo sabe), confirmar al invitar que la persona sabe que se verá su ubicación, y quien se une lo acepta en su teléfono (con tutor si es menor). Falta que el backend guarde la versión (`POST /me/terms-acceptance`).

---

## 2. Leyes que aplican

| País | Norma | Estado | Qué implica para LATGPS |
| --- | --- | --- | --- |
| Chile | Ley 19.628 (vida privada) | Vigente | Informar finalidad, usar los datos solo para eso, derechos de acceso, rectificación y cancelación. |
| Chile | **Ley 21.719** (nueva ley de datos personales, crea la Agencia de Protección de Datos) | Publicada el 13‑12‑2024. **Entra en vigencia el 1‑12‑2026**, pero el Gobierno ingresó en agosto de 2026 un proyecto para postergarla al 1‑12‑2027 (en trámite). | Base legal para cada tratamiento, deber de información, derechos ARCO + portabilidad + oposición, medidas de seguridad, aviso de brechas, registro de actividades, contratos con encargados (GPSCONTROL, proveedores cloud). Multas de hasta 20.000 UTM (las fuentes varían: revisar el texto oficial). |
| Chile | Ley 19.496 (consumidor) | Vigente | Términos claros, sin cláusulas abusivas; condiciones de planes, cobros, renovación y término. |
| Perú | Ley 29733 y su reglamento | Vigente | Si se vende en Perú: consentimiento, registro del banco de datos ante la ANPD, transferencias internacionales. **Verificar con abogado peruano.** |
| Colombia | Ley 1581 de 2012 | Vigente | Autorización previa del titular, política de tratamiento publicada; registro en el RNBD si aplica. **Verificar.** |
| Ecuador | LOPDP (2021) | Vigente | Consentimiento, delegado de protección de datos si corresponde. **Verificar.** |

La app muestra números de emergencia de Chile, Perú, Colombia y Ecuador: si se ofrece fuera de Chile, cada país necesita su propia revisión.

### Datos sensibles o delicados en esta app
- **Ubicación precisa e historial de recorridos** de vehículos y, con el GPS portátil, de **personas** (incluidos menores). Es el dato más delicado: el texto legal debe justificar la finalidad, el plazo de conservación (15, 30 o 90 días según el plan) y quién lo ve.
- **Datos de terceros**: contactos de emergencia (nombre y teléfono), números de WhatsApp para alertas, personas que reciben un enlace de ubicación. Hay que informar y pedir al usuario que cuente con su autorización.
- **Biometría**: la app **no** guarda Face ID ni huellas (lo maneja el sistema operativo). Conviene decirlo en la política.

---

## 3. Documentos que hay que redactar

### Términos y condiciones (mínimo)
- Quién presta el servicio (razón social, RUT, domicilio, contacto) y ley aplicable (Chile).
- Planes, precios, renovación, cancelación y qué incluye cada uno (historial, corta corriente, geocercas).
- **Uso lícito**: solo rastrear vehículos propios o autorizados, y personas que hayan dado su consentimiento (o sus representantes legales, en el caso de menores).
- **Corta corriente**: solo el titular o autorizado; se aplica bajo 20 km/h (confirmar regla real con GPSCONTROL); responsabilidad del usuario por su uso; el resultado depende de la señal del equipo.
- **SOS**: no reemplaza a los servicios de emergencia; depende de conectividad, batería y de que los contactos respondan. La app ya lo sugiere ("Si estás en peligro, llama a emergencias"), pero debe estar en los Términos.
- **Precisión del GPS**: puede haber demoras o errores; no hay garantía de ubicación en tiempo real.
- Enlaces de ubicación compartida: expiran solos; el usuario decide a quién los envía.
- Limitación de responsabilidad, suspensión por mal uso y mecanismo de reclamos (Sernac).

### Política de privacidad (mínimo)
- Responsable del tratamiento y contacto para ejercer derechos.
- Qué datos se tratan: cuenta (correo, nombre, país), vehículos (patente, alias, tipo, color), ubicación e historial, eventos y alertas, contactos de emergencia, números de WhatsApp, token de notificaciones, ubicación del teléfono (solo al centrar el mapa o al enviar un SOS).
- Finalidades y base legal de cada una.
- **Plazos de conservación** (historial según plan, alertas, registro de comandos de corta corriente, historial de SOS).
- Encargados y terceros: GPSCONTROL (plataforma de los equipos), proveedor de servidores, Apple/Google (mapas y notificaciones), Expo (envío de notificaciones), WhatsApp/Meta (alertas). Transferencias internacionales si los servidores están fuera de Chile.
- Derechos (acceso, rectificación, supresión, oposición, portabilidad) y cómo ejercerlos, incluida la **eliminación de la cuenta**.
- Medidas de seguridad, aviso de brechas y tratamiento de datos de menores.

---

## 4. Estado en la app (revisado en el código)

| Tema | Estado | Detalle / acción |
| --- | --- | --- |
| Enlaces a Términos, Privacidad y FAQ | ⚠️ | Centralizados en `LEGAL_URLS` (`src/lib/links.ts`) con rutas propuestas en latgps.com (`/terminos`, `/privacidad`, `/preguntas-frecuentes`, `/eliminar-cuenta`). **Esas páginas deben publicarse** antes de enviar a las tiendas, o cambiar las URL ahí. |
| Aceptación de Términos | ✅ / ⚠️ | Al entrar, si `user.termsVersion` no es `TERMS_VERSION` (`src/lib/legal.ts`), la pantalla `TermsGate` tapa la app hasta aceptar. Al publicar una versión nueva de los textos, se cambia `TERMS_VERSION`. Falta que el backend implemente `POST /me/terms-acceptance {version}` y devuelva `termsVersion` en `/me`. |
| Eliminación de cuenta y datos | ⚠️ | Sin botón en la app (se quitó a pedido; la app no permite registrarse). `POST /me/deletion-request` sigue en `ApiClient`. Falta: que el backend implemente el borrado y la **página web pública** `LEGAL_URLS.deleteAccount` para Google Play. |
| Consentimiento de personas rastreadas | ✅ | Declaración al aceptar los Términos; confirmación al crear una invitación; aceptación (y tutor si es menor) al unirse. Los GPS portátiles los asigna LATGPS al contratar: el contrato debe incluir la misma declaración. |
| Permisos explicados antes de pedirlos | ✅ | Ubicación (`NSLocationWhenInUseUsageDescription`), Face ID (`faceIDPermission`) y notificaciones con pantalla previa en el onboarding. |
| Ubicación en segundo plano | ⚠️ | **Sí se usa** (corrección): el modo integrante comparte la ubicación con la app cerrada y la guía de navegación sigue con la pantalla bloqueada. Hay aviso destacado antes de pedir "Siempre" en ambos casos. Google Play exige el formulario de declaración con video (ver `docs/tiendas/tiendas.md`). |
| Token de sesión | ✅ | Solo en el llavero del equipo (`expo-secure-store`); se borra al cerrar sesión; 401 cierra la sesión. |
| Bloqueo de capturas | ✅ | Solo en Login y Corta corriente (`expo-screen-capture`). |
| Acciones críticas | ✅ | Corta corriente y SOS piden mantener presionado; corta corriente pide Face ID/huella (fuera de Expo Go). |
| Registros en consola | ✅ | Solo en desarrollo (`__DEV__`). |
| Herramientas de demo | ✅ | La app no muestra ninguna herramienta ni texto de demo (se quitaron el "Modo demo", "Simular SOS", el selector de plan y la ayuda del login). |
| Token en la URL del WebSocket | ✅ | El token va en el primer mensaje (`{type:"auth",token}`), no en la URL. **El backend debe aceptar este formato.** |
| HTTPS obligatorio | ✅ | Fuera de desarrollo, la app no arranca si `EXPO_PUBLIC_API_URL` no es `https://` o `EXPO_PUBLIC_WS_URL` no es `wss://`. |
| Claves de Google Maps | ⚠️ | Van dentro de la app (es normal), pero deben quedar **restringidas** en Google Cloud al paquete `com.latgps.app` y a la huella SHA‑1 / bundle ID. Las variables `EXPO_PUBLIC_*` también quedan visibles en la app: nunca poner secretos ahí. |
| Respaldo de Android | ✅ | `android.allowBackup: false` en `app.config.ts`. |
| Cifrado (exportación, Apple) | ✅ | `ios.config.usesNonExemptEncryption: false` en `app.config.ts`. |
| Privacy manifest de iOS | ⚠️ | Los paquetes de Expo traen su `PrivacyInfo.xcprivacy`, pero Apple a veces no los lee en dependencias estáticas: si al subir el build llega un correo de "missing required reason", declararlos en `ios.privacyManifests` (AsyncStorage usa `UserDefaults`). |

---

## 5. Declaraciones para las tiendas

### Apple: "App Privacy" (App Store Connect)
Datos **vinculados al usuario**, **sin rastreo publicitario** (no hay SDK de publicidad ni analítica):
- Ubicación precisa: funcionalidad de la app.
- Información de contacto: correo, nombre, teléfono (contactos de emergencia y WhatsApp): funcionalidad de la app.
- Identificadores: ID de usuario: funcionalidad de la app.
- Contenido del usuario: otros (nombres de vehículos y geocercas).
- Si más adelante se agrega analítica o reporte de errores (Sentry, etc.), actualizar.

### Google Play: "Data safety"
- Ubicación: aproximada y precisa · Información personal: nombre, correo, teléfono · Identificadores de la app.
- Datos cifrados en tránsito: **sí** (solo si el backend usa HTTPS/WSS).
- El usuario puede pedir que se borren sus datos: **sí** + URL de la página de eliminación (obligatoria).
- No se comparten con terceros para publicidad.

### Otros requisitos de las tiendas
- Cuenta de desarrollador **de empresa** (Apple pide número D‑U‑N‑S; Google verifica la identidad de la organización).
- URL de privacidad y de soporte en ambas fichas.
- **Cuenta de prueba** con datos de demo para los revisores (la app no permite registrarse).
- Clasificación de contenido (cuestionario IARC en Google; edad en Apple).
- Explicar en la nota de revisión qué hace la corta corriente y el SOS, y que los equipos GPS son físicos y propios de LATGPS.

---

## 6. Pendientes con terceros

- **GPSCONTROL**: contrato de encargo de tratamiento de datos (qué datos procesan, dónde, seguridad, plazos, borrado), endpoints definitivos y regla real de la corta corriente.
- **Backend**: dónde están los servidores (transferencia internacional), cifrado, respaldos, registro de accesos, procedimiento ante brechas, borrado al cumplirse los plazos de cada plan.
- **WhatsApp**: si las alertas salen por la API de WhatsApp Business, plantillas aprobadas y consentimiento (opt‑in) de cada número.
- **Abogado**: redactar Términos y Privacidad; definir si se ofrece en Perú, Colombia y Ecuador; revisar la postergación de la Ley 21.719.

---

## Fuentes
- Ley 21.719, vigencia y postergación: [Diario Constitucional](https://www.diarioconstitucional.cl/2026/06/12/la-ley-21-719-entra-en-vigor-el-1-de-diciembre-y-expone-vacios-en-regulacion-de-pequenas-empresas/), [Academia Judicial](https://academiajudicial.cl/recursos/actualizaciones-normativas/ley-21-719-que-regula-la-proteccion-y-el-tratamiento-de-los-datos-personales-y-crea-la-agencia-de-proteccion-de-datos-personales/), [Ecosistema Startup: proyecto de postergación](https://ecosistemastartup.com/?p=104145), [Global Suite Solutions](https://www.globalsuitesolutions.com/es/claves-proyecto-ley-organica-proteccion-de-datos-personales-chile/)
- Apple, eliminación de cuenta: [App Review 5.1.1(v)](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion)
- Google Play, eliminación de cuenta y Data safety: [Ayuda de Play Console](https://support.google.com/googleplay/android-developer/answer/13327111)
- Privacy manifest en Expo: [Expo, Apple privacy](https://docs.expo.dev/guides/apple-privacy/)
