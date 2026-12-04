# Restringir las claves de Google Maps

La app usa dos claves, guardadas como variables de EAS (entorno de cada build), nunca en el código:
`GOOGLE_MAPS_API_KEY_ANDROID` y `GOOGLE_MAPS_API_KEY_IOS` (ver `app.config.ts`). Van dentro de la app instalada,
así que cualquiera puede sacarlas de un APK: **restringirlas evita que alguien las use y te cobren a ti**.

Todo se hace en [Google Cloud Console](https://console.cloud.google.com/) → el proyecto de LATGPS →
**APIs y servicios → Credenciales**. Nadie más que tú debe hacerlo; no pegues las claves en el chat.

---

## 1. Clave de Android

1. Abre la clave que está en `GOOGLE_MAPS_API_KEY_ANDROID`.
2. **Restricciones de aplicación** → **Apps para Android** → **Agregar**, una fila por huella:

   | Nombre del paquete | Huella SHA-1 | De dónde sale |
   | --- | --- | --- |
   | `com.latgps.app` | SHA-1 del keystore de EAS | Terminal: `npx eas-cli credentials -p android` → perfil `development` o `production` → "Keystore" muestra **SHA1 Fingerprint**. Es el mismo para los builds de desarrollo, preview y producción. |
   | `com.latgps.app` | SHA-1 de la firma de Google Play | Play Console → la app → **Prueba y lanzamiento → Configuración → Integridad de la app → Firma de apps** → "Certificado de la clave de firma de apps". Existe recién cuando subas el primer build a Play. |

3. **Restricciones de API** → **Restringir clave** → marca solo **Maps SDK for Android**.
4. Guarda. Tarda hasta 5 minutos en aplicarse.

## 2. Clave de iPhone

1. Abre la clave que está en `GOOGLE_MAPS_API_KEY_IOS`.
2. **Restricciones de aplicación** → **Apps para iOS** → agrega el bundle ID `com.latgps.app`.
3. **Restricciones de API** → solo **Maps SDK for iOS**.
4. Guarda.

## 3. Clave del mini mapa del widget (Maps Static API)

El widget "Mi vehículo" muestra un mini mapa con el auto al centro. La app descarga esa imagen con la **Maps Static
API**, que usa una clave **aparte** (las de Android e iPhone están restringidas a otras APIs):

1. **APIs y servicios → Biblioteca** → habilita **Maps Static API**.
2. **Credenciales → Crear credenciales → Clave de API**. En **Restricciones de API** deja solo **Maps Static API**.
   (Las restricciones por app no aplican a esta API; la protegen el límite de API y el tope diario.)
3. **Cuotas** de Maps Static API: tope diario (por ejemplo 2.000 imágenes). La app descarga una imagen nueva solo
   cuando el auto se movió ~100 m.
4. Guárdala en EAS como `EXPO_PUBLIC_GOOGLE_STATIC_MAPS_KEY` (y en el `.env` del computador para el servidor de
   desarrollo). Sin esa clave el widget funciona igual, sin mapa.

Más adelante conviene que el backend genere la imagen y la clave no vaya en la app.

## 4. Límites y alertas de cobro (recomendado)

- **APIs y servicios → Maps SDK for Android / iOS → Cuotas**: pon un tope diario de cargas de mapa (por ejemplo,
  el doble de lo que esperas usar) para que un abuso no se transforme en una cuenta alta.
- **Facturación → Presupuestos y alertas**: crea un presupuesto mensual con aviso al 50 %, 90 % y 100 %.

## 5. Revisar que sigue funcionando

1. Instala el último development build de Android (no Expo Go: Expo Go usa su propia clave) y abre el mapa.
2. Si sale gris o en blanco con el logo de Google, la huella o el paquete no calzan: revisa el SHA-1.
   En el log del teléfono (`adb logcat | findstr Google`) aparece "Authorization failure" con el SHA-1 que mandó
   la app: cópialo tal cual a la clave.
3. Lo mismo en iPhone cuando exista el build (requiere la cuenta de Apple Developer).

## 6. Si alguna vez una clave se filtra

Crea una clave nueva con las mismas restricciones, actualízala en EAS
(`npx eas-cli env:update --variable-name GOOGLE_MAPS_API_KEY_ANDROID --environment production` y los demás
entornos), lanza un build nuevo y borra la clave vieja cuando los teléfonos ya tengan la versión nueva.

> La web de prueba de la app no usa Google Maps (usa mapas de OpenStreetMap), así que no necesita clave.
