import { FileText, Pencil, Share2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card, SectionTitle } from '@/components/primitives';
import { PressableScale } from '@/components/PressableScale';
import { ageFrom, formatAge, formatBirthDate, type EmergencyContactLine } from '@/lib/family';
import { toast } from '@/store/ui';
import { radius, space, useTheme } from '@/theme';

import { askEmergencyPdf, shareEmergencyText, type CardPerson } from './shareEmergencyCard';

/**
 * Ficha de emergencia en pantalla: lo completado (en el orden en que importa en una emergencia),
 * el enlace "Editar" y los botones para compartirla como mensaje o en PDF. La usan la ficha de cada
 * integrante y "Mis datos" del titular.
 */
export function EmergencyCardSection({
  person,
  contacts,
  onEdit,
  emptyText,
  self,
}: {
  person: CardPerson;
  contacts: EmergencyContactLine[];
  onEdit: () => void;
  emptyText: string;
  /** Es la ficha de quien usa la app: los textos de accesibilidad hablan de "tu ficha". */
  self?: boolean;
}) {
  const { colors } = useTheme();
  const pr = person.profile ?? {};
  const age = ageFrom(pr.birthDate);
  const facts = (
    [
      ['Alergias', pr.allergies],
      ['Condiciones', pr.conditions],
      ['Remedios', pr.medications],
      ['Sangre', pr.bloodType],
      [
        'Edad',
        age !== undefined ? `${formatAge(age)} (${formatBirthDate(pr.birthDate)})` : undefined,
      ],
      ['Previsión', pr.healthInsurance],
      ['Médico', pr.doctor],
      ['Colegio / trabajo', pr.school],
      ['Notas', pr.notes],
    ] as [string, string | undefined][]
  ).filter((f): f is [string, string] => !!f[1]);
  const whose = self ? 'tu ficha' : `la ficha de ${person.name}`;

  return (
    <>
      <SectionTitle
        action={
          <PressableScale
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={`Editar ${whose}`}
            style={styles.editLink}
          >
            <Pencil size={14} color={colors.primaryText} />
            <AppText variant="label" color="primaryText">
              Editar
            </AppText>
          </PressableScale>
        }
      >
        Ficha
      </SectionTitle>
      <Card style={{ gap: space.sm }}>
        {facts.length ? (
          facts.map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <AppText variant="caption" color="textMuted" style={styles.factLabel}>
                {label}
              </AppText>
              <AppText variant="label" style={{ flex: 1 }}>
                {value}
              </AppText>
            </View>
          ))
        ) : (
          <AppText color="textMuted">{emptyText}</AppText>
        )}
      </Card>
      {/* Compartir la ficha de emergencia: con un profesor, la nana, un médico o en una urgencia. */}
      <View style={[styles.actions, { marginTop: space.sm }]}>
        <PressableScale
          onPress={() =>
            void shareEmergencyText(person, contacts)
              .then(
                (r) => r === 'copied' && toast('Ficha copiada: pégala en WhatsApp o en un correo'),
              )
              .catch(() => undefined)
          }
          accessibilityRole="button"
          accessibilityLabel={`Compartir ${whose} de emergencia como mensaje`}
          style={[styles.action, { backgroundColor: colors.surfaceAlt }]}
        >
          <Share2 size={18} color={colors.text} />
          <AppText variant="label">Compartir ficha</AppText>
        </PressableScale>
        <PressableScale
          onPress={() => askEmergencyPdf(person, contacts)}
          accessibilityRole="button"
          accessibilityLabel={`Descargar o imprimir ${whose} de emergencia en PDF`}
          style={[styles.action, { backgroundColor: colors.surfaceAlt }]}
        >
          <FileText size={18} color={colors.text} />
          <AppText variant="label">PDF</AppText>
        </PressableScale>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  editLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: space.xs,
  },
  fact: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  factLabel: { width: 96, paddingTop: 2 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
