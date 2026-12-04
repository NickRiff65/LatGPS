import { useLocalSearchParams, useRouter } from 'expo-router';
import { MailCheck } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { isValidEmail } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { api } from '@/services/api';
import { space, useTheme } from '@/theme';

export default function ForgotPassword() {
  const params = useLocalSearchParams<{ email?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const [email, setEmail] = useState(params.email ?? '');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async () => {
    setTouched(true);
    if (!isValidEmail(email)) return haptics.error();
    setLoading(true);
    setError(undefined);
    try {
      await api.auth.requestPasswordReset(email.trim());
      haptics.success();
      setSent(true);
    } catch {
      setError('No pudimos enviar el correo. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <Screen back title="Revisa tu correo">
        <View style={{ gap: space.lg, alignItems: 'flex-start' }}>
          <Animated.View entering={ZoomIn.springify()} style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' }}>
            <MailCheck size={34} color={colors.successText} />
          </Animated.View>
          <AppText>
            Te enviamos un enlace a <AppText variant="label">{email}</AppText> para crear una contraseña nueva. Si no
            lo ves en unos minutos, revisa la carpeta de spam.
          </AppText>
          <Button label="Volver a iniciar sesión" onPress={() => router.back()} style={{ alignSelf: 'stretch' }} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen back title="Recupera tu contraseña" subtitle="Escribe el correo con el que ingresas y te enviamos un enlace.">
      <View style={{ gap: space.lg }}>
        <TextField
          label="Correo"
          value={email}
          onChangeText={setEmail}
          onBlur={() => setTouched(true)}
          error={(touched && !isValidEmail(email) ? 'Revisa el formato del correo.' : undefined) ?? error}
          keyboardType="email-address"
          autoCapitalize="none"
          autoFocus
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
        />
        <Button label="Enviar enlace" onPress={() => void submit()} loading={loading} />
      </View>
    </Screen>
  );
}
