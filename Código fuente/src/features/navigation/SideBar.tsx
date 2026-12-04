import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useRouter } from 'expo-router';
import {
  Bell,
  Hexagon,
  House,
  Map,
  Route,
  ShieldCheck,
  Siren,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Logotipo } from '@/components/Logo';
import { PressableScale } from '@/components/PressableScale';
import { useAlerts, useFamilyEnabled } from '@/services/queries';
import { useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const ICONS: Record<string, LucideIcon> = {
  index: Map,
  trips: Route,
  alerts: Bell,
  account: UserRound,
};
export const SIDEBAR_W = 232;
function Item({
  icon: Icon,
  label,
  active,
  badge,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  badge?: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={badge ? `${label}, ${badge} sin leer` : label}
      style={[styles.item, active && { backgroundColor: colors.surfaceAlt }]}
    >
      <View
        style={[styles.activeBar, { backgroundColor: active ? colors.primary : 'rgba(0,0,0,0)' }]}
      />
      <Icon
        size={20}
        color={active ? colors.text : colors.textMuted}
        strokeWidth={active ? 2.4 : 2}
      />
      <AppText variant="label" color={active ? 'text' : 'textMuted'} style={{ flex: 1 }}>
        {label}
      </AppText>
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: colors.primary }]}>
          <AppText
            variant="caption"
            style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14 }}
            tabular
          >
            {badge > 9 ? '9+' : badge}
          </AppText>
        </View>
      )}
    </PressableScale>
  );
}

/**
 * Navegación de escritorio (web con ventana ancha): barra lateral con las mismas pestañas que la
 * tab bar del teléfono, acceso directo a Mi familia y el SOS siempre visible abajo.
 */
export function SideBar({ state, descriptors, navigateToTab }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const router = useRouter();
  const familyOn = useFamilyEnabled();
  const setSosOpen = useUiStore((s) => s.setSosOpen);
  const { data: alerts } = useAlerts();
  const unread = alerts?.filter((a) => !a.read).length ?? 0;

  return (
    <View
      style={[styles.bar, { backgroundColor: colors.surface, borderColor: colors.border }]}
      accessibilityRole="tablist"
    >
      <View style={styles.logo}>
        <Logotipo width={120} variant={scheme === 'dark' ? 'negativa' : 'principal'} />
      </View>
      <View style={{ gap: space.xxs }}>
        {state.routes.map((route, i) => (
          <Fragment key={route.key}>
            <Item
              icon={ICONS[route.name] ?? Map}
              label={descriptors[route.key]?.options.title ?? route.name}
              active={state.index === i}
              badge={route.name === 'alerts' ? unread : undefined}
              onPress={() => state.index !== i && navigateToTab(route.key)}
            />
            {/* Geocercas son de los vehículos: van junto a Recorridos. */}
            {route.name === 'trips' && (
              <Item icon={Hexagon} label="Geocercas" onPress={() => router.push('/geofences')} />
            )}
          </Fragment>
        ))}
        <View style={[styles.sep, { backgroundColor: colors.border }]} />
        <Item icon={House} label="Mi familia" onPress={() => router.push('/family')} />
        {/* Sin familia en el plan queda "Mi familia" (muestra el plan); las zonas seguras no aplican. */}
        {familyOn && (
          <Item icon={ShieldCheck} label="Zonas seguras" onPress={() => router.push('/safe-zones')} />
        )}
      </View>
      <View style={{ flex: 1 }} />
      <PressableScale
        haptic="light"
        onPress={() => setSosOpen(true)}
        accessibilityLabel="SOS y acciones rápidas"
        accessibilityHint="Abre las opciones de emergencia"
        style={[styles.sos, { backgroundColor: colors.primary }]}
      >
        <Siren size={20} color={colors.onPrimary} />
        <AppText variant="headline" style={{ color: colors.onPrimary, letterSpacing: 0.5 }}>
          SOS
        </AppText>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: SIDEBAR_W,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    paddingVertical: space.lg,
  },
  logo: { paddingHorizontal: space.sm, paddingBottom: space.xl, paddingTop: space.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
  },
  activeBar: { position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, borderRadius: 2 },
  sep: { height: StyleSheet.hairlineWidth, marginVertical: space.sm, marginHorizontal: space.sm },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sos: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: radius.pill,
  },
});
