import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { colors, radius } from '@/lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = Ionicons;

export function Btn({
  label,
  onPress,
  icon,
  variant = 'primary',
  color = colors.brand,
  disabled,
  style,
  small,
  hotkey,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: 'primary' | 'outline' | 'ghost';
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  hotkey?: string;
}) {
  const filled = variant === 'primary';
  const fg = filled ? colors.white : color;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        filled && { backgroundColor: color },
        variant === 'outline' && { borderWidth: 1.5, borderColor: color },
        (pressed || disabled) && { opacity: disabled ? 0.35 : 0.75 },
        style,
      ]}>
      {icon && <Icon name={icon} size={small ? 15 : 18} color={fg} />}
      <Text style={[styles.btnText, small && { fontSize: 13 }, { color: fg }]}>{label}</Text>
      {hotkey && <Text style={[styles.key, { color: fg, borderColor: fg }]}>{hotkey}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.faint} {...props} style={[styles.input, props.style]} />;
}

/** Segmented choice built from buttons. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  color = colors.brand,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  color?: string;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={[styles.segItem, on && { backgroundColor: color }]}>
            <Text numberOfLines={1} style={[styles.segText, on && { color: colors.white }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 44,
    borderRadius: radius.md,
  },
  btnSmall: { minHeight: 34, paddingHorizontal: 12 },
  btnText: { fontSize: 15, fontWeight: '700' },
  key: { fontSize: 10, fontWeight: '800', borderWidth: 1, borderRadius: 4, paddingHorizontal: 4, opacity: 0.8 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.inkMuted },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 15,
    backgroundColor: colors.white,
    color: colors.ink,
  },
  segment: { flexDirection: 'row', backgroundColor: colors.light, borderRadius: radius.md, padding: 3, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, paddingHorizontal: 6 },
  segText: { fontWeight: '700', color: colors.ink },
});
