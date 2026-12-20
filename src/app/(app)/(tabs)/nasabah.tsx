import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { listNasabah } from '@/features/nasabah/service';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { toUserMessage } from '@/lib/errors';

export default function NasabahScreen() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [aktif, setAktif] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error, loading } = useFocusQuery((db) => listNasabah(db, { query, aktif }), [query, aktif]);

  return (
    <Screen>
      <View style={styles.header}>
        <ThemedText type="title">Nasabah</ThemedText>
        <View style={styles.add}>
          <Button title="+ Tambah" onPress={() => router.push('/nasabah/form')} />
        </View>
      </View>
      <TextField label="Cari" placeholder="Nama atau kode" value={search} onChangeText={setSearch} autoCapitalize="none" />
      <View style={styles.segment}>
        <View style={styles.flex}>
          <Button title="Aktif" variant={aktif ? 'primary' : 'secondary'} onPress={() => setAktif(true)} />
        </View>
        <View style={styles.flex}>
          <Button title="Nonaktif" variant={!aktif ? 'primary' : 'secondary'} onPress={() => setAktif(false)} />
        </View>
      </View>
      {error ? (
        <EmptyState message={toUserMessage(error)} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(n) => String(n.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={loading ? undefined : <EmptyState message="Belum ada nasabah" />}
          renderItem={({ item }) => (
            <ListRow
              title={item.nama}
              subtitle={item.noHp ? `${item.kode} · ${item.noHp}` : item.kode}
              onPress={() => router.push({ pathname: '/nasabah/[id]', params: { id: String(item.id) } })}
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  add: { minWidth: 120 },
  segment: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  list: { gap: Spacing.two },
});
