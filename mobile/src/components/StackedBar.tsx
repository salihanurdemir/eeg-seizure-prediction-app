import { StyleSheet, View } from 'react-native';
import { CLASS_COLORS, colors, radius } from '@/theme/theme';

/** Single horizontal 100% bar showing inter/pre/ictal percentages. */
export function StackedBar({
  percentages,
  height = 12,
}: {
  percentages: { inter: number; pre: number; ictal: number };
  height?: number;
}) {
  const segs = [percentages.inter, percentages.pre, percentages.ictal];
  const total = segs.reduce((a, b) => a + b, 0) || 1;
  return (
    <View style={[styles.bar, { height, borderRadius: height / 2 }]}>
      {segs.map((v, i) =>
        v > 0 ? (
          <View
            key={i}
            style={{ flex: v / total, backgroundColor: CLASS_COLORS[i] }}
          />
        ) : null,
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    overflow: 'hidden',
    backgroundColor: colors.track,
    width: '100%',
    borderRadius: radius.pill,
  },
});
