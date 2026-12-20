import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { NasabahPicker } from '@/components/nasabah-picker';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { getNasabah } from '@/features/nasabah/service';
import type { Nasabah } from '@/features/nasabah/types';
import { getSaldo } from '@/features/transaksi/saldo';
import { createPenarikan } from '@/features/transaksi/service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { AppError, toUserMessage } from '@/lib/errors';
import { formatRupiah } from '@/lib/format';
import { parseRupiah } from '@/lib/parse';

export default function PenarikanBaruScreen() {
  const { nasabahId: idParam } = useLocalSearchParams<{ nasabahId?: string }>();
  const fixedId = idParam === undefined ? null : Number(idParam);
  const fixedIdValid = fixedId !== null && Number.isInteger(fixedId) && fixedId > 0;
  const { user } = useAuth();
  const db = useDb();
  const { pending, run } = useAction();
  const [nasabah, setNasabah] = useState<Nasabah | null>(null);
  const [nominal, setNominal] = useState('');
  const [catatan, setCatatan] = useState('');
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

  const nasabahKey = nasabah?.id;
  const { data: saldoData, error: saldoError } = useFocusQuery(
    async (d) => (nasabahKey === undefined ? null : { id: nasabahKey, saldo: await getSaldo(d, nasabahKey) }),
    [nasabahKey],
  );
  const saldo = saldoData && saldoData.id === nasabahKey ? saldoData.saldo : null;

  if (fixedId !== null && !fixedIdValid) return <Screen><EmptyState message="Nasabah tidak ditemukan" /></Screen>;
  if (loadError || saldoError) return <Screen><EmptyState message={loadError ?? toUserMessage(saldoError)} /></Screen>;

  const parsed = parseRupiah(nominal);
  const invalid = nominal.trim() !== '' && (parsed === null || parsed <= 0);
  const canSave = !!nasabah && parsed !== null && parsed > 0;

  async function submit() {
    if (!user || !nasabah || parsed === null) return;
    setErrors({});
    try {
      const id = await run(() => createPenarikan(db, user, { nasabahId: nasabah.id, nominal: parsed, catatan }));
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
          {errors.nasabahId ? <ThemedText type="small">{errors.nasabahId}</ThemedText> : null}
        </View>
      ) : null}
      {nasabah && saldo !== null ? <ThemedText type="smallBold">Saldo: {formatRupiah(saldo)}</ThemedText> : null}
      <TextField
        label="Nominal (Rp)"
        placeholder="Contoh: 10.000"
        keyboardType="number-pad"
        value={nominal}
        onChangeText={setNominal}
        error={invalid ? 'Nominal tidak valid' : errors.nominal}
      />
      <View style={styles.gap}>
        <Button
          title="Tarik semua"
          variant="secondary"
          disabled={!nasabah || !saldo}
          onPress={() => setNominal(String(saldo ?? 0))}
        />
      </View>
      <TextField label="Catatan (opsional)" value={catatan} onChangeText={setCatatan} />
      <Button title="Simpan" loading={pending} disabled={!canSave} onPress={submit} />
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: Spacing.two } });
