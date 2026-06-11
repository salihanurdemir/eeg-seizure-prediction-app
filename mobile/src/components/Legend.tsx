import { StyleSheet, Text, View } from 'react-native';
import { CLASS_COLORS, CLASS_LABELS, colors, font } from '@/theme/theme';

interface Props {
  /** Optional value to display per class (e.g. percentages). */
  values?: (string | number)[];
}

/** Horizontal legend of the three classes, with optional per-class values. */
export function Legend({ values }: Props) {
  return (
    <View style={styles.row}>
      {CLASS_LABELS.map((label, i) => (
        <View key={label} style={styles.item}>
          <View style={[styles.dot, { backgroundColor: CLASS_COLORS[i] }]} />
          <Text style={styles.label}>{label}</Text>
          {values ? <Text style={styles.value}>{values[i]}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { fontSize: font.small, color: colors.textMuted, fontWeight: '600' },
  value: { fontSize: font.small, color: colors.text, fontWeight: '800' },
});
