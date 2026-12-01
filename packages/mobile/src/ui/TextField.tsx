import { forwardRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { copy } from '../copy/es';
import { colors, font, radius, spacing } from '../theme';
import { EyeIcon, EyeOffIcon } from './icons';

type FieldProps = Omit<TextInputProps, 'style'> & { label: string };

/** Lo que recibe un `ref` de campo (para `focus()` al pasar al siguiente). */
export type FieldHandle = ComponentRef<typeof TextInput>;

/** Rótulo + campo. El espacio de abajo lo pone el campo: los formularios sólo los apilan. */
export const TextField = forwardRef<FieldHandle, FieldProps>(function TextField(
  { label, ...input },
  ref,
) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        placeholderTextColor={colors.muted}
        style={[styles.input, input.editable === false && styles.readOnly]}
        {...input}
      />
    </View>
  );
});

/** Contraseña con el ojo para mostrarla. */
export const PasswordField = forwardRef<FieldHandle, FieldProps>(function PasswordField(
  { label, ...input },
  ref,
) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.passwordWrap}>
        <TextInput
          ref={ref}
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={colors.muted}
          secureTextEntry={!visible}
          style={[styles.input, styles.passwordInput, input.editable === false && styles.readOnly]}
          {...input}
        />
        <Pressable
          accessibilityLabel={visible ? copy.common.hidePassword : copy.common.showPassword}
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setVisible((current) => !current)}
          style={styles.eye}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  field: {
    marginBottom: spacing.md,
  },
  label: {
    color: colors.text,
    fontSize: font.small,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.field,
    borderColor: colors.input,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.text,
    fontSize: font.body,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  readOnly: {
    opacity: 0.6,
  },
  passwordWrap: {
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 48,
  },
  eye: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    position: 'absolute',
    right: spacing.xs,
    top: 0,
    width: 44,
  },
});
