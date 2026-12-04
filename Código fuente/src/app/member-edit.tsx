import { useLocalSearchParams, useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/feedback';
import { Card, Chip, ListRow, SectionTitle } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { RELATION_LABEL } from '@/lib/family';
import { COUNTRIES, formatPhone, isValidPhone } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { ApiError, type FamilyRelation } from '@/services/api';
import { useFamilyMembers, useUpdateMember } from '@/services/queries';
import { BirthField, HealthFields, useProfileForm } from '@/features/family/ProfileFields';
import { toast } from '@/store/ui';
import { space, useTheme } from '@/theme';

const RELATIONS: FamilyRelation[] = ['pareja', 'hija', 'hijo', 'abuela', 'abuelo', 'otro'];

/**
 * Ficha del integrante: datos personales y lo importante en una emergencia (edad, sangre, alergias,
 * enfermedades, remedios, previsión, médico, colegio y notas). Solo la ven los administradores.
 */
export default function MemberEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: members } = useFamilyMembers();
  const m = members?.find((x) => x.id === id);
  if (!m) {
    return (
      <Screen back dialog title="Ficha">
        <EmptyState
          kind="person"
          title="No encontramos a este integrante"
          body="Puede que ya no forme parte de tu familia."
        />
      </Screen>
    );
  }
  // El formulario se monta con los datos ya cargados (los useState toman el valor inicial una sola vez).
  return (
    <MemberForm
      key={[
        m.id,
        m.profile?.birthDate,
        m.profile?.bloodType,
        m.profile?.allergies,
        m.profile?.conditions,
        m.profile?.medications,
        m.profile?.healthInsurance,
        m.profile?.doctor,
        m.profile?.school,
        m.profile?.notes,
      ].join('|')}
      memberId={m.id}
      onDone={() => (router.canGoBack() ? router.back() : router.replace('/family'))}
    />
  );
}

function MemberForm({ memberId, onDone }: { memberId: string; onDone: () => void }) {
  const { data: members } = useFamilyMembers();
  const save = useUpdateMember();
  const m = members!.find((x) => x.id === memberId)!;
  const { colors } = useTheme();

  const [name, setName] = useState(m.name);
  const [relation, setRelation] = useState<FamilyRelation>(m.relation);
  const [minor, setMinor] = useState(m.minor);
  const [phone, setPhone] = useState(m.phone ?? '');
  const form = useProfileForm(m.profile);

  const phoneError =
    form.touched && phone && !isValidPhone(m.country, phone)
      ? `Ingresa los ${COUNTRIES[m.country].digits} dígitos.`
      : undefined;
  const nameError = form.touched && !name.trim() ? 'Escribe su nombre.' : undefined;
  const submit = () => {
    form.setTouched(true);
    if (!name.trim() || form.birth.invalid || (phone && !isValidPhone(m.country, phone))) {
      haptics.error();
      return;
    }
    const profile = form.toProfile();
    save.mutate(
      {
        id: m.id,
        patch: { name: name.trim(), relation, minor, phone: phone || undefined, profile },
      },
      {
        onSuccess: () => {
          haptics.success();
          toast('Ficha guardada');
          onDone();
        },
        onError: (err) =>
          toast(
            err instanceof ApiError ? err.message : 'No pudimos guardar la ficha. Inténtalo de nuevo.',
            'error',
          ),
      },
    );
  };

  return (
    <Screen
      back
      dialog
      title={`Ficha de ${m.name}`}
      subtitle={`Lo importante para cuidar a ${m.name}, a mano en una emergencia.`}
    >
      <SectionTitle>Datos personales</SectionTitle>
      <View style={styles.form}>
        <TextField
          label="Nombre"
          value={name}
          onChangeText={setName}
          maxLength={24}
          error={nameError}
        />
        <View style={styles.chips}>
          {RELATIONS.map((r) => (
            <Chip
              key={r}
              label={RELATION_LABEL[r]}
              selected={relation === r}
              onPress={() => setRelation(r)}
            />
          ))}
        </View>
        <BirthField form={form} />
        <TextField
          label="Celular"
          value={formatPhone(m.country, phone)}
          onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
          keyboardType="phone-pad"
          prefix={
            <AppText variant="label" color="textMuted">
              {COUNTRIES[m.country].dial}
            </AppText>
          }
          error={phoneError}
        />
        <Card style={{ paddingVertical: space.xs }}>
          <ListRow
            title="Es menor de edad"
            subtitle="Activa el control parental en su ficha."
            right={<Toggle value={minor} onChange={setMinor} label="Es menor de edad" />}
          />
        </Card>
      </View>

      <HealthFields form={form} />

      <View style={styles.privacy}>
        <Lock size={14} color={colors.textMuted} />
        <AppText variant="caption" color="textMuted" style={{ flex: 1 }}>
          Son datos de salud: solo los ven quienes administran la familia y se muestran a la familia
          si {m.name} activa el SOS.
        </AppText>
      </View>

      <Button
        label="Guardar ficha"
        loading={save.isPending}
        onPress={submit}
        style={{ marginTop: space.lg }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  privacy: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', marginTop: space.lg },
});
