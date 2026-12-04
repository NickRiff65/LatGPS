import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Chip, SectionTitle } from '@/components/primitives';
import { TextField } from '@/components/TextField';
import { ageFrom, BLOOD_TYPES, formatAge, formatBirthDate, parseBirthDate } from '@/lib/family';
import type { BloodType, MemberProfile } from '@/services/api';
import { space } from '@/theme';

/** Texto vacío → undefined, para no guardar campos en blanco. */
const clean = (s: string) => s.trim() || undefined;

/**
 * Estado del formulario de la ficha de emergencia (fecha de nacimiento, salud y otros datos).
 * Lo comparten la ficha de cada integrante y la del titular ("Mi ficha").
 */
export function useProfileForm(p: MemberProfile = {}) {
  const [birth, setBirth] = useState(formatBirthDate(p.birthDate));
  const [blood, setBlood] = useState<BloodType | undefined>(p.bloodType);
  const [allergies, setAllergies] = useState(p.allergies ?? '');
  const [conditions, setConditions] = useState(p.conditions ?? '');
  const [medications, setMedications] = useState(p.medications ?? '');
  const [insurance, setInsurance] = useState(p.healthInsurance ?? '');
  const [doctor, setDoctor] = useState(p.doctor ?? '');
  const [school, setSchool] = useState(p.school ?? '');
  const [notes, setNotes] = useState(p.notes ?? '');
  const [touched, setTouched] = useState(false);

  const birthIso = birth.trim() ? parseBirthDate(birth) : undefined;
  const birthInvalid = !!birth.trim() && !birthIso;

  return {
    birth: { value: birth, set: setBirth, iso: birthIso, invalid: birthInvalid },
    blood: { value: blood, set: setBlood },
    allergies: { value: allergies, set: setAllergies },
    conditions: { value: conditions, set: setConditions },
    medications: { value: medications, set: setMedications },
    insurance: { value: insurance, set: setInsurance },
    doctor: { value: doctor, set: setDoctor },
    school: { value: school, set: setSchool },
    notes: { value: notes, set: setNotes },
    touched,
    setTouched,
    /** Ficha lista para guardar (sin campos vacíos). */
    toProfile: (): MemberProfile => ({
      birthDate: birthIso,
      bloodType: blood,
      allergies: clean(allergies),
      conditions: clean(conditions),
      medications: clean(medications),
      healthInsurance: clean(insurance),
      doctor: clean(doctor),
      school: clean(school),
      notes: clean(notes),
    }),
  };
}

export type ProfileForm = ReturnType<typeof useProfileForm>;

const multiline = { multiline: true, style: { minHeight: 72 }, textAlignVertical: 'top' as const };

/** Fecha de nacimiento, con la edad calculada debajo. */
export function BirthField({
  form,
  placeholder = '07-03-2015',
}: {
  form: ProfileForm;
  placeholder?: string;
}) {
  const age = ageFrom(form.birth.iso);
  return (
    <>
      <TextField
        label="Fecha de nacimiento"
        value={form.birth.value}
        onChangeText={form.birth.set}
        placeholder={placeholder}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={
          form.touched && form.birth.invalid
            ? `Escríbela como día-mes-año, por ejemplo ${placeholder}.`
            : undefined
        }
      />
      {age !== undefined && (
        <AppText variant="caption" color="textMuted" style={{ marginTop: -space.sm }}>
          {formatAge(age)}
        </AppText>
      )}
    </>
  );
}

/** Secciones "Salud" y "Otros" de la ficha. */
export function HealthFields({ form, self }: { form: ProfileForm; self?: boolean }) {
  return (
    <>
      <SectionTitle>Salud</SectionTitle>
      <View style={styles.form}>
        <View>
          <AppText variant="label" style={{ marginBottom: space.sm }}>
            Grupo sanguíneo
          </AppText>
          <View style={styles.chips}>
            {BLOOD_TYPES.map((b) => (
              <Chip
                key={b}
                label={b}
                selected={form.blood.value === b}
                onPress={() => form.blood.set(form.blood.value === b ? undefined : b)}
              />
            ))}
          </View>
        </View>
        <TextField
          label="Alergias"
          value={form.allergies.value}
          onChangeText={form.allergies.set}
          placeholder="Ej.: penicilina, maní"
          {...multiline}
        />
        <TextField
          label="Enfermedades o condiciones"
          value={form.conditions.value}
          onChangeText={form.conditions.set}
          placeholder="Ej.: asma, diabetes"
          {...multiline}
        />
        <TextField
          label={self ? 'Remedios que tomas' : 'Remedios que toma'}
          value={form.medications.value}
          onChangeText={form.medications.set}
          placeholder="Ej.: salbutamol si tiene crisis"
          {...multiline}
        />
        <TextField
          label="Previsión de salud"
          value={form.insurance.value}
          onChangeText={form.insurance.set}
          placeholder="Fonasa, Isapre…"
        />
        <TextField
          label="Médico o centro de salud"
          value={form.doctor.value}
          onChangeText={form.doctor.set}
          placeholder="Ej.: Cesfam San Pedro · Dra. Pérez"
        />
      </View>

      <SectionTitle>Otros</SectionTitle>
      <View style={styles.form}>
        <TextField
          label={self ? 'Trabajo' : 'Colegio, curso o trabajo'}
          value={form.school.value}
          onChangeText={form.school.set}
        />
        <TextField
          label="Notas importantes"
          value={form.notes.value}
          onChangeText={form.notes.set}
          placeholder="Ej.: usa audífono; hablarle de frente"
          {...multiline}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});
