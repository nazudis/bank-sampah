import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { can } from '@/features/auth/permissions';
import { getTransaksiDetail, voidTransaksi } from '@/features/transaksi/service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { useTheme } from '@/hooks/use-theme';
import { AppError, toUserMessage } from '@/lib/errors';
import { formatBerat, formatRupiah, formatTanggal } from '@/lib/format';

export default function TransaksiDetailScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const valid = Number.isInteger(id) && id > 0;
  const { user } = useAuth();
  const db = useDb();
  const theme = useTheme();
  const { pending, run } = useAction();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | undefined>(undefined);

  const { data: t, error, loading, reload } = useFocusQuery(async (d) => (valid ? getTransaksiDetail(d, id) : null), [id]);

  if (!valid || (!loading && t === null)) return <Screen><EmptyState message="Transaksi tidak ditemukan" /></Screen>;
  if (error) return <Screen><EmptyState message={toUserMessage(error)} /></Screen>;
  if (!t) return <Screen><View /></Screen>;

  const batal = t.status === 'dibatalkan';
  const setoran = t.tipe === 'setoran';

  async function submitVoid() {
    if (!user) return;
    setReasonError(undefined);
    if (reason.trim().length < 5) {
      setReasonError('Alasan minimal 5 karakter');
      return;
    }
    try {
      const done = await run(
        async () => {
          await voidTransaksi(db, user, id, reason);
          return true;
        },
        { confirm: { title: 'Batalkan transaksi', message: 'Transaksi akan dibatalkan dan saldo menyesuaikan. Lanjutkan?' } },
      );
      if (!done) return;
      setVoiding(false);
      setReason('');
      reload();
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setReasonError(e.fieldErrors.reason ?? e.message);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      <View style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">{setoran ? 'Setoran' : 'Penarikan'}</ThemedText>
        <ThemedText type="title" style={batal ? styles.strike : undefined}>{formatRupiah(t.total)}</ThemedText>
        <ThemedText type="smallBold">{batal ? 'Dibatalkan' : 'Aktif'}</ThemedText>
      </View>
      <View style={styles.info}>
        <ThemedText type="small" themeColor="textSecondary">Nasabah: {t.nasabahNama} ({t.nasabahKode})</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">Tanggal: {formatTanggal(t.tanggal)}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">Petugas: {t.petugasNama}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">Catatan: {t.catatan ?? '-'}</ThemedText>
      </View>
      {setoran ? (
        <View style={styles.info}>
          <ThemedText type="smallBold">Rincian</ThemedText>
          {t.items.map((it) => (
            <View key={it.jenisSampahId} style={[styles.item, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.itemHead}>
                <ThemedText type="smallBold">{it.jenisSampahNama}</ThemedText>
                <ThemedText type="smallBold">{formatRupiah(it.subtotal)}</ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {formatBerat(it.beratGram)} × {formatRupiah(it.hargaPerKg)}/kg
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}
      {batal ? (
        <View style={[styles.item, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="small" style={{ color: theme.danger }}>
            Dibatalkan oleh {t.voidByNama ?? '-'} pada {t.voidAt ? formatTanggal(t.voidAt) : '-'} — {t.voidReason ?? '-'}
          </ThemedText>
        </View>
      ) : null}
      {user && can(user, 'transaksi.void') && !batal ? (
        voiding ? (
          <View style={styles.info}>
            <TextField
              label="Alasan pembatalan"
              value={reason}
              onChangeText={setReason}
              multiline
              style={styles.multiline}
              error={reasonError}
            />
            <Button title="Konfirmasi" variant="danger" loading={pending} onPress={submitVoid} />
            <Button title="Batal" variant="secondary" disabled={pending} onPress={() => { setVoiding(false); setReasonError(undefined); }} />
          </View>
        ) : (
          <Button title="Batalkan Transaksi" variant="danger" onPress={() => setVoiding(true)} />
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, gap: Spacing.one },
  info: { gap: Spacing.two },
  item: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.one },
  itemHead: { flexDirection: 'row', justifyContent: 'space-between' },
  strike: { textDecorationLine: 'line-through' },
  multiline: { minHeight: 96, textAlignVertical: 'top', paddingVertical: 12 },
});
