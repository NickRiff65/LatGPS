import { BlurView } from 'expo-blur';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, shadow, space, useTheme, type ColorTokens } from '@/theme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

/* ---------- Card ---------- */

export function Card({
  children,
  style,
  glass,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  glass?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { colors, scheme } = useTheme();
  const body = glass ? (
    <View style={[styles.card, { borderColor: colors.border, overflow: 'hidden' }, shadow.soft, style]}>
      <BlurView intensity={40} tint={scheme} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glass }]} />
      {children}
    </View>
  ) : (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} accessibilityLabel={accessibilityLabel}>
      {body}
    </PressableScale>
  );
}

/* ---------- Chip de estado ---------- */

export type Tone = 'success' | 'warning' | 'danger' | 'offline' | 'neutral' | 'primary';

const toneColors = (c: ColorTokens, tone: Tone) =>
  ({
    success: { bg: c.successSoft, fg: c.successText, dot: c.success },
    warning: { bg: c.warningSoft, fg: c.warningText, dot: c.warning },
    danger: { bg: c.dangerSoft, fg: c.primaryText, dot: c.danger },
    offline: { bg: c.offlineSoft, fg: c.textMuted, dot: c.offline },
    neutral: { bg: c.surfaceAlt, fg: c.text, dot: c.textMuted },
    primary: { bg: c.primary, fg: c.onPrimary, dot: c.onPrimary },
  })[tone];

export function Chip({
  label,
  tone = 'neutral',
  icon: Icon,
  dot,
  selected,
  onPress,
}: {
  label: string;
  tone?: Tone;
  icon?: LucideIcon;
  dot?: boolean;
  selected?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const t = toneColors(colors, selected ? 'primary' : tone);
  const content = (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      {dot && <View style={[styles.dot, { backgroundColor: t.dot }]} />}
      {Icon && <Icon size={16} color={t.fg} />}
      <AppText variant="label" style={{ color: t.fg }} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
  if (!onPress) return content;
  return (
    <PressableScale onPress={onPress} accessibilityState={{ selected }} accessibilityLabel={label} style={styles.chipHit}>
      {content}
    </PressableScale>
  );
}

/* ---------- Íconos tocables (botones flotantes del mapa, headers) ---------- */

export function IconButton({
  icon: Icon,
  renderIcon,
  label,
  onPress,
  active,
  size = 48,
  style,
}: {
  icon?: LucideIcon;
  /** Ícono propio (p. ej. el del vehículo) en vez de uno de Lucide; recibe el color que corresponde. */
  renderIcon?: (color: string) => ReactNode;
  label: string;
  onPress: () => void;
  active?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, scheme } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      style={[
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, borderColor: colors.border },
        shadow.soft,
        active && { backgroundColor: colors.text },
        style,
      ]}
    >
      {!active && (
        <>
          <BlurView intensity={40} tint={scheme} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.glass, borderRadius: size / 2 }]} />
        </>
      )}
      {/* En un View: en web, el blur (posición absoluta) se pintaba encima de un ícono suelto. */}
      <View>{renderIcon ? renderIcon(active ? colors.bg : colors.text) : Icon && <Icon size={22} color={active ? colors.bg : colors.text} />}</View>
    </PressableScale>
  );
}

/* ---------- Fila de lista ---------- */

export function ListRow({
  icon: Icon,
  title,
  subtitle,
  right,
  onPress,
  danger,
}: {
  icon?: LucideIcon;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  const body = (
    <View style={styles.row}>
      {Icon && (
        <View style={[styles.rowIcon, { backgroundColor: danger ? colors.dangerSoft : colors.surfaceAlt }]}>
          <Icon size={20} color={danger ? colors.primaryText : colors.text} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <AppText variant="label" style={danger && { color: colors.primaryText }}>
          {title}
        </AppText>
        {subtitle && (
          <AppText variant="caption" color="textMuted" numberOfLines={2}>
            {subtitle}
          </AppText>
        )}
      </View>
      {right ?? (onPress && <ChevronRight size={20} color={colors.textMuted} />)}
    </View>
  );
  if (!onPress) return body;
  return (
    <PressableScale onPress={onPress} scaleTo={0.985} accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}>
      {body}
    </PressableScale>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 56 }} />;
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="caption" color="textMuted" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
        {children}
      </AppText>
      {action}
    </View>
  );
}

/* ---------- Segmented control ---------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressableScale
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: colors.surface }, on && shadow.soft]}
          >
            <AppText variant="label" color={on ? 'text' : 'textMuted'}>
              {o.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, padding: space.lg, borderWidth: StyleSheet.hairlineWidth },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    height: 32,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  chipHit: { minHeight: 44, justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  iconBtn: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 56 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  section: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.xl,
    marginBottom: space.sm,
  },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: radius.md, gap: 4 },
  segment: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
