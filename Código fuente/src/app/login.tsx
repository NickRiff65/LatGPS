import { useRouter } from 'expo-router';
import { usePreventScreenCapture } from '@/lib/screenCapture';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Logotipo } from '@/components/Logo';
import { PressableScale } from '@/components/PressableScale';
import { TextField, type TextFieldHandle } from '@/components/TextField';
import { useIsDesktop } from '@/components/WebFrame';
import { authenticate, biometricKind, biometricLabel } from '@/features/auth/biometrics';
import { isValidEmail } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { LEGAL_URLS, openWhatsApp } from '@/lib/links';
import { api, API_MODE, ApiError } from '@/services/api';
import { useSession } from '@/store/session';
import { useUiStore } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

export default function Login() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const signIn = useSession((s) => s.signIn);
  const locked = useSession((s) => s.locked);
  const lockedEmail = useSession((s) => s.session?.user.email);
  const unlock = useSession((s) => s.unlock);
  const signOut = useSession((s) => s.signOut);
  const biometricEnabled = useUiStore((s) => s.biometricEnabled);
  const setBiometricEnabled = useUiStore((s) => s.setBiometricEnabled);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({ email: false, password: false });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [formError, setFormError] = useState<string>();
  usePreventScreenCapture('login');
  const [bio, setBio] = useState<'face' | 'fingerprint' | null>(null);
  const emailRef = useRef<TextFieldHandle>(null);
  const passRef = useRef<TextFieldHandle>(null);
  // Prueba con GPSCONTROL: se entra con el usuario del portal (puede no ser un correo).
  const byUser = API_MODE === 'gpscontrol';
  const idOk = byUser ? email.trim().length >= 3 : isValidEmail(email);

  // Un campo vacío no se marca en rojo al salir de él: solo al intentar ingresar.
  const emailError =
    touched.email && !idOk
      ? email.trim()
        ? byUser
          ? 'Revisa tu usuario.'
          : 'Revisa el formato del correo.'
        : byUser
          ? 'Ingresa tu usuario o correo.'
          : 'Ingresa tu correo.'
      : undefined;
  const passError = touched.password && password.length < 4 ? 'Ingresa tu contraseña.' : undefined;

  useEffect(() => {
    void biometricKind().then(setBio);
  }, []);

  const tryBiometric = async () => {
    if (!bio) return;
    const ok = await authenticate('Ingresa a LATGPS');
    if (ok) {
      haptics.success();
      unlock();
    }
  };

  // Sesión guardada + biometría activada: pedimos Face ID / huella apenas abre.
  useEffect(() => {
    if (locked && bio) void tryBiometric();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, bio]);

  const submit = async () => {
    setTouched({ email: true, password: true });
    setFormError(undefined);
    if (!idOk || password.length < 4) {
      haptics.error();
      (!idOk ? emailRef : passRef).current?.shake();
      return;
    }
    setLoading(true);
    try {
      const session = await api.auth.login(email.trim(), password);
      setLoading(false);
      setSuccess(true);
      haptics.success();
      await new Promise((r) => setTimeout(r, 650));
      if (bio && !biometricEnabled) {
        Alert.alert(
          `¿Entrar con ${biometricLabel(bio)}?`,
          'La próxima vez ingresas sin escribir tu contraseña.',
          [
            { text: 'Ahora no', style: 'cancel', onPress: () => void signIn(session) },
            {
              text: 'Activar',
              onPress: () => {
                setBiometricEnabled(true);
                void signIn(session);
              },
            },
          ],
        );
      } else {
        await signIn(session);
      }
    } catch (e) {
      setLoading(false);
      haptics.error();
      passRef.current?.shake();
      setFormError(e instanceof ApiError ? e.message : 'No pudimos ingresar. Inténtalo de nuevo.');
    }
  };

  const BioIcon = bio === 'face' ? ScanFace : Fingerprint;
  // Escritorio (web ancha): tarjeta centrada y angosta, con textos y botones más contenidos.
  const desktop = useIsDesktop();
  const btn = desktop ? 'md' : 'lg';

  const footer = (
    <View style={desktop ? styles.footerDesktop : styles.footer}>
      <PressableScale
        onPress={() => void openWhatsApp('Hola, necesito ayuda para ingresar a la app LATGPS.')}
        style={[styles.link, desktop && { alignSelf: 'center' }]}
        accessibilityRole="link"
      >
        <AppText variant="label">¿Necesitas ayuda? Escríbenos por WhatsApp</AppText>
      </PressableScale>
      {/* Aceptación de los documentos legales al ingresar (ver docs/tiendas/cumplimiento.md). */}
      <AppText variant="caption" color="textMuted" center>
        Al ingresar aceptas los Términos de uso y la Política de privacidad de LATGPS.
      </AppText>
      <View style={styles.legalLinks}>
        <PressableScale
          onPress={() => void Linking.openURL(LEGAL_URLS.terms)}
          style={styles.link}
          accessibilityRole="link"
        >
          <AppText variant="caption" style={{ textDecorationLine: 'underline' }}>
            Términos de uso
          </AppText>
        </PressableScale>
        <PressableScale
          onPress={() => void Linking.openURL(LEGAL_URLS.privacy)}
          style={styles.link}
          accessibilityRole="link"
        >
          <AppText variant="caption" style={{ textDecorationLine: 'underline' }}>
            Política de privacidad
          </AppText>
        </PressableScale>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={
          desktop
            ? styles.contentDesktop
            : [
                styles.content,
                { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl },
              ]
        }
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={
            desktop
              ? [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]
              : { flexGrow: 1 }
          }
        >
          <Animated.View
            entering={FadeInDown.duration(400)}
            style={{ gap: desktop ? space.lg : space.xl }}
          >
            <Logotipo
              width={desktop ? 120 : 168}
              variant={scheme === 'dark' ? 'negativa' : 'principal'}
            />
            <View style={{ gap: space.xs }}>
              <AppText variant={desktop ? 'title' : 'display'} accessibilityRole="header">
                {locked ? 'Hola de nuevo' : 'Te damos la bienvenida'}
              </AppText>
              <AppText color="textMuted">
                {locked ? lockedEmail : 'Protegemos lo que más valoras.'}
              </AppText>
            </View>
          </Animated.View>

          {locked && bio ? (
            <Animated.View
              entering={FadeInDown.delay(100)}
              style={{ gap: space.md, marginTop: space.xl }}
            >
              <Button
                label={`Ingresar con ${biometricLabel(bio)}`}
                icon={<BioIcon size={22} color={colors.onPrimary} />}
                onPress={() => void tryBiometric()}
              />
              <Button label="Usar otra cuenta" variant="ghost" onPress={() => void signOut()} />
            </Animated.View>
          ) : (
            <Animated.View
              entering={FadeInDown.delay(100).duration(400)}
              style={{ gap: space.md, marginTop: space.xl }}
            >
              <TextField
                ref={emailRef}
                label={byUser ? 'Usuario o correo de GPSCONTROL' : 'Correo'}
                value={email}
                onChangeText={setEmail}
                onBlur={() => email.trim() && setTouched((t) => ({ ...t, email: true }))}
                error={emailError}
                keyboardType={byUser ? 'default' : 'email-address'}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                textContentType="username"
                returnKeyType="next"
                onSubmitEditing={() => passRef.current?.focus()}
              />
              <TextField
                ref={passRef}
                label="Contraseña"
                value={password}
                onChangeText={setPassword}
                onBlur={() => password && setTouched((t) => ({ ...t, password: true }))}
                error={passError ?? formError}
                secure
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => void submit()}
              />
              <PressableScale
                onPress={() => router.push({ pathname: '/forgot-password', params: { email } })}
                style={styles.link}
                accessibilityRole="link"
              >
                <AppText variant="label" color="primaryText">
                  ¿Olvidaste tu contraseña?
                </AppText>
              </PressableScale>
              <Button
                label="Iniciar sesión"
                size={btn}
                onPress={() => void submit()}
                loading={loading}
                success={success}
              />
              {bio && biometricEnabled && (
                <Button
                  label={`Ingresar con ${biometricLabel(bio)}`}
                  variant="secondary"
                  size={btn}
                  icon={<BioIcon size={20} color={colors.text} />}
                  onPress={() => void tryBiometric()}
                />
              )}
              {/* Integrantes de una familia: entran con el código que les mandaron, sin crear cuenta antes. */}
              <Button
                label="Tengo una invitación familiar"
                variant="secondary"
                size={btn}
                onPress={() => router.push('/join')}
              />
            </Animated.View>
          )}

          {!desktop && footer}
        </View>
        {desktop && footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: space.xl },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  footer: { marginTop: 'auto', paddingTop: space.xxl, alignItems: 'center', gap: space.xs },
  contentDesktop: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.xxl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    padding: space.xl,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  footerDesktop: {
    width: '100%',
    maxWidth: 420,
    marginTop: space.lg,
    alignItems: 'center',
    gap: 2,
  },
  legalLinks: { flexDirection: 'row', gap: space.lg },
});
