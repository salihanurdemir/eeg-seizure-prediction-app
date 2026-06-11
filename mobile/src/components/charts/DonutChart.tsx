import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { CLASS_COLORS, colors, font } from '@/theme/theme';
import { describeArc } from './geo';

interface Props {
  /** Three values (counts or percentages) for inter/pre/ictal. */
  values: number[];
  size?: number;
  strokeWidth?: number;
  centerValue?: string;
  centerLabel?: string;
}

/** Donut chart of the three-class distribution with a centered label. */
export function DonutChart({
  values,
  size = 184,
  strokeWidth = 24,
  centerValue,
  centerLabel,
}: Props) {
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const total = values.reduce((a, b) => a + b, 0);

  const nonzero = values.filter((v) => v > 0).length;
  let acc = 0;
  const segments =
    total > 0
      ? values.map((v, i) => {
          if (v <= 0) return null;
          const startAngle = (acc / total) * 360;
          acc += v;
          let endAngle = (acc / total) * 360;
          if (endAngle >= 360) endAngle = 359.999;
          const gap = nonzero > 1 ? 2 : 0; // small gap between segments
          const s = Math.min(startAngle + gap, endAngle);
          return (
            <Path
              key={i}
              d={describeArc(cx, cy, r, s, endAngle)}
              stroke={CLASS_COLORS[i]}
              strokeWidth={strokeWidth}
              strokeLinecap={nonzero > 1 ? 'round' : 'butt'}
              fill="none"
            />
          );
        })
      : null;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cy} r={r} stroke={colors.track} strokeWidth={strokeWidth} fill="none" />
        {segments}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {centerValue ? <Text style={styles.value}>{centerValue}</Text> : null}
        {centerLabel ? <Text style={styles.label}>{centerLabel}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  value: { fontSize: 30, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  label: { fontSize: font.small, color: colors.textMuted, marginTop: 1, fontWeight: '600' },
});
