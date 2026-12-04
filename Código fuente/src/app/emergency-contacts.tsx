import { Contact, ContactField } from 'expo-contacts';
import { BookUser, MessageCircle, Siren, Trash2, UserPlus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { EmptyState, SkeletonList } from '@/components/feedback';
import { Chip, IconButton, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { Screen, Stagger } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { COUNTRIES, formatPhone, formatWhen, isValidPhone } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { openWhatsApp } from '@/lib/links';
import { ApiError, type Country, type EmergencyContact } from '@/services/api';
import { useContacts, useSaveContacts, useSosHistory } from '@/services/queries';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

const MAX_CONTACTS = 40;
/** Cuánto tiempo se puede deshacer un contacto quitado. */
const UNDO_MS = 8000;

/**
 * Número de la libreta ("+56 9 8765 4321", "9 8765 4321") → país y dígitos locales.
 * Si trae código de país conocido, se usa ese; si no, se toman los últimos dígitos del país por defecto.
 */
function fromAddressBook(raw: string, fallback: Country): { country: Country; phone: string } {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+') || raw.trim().startsWith('00')) {
    const plain = digits.replace(/^00/, '');
    for (const k of Object.keys(COUNTRIES) as Country[]) {
      const dial = COUNTRIES[k].dial.replace('+', '');
      if (plain.startsWith(dial)) return { country: k, phone: plain.slice(dial.length) };
    }
  }
  return { country: fallback, phone: digits.slice(-COUNTRIES[fallback].digits) };
}

export default function EmergencyContacts() {
  const { colors } = useTheme();
  const { data, isLoading } = useContacts();
  const save = useSaveContacts();
  const { data: sos } = useSosHistory();
  const user = useSession((s) => s.session?.user);
  const defaultCountry = user?.country ?? 'CL';
  const [name, setName] = useState('');
  const [country, setCountry] = useState<Country>(defaultCountry);
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [touched, setTouched] = useState(false);
  const [removed, setRemoved] = useState<{ contact: EmergencyContact; index: number }>();
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const list = data ?? [];
  const valid = !!name.trim() && isValidPhone(country, phone);
  const persist = (next: EmergencyContact[], msg?: string) =>
    save.mutate(next, {
      onSuccess: () => msg && toast(msg),
      onError: (err) =>
        toast(err instanceof ApiError ? err.message : 'No pudimos guardar. Inténtalo de nuevo.', 'error'),
    });

  const add = () => {
    setTouched(true);
    if (!valid) return;
    haptics.success();
    persist(
      [
        ...list,
        {
          id: `c_${Date.now()}`,
          name: name.trim(),
          country,
          phone,
          description: description.trim() || undefined,
        },
      ],
      'Contacto agregado',
    );
    setName('');
    setPhone('');
    setDescription('');
    setTouched(false);
  };

  const remove = (c: EmergencyContact) => {
    haptics.light();
    const index = list.findIndex((x) => x.id === c.id);
    persist(list.filter((x) => x.id !== c.id));
    setRemoved({ contact: c, index });
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setRemoved(undefined), UNDO_MS);
  };

  const undo = () => {
    if (!removed) return;
    haptics.tap();
    clearTimeout(undoTimer.current);
    const next = [...list];
    next.splice(Math.min(removed.index, next.length), 0, removed.contact);
    persist(next, `${removed.contact.name} volvió a tus contactos`);
    setRemoved(undefined);
  };

  const pickFromPhone = async () => {
    try {
      const picked = await Contact.presentPicker();
      if (!picked) return;
      const details = await picked.getDetails([ContactField.FULL_NAME, ContactField.PHONES]);
      const number = details.phones?.[0]?.number;
      if (details.fullName) setName(details.fullName.slice(0, 40));
      if (number) {
        const parsed = fromAddressBook(number, defaultCountry);
        setCountry(parsed.country);
        setPhone(parsed.phone);
      } else {
        toast('Ese contacto no tiene celular. Escríbelo a mano.', 'info');
      }
    } catch {
      toast('No pudimos abrir tus contactos.', 'error');
    }
  };

  const sendTest = (c: EmergencyContact) =>
    void openWhatsApp(
      `Hola ${c.name.split(' ')[0]}, ${user?.name ?? 'te'} te agregó como contacto de emergencia en LATGPS. Si activa el SOS, te llegará su ubicación. Esto es solo una prueba.`,
      `${COUNTRIES[c.country].dial.replace('+', '')}${c.phone}`,
    );

  return (
    <Screen
      back
      title="Contactos de emergencia"
      subtitle="Si usas el SOS, les enviamos tu ubicación al instante."
    >
      {isLoading ? (
        <SkeletonList rows={2} />
      ) : list.length === 0 ? (
        <EmptyState
          kind="contacts"
          title="Aún no tienes contactos"
          body={`Agrega hasta ${MAX_CONTACTS} personas de confianza.`}
        />
      ) : (
        <View style={{ gap: space.sm }}>
          {list.map((c, i) => (
            <Stagger key={c.id} index={i}>
              <ContactRow
                contact={c}
                onRemove={() => remove(c)}
                onTest={() => sendTest(c)}
              />
            </Stagger>
          ))}
          <AppText variant="caption" color="textMuted" center style={{ marginTop: space.xs }}>
            Desliza un contacto hacia la izquierda para quitarlo. La familia puede tener hasta 40.
          </AppText>
        </View>
      )}

      {removed && (
        <Animated.View
          entering={FadeInDown.duration(160)}
          exiting={FadeOutDown.duration(120)}
          style={[styles.undo, { backgroundColor: colors.text }]}
          accessibilityLiveRegion="polite"
        >
          <AppText variant="label" style={{ color: colors.bg, flex: 1 }} numberOfLines={1}>
            {`Quitaste a ${removed.contact.name}`}
          </AppText>
          <PressableScale
            onPress={undo}
            accessibilityRole="button"
            accessibilityLabel={`Deshacer: volver a agregar a ${removed.contact.name}`}
            style={styles.undoBtn}
          >
            <AppText variant="label" style={{ color: colors.bg }}>
              Deshacer
            </AppText>
          </PressableScale>
        </Animated.View>
      )}

      {list.length < MAX_CONTACTS && (
        <>
          <SectionTitle>Agregar contacto</SectionTitle>
          <View style={{ gap: space.md }}>
            {Platform.OS !== 'web' && (
              <Button
                label="Elegir de mis contactos"
                variant="secondary"
                size="md"
                icon={<BookUser size={20} color={colors.text} />}
                onPress={() => void pickFromPhone()}
              />
            )}
            <TextField
              label="Nombre"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              error={touched && !name.trim() ? 'Escribe su nombre.' : undefined}
            />
            <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' }}>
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
              label="Nota"
              value={description}
              onChangeText={setDescription}
              placeholder="Por ejemplo, vecina, vive al lado"
              maxLength={80}
            />
            <TextField
              label="Celular"
              value={formatPhone(country, phone)}
              onChangeText={(t) => setPhone(t.replace(/\D/g, ''))}
              onBlur={() => phone && setTouched(true)}
              keyboardType="phone-pad"
              prefix={
                <AppText variant="label" color="textMuted">
                  {COUNTRIES[country].dial}
                </AppText>
              }
              error={
                touched && !isValidPhone(country, phone)
                  ? `Ingresa los ${COUNTRIES[country].digits} dígitos.`
                  : undefined
              }
            />
            {/* Se activa recién con nombre y un número válido. */}
            <Button
              label="Agregar"
              icon={<UserPlus size={20} color={colors.onPrimary} />}
              onPress={add}
              disabled={!valid}
              loading={save.isPending}
            />
          </View>
        </>
      )}

      {!!sos?.length && (
        <>
          <SectionTitle>Historial de SOS</SectionTitle>
          <View style={{ gap: space.sm }}>
            {sos.map((e) => (
              <View
                key={e.id}
                style={[
                  styles.row,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Siren size={22} color={e.status === 'sent' ? colors.danger : colors.textMuted} />
                <View style={{ flex: 1 }}>
                  <AppText variant="label">
                    {e.status === 'sent' ? 'SOS enviado' : 'SOS cerrado en este teléfono'}
                  </AppText>
                  <AppText variant="caption" color="textMuted">
                    {formatWhen(e.createdAt)} ·{' '}
                    {e.note
                      ? e.note
                      : [...e.familyNotified, ...e.notified].length
                        ? `Avisamos a ${[...e.familyNotified, ...e.notified].join(', ')}`
                        : 'Sin contactos'}
                  </AppText>
                </View>
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

/** Contacto: deslizar a la izquierda lo quita (se puede deshacer); el botón de mensaje manda una prueba. */
function ContactRow({
  contact: c,
  onRemove,
  onTest,
}: {
  contact: EmergencyContact;
  onRemove?: () => void;
  onTest: () => void;
}) {
  const { colors } = useTheme();
  const swipe = useRef<SwipeableMethods>(null);
  return (
    <Swipeable
      ref={swipe}
      friction={2}
      rightThreshold={64}
      enabled={!!onRemove}
      onSwipeableOpen={() => {
        swipe.current?.close();
        onRemove?.();
      }}
      renderRightActions={() => (
        <View style={[styles.swipeAction, { backgroundColor: colors.danger }]}>
          <Trash2 size={22} color={colors.onPrimary} />
          <AppText variant="caption" style={{ color: colors.onPrimary }}>
            Quitar
          </AppText>
        </View>
      )}
    >
      <View style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.avatar, { backgroundColor: colors.surfaceAlt }]}>
          <AppText variant="headline">{c.name.charAt(0)}</AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="label">{c.name}</AppText>
          <AppText variant="caption" color="textMuted" tabular>
            {COUNTRIES[c.country].dial} {formatPhone(c.country, c.phone)}
          </AppText>
          {!!c.description && (
            <AppText variant="caption" color="textMuted">
              {c.description}
            </AppText>
          )}
          {c.isOwn === false && !!c.ownerName && (
            <AppText variant="caption" color="textMuted">
              {`Lo cargó ${c.ownerName}`}
            </AppText>
          )}
        </View>
        <IconButton
          icon={MessageCircle}
          label={`Enviar un mensaje de prueba a ${c.name} por WhatsApp`}
          size={44}
          onPress={onTest}
        />
        {/* Quitar también con un botón: deslizar no es fácil para todos ni existe con lector de pantalla. */}
        {onRemove && (
          <IconButton icon={Trash2} label={`Quitar a ${c.name}`} size={44} onPress={onRemove} />
        )}
      </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swipeAction: {
    width: 96,
    marginLeft: space.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.md,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    minHeight: 52,
    borderRadius: radius.md,
  },
  undoBtn: { minHeight: 44, paddingHorizontal: space.md, justifyContent: 'center' },
});
