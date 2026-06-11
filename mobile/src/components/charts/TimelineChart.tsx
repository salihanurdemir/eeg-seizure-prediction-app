import { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polygon } from 'react-native-svg';
import { colors, CLASS_COLORS, font } from '@/theme/theme';
import type { Timeline } from '@/services/types';
import { clock } from '@/utils/format';

/**
 * 100% stacked-area chart of class probabilities over time.
 * Bottom band = inter-ictal (green), middle = pre-ictal (amber),
 * top = ictal (red). Rising red indicates seizure activity.
 */
export function TimelineChart({
  timeline,
  durationSec,
  height = 150,
}: {
  timeline: Timeline;
  durationSec: number;
  height?: number;
}) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const n = timeline.times.length;
  const H = height;
  const W = w;

  let inter = '';
  let pre = '';
  let ictal = '';

  if (W > 1 && n >= 2) {
    const x = (i: number) => (i / (n - 1)) * W;
    const yA: number[] = []; // boundary between inter and pre
    const yB: number[] = []; // boundary between pre and ictal
    for (let i = 0; i < n; i++) {
      const pi = timeline.prob_inter[i] ?? 0;
      const pp = timeline.prob_pre[i] ?? 0;
      const pk = timeline.prob_ictal[i] ?? 0;
      const tot = pi + pp + pk || 1;
      const c0 = pi / tot;
      const c1 = c0 + pp / tot;
      yA.push(H - c0 * H);
      yB.push(H - c1 * H);
    }
    const fwd = (arr: number[]) => arr.map((y, i) => `${x(i)},${y}`).join(' ');
    const rev = (arr: number[]) =>
      arr
        .map((y, i) => `${x(i)},${y}`)
        .reverse()
        .join(' ');

    inter = `0,${H} ${fwd(yA)} ${W},${H}`;
    pre = `${fwd(yA)} ${rev(yB)}`;
    ictal = `${fwd(yB)} ${W},0 0,0`;
  }

  return (
    <View>
      <View onLayout={onLayout} style={{ height: H, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
        {W > 1 && n >= 2 ? (
          <Svg width={W} height={H}>
            <Polygon points={inter} fill={CLASS_COLORS[0]} fillOpacity={0.85} />
            <Polygon points={pre} fill={CLASS_COLORS[1]} fillOpacity={0.85} />
            <Polygon points={ictal} fill={CLASS_COLORS[2]} fillOpacity={0.9} />
            {[0.25, 0.5, 0.75].map((g) => (
              <Line key={g} x1={0} y1={H * g} x2={W} y2={H * g} stroke={colors.white} strokeOpacity={0.18} strokeWidth={1} />
            ))}
          </Svg>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Zaman çizelgesi için yeterli veri yok</Text>
          </View>
        )}
      </View>
      {n >= 2 ? (
        <View style={styles.axis}>
          <Text style={styles.axisText}>{clock(0)}</Text>
          <Text style={styles.axisText}>{clock(durationSec / 2)}</Text>
          <Text style={styles.axisText}>{clock(durationSec)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.textFaint, fontSize: font.small },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: font.tiny, color: colors.textFaint },
});
