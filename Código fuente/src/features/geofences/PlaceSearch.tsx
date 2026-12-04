import { MapPin, Search, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextStyle,
} from 'react-native';

import { AppText } from '@/components/AppText';
import type { PlaceResult } from '@/services/api';
import { usePlaceSearch } from '@/services/queries';
import { fonts, radius, shadow, space, useTheme } from '@/theme';

/** Solo web: 'none' existe en CSS pero no en los tipos de React Native. */
const WEB_NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

/**
 * Buscador de direcciones sobre el mapa: "Av. Colón 1100, Concepción" lleva el mapa a ese lugar y ahí se
 * marcan las esquinas de la zona. Espera a que dejen de escribir (debounce) antes de buscar.
 */
export function PlaceSearch({
  onSelect,
  placeholder = 'Busca la dirección o el lugar',
  hint = 'Lleva el mapa a ese lugar para marcar la zona',
  autoFocus,
}: {
  onSelect: (place: PlaceResult) => void;
  placeholder?: string;
  hint?: string;
  autoFocus?: boolean;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const { data, isFetching, isError } = usePlaceSearch(query);

  useEffect(() => {
    const t = setTimeout(() => setQuery(text), 450);
    return () => clearTimeout(t);
  }, [text]);

  const searching = text.trim().length >= 3;
  const results = searching ? (data ?? []) : [];
  const showList = open && searching && (results.length > 0 || isError || (!isFetching && data));

  const pick = (p: PlaceResult) => {
    Keyboard.dismiss();
    setOpen(false);
    setText(p.name);
    onSelect(p);
  };

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.field,
          { backgroundColor: colors.surface, borderColor: colors.border },
          shadow.soft,
        ]}
      >
        <Search size={18} color={colors.textMuted} />
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          placeholderTextColor={colors.textMuted}
          returnKeyType="search"
          onSubmitEditing={() => results[0] && pick(results[0])}
          autoCorrect={false}
          accessibilityLabel="Buscar dirección o lugar"
          accessibilityHint={hint}
          style={[styles.input, { color: colors.text }, Platform.OS === 'web' && WEB_NO_OUTLINE]}
        />
        {isFetching && searching ? (
          <ActivityIndicator size="small" color={colors.textMuted} />
        ) : (
          text.length > 0 && (
            <Pressable
              onPress={() => {
                setText('');
                setOpen(false);
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Borrar búsqueda"
              style={styles.clear}
            >
              <X size={18} color={colors.textMuted} />
            </Pressable>
          )
        )}
      </View>

      {showList && (
        <View
          style={[
            styles.list,
            { backgroundColor: colors.surface, borderColor: colors.border },
            shadow.soft,
          ]}
          accessibilityRole="list"
        >
          {isError ? (
            <AppText variant="caption" color="textMuted" style={styles.note}>
              No pudimos buscar. Revisa tu conexión o mueve el mapa a mano.
            </AppText>
          ) : results.length === 0 ? (
            <AppText variant="caption" color="textMuted" style={styles.note}>
              Sin resultados. Prueba con la calle y el número, y la comuna.
            </AppText>
          ) : (
            results.map((p, i) => (
              <Pressable
                key={p.id}
                onPress={() => pick(p)}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}, ${p.address}`}
                style={({ pressed }) => [
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
                  pressed && { backgroundColor: colors.surfaceAlt },
                ]}
              >
                <MapPin size={18} color={colors.primaryText} />
                <View style={{ flex: 1 }}>
                  <AppText variant="label" numberOfLines={1}>
                    {p.name}
                  </AppText>
                  {!!p.address && (
                    <AppText variant="caption" color="textMuted" numberOfLines={1}>
                      {p.address}
                    </AppText>
                  )}
                </View>
              </Pressable>
            ))
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingLeft: space.md,
    paddingRight: space.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, fontSize: 16, paddingVertical: space.sm, fontFamily: fonts.regular },
  clear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  list: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  note: { padding: space.md },
});
