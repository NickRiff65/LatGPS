import { ChevronRight, House, MapPin, School } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { zoneSizeLabel } from '@/lib/zones';
import type { FamilyMember, MemberPosition, SafeZone } from '@/services/api';
import { space, useTheme } from '@/theme';

const ZONE_ICON = { home: House, school: School, work: MapPin, pin: MapPin } as const;

/** Zonas seguras de la familia: a quién aplica, radio y quién está adentro ahora. */
export function SafeZonesCard({
  zones,
  members,
  positions,
  onPress,
}: {
  zones: SafeZone[];
  members: FamilyMember[];
  positions: MemberPosition[];
  /** Si está, cada zona se puede tocar (para editarla). */
  onPress?: (zoneId: string) => void;
}) {
  const { colors } = useTheme();
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? 'Un integrante';
  return (
    <Card style={{ gap: space.md }}>
      {zones.map((z) => {
        const Icon = ZONE_ICON[z.icon];
        const who = z.memberIds.length ? z.memberIds.map(nameOf).join(', ') : 'Toda la familia';
        const owner = z.isOwn === false && z.ownerName ? `De ${z.ownerName}` : undefined;
        const state = z.isActive === false ? 'Apagada' : undefined;
        const inside = positions.filter((p) => p.zoneId === z.id).map((p) => nameOf(p.memberId));
        const editable = !!onPress && z.isOwn !== false;
        return (
          <PressableScale
            key={z.id}
            style={styles.zone}
            disabled={!editable}
            onPress={() => editable && onPress?.(z.id)}
            scaleTo={0.985}
            accessibilityRole={editable ? 'button' : undefined}
            accessibilityHint={editable ? 'Toca para editar la zona' : undefined}
            accessibilityLabel={`${z.name}. ${who}. ${zoneSizeLabel(z)}.${inside.length ? ` Ahora: ${inside.join(', ')}` : ''}`}
          >
            <View style={[styles.zoneIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Icon size={18} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="label">{z.name}</AppText>
              <AppText variant="caption" color="textMuted">
                {[who, owner, zoneSizeLabel(z), state].filter(Boolean).join(' · ')}
                {inside.length ? ` · Ahora: ${inside.join(', ')}` : ''}
              </AppText>
            </View>
            {editable && <ChevronRight size={18} color={colors.textMuted} />}
          </PressableScale>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  zone: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  zoneIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
