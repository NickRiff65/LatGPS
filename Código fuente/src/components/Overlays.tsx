import { useRouter } from 'expo-router';
import { BellRing, CircleAlert, CircleCheck, Info } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  FadeOutUp,
  SlideInDown,
  SlideInUp,
  SlideOutDown,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import { useUiStore } from '@/store/ui';
import { motion, radius, shadow, space, useTheme } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { PressableScale } from './PressableScale';

/** Toast inferior (confirmaciones del guardado automático). */
export function ToastHost() {
  const toast = useUiStore((s) => s.toast);
  const hide = useUiStore((s) => s.hideToast);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    // Los avisos discretos se leen sin apuro: quedan un poco más.
    const t = setTimeout(hide, toast.tone === 'quiet' ? 4000 : 2600);
    return () => clearTimeout(t);
  }, [toast, hide]);

  if (!toast) return null;

  // Aviso discreto (familia): pastilla chica del color de las tarjetas, sin animación ni ícono llamativo.
  if (toast.tone === 'quiet') {
    return (
      <View
        key={toast.id}
        pointerEvents="none"
        style={[
          styles.quiet,
          {
            bottom: insets.bottom + 100,
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        <View style={[styles.quietDot, { backgroundColor: colors.textMuted }]} />
        <AppText variant="caption" numberOfLines={2} style={{ flexShrink: 1 }}>
          {toast.message}
        </AppText>
      </View>
    );
  }
  const Icon = toast.tone === 'error' ? CircleAlert : toast.tone === 'info' ? Info : CircleCheck;
  const iconColor =
    toast.tone === 'error' ? colors.danger : toast.tone === 'info' ? colors.bg : colors.success;

  return (
    <Animated.View
      key={toast.id}
      entering={SlideInDown.springify().damping(18)}
      exiting={SlideOutDown.duration(200)}
      style={[
        styles.toast,
        { bottom: insets.bottom + 96, backgroundColor: colors.text },
        shadow.lifted,
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Icon size={20} color={iconColor} />
      <AppText variant="label" style={{ color: colors.bg, flex: 1 }}>
        {toast.message}
      </AppText>
    </Animated.View>
  );
}

/** Banner de alerta nueva: cae desde arriba con rebote + háptico. Al tocarlo abre el mapa en ese punto. */
export function BannerHost() {
  const banner = useUiStore((s) => s.banner);
  const hide = useUiStore((s) => s.hideBanner);
  const focusOn = useUiStore((s) => s.focusOn);
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!banner) return;
    haptics.warning();
    const t = setTimeout(hide, 6000);
    return () => clearTimeout(t);
  }, [banner, hide]);

  if (!banner) return null;
  return (
    <Animated.View
      key={banner.id}
      entering={SlideInUp.springify()
        .damping(motion.banner.damping)
        .stiffness(motion.banner.stiffness)}
      exiting={FadeOutUp.duration(200)}
      style={[styles.banner, { top: insets.top + space.sm }]}
    >
      <PressableScale
        onPress={() => {
          hide();
          if (banner.lat !== undefined && banner.lng !== undefined) focusOn(banner.lat, banner.lng);
          router.navigate('/');
        }}
        accessibilityRole="alert"
        accessibilityLabel={`${banner.title}. ${banner.body}`}
        style={[
          styles.bannerBody,
          { backgroundColor: colors.surface, borderColor: colors.border },
          shadow.lifted,
        ]}
      >
        <View style={[styles.bannerIcon, { backgroundColor: colors.primary }]}>
          <BellRing size={20} color={colors.onPrimary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label">{banner.title}</AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={2}>
            {banner.body}
          </AppText>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

/**
 * Solo web: diálogo de confirmación u opciones (ver `askChoice` en `src/lib/confirm.ts`).
 * Escape o tocar fuera equivale a Cancelar.
 */
export function ChoiceHost() {
  const choice = useUiStore((s) => s.choice);
  const setChoice = useUiStore((s) => s.setChoice);
  const { colors } = useTheme();

  useEffect(() => {
    if (!choice) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setChoice(undefined);
    globalThis.addEventListener?.('keydown', onKey);
    return () => globalThis.removeEventListener?.('keydown', onKey);
  }, [choice, setChoice]);

  if (!choice) return null;
  const close = () => setChoice(undefined);
  const actions = choice.options.filter((o) => o.style !== 'cancel');
  const cancel = choice.options.find((o) => o.style === 'cancel');
  // Una sola acción (confirmar): botones lado a lado, la acción destacada. Varias: una bajo otra.
  const single = actions.length === 1;
  const cancelButton = (
    <Button
      label={cancel?.label ?? 'Cancelar'}
      variant="secondary"
      size="md"
      onPress={close}
      style={single ? { flex: 1 } : undefined}
    />
  );

  return (
    <Animated.View
      entering={FadeIn.duration(120)}
      exiting={FadeOut.duration(120)}
      style={styles.choiceWrap}
    >
      <Pressable
        style={[StyleSheet.absoluteFill, styles.choiceBackdrop]}
        onPress={close}
        accessibilityLabel={cancel?.label ?? 'Cerrar'}
      />
      <View
        role="alertdialog"
        aria-modal
        aria-label={choice.title}
        style={[styles.choiceCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <AppText variant="headline">{choice.title}</AppText>
        {!!choice.message && <AppText color="textMuted">{choice.message}</AppText>}
        {/* Confirmar: Cancelar | Acción. Varias opciones: una bajo otra, en su orden, y Cancelar al final. */}
        <View style={[styles.choiceButtons, !single && { flexDirection: 'column' }]}>
          {single && cancelButton}
          {actions.map((o) => (
            <Button
              key={o.label}
              label={o.label}
              variant={single ? 'primary' : 'secondary'}
              size="md"
              onPress={() => {
                close();
                o.onPress?.();
              }}
              style={single ? { flex: 1 } : undefined}
            />
          ))}
          {!single && cancelButton}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  choiceWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
    zIndex: 200,
  },
  choiceBackdrop: { backgroundColor: 'rgba(0,0,0,0.55)' },
  choiceCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xl,
    gap: space.sm,
    boxShadow: '0 16px 48px rgba(0,0,0,0.45)',
  },
  choiceButtons: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  quiet: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: 420,
    marginHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 100,
  },
  quietDot: { width: 6, height: 6, borderRadius: 3 },
  toast: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    zIndex: 100,
  },
  banner: { position: 'absolute', left: space.md, right: space.md, zIndex: 101 },
  bannerBody: {
    borderRadius: radius.lg,
    padding: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
