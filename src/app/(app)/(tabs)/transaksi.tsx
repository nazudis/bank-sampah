import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { listTransaksi } from '@/features/transaksi/service';
import type { StatusTransaksi, TipeTransaksi } from '@/features/transaksi/types';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { useTheme } from '@/hooks/use-theme';
import { toUserMessage } from '@/lib/errors';
import { formatRupiah, formatTanggal } from '@/lib/format';

const GREEN = '#1E8E3E';

type Option<T> = { label: string; value: T | undefined };
const TIPE: Option<TipeTransaksi>[] = [
  { label: 'Semua', value: undefined },
  { label: 'Setoran', value: 'setoran' },
  { label: 'Penarikan', value: 'penarikan' },
];
const STATUS: Option<StatusTransaksi>[] = [
  { label: 'Semua', value: undefined },
  { label: 'Aktif', value: 'aktif' },
  { label: 'Dibatalkan', value: 'dibatalkan' },
];

function Segment<T>({ options, value, onChange }: { options: Option<T>[]; value: T | undefined; onChange: (v: T | undefined) => void }) {
  return (
    <View style={styles.segment}>
      {options.map((o) => (
        <View key={o.label} style={styles.flex}>
          <Button title={o.label} variant={o.value === value ? 'primary' : 'secondary'} onPress={() => onChange(o.value)} />
        </View>
      ))}
    </View>
  );
}

export default function TransaksiScreen() {
  const theme = useTheme();
  const [tipe, setTipe] = useState<TipeTransaksi | undefined>(undefined);
  const [status, setStatus] = useState<StatusTransaksi | undefined>(undefined);
  const { data, error, loading } = useFocusQuery((db) => listTransaksi(db, { tipe, status }), [tipe, status]);

  return (
    <Screen>
      <ThemedText type="title">Transaksi</ThemedText>
      <View style={styles.segment}>
        <View style={styles.flex}>
          <Button title="+ Setoran" onPress={() => router.push('/setoran/baru')} />
        </View>
        <View style={styles.flex}>
          <Button title="+ Penarikan" variant="secondary" onPress={() => router.push('/penarikan/baru')} />
        </View>
      </View>
      <Segment options={TIPE} value={tipe} onChange={setTipe} />
      <Segment options={STATUS} value={status} onChange={setStatus} />
      {error ? (
        <EmptyState message={toUserMessage(error)} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(t) => String(t.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={loading ? undefined : <EmptyState message="Belum ada transaksi" />}
          renderItem={({ item }) => {
            const setoran = item.tipe === 'setoran';
            const batal = item.status === 'dibatalkan';
            return (
              <ListRow
                title={`${setoran ? 'Setoran' : 'Penarikan'} · ${item.nasabahNama}`}
                subtitle={formatTanggal(item.tanggal) + (batal ? ' · Dibatalkan' : '')}
                onPress={() => router.push({ pathname: '/transaksi/[id]', params: { id: String(item.id) } })}
                right={
                  <ThemedText
                    type="smallBold"
                    style={[{ color: setoran ? GREEN : theme.danger }, batal && styles.strike]}>
                    {setoran ? '+' : '\u2212'}{formatRupiah(item.total)}
                  </ThemedText>
                }
              />
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  list: { gap: Spacing.two },
  strike: { textDecorationLine: 'line-through' },
});
