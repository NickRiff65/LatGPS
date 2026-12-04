import { useLocalSearchParams } from 'expo-router';
import { BatteryMedium, Eye, MapPin, ShieldCheck, Siren } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card, ListRow, SectionTitle } from '@/components/primitives';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { isValidInviteCode, normalizeInviteCode, RELATION_LABEL } from '@/lib/family';
import { haptics } from '@/lib/haptics';
import { api, ApiError, type InvitePreview } from '@/services/api';
import { useSession } from '@/store/session';
import { space, useTheme } from '@/theme';

const names = (list: string[]) =>
  list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;

/**
 * Unirse a una familia con el código de invitación (sin cuenta previa). Antes de aceptar se muestra
 * qué se comparte y quién lo ve; un menor necesita que un adulto responsable autorice.
 */
export default function JoinFamily() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ code?: string }>();
  const signIn = useSession((s) => s.signIn);
  const [code, setCode] = useState(params.code ? normalizeInviteCode(params.code) : '');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();
  const [consent, setConsent] = useState(false);
  const [guardian, setGuardian] = useState('');
  const [joining, setJoining] = useState(false);

  const check = async () => {
    if (!isValidInviteCode(code))
      return setError('El código tiene 6 letras y números, por ejemplo FAM 234.');
    setError(undefined);
    setChecking(true);
    try {
      setPreview(await api.family.previewInvite(code));
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'No pudimos revisar el código. Inténtalo de nuevo.',
      );
    } finally {
      setChecking(false);
    }
  };

  const join = async () => {
    if (!preview) return;
    setJoining(true);
    setError(undefined);
    try {
      const session = await api.family.joinFamily({
        code: preview.code,
        consent: true,
        guardianName: preview.minor ? guardian.trim() : undefined,
      });
      haptics.success();
      // Con la sesión de integrante, la app abre su inicio (modo integrante).
      await signIn(session);
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'No pudimos unirte a la familia. Inténtalo de nuevo.',
      );
      setJoining(false);
    }
  };

  if (!preview) {
    return (
      <Screen back title="Unirme a una familia" subtitle="Escribe el código que te mandaron.">
        <View style={{ gap: space.md }}>
          <TextField
            label="Código de invitación"
            value={code}
            onChangeText={(t) => setCode(normalizeInviteCode(t).slice(0, 6))}
            placeholder="FAM234"
            autoCapitalize="characters"
            autoCorrect={false}
            error={error}
          />
          <Button
            label="Continuar"
            loading={checking}
            disabled={code.length < 6}
            onPress={() => void check()}
          />
        </View>
      </Screen>
    );
  }

  const canJoin = consent && (!preview.minor || guardian.trim().length >= 3);

  return (
    <Screen
      back
      title="Antes de unirte"
      subtitle={`${preview.adminName} te invitó a su familia como ${RELATION_LABEL[preview.relation].toLowerCase()}.`}
    >
      <SectionTitle>Qué vas a compartir</SectionTitle>
      <Card style={{ paddingVertical: space.xs }}>
        <ListRow
          icon={MapPin}
          title="Tu ubicación"
          subtitle="También con la app cerrada, para que te encuentren si pasa algo."
        />
        <ListRow
          icon={BatteryMedium}
          title="La batería de tu teléfono"
          subtitle="Para avisar antes de que se apague."
        />
        <ListRow
          icon={ShieldCheck}
          title="Llegadas y salidas"
          subtitle="De lugares como casa o el colegio."
        />
        <ListRow
          icon={Siren}
          title="Tu botón SOS"
          subtitle="Avisa a toda la familia con tu ubicación."
        />
      </Card>

      <SectionTitle>Quién lo va a ver</SectionTitle>
      <Card style={styles.row}>
        <Eye size={20} color={colors.text} />
        <AppText style={{ flex: 1 }}>{names(preview.viewers)}</AppText>
      </Card>
      <AppText variant="caption" color="textMuted" style={{ marginTop: space.xs }}>
        Siempre vas a poder ver quién te ve desde tu inicio en la app.
      </AppText>

      {preview.minor && (
        <>
          <SectionTitle>Autorización de un adulto</SectionTitle>
          <TextField
            label="Nombre del adulto responsable"
            value={guardian}
            onChangeText={setGuardian}
            placeholder="Ej.: Camila Rojas"
          />
        </>
      )}

      <Card style={[styles.row, { marginTop: space.lg }]}>
        <AppText style={{ flex: 1 }}>
          {preview.minor
            ? 'Soy el adulto responsable y autorizo que comparta su ubicación con esta familia.'
            : 'Acepto compartir mi ubicación con esta familia.'}
        </AppText>
        <Toggle value={consent} onChange={setConsent} label="Acepto compartir la ubicación" />
      </Card>

      {error && (
        <AppText color="primaryText" style={{ marginTop: space.sm }}>
          {error}
        </AppText>
      )}
      <View style={{ marginTop: space.lg, gap: space.sm }}>
        <Button
          label="Unirme a la familia"
          loading={joining}
          disabled={!canJoin}
          onPress={() => void join()}
        />
        <Button label="Usar otro código" variant="ghost" onPress={() => setPreview(null)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
