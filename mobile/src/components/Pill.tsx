import { StyleSheet, Text, View } from 'react-native';
import { colors, font, radius } from '@/theme/theme';

/** Small rounded chip with a colored dot and label. */
export function Pill({
  label,
  color,
  soft,
}: {
  label: string;
  color: string;
  soft: string;
}) {
  return (
    <View style={[styles.pill, { backgroundColor: soft }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { fontSize: font.small, fontWeight: '700' },
});

/** Section heading used across screens. */
export const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <Text style={titleStyles.title}>{children}</Text>
);

const titleStyles = StyleSheet.create({
  title: {
    fontSize: font.h3,
    fontWeight: '700',
    color: colors.text,
    marginTop: 6,
    marginBottom: 2,
  },
});
