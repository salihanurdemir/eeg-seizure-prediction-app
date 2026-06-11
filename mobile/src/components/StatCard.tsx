import { StyleSheet, Text, View } from 'react-native';
import { cardShadow, colors, font, radius } from '@/theme/theme';

interface Props {
  value: string | number;
  label: string;
  caption?: string;
  accent?: string;
}

/** Compact stat card: large accent value with a label and optional caption. */
export function StatCard({ value, label, caption, accent = colors.primary }: Props) {
  return (
    <View style={[styles.card, cardShadow]}>
      <View style={[styles.bar, { backgroundColor: accent }]} />
      <Text style={[styles.value, { color: accent }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.label} numberOfLines={2}>
        {label}
      </Text>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    minHeight: 96,
    justifyContent: 'center',
  },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  value: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  label: { fontSize: font.small, color: colors.textMuted, marginTop: 2, fontWeight: '600' },
  caption: { fontSize: font.tiny, color: colors.textFaint, marginTop: 2 },
});
