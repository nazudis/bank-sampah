import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ListRow } from '@/components/list-row';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { listNasabah } from '@/features/nasabah/service';
import type { Nasabah } from '@/features/nasabah/types';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { toUserMessage } from '@/lib/errors';

type Props = { value: Nasabah | null; onChange: (n: Nasabah) => void; error?: string };

const MAX_RESULTS = 20;

/** Field pencarian + daftar hasil (nasabah aktif saja). Rapuh terhadap ScrollView bersarang, jadi daftar dirender biasa. */
export function NasabahPicker({ value, onChange, error }: Props) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setQuery(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error: loadError } = useFocusQuery((db) => listNasabah(db, { query, aktif: true }), [query]);

  return (
    <View style={styles.wrap}>
      <TextField
        label="Nasabah"
        placeholder="Cari nama atau kode"
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
        error={error}
      />
      {value ? (
        <ThemedText type="small" themeColor="textSecondary">
          Dipilih: {value.nama} ({value.kode})
        </ThemedText>
      ) : null}
      {loadError ? <ThemedText type="small">{toUserMessage(loadError)}</ThemedText> : null}
      {data && data.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">Nasabah tidak ditemukan</ThemedText>
      ) : null}
      {(data ?? []).slice(0, MAX_RESULTS).map((n) => (
        <ListRow
          key={n.id}
          title={value?.id === n.id ? `✓ ${n.nama}` : n.nama}
          subtitle={n.kode}
          onPress={() => onChange(n)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: Spacing.two } });
