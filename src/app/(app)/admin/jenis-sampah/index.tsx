import { router } from 'expo-router';
import { FlatList, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { listJenisSampah } from '@/features/jenis-sampah/service';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { toUserMessage } from '@/lib/errors';
import { formatRupiah } from '@/lib/format';

export default function JenisSampahListScreen() {
  const { data, error, loading } = useFocusQuery((db) => listJenisSampah(db), []);

  return (
    <Screen>
      <Button title="+ Tambah Jenis Sampah" onPress={() => router.push('/admin/jenis-sampah/form')} />
      {error ? (
        <EmptyState message={toUserMessage(error)} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(j) => String(j.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={loading ? undefined : <EmptyState message="Belum ada jenis sampah" />}
          renderItem={({ item }) => (
            <ListRow
              title={item.nama}
              subtitle={`${formatRupiah(item.hargaPerKg)}/kg`}
              onPress={() => router.push({ pathname: '/admin/jenis-sampah/form', params: { id: String(item.id) } })}
              right={item.aktif ? undefined : <ThemedText type="small" themeColor="textSecondary">Nonaktif</ThemedText>}
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: Spacing.two } });
