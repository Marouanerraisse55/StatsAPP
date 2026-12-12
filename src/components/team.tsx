import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, TEAM_COLORS } from '@/lib/theme';
import type { Position } from '@/lib/types';

export const POSITIONS: Position[] = ['OH', 'MB', 'OPP', 'S', 'L', 'DS'];

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {TEAM_COLORS.map((c) => (
        <Pressable key={c} onPress={() => onChange(c)} style={[styles.swatch, { backgroundColor: c }, value === c && styles.swatchOn]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  swatch: { width: 34, height: 34, borderRadius: radius.sm, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.accent, transform: [{ scale: 1.1 }] },
});
