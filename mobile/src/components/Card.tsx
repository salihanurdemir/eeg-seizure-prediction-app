import { View, ViewProps, StyleSheet } from 'react-native';
import { cardShadow, colors, radius } from '@/theme/theme';

/** Rounded surface container with a soft shadow. */
export function Card({ style, ...props }: ViewProps) {
  return <View style={[styles.card, cardShadow, style]} {...props} />;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
