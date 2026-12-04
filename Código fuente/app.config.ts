import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'LATGPS',
  slug: 'latgps',
  // Cuenta y proyecto de EAS (@latgps/latgps). El projectId no es secreto: lo necesitan los builds y el push.
  owner: 'latgps',
  scheme: 'latgps',
  version: '2.0.0',
  extra: { eas: { projectId: 'ed5920c0-08b4-49d6-beb5-6d0639fcb547' } },
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.latgps.app',
    supportsTablet: false,
    // Solo usa el cifrado estándar del sistema (HTTPS): evita la pregunta de exportación en cada envío a TestFlight.
    config: { usesNonExemptEncryption: false },
    // Autocompletar contraseñas con el llavero de iCloud (las guardadas para panel.latgps.cl / latgps.cl).
    // Requiere publicar https://latgps.cl/.well-known/apple-app-site-association con el app id.
    associatedDomains: ['webcredentials:latgps.cl', 'webcredentials:panel.latgps.cl'],
    infoPlist: {
      // La voz de la guía sigue hablando con la pantalla bloqueada (la ubicación la agrega expo-location).
      UIBackgroundModes: ['audio'],
      NSLocationWhenInUseUsageDescription:
        'Usamos tu ubicación para mostrarte dónde estás respecto de tu vehículo y tu familia, y para enviarla si activas el SOS.',
    },
  },
  android: {
    package: 'com.latgps.app',
    googleServicesFile: './google-services.json',
    adaptiveIcon: {
      backgroundColor: '#CA181A',
      foregroundImage: './assets/android-icon-foreground.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'VIBRATE'],
    // Sin respaldo automático de Android: preferencias y datos locales no viajan a copias en la nube.
    allowBackup: false,
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: '#FFFFFF',
        dark: { image: './assets/splash-icon-dark.png', backgroundColor: '#1D1D1B' },
      },
    ],
    'expo-secure-store',
    [
      'expo-contacts',
      {
        contactsPermission:
          'LATGPS abre tus contactos solo para que elijas a tus contactos de emergencia.',
      },
    ],
    // Íconos de la pantalla del auto (Android Auto): la fuente de Lucide en res/font, ver src/features/car.
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'lucide',
              fontDefinitions: [{ path: './assets/fonts/lucide.ttf', weight: 400 }],
            },
          ],
        },
      },
    ],
    'expo-localization',
    // Widget de inicio (iPhone y Android) y Live Activity de la navegación (iPhone). Ver src/widgets.
    [
      'expo-widgets',
      {
        enableAndroid: true,
        // La navegación actualiza la Live Activity seguido (cada maniobra).
        frequentUpdates: true,
        widgets: [
          {
            name: 'VehicleWidget',
            displayName: 'Mi vehículo',
            description: 'Patente, estado y última ubicación de tu vehículo.',
            ios: {
              supportedFamilies: [
                'systemSmall',
                'systemMedium',
                'accessoryRectangular',
                'accessoryInline',
              ],
            },
            android: { minWidth: 180, minHeight: 110, targetCellWidth: 3, targetCellHeight: 2 },
          },
        ],
      },
    ],
    'expo-sharing',
    [
      'expo-image-picker',
      {
        photosPermission: 'Elige una foto de tu vehículo para reconocerlo fácil en el mapa.',
        cameraPermission: 'Toma una foto de tu vehículo para reconocerlo fácil en el mapa.',
        microphonePermission: false,
      },
    ],
    [
      'expo-local-authentication',
      { faceIDPermission: 'Usa Face ID para entrar a LATGPS de forma rápida y segura.' },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/notification-icon.png',
        color: '#CA181A',
        // Push silenciosas (solo datos) para actualizar el widget con la app cerrada. Ver src/widgets/background.ts.
        enableBackgroundRemoteNotifications: true,
      },
    ],
    // Actualiza el widget cada ~15 min con la app cerrada (Android: WorkManager; iPhone: cuando el sistema decida).
    'expo-background-task',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Usamos tu ubicación para mostrarte dónde estás respecto de tu vehículo y tu familia, y para enviarla si activas el SOS.',
        // Modo integrante: compartir la ubicación con la familia también con la app cerrada (development build).
        locationAlwaysAndWhenInUsePermission:
          'Para que tu familia vea dónde estás aunque la app esté cerrada, y para seguir guiándote en una ruta con la pantalla bloqueada. Puedes ver quién te ve en la app.',
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
      },
    ],
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY_ANDROID,
        iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY_IOS,
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default config;
