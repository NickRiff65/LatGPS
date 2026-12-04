import { useRouter } from 'expo-router';
import { Map, Plus } from 'lucide-react-native';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, SkeletonList } from '@/components/feedback';
import { Screen } from '@/components/Screen';
import { SafeZonesCard } from '@/features/family/SafeZonesCard';
import { useFamilyMembers, useFamilyPositions, useSafeZones } from '@/services/queries';
import { useUiStore } from '@/store/ui';
import { space, useTheme } from '@/theme';

/**
 * Zonas seguras de la familia (casa, colegio, trabajo…). Las geocercas de los vehículos son aparte.
 */
export default function SafeZonesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { data: zones, isLoading } = useSafeZones();
  const { data: members } = useFamilyMembers();
  const { data: positions } = useFamilyPositions();
  const setMapFilter = useUiStore((s) => s.setMapFilter);

  return (
    <Screen
      back
      dialog
      title="Zonas seguras"
      subtitle="Lugares de la familia: casa, colegio, trabajo…"
      right={
        <Button
          label="Nueva"
          size="md"
          icon={<Plus size={18} color={colors.onPrimary} />}
          onPress={() => router.push('/safe-zone-editor')}
        />
      }
    >
      {isLoading ? (
        <SkeletonList rows={3} />
      ) : !zones?.length ? (
        <EmptyState
          kind="zone"
          title="Aún no hay zonas seguras"
          body="Agrega la casa, el colegio o el trabajo para saber cuándo llegan y salen."
          actionLabel="Crear zona segura"
          onAction={() => router.push('/safe-zone-editor')}
        />
      ) : (
        <View style={{ gap: space.sm }}>
          <SafeZonesCard
            zones={zones}
            members={members ?? []}
            positions={positions ?? []}
            onPress={(id) => router.push({ pathname: '/safe-zone-editor', params: { id } })}
          />
          <AppText variant="caption" color="textMuted">
            Te avisamos cuando alguien llega o sale. Qué avisos recibes de cada uno se elige en Mi
            familia.
          </AppText>
          <Button
            label="Ver zonas en el mapa"
            variant="secondary"
            size="md"
            icon={<Map size={18} color={colors.text} />}
            onPress={() => {
              setMapFilter('family');
              router.navigate('/');
            }}
          />
        </View>
      )}
    </Screen>
  );
}
