import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { NasabahPicker } from '@/components/nasabah-picker';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { listJenisSampah } from '@/features/jenis-sampah/service';
import { getNasabah } from '@/features/nasabah/service';
import type { Nasabah } from '@/features/nasabah/types';
import { hitungSubtotal } from '@/features/transaksi/calc';
import { createSetoran } from '@/features/transaksi/service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { useTheme } from '@/hooks/use-theme';
import { AppError, toUserMessage } from '@/lib/errors';
import { formatRupiah } from '@/lib/format';
import { parseBeratKgToGram } from '@/lib/parse';

type Row = { jenisId: number; berat: string };

export default function SetoranBaruScreen() {
  const { nasabahId: idParam } = useLocalSearchParams<{ nasabahId?: string }>();
  const fixedId = idParam === undefined ? null : Number(idParam);
  const fixedIdValid = fixedId !== null && Number.isInteger(fixedId) && fixedId > 0;
  const { user } = useAuth();
  const db = useDb();
  const theme = useTheme();
  const { pending, run } = useAction();
  const [nasabah, setNasabah] = useState<Nasabah | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [catatan, setCatatan] = useState('');
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (fixedId === null || !fixedIdValid) return;
    let active = true;
    getNasabah(db, fixedId)
      .then((n) => active && setNasabah(n))
      .catch((e) => active && setLoadError(toUserMessage(e)));
    return () => {
      active = false;
    };
  }, [db, fixedId, fixedIdValid]);

  const { data: jenisList, error: jenisError } = useFocusQuery((d) => listJenisSampah(d, { hanyaAktif: true }), []);

  const jenisById = useMemo(() => new Map((jenisList ?? []).map((j) => [j.id, j])), [jenisList]);
  const unused = (jenisList ?? []).filter((j) => !rows.some((r) => r.jenisId === j.id));

  const parsed = rows.map((r) => parseBeratKgToGram(r.berat));
  const subtotals = rows.map((r, i) => hitungSubtotal(parsed[i] ?? 0, jenisById.get(r.jenisId)?.hargaPerKg ?? 0));
  const total = subtotals.reduce((a, b) => a + b, 0);
  const canSave = !!nasabah && rows.length > 0 && parsed.every((p) => p !== null);

  if (fixedId !== null && !fixedIdValid) return <Screen><EmptyState message="Nasabah tidak ditemukan" /></Screen>;
  if (loadError) return <Screen><EmptyState message={loadError} /></Screen>;
  if (jenisError) return <Screen><EmptyState message={toUserMessage(jenisError)} /></Screen>;
  if (jenisList && jenisList.length === 0) {
    return <Screen><EmptyState message="Belum ada jenis sampah. Minta admin menambahkannya." /></Screen>;
  }

  function setBerat(index: number, berat: string) {
    setRows((rs) => rs.map((r, i) => (i === index ? { ...r, berat } : r)));
  }

  async function submit() {
    if (!user || !nasabah) return;
    setErrors({});
    try {
      const id = await run(() =>
        createSetoran(db, user, {
          nasabahId: nasabah.id,
          items: rows.map((r, i) => ({ jenisSampahId: r.jenisId, beratGram: parsed[i] ?? 0 })),
          catatan,
        }),
      );
      if (id === undefined) return;
      router.replace({ pathname: '/nasabah/[id]', params: { id: String(nasabah.id) } });
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      {fixedId === null ? (
        <NasabahPicker value={nasabah} onChange={setNasabah} error={errors.nasabahId} />
      ) : nasabah ? (
        <View>
          <ThemedText type="smallBold">{nasabah.nama}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">{nasabah.kode}</ThemedText>
          {errors.nasabahId ? <ThemedText type="small" style={{ color: theme.danger }}>{errors.nasabahId}</ThemedText> : null}
        </View>
      ) : null}

      {rows.map((r, i) => {
        const j = jenisById.get(r.jenisId);
        const invalid = parsed[i] === null;
        const serverError = errors[`items.${i}.beratGram`];
        return (
          <View key={r.jenisId} style={[styles.row, { backgroundColor: theme.backgroundElement }]}>
            <View style={styles.rowHead}>
              <ThemedText type="smallBold">{j?.nama}</ThemedText>
              <Pressable accessibilityRole="button" accessibilityLabel={`Hapus ${j?.nama}`} onPress={() => setRows((rs) => rs.filter((_, k) => k !== i))}>
                <ThemedText type="small" style={{ color: theme.danger }}>Hapus</ThemedText>
              </Pressable>
            </View>
            <TextField
              label="Berat (kg)"
              placeholder="Contoh: 2,5"
              keyboardType="decimal-pad"
              value={r.berat}
              onChangeText={(t) => setBerat(i, t)}
              error={invalid ? 'Berat tidak valid' : serverError}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {formatRupiah(j?.hargaPerKg ?? 0)}/kg · Subtotal {formatRupiah(subtotals[i])}
            </ThemedText>
          </View>
        );
      })}
      {errors.items ? <ThemedText type="small" style={{ color: theme.danger }}>{errors.items}</ThemedText> : null}

      {adding ? (
        <View style={styles.chips}>
          {unused.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">Semua jenis sampah sudah dipakai</ThemedText>
          ) : (
            unused.map((j) => (
              <Pressable
                key={j.id}
                accessibilityRole="button"
                onPress={() => {
                  setRows((rs) => [...rs, { jenisId: j.id, berat: '' }]);
                  setAdding(false);
                }}
                style={[styles.chip, { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText type="small">{j.nama}</ThemedText>
              </Pressable>
            ))
          )}
        </View>
      ) : (
        <Button title="+ Tambah jenis sampah" variant="secondary" onPress={() => setAdding(true)} />
      )}

      <TextField label="Catatan (opsional)" value={catatan} onChangeText={setCatatan} />
      <View style={styles.total}>
        <ThemedText type="smallBold">Total</ThemedText>
        <ThemedText type="smallBold">{formatRupiah(total)}</ThemedText>
      </View>
      <Button title="Simpan" loading={pending} disabled={!canSave} onPress={submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.two },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Spacing.four },
  total: { flexDirection: 'row', justifyContent: 'space-between' },
});
