import { Tabs } from 'expo-router/js-tabs';

import { useIsDesktop } from '@/components/WebFrame';
import { SosSheet } from '@/features/sos/SosSheet';
import { SideBar } from '@/features/navigation/SideBar';
import { TabBar } from '@/features/navigation/TabBar';
import { useAlertWatcher } from '@/features/alerts/useAlertWatcher';

export default function TabsLayout() {
  useAlertWatcher();
  // Escritorio (web, ventana ancha): barra lateral a la izquierda en vez de la tab bar inferior.
  const desktop = useIsDesktop();
  return (
    <>
      <Tabs
        tabBar={(props) => (desktop ? <SideBar {...props} /> : <TabBar {...props} />)}
        screenOptions={{ headerShown: false, tabBarPosition: desktop ? 'left' : 'bottom' }}
      >
        <Tabs.Screen name="index" options={{ title: 'Mapa' }} />
        <Tabs.Screen name="trips" options={{ title: 'Recorridos' }} />
        <Tabs.Screen name="alerts" options={{ title: 'Alertas' }} />
        <Tabs.Screen name="account" options={{ title: 'Cuenta' }} />
      </Tabs>
      <SosSheet />
    </>
  );
}
