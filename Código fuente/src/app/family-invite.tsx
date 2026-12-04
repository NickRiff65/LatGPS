import { Share2, UserPlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card, Chip, IconButton, ListRow, SectionTitle } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { formatInviteCode, RELATION_LABEL } from '@/lib/family';
import { formatWhen } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import type { FamilyInvite, FamilyRelation } from '@/services/api';
import { useInviteMutations, useInvites } from '@/services/queries';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const RELATIONS: FamilyRelation[] = ['hija', 'hijo', 'pareja', 'abuela', 'abuelo', 'otro'];

const shareText = (inv: FamilyInvite) =>
  [
    `Te invito a mi familia en LATGPS para cuidarnos entre todos.`,
    `1. Instala LATGPS.`,
    `2. Toca "Tengo una invitación familiar".`,
    `3. Escribe el código ${formatInviteCode(inv.code)} o abre ${inv.url}`,
    `Al unirte, quienes administran la familia verán tu ubicación; puedes revisar qué se comparte antes de aceptar.`,
    `Vale 48 horas.`,
  ].join('\n');

/** Administrador: crea una invitación de un solo uso para sumar a alguien a la familia. */
export default function FamilyInviteScreen() {
  const { colors } = useTheme();
  const { data: pending } = useInvites();
  const { create, cancel } = useInviteMutations();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState<FamilyRelation>('hija');
  const [minor, setMinor] = useState(true);
  const [touched, setTouched] = useState(false);
  const [created, setCreated] = useState<FamilyInvite | null>(null);
  const [consent, setConsent] = useState(false);
  const who = name.trim() || 'esta persona';

  const submit = () => {
    setTouched(true);
    if (!name.trim() || !consent) return;
    create.mutate(
      { name: name.trim(), relation, minor },
      {
        onSuccess: (inv) => {
          haptics.success();
          setCreated(inv);
          setName('');
          setTouched(false);
          setConsent(false);
        },
        onError: () => toast('No pudimos crear la invitación. Inténtalo de nuevo.', 'error'),
      },
    );
  };

  const share = (inv: FamilyInvite) => void Share.share({ message: shareText(inv) });

  return (
    <Screen
      back
      dialog
      title="Invitar a un familiar"
      subtitle="Le llega un código para unirse desde su propio teléfono."
    >
      {created ? (
        <Card style={{ gap: space.md, alignItems: 'center' }}>
          <AppText variant="label" color="textMuted">
            Código para {created.name}
          </AppText>
          <AppText
            variant="display"
            style={{ letterSpacing: 4 }}
            tabular
            accessibilityLabel={`Código ${created.code.split('').join(' ')}`}
          >
            {formatInviteCode(created.code)}
          </AppText>
          <AppText variant="caption" color="textMuted" center>
            Vale hasta {formatWhen(created.expiresAt)} y sirve una sola vez.
          </AppText>
          <View style={{ alignSelf: 'stretch', gap: space.sm }}>
            <Button
              label="Compartir invitación"
              icon={<Share2 size={20} color={colors.onPrimary} />}
              onPress={() => share(created)}
            />
            <Button
              label="Invitar a otra persona"
              variant="secondary"
              onPress={() => setCreated(null)}
            />
          </View>
        </Card>
      ) : (
        <View style={{ gap: space.md }}>
          <TextField
            label="Nombre"
            value={name}
            onChangeText={setName}
            placeholder="Ej.: Sofía"
            maxLength={24}
            error={touched && !name.trim() ? 'Escribe su nombre.' : undefined}
          />
          <View>
            <AppText variant="label" style={{ marginBottom: space.sm }}>
              Es tu…
            </AppText>
            <View style={styles.chips}>
              {RELATIONS.map((r) => (
                <Chip
                  key={r}
                  label={RELATION_LABEL[r]}
                  selected={relation === r}
                  onPress={() => {
                    setRelation(r);
                    // Hijos: por defecto menores de edad (se puede cambiar).
                    setMinor(r === 'hijo' || r === 'hija');
                  }}
                />
              ))}
            </View>
          </View>
          <Card style={{ paddingVertical: space.xs }}>
            <ListRow
              title="Es menor de edad"
              subtitle="Un adulto responsable autoriza al aceptar, y no podrá pausar su ubicación."
              right={<Toggle value={minor} onChange={setMinor} label="Es menor de edad" />}
            />
          </Card>
          {/* Consentimiento: la persona sabe que se compartirá su ubicación (o quien invita es su tutor). */}
          <Card style={styles.consent}>
            <AppText style={{ flex: 1 }}>
              {minor
                ? `Soy su madre, padre o tutor, o tengo su autorización, y ${who} sabe que verás su ubicación.`
                : `${who.charAt(0).toUpperCase()}${who.slice(1)} sabe que verás su ubicación y está de acuerdo.`}
            </AppText>
            <Toggle
              value={consent}
              onChange={setConsent}
              label={`Confirmo que ${who} sabe que verá su ubicación`}
            />
          </Card>
          <Button
            label="Crear invitación"
            icon={<UserPlus size={20} color={colors.onPrimary} />}
            loading={create.isPending}
            disabled={!consent}
            onPress={submit}
          />
          <AppText variant="caption" color="textMuted" center>
            Al unirse, también tendrá que aceptarlo desde su teléfono.
          </AppText>
        </View>
      )}

      <SectionTitle>Cómo se une</SectionTitle>
      <View style={{ gap: space.xs }}>
        {[
          'Instala LATGPS en su teléfono.',
          'Toca "Tengo una invitación familiar" y escribe el código.',
          'Ve quién podrá ver su ubicación y acepta compartirla.',
        ].map((t, i) => (
          <View key={t} style={styles.step}>
            <View style={[styles.stepNum, { backgroundColor: colors.surfaceAlt }]}>
              <AppText variant="caption">{i + 1}</AppText>
            </View>
            <AppText style={{ flex: 1 }}>{t}</AppText>
          </View>
        ))}
      </View>

      {!!pending?.length && (
        <>
          <SectionTitle>Invitaciones pendientes</SectionTitle>
          <View style={{ gap: space.sm }}>
            {pending.map((inv) => (
              <View
                key={inv.id}
                style={[
                  styles.pending,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="label">
                    {inv.name} · {RELATION_LABEL[inv.relation]}
                  </AppText>
                  <AppText variant="caption" color="textMuted" tabular>
                    {formatInviteCode(inv.code)} · vence {formatWhen(inv.expiresAt)}
                  </AppText>
                </View>
                <IconButton
                  icon={Share2}
                  label={`Compartir la invitación de ${inv.name}`}
                  size={40}
                  onPress={() => share(inv)}
                />
                <IconButton
                  icon={X}
                  label={`Anular la invitación de ${inv.name}`}
                  size={40}
                  onPress={() =>
                    cancel.mutate(inv.id, { onSuccess: () => toast('Invitación anulada') })
                  }
                />
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  consent: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
