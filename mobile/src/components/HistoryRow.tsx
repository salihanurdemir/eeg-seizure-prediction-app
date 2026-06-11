import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cardShadow, classColor, classSoft, colors, font, radius } from '@/theme/theme';
import type { HistoryItem } from '@/services/types';
import { formatDate } from '@/utils/format';
import { StackedBar } from './StackedBar';

// Short verdict labels by class id (Turkish, shown in the UI).
const SHORT: Record<number, string> = { 0: 'Sağlıklı', 1: 'Pre-iktal', 2: 'Nöbet', [-1]: 'Belirsiz' };

/** Tappable history list row: file name, date, verdict badge, distribution and risk. */
export function HistoryRow({ item, onPress }: { item: HistoryItem; onPress: () => void }) {
  const accent = item.verdict_class < 0 ? colors.textFaint : classColor(item.verdict_class);
  const soft = item.verdict_class < 0 ? colors.surfaceAlt : classSoft(item.verdict_class);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, cardShadow, { opacity: pressed ? 0.9 : 1 }]}
    >
      <View style={styles.top}>
        <View style={styles.fileWrap}>
          <Text style={styles.file} numberOfLines={1}>
            {item.filename}
          </Text>
          <Text style={styles.date}>{formatDate(item.created_at)}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: soft }]}>
          <View style={[styles.dot, { backgroundColor: accent }]} />
          <Text style={[styles.badgeText, { color: accent }]}>{SHORT[item.verdict_class] ?? 'Belirsiz'}</Text>
        </View>
      </View>

      <StackedBar
        percentages={{ inter: item.pct_inter, pre: item.pct_pre, ictal: item.pct_ictal }}
        height={8}
      />

      <View style={styles.bottom}>
        <Text style={styles.meta}>{item.n_segments} segment</Text>
        <Text style={styles.meta}>
          Pre-iktal risk: <Text style={{ color: accent, fontWeight: '800' }}>{item.preictal_risk}</Text>
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  fileWrap: { flex: 1 },
  file: { fontSize: font.body, fontWeight: '700', color: colors.text },
  date: { fontSize: font.tiny, color: colors.textFaint, marginTop: 2 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: font.tiny, fontWeight: '800' },
  bottom: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { fontSize: font.tiny, color: colors.textMuted },
});
