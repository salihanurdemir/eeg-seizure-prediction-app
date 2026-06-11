import { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, Polygon, Polyline } from 'react-native-svg';
import { colors } from '@/theme/theme';

/**
 * Small trend line (e.g. pre-ictal risk across recent analyses).
 *
 * @param data Series values.
 * @param min Lower bound of the value range (default 0).
 * @param max Upper bound of the value range (default 100).
 */
export function Sparkline({
  data,
  height = 48,
  color = colors.primary,
  min = 0,
  max = 100,
}: {
  data: number[];
  height?: number;
  color?: string;
  min?: number;
  max?: number;
}) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const n = data.length;
  const range = max - min || 1;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * w : w / 2);
  const y = (v: number) => height - ((Math.max(min, Math.min(max, v)) - min) / range) * height;

  let line = '';
  let area = '';
  if (w > 1 && n >= 1) {
    const pts = data.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    line = pts;
    area = `${x(0)},${height} ${pts} ${x(n - 1)},${height}`;
  }

  const lastX = x(n - 1);
  const lastY = y(data[n - 1] ?? min);

  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 1 && n >= 1 ? (
        <Svg width={w} height={height}>
          {n >= 2 && <Polygon points={area} fill={color} fillOpacity={0.12} />}
          {n >= 2 && (
            <Polyline points={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
          )}
          <Circle cx={lastX} cy={lastY} r={4} fill={color} />
        </Svg>
      ) : null}
    </View>
  );
}
