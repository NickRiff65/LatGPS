import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Chip } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { COUNTRIES, formatPhone, isValidPhone } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { api, type Country } from '@/services/api';
import { useFamilyEnabled } from '@/services/queries';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { space } from '@/theme';

/**
 * Celular del titular. Sale primero en "a quién llamar" de las fichas de
 * emergencia, también en las que comparten los integrantes desde su teléfono.
 */
export default function MyPhone() {
  const router = useRouter();
  const user = useSession((s) => s.session?.user);
  const updateUser = useSession((s) => s.updateUser);
  const familyOn = useFamilyEnabled();
  const [country, setCountry] = useState<Country>(user?.country ?? 'CL');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  const error =
    touched && phone && !isValidPhone(country, phone)
      ? `Ingresa los ${COUNTRIES[country].digits} dígitos.`
      : undefined;

  const persist = async (next?: string) => {
    setSaving(true);
    try {
      const updated = await api.account.updateProfile({ phone: next ?? '' });
      await updateUser({ phone: updated.phone });
      haptics.success();
      toast(next ? 'Celular guardado' : 'Quitamos tu celular');
      router.back();
    } catch {
      toast('No pudimos guardarlo. Inténtalo de nuevo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    setTouched(true);
    if (!isValidPhone(country, phone)) {
      haptics.error();
      return;
    }
    void persist(phone);
  };

  return (
    <Screen
      back
      dialog
      title="Mi celular"
      subtitle={
        familyOn
          ? 'Sale primero en las fichas de emergencia de tu familia, para que sepan a quién llamar.'
          : 'Para que el equipo LATGPS pueda contactarte si algo pasa con tus vehículos.'
      }
    >
      <View style={styles.form}>
        <View style={styles.chips}>
          {(Object.keys(COUNTRIES) as Country[]).map((k) => (
            <Chip
              key={k}
              label={`${COUNTRIES[k].flag} ${COUNTRIES[k].dial}`}
              selected={country === k}
              onPress={() => setCountry(k)}
            />
          ))}
        </View>
        <TextField
          label="Celular"
          value={formatPhone(country, phone)}
          onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
          onBlur={() => phone && setTouched(true)}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          prefix={
            <AppText variant="label" color="textMuted">
              {COUNTRIES[country].dial}
            </AppText>
          }
          error={error ?? (touched && !phone ? 'Escribe tu celular.' : undefined)}
          returnKeyType="done"
          onSubmitEditing={submit}
        />
      </View>
      <Button label="Guardar" loading={saving} onPress={submit} style={{ marginTop: space.lg }} />
      {!!user?.phone && (
        <Button
          label="Quitar mi celular"
          variant="ghost"
          size="md"
          onPress={() => void persist(undefined)}
          style={{ marginTop: space.sm }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  chips: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
});
