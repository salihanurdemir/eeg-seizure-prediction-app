import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { cardShadow, classColor, classSoft, colors, font, radius } from '@/theme/theme';

interface Props {
  verdict: string;
  detail?: string;
  /** Class id: 0/1/2, or -1 for undetermined. */
  verdictClass: number;
}

// Status icon per class id.
const ICONS: Record<number, React.ComponentProps<typeof Ionicons>['name']> = {
  0: 'checkmark',
  1: 'alert',
  2: 'pulse',
  [-1]: 'help',
};

/** Prominent, color-coded verdict banner with a status icon. */
export function VerdictBanner({ verdict, detail, verdictClass }: Props) {
  const accent = verdictClass < 0 ? colors.textFaint : classColor(verdictClass);
  const soft = verdictClass < 0 ? colors.surfaceAlt : classSoft(verdictClass);

  return (
    <View style={[styles.card, { backgroundColor: soft }, cardShadow]}>
      <View style={[styles.badge, { backgroundColor: accent }]}>
        <Ionicons name={ICONS[verdictClass] ?? 'help'} size={24} color={colors.white} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.verdict, { color: accent }]}>{verdict}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: radius.lg,
  },
  badge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  verdict: { fontSize: font.h2, fontWeight: '800' },
  detail: { fontSize: font.small, color: colors.textMuted, marginTop: 4, lineHeight: 19 },
});
