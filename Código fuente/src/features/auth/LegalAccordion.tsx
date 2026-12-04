import { ChevronDown, ChevronUp, ExternalLink, FileText, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { PressableScale } from '@/components/PressableScale';
import { LEGAL_URLS } from '@/lib/links';
import { radius, space, useTheme } from '@/theme';
import { LEGAL_TEXT, type LegalBlock } from './legalText';

type Doc = 'terms' | 'privacy';

const FAST_MS = 180;
const BASE_MS = 240;

const DOCS: { id: Doc; title: string; hint: string; url: string; icon: typeof FileText }[] = [
  {
    id: 'terms',
    title: 'Términos de uso',
    hint: 'Qué es el servicio, uso permitido y responsabilidades',
    url: LEGAL_URLS.terms,
    icon: FileText,
  },
  {
    id: 'privacy',
    title: 'Política de privacidad',
    hint: 'Qué datos usamos, quién los ve y tus derechos',
    url: LEGAL_URLS.privacy,
    icon: ShieldCheck,
  },
];

/**
 * Términos y Privacidad completos dentro de la app: cada uno se despliega al tocarlo (uno a la vez).
 * El texto sale de docs/legal (mismo contenido que la web) y al final hay un enlace a la versión web.
 */
export function LegalAccordion({ onRead }: { onRead?: (doc: Doc) => void }) {
  const [open, setOpen] = useState<Doc>();
  return (
    <View style={{ gap: space.sm }}>
      {DOCS.map((d) => (
        <Section
          key={d.id}
          doc={d}
          open={open === d.id}
          onToggle={() => {
            const next = open === d.id ? undefined : d.id;
            setOpen(next);
            if (next) onRead?.(next);
          }}
        />
      ))}
    </View>
  );
}

function Section({
  doc,
  open,
  onToggle,
}: {
  doc: (typeof DOCS)[number];
  open: boolean;
  onToggle: () => void;
}) {
  const { colors } = useTheme();
  const Icon = doc.icon;
  const chevron = useAnimatedStyle(() => ({
    transform: [{ rotate: withTiming(open ? '180deg' : '0deg', { duration: FAST_MS }) }],
  }));

  return (
    <Animated.View
      layout={LinearTransition.duration(BASE_MS)}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: open ? colors.text : colors.border },
      ]}
    >
      <PressableScale
        onPress={onToggle}
        haptic="tap"
        accessibilityRole="button"
        accessibilityLabel={doc.title}
        accessibilityHint={open ? 'Toca para cerrar' : 'Toca para leer el texto completo'}
        accessibilityState={{ expanded: open }}
        style={styles.head}
      >
        <View style={[styles.icon, { backgroundColor: colors.surfaceAlt }]}>
          <Icon size={20} color={colors.text} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label">{doc.title}</AppText>
          <AppText variant="caption" color="textMuted">
            {open ? 'Toca para cerrar' : doc.hint}
          </AppText>
        </View>
        <Animated.View style={chevron}>
          <ChevronDown size={20} color={colors.textMuted} />
        </Animated.View>
      </PressableScale>

      {open && (
        <Animated.View
          entering={FadeIn.duration(BASE_MS)}
          exiting={FadeOut.duration(FAST_MS)}
          style={[styles.body, { borderTopColor: colors.border }]}
        >
          {LEGAL_TEXT[doc.id].map((b, i) => (
            <Block key={i} b={b} />
          ))}
          <View style={styles.foot}>
            <PressableScale
              onPress={() => void Linking.openURL(doc.url)}
              accessibilityRole="link"
              accessibilityLabel={`Abrir ${doc.title} en latgps.com`}
              style={styles.web}
            >
              <ExternalLink size={16} color={colors.primaryText} />
              <AppText variant="label" color="primaryText">
                Ver en latgps.com
              </AppText>
            </PressableScale>
            <PressableScale
              onPress={onToggle}
              haptic="tap"
              accessibilityRole="button"
              accessibilityLabel={`Cerrar ${doc.title}`}
              style={[styles.close, { backgroundColor: colors.surfaceAlt }]}
            >
              <ChevronUp size={16} color={colors.text} />
              <AppText variant="label">Cerrar</AppText>
            </PressableScale>
          </View>
        </Animated.View>
      )}
    </Animated.View>
  );
}

function Block({ b }: { b: LegalBlock }) {
  const { colors } = useTheme();
  switch (b.t) {
    case 'h2':
      return (
        <AppText variant="label" accessibilityRole="header" style={{ marginTop: space.lg }}>
          {b.text}
        </AppText>
      );
    case 'h3':
      return (
        <AppText variant="label" color="textMuted" style={{ marginTop: space.sm }}>
          {b.text}
        </AppText>
      );
    case 'li':
      return (
        <View style={styles.li}>
          <View style={[styles.dot, { backgroundColor: colors.textMuted }]} />
          <AppText variant="caption" style={styles.text}>
            {b.text}
          </AppText>
        </View>
      );
    case 'note':
      return (
        <AppText
          variant="caption"
          color="textMuted"
          style={[styles.text, styles.note, { borderLeftColor: colors.primary }]}
        >
          {b.text}
        </AppText>
      );
    default:
      return (
        <AppText variant="caption" style={styles.text}>
          {b.text}
        </AppText>
      );
  }
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    minHeight: 64,
  },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  body: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    paddingTop: space.xs,
    gap: space.sm,
  },
  text: { fontSize: 14, lineHeight: 21 },
  li: { flexDirection: 'row', gap: space.sm, paddingLeft: space.xs },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 9 },
  note: { borderLeftWidth: 3, paddingLeft: space.sm },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.sm,
  },
  web: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  close: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
  },
});
