import { StyleSheet, Text, View } from 'react-native';
import { colors, font, radius } from '@/theme/theme';
import type { Interval } from '@/services/types';
import { clock } from '@/utils/format';

/**
 * Seizure intervals on a shared time axis.
 * "Tahmin" row = model-detected ictal intervals (red).
 * "Gerçek" row = ground-truth from .edf.seizures (teal, optional).
 */
export function IntervalTrack({
  durationSec,
  detected,
  truth,
}: {
  durationSec: number;
  detected: Interval[];
  truth?: Interval[];
}) {
  const dur = durationSec || 1;

  const Row = ({
    label,
    items,
    color,
    outline,
  }: {
    label: string;
    items: Interval[];
    color: string;
    outline?: boolean;
  }) => (
    <View style={styles.rowWrap}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.track}>
        {items.map((iv, i) => (
          <View
            key={i}
            style={[
              styles.seg,
              {
                left: `${Math.min(99, (iv.start_sec / dur) * 100)}%`,
                width: `${Math.max(0.8, (iv.duration_sec / dur) * 100)}%`,
                backgroundColor: outline ? 'transparent' : color,
                borderColor: color,
                borderWidth: outline ? 1.5 : 0,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );

  return (
    <View style={{ gap: 8 }}>
      <Row label="Tahmin" items={detected} color={colors.ictal} />
      {truth ? <Row label="Gerçek" items={truth} color={colors.primary} outline /> : null}
      <View style={styles.axis}>
        <Text style={styles.axisText}>{clock(0)}</Text>
        <Text style={styles.axisText}>{clock(dur)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowLabel: { width: 52, fontSize: font.tiny, color: colors.textMuted, fontWeight: '700' },
  track: {
    flex: 1,
    height: 16,
    backgroundColor: colors.track,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  seg: { position: 'absolute', top: 0, bottom: 0, borderRadius: radius.sm },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 62 },
  axisText: { fontSize: font.tiny, color: colors.textFaint },
});
