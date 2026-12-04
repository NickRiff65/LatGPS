import { BellRing } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  interpolate,
  interpolateColor,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { useAppWidth } from '@/components/WebFrame';
import {
  ActIllustration,
  AlertIllustration,
  LiveIllustration,
} from '@/features/onboarding/Illustrations';
import { haptics } from '@/lib/haptics';
import { enablePush } from '@/services/push';
import { useUiStore } from '@/store/ui';
import { space, useTheme } from '@/theme';

type Slide = { key: string; title: string; body: string; art: ReactNode };

const SLIDES: Slide[] = [
  {
    key: 'live',
    title: 'Tu vehículo y tu familia, en vivo',
    body: 'Dónde están, a qué velocidad va el auto y si los tuyos llegaron bien. Desde tu celular, 24/7.',
    art: <LiveIllustration />,
  },
  {
    key: 'alerts',
    title: 'Recibe alertas al instante',
    body: 'Si el auto se mueve con el motor apagado o va muy rápido, y cuando alguien llega o sale de casa o del colegio.',
    art: <AlertIllustration />,
  },
  {
    key: 'act',
    title: 'Actúa desde tu teléfono',
    body: 'Llega guiado hasta ellos, comparte la ubicación, pide ayuda con el SOS o bloquea el motor si tu plan lo incluye.',
    art: <ActIllustration />,
  },
];

const AFlatList = Animated.createAnimatedComponent(FlatList<Slide>);

function Dot({ i, x, width }: { i: number; x: SharedValue<number>; width: number }) {
  const { colors } = useTheme();
  const style = useAnimatedStyle(() => {
    const p = x.value / width;
    return {
      width: interpolate(p, [i - 1, i, i + 1], [8, 28, 8], 'clamp'),
      backgroundColor: interpolateColor(
        p,
        [i - 1, i, i + 1],
        [colors.border, colors.primary, colors.border],
      ),
    };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

export default function Onboarding() {
  const width = useAppWidth();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const list = useRef<FlatList<Slide>>(null);
  const x = useSharedValue(0);
  const [page, setPage] = useState(0);
  const [askPush, setAskPush] = useState(false);
  const finish = useUiStore((s) => s.setOnboardingSeen);

  const onScroll = useAnimatedScrollHandler((e) => {
    x.value = e.contentOffset.x;
  });

  const next = () => {
    if (page < SLIDES.length - 1) list.current?.scrollToIndex({ index: page + 1 });
    else setAskPush(true);
  };

  // Permiso de notificaciones con explicación previa: nunca al abrir sin contexto.
  if (askPush) {
    return (
      <Animated.View
        entering={FadeIn}
        style={[
          styles.root,
          {
            backgroundColor: colors.bg,
            paddingTop: insets.top + space.xxxl,
            paddingBottom: insets.bottom + space.xl,
          },
        ]}
      >
        <View
          style={{ flex: 1, justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xl }}
        >
          <View style={[styles.bell, { backgroundColor: colors.primarySoft }]}>
            <BellRing size={36} color={colors.primary} />
          </View>
          <AppText variant="display">Activa las alertas</AppText>
          <AppText color="textMuted">
            Así te avisamos al instante si tu vehículo se mueve sin ti, sale de una zona o va muy
            rápido. Solo te notificamos lo importante.
          </AppText>
        </View>
        <View style={{ gap: space.sm, paddingHorizontal: space.xl }}>
          <Button
            label="Activar alertas"
            onPress={async () => {
              await enablePush();
              finish();
            }}
          />
          <Button label="Ahora no" variant="ghost" onPress={finish} />
        </View>
      </Animated.View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.bg,
          paddingTop: insets.top,
          paddingBottom: insets.bottom + space.xl,
        },
      ]}
    >
      <View style={styles.skipRow}>
        <Button label="Saltar" variant="ghost" size="md" onPress={() => setAskPush(true)} />
      </View>
      <AFlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          const p = Math.round(e.nativeEvent.contentOffset.x / width);
          if (p !== page) haptics.tap();
          setPage(p);
        }}
        keyExtractor={(s) => s.key}
        renderItem={({ item }) => (
          <View
            style={{ width, paddingHorizontal: space.xl, justifyContent: 'center', gap: space.xl }}
          >
            <View style={{ alignItems: 'center', minHeight: 240, justifyContent: 'center' }}>
              {item.art}
            </View>
            <AppText variant="display" accessibilityRole="header">
              {item.title}
            </AppText>
            <AppText color="textMuted" style={{ fontSize: 17, lineHeight: 26 }}>
              {item.body}
            </AppText>
          </View>
        )}
      />
      <View style={styles.footer}>
        <View style={styles.dots} accessibilityLabel={`Página ${page + 1} de ${SLIDES.length}`}>
          {SLIDES.map((s, i) => (
            <Dot key={s.key} i={i} x={x} width={width} />
          ))}
        </View>
        <Button
          label={page === SLIDES.length - 1 ? 'Empezar' : 'Siguiente'}
          onPress={next}
          style={{ minWidth: 180 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  skipRow: { alignItems: 'flex-end', paddingHorizontal: space.md, minHeight: 52 },
  footer: {
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 8, borderRadius: 4 },
  bell: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
});
