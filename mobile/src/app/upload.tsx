import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { predict } from '@/services/api';
import type { PickedFile } from '@/services/types';
import { colors, font, radius } from '@/theme/theme';

/** Upload screen: pick an .edf (and optional .edf.seizures) and run a prediction. */
export default function Upload() {
  const router = useRouter();
  const [edf, setEdf] = useState<PickedFile | null>(null);
  const [seizures, setSeizures] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Open the document picker and validate the chosen file's extension. */
  async function pick(kind: 'edf' | 'seizures') {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      const file: PickedFile = { uri: a.uri, name: a.name, mimeType: a.mimeType };
      const lower = a.name.toLowerCase();

      if (kind === 'edf') {
        if (!lower.endsWith('.edf')) {
          setError('Lütfen .edf uzantılı bir EEG dosyası seç.');
          return;
        }
        setEdf(file);
      } else {
        if (!lower.endsWith('.seizures')) {
          setError('Ground-truth dosyası .edf.seizures uzantılı olmalı.');
          return;
        }
        setSeizures(file);
      }
    } catch {
      setError('Dosya seçilemedi.');
    }
  }

  /** Upload the selected files and navigate to the result on success. */
  async function analyze() {
    if (!edf) return;
    setBusy(true);
    setError(null);
    try {
      const result = await predict(edf, seizures);
      router.replace({ pathname: '/result/[id]', params: { id: String(result.id) } });
    } catch (e: any) {
      setError(e?.message ?? 'Analiz başarısız oldu.');
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header title="Yeni Tahmin" subtitle="EEG dosyası yükle ve analiz et" back />

      <Card style={styles.info}>
        <Text style={styles.infoText}>
          Bir <Text style={styles.bold}>.edf</Text> EEG kaydı seç. İstersen aynı kaydın{' '}
          <Text style={styles.bold}>.edf.seizures</Text> dosyasını da ekleyerek modelin
          tahminini gerçek nöbet zamanlarıyla karşılaştırabilirsin.
        </Text>
      </Card>

      <FileSlot
        title="EEG kaydı (.edf)"
        required
        file={edf}
        onPick={() => pick('edf')}
        onClear={() => setEdf(null)}
      />

      <FileSlot
        title="Gerçek nöbet verisi (.edf.seizures)"
        optional
        file={seizures}
        onPick={() => pick('seizures')}
        onClear={() => setSeizures(null)}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Button
        title="Analiz Et"
        onPress={analyze}
        disabled={!edf || busy}
        loading={busy}
        icon={<Ionicons name="pulse" size={20} color={colors.white} />}
        style={{ marginTop: 6 }}
      />

      {busy ? (
        <Card style={styles.busy}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.busyText}>
            EEG işleniyor ve model çalışıyor... Kayıt uzunluğuna göre bu birkaç saniye sürebilir.
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}

/** A single file slot: shows a picker dropzone or the chosen file with a clear button. */
function FileSlot({
  title,
  file,
  onPick,
  onClear,
  required,
  optional,
}: {
  title: string;
  file: PickedFile | null;
  onPick: () => void;
  onClear: () => void;
  required?: boolean;
  optional?: boolean;
}) {
  return (
    <Card>
      <View style={styles.slotHead}>
        <Text style={styles.slotTitle}>{title}</Text>
        {required ? <Text style={styles.req}>Zorunlu</Text> : null}
        {optional ? <Text style={styles.opt}>Opsiyonel</Text> : null}
      </View>

      {file ? (
        <View style={styles.fileChip}>
          <Ionicons name="document-text" size={20} color={colors.primary} />
          <Text style={styles.fileName} numberOfLines={1}>
            {file.name}
          </Text>
          <Pressable onPress={onClear} hitSlop={10}>
            <Ionicons name="close" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={onPick} style={styles.dropzone}>
          <Ionicons name="cloud-upload-outline" size={20} color={colors.primary} />
          <Text style={styles.dropText}>Dosya seç</Text>
        </Pressable>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  info: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  infoText: { fontSize: font.small, color: colors.primaryDark, lineHeight: 20 },
  bold: { fontWeight: '800' },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  slotTitle: { flex: 1, fontSize: font.body, fontWeight: '700', color: colors.text },
  req: { fontSize: font.tiny, color: colors.ictal, fontWeight: '800' },
  opt: { fontSize: font.tiny, color: colors.textFaint, fontWeight: '700' },
  dropzone: {
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.primarySoft,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    paddingVertical: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  dropText: { color: colors.primary, fontWeight: '700', fontSize: font.body },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  fileName: { flex: 1, fontSize: font.small, color: colors.text, fontWeight: '600' },
  error: { color: colors.ictal, fontSize: font.small, fontWeight: '600', textAlign: 'center' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surfaceAlt },
  busyText: { flex: 1, fontSize: font.small, color: colors.textMuted, lineHeight: 19 },
});
