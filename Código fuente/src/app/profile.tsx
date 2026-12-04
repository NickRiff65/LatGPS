import { useRouter } from 'expo-router';
import { CreditCard, Globe, Mail, Phone } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Divider, ListRow, SectionTitle } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { EmergencyCardSection } from '@/features/family/EmergencyCardSection';
import type { EmergencyContactLine } from '@/lib/family';
import { COUNTRIES, daysLeft, formatPhone } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { openWhatsApp } from '@/lib/links';
import { PLAN_INFO } from '@/lib/plans';
import { api } from '@/services/api';
import { useContacts, useCurrentPlan } from '@/services/queries';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { space, useTheme } from '@/theme';

/** Iniciales para el avatar: "Camila Rojas" → "CR". */
function initials(name?: string) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'L';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Ficha del titular de la cuenta: sus datos, con el nombre y el celular editables. */
export default function Profile() {
  const { colors } = useTheme();
  const router = useRouter();
  const user = useSession((s) => s.session?.user);
  const updateUser = useSession((s) => s.updateUser);
  const plan = PLAN_INFO[useCurrentPlan()];
  const [name, setName] = useState(user?.name ?? '');
  const [saving, setSaving] = useState(false);
  const { data: savedContacts } = useContacts();

  if (!user) return null;
  // A quién llamar: sus contactos de emergencia (los que avisa el SOS) y su propio celular.
  const contacts: EmergencyContactLine[] = [
    ...(savedContacts ?? []).map((c) => ({
      name: c.name,
      role: 'contacto de emergencia',
      phone: `${COUNTRIES[c.country].dial} ${formatPhone(c.country, c.phone)}`,
    })),
    ...(user.phone
      ? [
          {
            name: user.name,
            role: 'su celular',
            phone: `${COUNTRIES[user.country].dial} ${formatPhone(user.country, user.phone)}`,
          },
        ]
      : []),
  ];
  const trimmed = name.trim();
  const changed = trimmed !== user.name;
  const country = COUNTRIES[user.country];
  const left = daysLeft(user.planExpiresAt);

  const saveName = async () => {
    if (!trimmed) {
      haptics.error();
      return;
    }
    setSaving(true);
    try {
      const updated = await api.account.updateProfile({ name: trimmed });
      await updateUser({ name: updated.name });
      haptics.success();
      toast('Nombre guardado');
    } catch {
      toast('No pudimos guardarlo. Inténtalo de nuevo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen back dialog title="Mis datos">
      <View style={styles.head}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <AppText variant="title" style={{ color: colors.onPrimary }}>
            {initials(user.name)}
          </AppText>
        </View>
        <AppText variant="headline" center>
          {user.name}
        </AppText>
        <AppText color="textMuted" center>
          {user.role === 'member' ? 'Integrante de la familia' : 'Titular de la cuenta'}
        </AppText>
      </View>

      <TextField
        label="Nombre"
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        error={!trimmed ? 'Escribe tu nombre.' : undefined}
        returnKeyType="done"
        onSubmitEditing={() => changed && void saveName()}
      />
      {changed && (
        <Button
          label="Guardar nombre"
          loading={saving}
          onPress={() => void saveName()}
          style={{ marginTop: space.md }}
        />
      )}

      <EmergencyCardSection
        person={{ name: user.name, profile: user.profile }}
        contacts={contacts}
        onEdit={() => router.push('/my-card')}
        emptyText="Agrega tu edad, alergias, enfermedades y otros datos importantes para tenerlos a mano en una emergencia."
        self
      />

      <SectionTitle>Contacto</SectionTitle>
      <ListRow
        icon={Mail}
        title="Correo"
        subtitle={`${user.email}\nPara cambiarlo, escríbenos por WhatsApp.`}
        onPress={() =>
          void openWhatsApp(`Hola, quiero cambiar el correo de mi cuenta (${user.email}).`)
        }
      />
      <Divider />
      <ListRow
        icon={Phone}
        title="Celular"
        subtitle={
          user.phone ? `${country.dial} ${formatPhone(user.country, user.phone)}` : 'Agrégalo'
        }
        onPress={() => router.push('/my-phone')}
      />
      <Divider />
      <ListRow icon={Globe} title="País" subtitle={`${country.flag} ${country.name}`} />

      <SectionTitle>Plan</SectionTitle>
      <ListRow
        icon={CreditCard}
        title={plan.name}
        subtitle={`${left} días de servicio restantes`}
        onPress={() => router.push('/plan')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space.xs, marginBottom: space.lg },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
});
