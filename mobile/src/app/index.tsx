import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DonutChart } from '@/components/charts/DonutChart';
import { Sparkline } from '@/components/charts/Sparkline';
import { EmptyState } from '@/components/EmptyState';
import { Header } from '@/components/Header';
import { HistoryRow } from '@/components/HistoryRow';
import { Legend } from '@/components/Legend';
import { SectionTitle } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { StatCard } from '@/components/StatCard';
import { getHistory } from '@/services/api';
import type { HistoryItem } from '@/services/types';
import {
  CLASS_LABELS,
  classColor,
  classSoft,
  colors,
  font,
  radius,
} from '@/theme/theme';
import { formatDate } from '@/utils/format';

/** Dashboard: summary stats, risk trend, latest snapshot and history list. */
export default function Dashboard() {
  const router = useRouter();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const data = await getHistory();
      setHistory(data);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'Geçmiş yüklenemedi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Reload whenever the screen gains focus (e.g. after a new prediction).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const total = history.length;
  const seizures = history.filter((h) => h.verdict_class === 2).length;
  const avgRisk = total
    ? Math.round(history.reduce((s, h) => s + h.preictal_risk, 0) / total)
    : 0;
  const latest = history[0];
  const riskTrend = [...history].reverse().map((h) => h.preictal_risk);

  const openResult = (id: number) =>
    router.push({ pathname: '/result/[id]', params: { id: String(id) } });

  return (
    <Screen refreshing={refreshing} onRefresh={() => load(true)}>
      <Header title="Epilepsi Analizi" subtitle="EEG nöbet tahmin sistemi" />

      <Button
        title="Yeni Tahmin"
        onPress={() => router.push('/upload')}
        icon={<Ionicons name="add" size={22} color={colors.white} />}
      />

      {error ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorTitle}>Sunucuya bağlanılamadı</Text>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => load(true)}>
            <Text style={styles.retry}>Tekrar dene</Text>
          </Pressable>
        </Card>
      ) : null}

      {loading && total === 0 ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : total === 0 && !error ? (
        <EmptyState
          title="Henüz analiz yok"
          subtitle="Bir EEG (.edf) dosyası yükleyerek ilk tahminini oluştur. Sonuçlar burada grafiklerle gösterilecek."
        />
      ) : total > 0 ? (
        <>
          {/* Summary stats */}
          <View style={styles.statRow}>
            <StatCard value={total} label="Toplam analiz" accent={colors.primary} />
            <StatCard value={seizures} label="Nöbet tespiti" accent={colors.ictal} />
            <StatCard value={avgRisk} label="Ort. pre-iktal risk" accent={colors.pre} />
          </View>

          {/* Risk trend */}
          {total >= 2 ? (
            <Card>
              <SectionTitle>Pre-iktal risk eğilimi</SectionTitle>
              <Text style={styles.caption}>Son {total} analiz (eski - yeni)</Text>
              <Sparkline data={riskTrend} max={100} color={colors.pre} />
            </Card>
          ) : null}

          {/* Latest analysis snapshot */}
          {latest ? (
            <Pressable onPress={() => openResult(latest.id)}>
              <Card>
                <View style={styles.latestHead}>
                  <SectionTitle>Son analiz</SectionTitle>
                  <View style={styles.detayWrap}>
                    <Text style={styles.detayLink}>Detay</Text>
                    <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                  </View>
                </View>
                <View style={styles.latestBody}>
                  <DonutChart
                    size={130}
                    strokeWidth={20}
                    values={[latest.pct_inter, latest.pct_pre, latest.pct_ictal]}
                    centerValue={`%${Math.max(latest.pct_inter, latest.pct_pre, latest.pct_ictal)}`}
                    centerLabel={dominantLabel(latest)}
                  />
                  <View style={styles.latestInfo}>
                    <Text style={styles.latestFile} numberOfLines={1}>
                      {latest.filename}
                    </Text>
                    <Text style={styles.latestDate}>{formatDate(latest.created_at)}</Text>
                    <View
                      style={[
                        styles.verdictPill,
                        { backgroundColor: classSoft(latest.verdict_class) },
                      ]}
                    >
                      <Text style={[styles.verdictText, { color: classColor(latest.verdict_class) }]}>
                        {latest.verdict}
                      </Text>
                    </View>
                  </View>
                </View>
                <Legend
                  values={[`%${latest.pct_inter}`, `%${latest.pct_pre}`, `%${latest.pct_ictal}`]}
                />
              </Card>
            </Pressable>
          ) : null}

          {/* History */}
          <SectionTitle>Geçmiş ({total})</SectionTitle>
          <View style={{ gap: 12 }}>
            {history.map((item) => (
              <HistoryRow key={item.id} item={item} onPress={() => openResult(item.id)} />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

/** Return the dominant class label for a history item. */
function dominantLabel(h: HistoryItem): string {
  const pcts = [h.pct_inter, h.pct_pre, h.pct_ictal];
  const idx = pcts.indexOf(Math.max(...pcts));
  return CLASS_LABELS[idx] ?? '';
}

const styles = StyleSheet.create({
  loading: { paddingVertical: 60, alignItems: 'center' },
  statRow: { flexDirection: 'row', gap: 10 },
  caption: { fontSize: font.tiny, color: colors.textFaint, marginBottom: 8 },
  latestHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detayWrap: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  detayLink: { color: colors.primary, fontWeight: '700', fontSize: font.small },
  latestBody: { flexDirection: 'row', alignItems: 'center', gap: 14, marginVertical: 8 },
  latestInfo: { flex: 1, gap: 4 },
  latestFile: { fontSize: font.body, fontWeight: '700', color: colors.text },
  latestDate: { fontSize: font.tiny, color: colors.textFaint },
  verdictPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    marginTop: 4,
  },
  verdictText: { fontSize: font.small, fontWeight: '700' },
  errorCard: { backgroundColor: colors.ictalSoft, borderColor: colors.ictalSoft },
  errorTitle: { fontSize: font.h3, fontWeight: '700', color: colors.ictal },
  errorText: { fontSize: font.small, color: colors.textMuted, marginTop: 4, lineHeight: 19 },
  retry: { color: colors.ictal, fontWeight: '800', marginTop: 10, fontSize: font.body },
});
