import { useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { SectionTitle } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { BirthField, HealthFields, useProfileForm } from '@/features/family/ProfileFields';
import { haptics } from '@/lib/haptics';
import { api } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { space, useTheme } from '@/theme';

/** Ficha de emergencia del titular: lo mismo que la de cada integrante, pero de uno mismo. */
export default function MyCard() {
  const { colors } = useTheme();
  const router = useRouter();
  const user = useSession((s) => s.session?.user);
  const updateUser = useSession((s) => s.updateUser);
  const form = useProfileForm(user?.profile);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    form.setTouched(true);
    if (form.birth.invalid) {
      haptics.error();
      return;
    }
    setSaving(true);
    try {
      const updated = await api.account.updateProfile({ profile: form.toProfile() });
      await updateUser({ profile: updated.profile });
      haptics.success();
      toast('Ficha guardada');
      if (router.canGoBack()) router.back();
      else router.replace('/profile');
    } catch {
      toast('No pudimos guardar la ficha. Inténtalo de nuevo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      back
      dialog
      title="Mi ficha"
      subtitle="Lo importante para cuidarte, a mano en una emergencia."
    >
      <SectionTitle>Datos personales</SectionTitle>
      <View style={styles.form}>
        <BirthField form={form} placeholder="22-03-1988" />
      </View>

      <HealthFields form={form} self />

      <View style={styles.privacy}>
        <Lock size={14} color={colors.textMuted} />
        <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
          Son datos de salud: solo los ven quienes administran la familia y se muestran a la familia
          si activas el SOS.
        </AppText>
      </View>

      <Button
        label="Guardar ficha"
        loading={saving}
        onPress={() => void submit()}
        style={{ marginTop: space.lg }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  privacy: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', marginTop: space.lg },
});
