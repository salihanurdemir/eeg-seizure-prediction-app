import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Card } from '@/components/Card';
import { DonutChart } from '@/components/charts/DonutChart';
import { IntervalTrack } from '@/components/charts/IntervalTrack';
import { RiskGauge } from '@/components/charts/RiskGauge';
import { TimelineChart } from '@/components/charts/TimelineChart';
import { Header } from '@/components/Header';
import { Legend } from '@/components/Legend';
import { SectionTitle } from '@/components/Pill';
import { Screen } from '@/components/Screen';
import { VerdictBanner } from '@/components/VerdictBanner';
import { getResult } from '@/services/api';
import type { PredictionResult } from '@/services/types';
import { CLASS_LABELS, colors, font, radius } from '@/theme/theme';
import { clock, durationText } from '@/utils/format';

/** Result screen: full analysis for one prediction (charts + ground-truth comparison). */
export default function Result() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<PredictionResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getResult(Number(id));
      setData(res);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'Sonuç yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <Screen scroll={false}>
        <Header title="Sonuç" back />
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      </Screen>
    );
  }

  if (error || !data) {
    return (
      <Screen>
        <Header title="Sonuç" back />
        <Text style={styles.error}>{error ?? 'Sonuç bulunamadı.'}</Text>
      </Screen>
    );
  }

  const p = data.summary.percentages;
  const maxPct = Math.max(p.inter, p.pre, p.ictal);
  const domIdx = [p.inter, p.pre, p.ictal].indexOf(maxPct);
  const gt = data.ground_truth;

  return (
    <Screen>
      <Header title="Analiz Sonucu" subtitle={data.filename} back />

      <VerdictBanner
        verdict={data.verdict}
        detail={data.verdict_detail}
        verdictClass={data.verdict_class}
      />

      {/* Class distribution */}
      <Card style={{ alignItems: 'center' }}>
        <SectionTitle>Sınıf dağılımı</SectionTitle>
        <DonutChart
          values={[p.inter, p.pre, p.ictal]}
          centerValue={`%${maxPct}`}
          centerLabel={CLASS_LABELS[domIdx] ?? ''}
        />
        <Legend values={[`%${p.inter}`, `%${p.pre}`, `%${p.ictal}`]} />
        <Text style={styles.countNote}>
          {data.summary.counts.inter} / {data.summary.counts.pre} / {data.summary.counts.ictal}{' '}
          segment - toplam {data.summary.n_segments}
        </Text>
      </Card>

      {/* Pre-ictal risk */}
      <Card style={{ alignItems: 'center' }}>
        <SectionTitle>Pre-iktal risk skoru</SectionTitle>
        <RiskGauge value={data.preictal_risk} />
      </Card>

      {/* Timeline */}
      <Card>
        <SectionTitle>Zaman içinde sınıf olasılıkları</SectionTitle>
        <Text style={styles.caption}>
          Alt: inter-iktal - orta: pre-iktal - üst: iktal. Kırmızı yükseldikçe nöbet aktivitesi.
        </Text>
        <TimelineChart timeline={data.timeline} durationSec={data.meta.duration_sec} />
      </Card>

      {/* Detected seizure intervals */}
      <Card>
        <SectionTitle>Tespit edilen nöbet aralıkları</SectionTitle>
        {data.seizure_intervals_detected.length === 0 ? (
          <Text style={styles.muted}>Belirgin iktal (nöbet) aralığı tespit edilmedi.</Text>
        ) : (
          <View style={{ gap: 8, marginTop: 6 }}>
            {data.seizure_intervals_detected.map((iv, i) => (
              <View key={i} style={styles.intervalRow}>
                <Ionicons name="pulse" size={16} color={colors.ictal} />
                <Text style={styles.intervalText}>
                  {clock(iv.start_sec)} - {clock(iv.end_sec)}
                </Text>
                <Text style={styles.intervalDur}>{durationText(iv.duration_sec)}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Ground-truth comparison */}
      {gt && gt.available ? (
        <Card>
          <SectionTitle>Gerçek veri ile karşılaştırma</SectionTitle>
          {gt.comparison ? (
            <Text style={styles.caption}>
              {gt.comparison.n_truth} gerçek nöbetten{' '}
              <Text style={{ color: colors.inter, fontWeight: '800' }}>
                {gt.comparison.n_caught}
              </Text>{' '}
              tanesi model tarafından yakalandı.
            </Text>
          ) : null}
          <View style={{ marginTop: 10 }}>
            <IntervalTrack
              durationSec={data.meta.duration_sec}
              detected={data.seizure_intervals_detected}
              truth={gt.intervals}
            />
          </View>
        </Card>
      ) : gt && gt.note ? (
        <Card>
          <SectionTitle>Gerçek veri</SectionTitle>
          <Text style={styles.muted}>{gt.note}</Text>
        </Card>
      ) : null}

      {/* Recording metadata */}
      <Card>
        <SectionTitle>Kayıt bilgileri</SectionTitle>
        <InfoRow label="Süre" value={durationText(data.meta.duration_sec)} />
        <InfoRow label="Örnekleme" value={`${data.meta.sfreq} Hz`} />
        <InfoRow label="Kullanılan kanal" value={`${data.meta.n_channels_used}`} />
        <InfoRow label="Segment (10sn)" value={`${data.summary.n_segments}`} />
        <InfoRow label="Model" value={data.meta.model_version} />
      </Card>
    </Screen>
  );
}

/** A label/value row used in the metadata card. */
function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { color: colors.ictal, fontSize: font.body, textAlign: 'center', marginTop: 20 },
  caption: { fontSize: font.tiny, color: colors.textFaint, marginBottom: 8, lineHeight: 16 },
  countNote: { fontSize: font.tiny, color: colors.textFaint, marginTop: 8 },
  muted: { fontSize: font.small, color: colors.textMuted, marginTop: 4 },
  intervalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ictalSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  intervalText: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  intervalDur: { fontSize: font.small, color: colors.ictal, fontWeight: '700' },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  infoLabel: { fontSize: font.small, color: colors.textMuted },
  infoValue: { fontSize: font.small, color: colors.text, fontWeight: '700', flexShrink: 1 },
});
