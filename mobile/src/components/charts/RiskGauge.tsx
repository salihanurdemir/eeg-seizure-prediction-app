import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, font } from '@/theme/theme';
import { describeArc } from './geo';

/** Semicircular 0-100 risk gauge (low on the left, high on the right). */
export function RiskGauge({ value, size = 210 }: { value: number; size?: number }) {
  const v = Math.max(0, Math.min(100, value));
  const strokeWidth = 18;
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;

  const startA = -90;
  const endA = 90;
  const valA = startA + (v / 100) * (endA - startA);

  const level = v < 40 ? 0 : v < 70 ? 1 : 2;
  const color = [colors.inter, colors.pre, colors.ictal][level];
  const levelText = ['Düşük', 'Orta', 'Yüksek'][level];

  const svgHeight = size / 2 + strokeWidth;

  return (
    <View style={{ width: size, height: svgHeight + 30, alignItems: 'center' }}>
      <Svg width={size} height={svgHeight}>
        <Path
          d={describeArc(cx, cy, r, startA, endA)}
          stroke={colors.track}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
        />
        {v > 0 && (
          <Path
            d={describeArc(cx, cy, r, startA, valA)}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
        )}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text style={[styles.value, { color }]}>{Math.round(v)}</Text>
        <Text style={styles.level}>{levelText} risk</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', bottom: 0, alignItems: 'center' },
  value: { fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  level: { fontSize: font.small, color: colors.textMuted, fontWeight: '600', marginTop: -2 },
});
