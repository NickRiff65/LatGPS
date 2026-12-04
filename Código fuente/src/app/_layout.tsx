// Pesos importados uno a uno para no empaquetar toda la familia (cursivas, 100–900).
import { Archivo_400Regular } from '@expo-google-fonts/archivo/400Regular';
import { Archivo_500Medium } from '@expo-google-fonts/archivo/500Medium';
import { Archivo_600SemiBold } from '@expo-google-fonts/archivo/600SemiBold';
import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import { Archivo_800ExtraBold } from '@expo-google-fonts/archivo/800ExtraBold';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BannerHost, ChoiceHost, ToastHost } from '@/components/Overlays';
import { useIsDesktop, WebFrame } from '@/components/WebFrame';
import { DeviceBatteryNotices } from '@/features/alerts/useDeviceBatteryNotices';
import { FamilyNotices } from '@/features/family/useFamilyNotices';
import { NotificationResponses } from '@/features/alerts/NotificationResponses';
import { WidgetSync } from '@/widgets';
import {
  useFamilyEnabled,
  useFamilyMembers,
  useFamilyPositions,
  usePosition,
  useVehicles,
} from '@/services/queries';
// Define la tarea de ubicación en segundo plano del modo integrante (debe cargarse al iniciar la app).
import '@/features/family/locationSharing';
import { AnimatedSplash } from '@/features/onboarding/AnimatedSplash';
import { TermsGate } from '@/features/auth/TermsGate';
import { FcmRegistration } from '@/features/gpscontrol/fcmRegistration';
import { PhoneTelemetry } from '@/features/gpscontrol/phoneTelemetry';
import { API_MODE } from '@/services/api';
import { syncPortalAccount } from '@/services/api/gpscontrolAdapter';
import { needsTerms } from '@/lib/legal';
import { useSession } from '@/store/session';
import { useUiStore } from '@/store/ui';
import { ThemeProvider, useTheme } from '@/theme';
// Define la tarea de GPS de la ruta en segundo plano al arrancar (lo exige expo-task-manager).
import '@/features/route/backgroundNav';

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, staleTime: 30_000, refetchOnWindowFocus: true },
  },
});

// "Refetch en foco" para React Native: al volver la app al primer plano.
AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));

/** Escritorio: pantallas que se abren como ventana centrada sobre la anterior (ver Screen `dialog`). */
const dialogOptions = {
  presentation: 'transparentModal' as const,
  animation: 'fade' as const,
  contentStyle: { backgroundColor: 'transparent' },
};

function RootStack() {
  const { colors, scheme } = useTheme();
  const status = useSession((s) => s.status);
  const locked = useSession((s) => s.locked);
  const onboardingSeen = useUiStore((s) => s.onboardingSeen);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg);
  }, [colors.bg]);

  const signedIn = status === 'signedIn' && !locked;
  // Integrante (se unió con invitación): solo su inicio. Administrador: vehículos y familia.
  const isMember = useSession((s) => s.session?.user.role === 'member');
  const admin = signedIn && !isMember;
  // Sin familia en el plan, "Mi familia" muestra el plan y el resto vuelve ahí (hoy todos la incluyen).
  const familyOn = useFamilyEnabled();
  const desktop = useIsDesktop();
  const mustAccept = useSession((s) => needsTerms(s.session?.user));

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Protected guard={!onboardingSeen && !signedIn}>
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
          <Stack.Screen name="forgot-password" />
          <Stack.Screen name="join" />
        </Stack.Protected>
        {/* Al cerrar sesión (o perder el acceso) se vuelve siempre al login. */}
        <Stack.Protected guard={signedIn && isMember} redirectTo="/login">
          <Stack.Screen name="member-home" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={admin} redirectTo="/login">
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          {/* Escritorio: ventana centrada sobre la pantalla anterior (fondo transparente); teléfono: pantalla normal. */}
          <Stack.Screen name="engine-cut" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="engine-pin" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="geofences" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="geofence-editor" options={{ presentation: 'modal' }} />
          <Stack.Screen name="alert-settings" />
          <Stack.Screen name="vehicles" />
          <Stack.Screen name="vehicle/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="emergency-contacts" />
          <Stack.Screen name="my-phone" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="profile" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="my-card" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="family" />
          <Stack.Screen name="reminders" />
          <Stack.Screen name="maintenance" />
          <Stack.Screen name="plan" />
          <Stack.Screen name="route" />
          <Stack.Screen name="nav-voice" options={desktop ? dialogOptions : undefined} />
        </Stack.Protected>
        <Stack.Protected guard={admin && familyOn} redirectTo="/family">
          <Stack.Screen name="family-invite" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen name="safe-zones" options={desktop ? dialogOptions : undefined} />
          <Stack.Screen
            name="safe-zone-editor"
            options={desktop ? dialogOptions : { presentation: 'modal' }}
          />
          <Stack.Screen name="member/[id]" />
          <Stack.Screen name="member-edit" options={desktop ? dialogOptions : undefined} />
        </Stack.Protected>
        <Stack.Screen name="design-system" />
      </Stack>
      {/* Términos vigentes sin aceptar: tapa la app hasta aceptarlos. */}
      {signedIn && mustAccept && <TermsGate />}
      {admin && familyOn && <FamilyNotices />}
      {admin && <DeviceBatteryNotices />}
      {signedIn && <NotificationResponses />}
      {/* Widget de inicio: estado del vehículo elegido (solo development build). */}
      {signedIn && <WidgetSync />}
      {/* Prueba real con GPSCONTROL: el teléfono manda su ubicación mientras la app está abierta. */}
      {signedIn && API_MODE === 'gpscontrol' && <PhoneTelemetry />}
      {signedIn && API_MODE === 'gpscontrol' && <FcmRegistration />}
      <ToastHost />
      <BannerHost />
      {Platform.OS === 'web' && <ChoiceHost />}
    </>
  );
}

/** Tope para no dejar el inicio trabado si el portal no responde. */
const BOOT_LIMIT_MS = 8000;

/**
 * La animación tapa la app hasta que la sesión, los vehículos y la familia ya respondieron.
 * Si no hay sesión, alcanza con tener las fuentes y el almacén listos.
 */
function useStartupReady(shellReady: boolean, portalReady: boolean) {
  const status = useSession((s) => s.status);
  const locked = useSession((s) => s.locked);
  const active = shellReady && status === 'signedIn' && !locked;
  const vehicles = useVehicles();
  const vehicleId = vehicles.data?.[0]?.id;
  const position = usePosition(active ? vehicleId : undefined);
  const familyOn = useFamilyEnabled();
  const members = useFamilyMembers();
  const positions = useFamilyPositions();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (!shellReady) return;
    const timer = setTimeout(() => setGaveUp(true), BOOT_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [shellReady]);

  if (!shellReady) return false;
  if (gaveUp) return true;
  if (!active) return true;
  if (!portalReady) return false;
  if (!vehicles.isFetched && !vehicles.isError) return false;
  if (vehicleId && !position.isFetched && !position.isError) return false;
  if (familyOn && !members.isFetched && !members.isError) return false;
  if (familyOn && !positions.isFetched && !positions.isError) return false;
  return true;
}

function AppBoot({
  shellReady,
  portalReady,
  splashDone,
  onSplashDone,
}: {
  shellReady: boolean;
  portalReady: boolean;
  splashDone: boolean;
  onSplashDone: () => void;
}) {
  const contentReady = useStartupReady(shellReady, portalReady);
  return (
    <View style={{ flex: 1 }}>
      {shellReady && <RootStack />}
      {!splashDone && <AnimatedSplash ready={contentReady} onDone={onSplashDone} />}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    ArchivoCondensed: require('../../assets/fonts/Archivo-CondensedExtraBold.ttf'),
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
  });
  const [storeReady, setStoreReady] = useState(useUiStore.persist.hasHydrated());
  const sessionStatus = useSession((s) => s.status);
  const [splashDone, setSplashDone] = useState(false);
  const [portalReady, setPortalReady] = useState(API_MODE !== 'gpscontrol');
  const finishSplash = useCallback(() => setSplashDone(true), []);

  useEffect(() => useUiStore.persist.onFinishHydration(() => setStoreReady(true)), []);

  useEffect(() => {
    if (storeReady) void useSession.getState().hydrate(useUiStore.getState().biometricEnabled);
  }, [storeReady]);

  useEffect(() => {
    if (API_MODE !== 'gpscontrol' || sessionStatus !== 'signedIn') {
      setPortalReady(true);
      return;
    }
    const token = useSession.getState().session?.token;
    if (token?.startsWith('mock.')) {
      setPortalReady(true);
      void useSession.getState().signOut();
      return;
    }
    let cancel = false;
    setPortalReady(false);
    void syncPortalAccount()
      .catch(() => undefined)
      .finally(() => {
        if (!cancel) setPortalReady(true);
      });
    return () => {
      cancel = true;
    };
  }, [sessionStatus]);

  const shellReady = fontsLoaded && storeReady && sessionStatus !== 'loading';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <WebFrame>
        <SafeAreaProvider>
          <QueryClientProvider client={queryClient}>
            <ThemeProvider>
              <BottomSheetModalProvider>
                <AppBoot
                  shellReady={shellReady}
                  portalReady={portalReady}
                  splashDone={splashDone}
                  onSplashDone={finishSplash}
                />
              </BottomSheetModalProvider>
            </ThemeProvider>
          </QueryClientProvider>
        </SafeAreaProvider>
      </WebFrame>
    </GestureHandlerRootView>
  );
}
