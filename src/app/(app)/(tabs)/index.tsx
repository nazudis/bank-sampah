import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { StatCard } from '@/components/stat-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { getDashboard } from '@/features/laporan/service';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { useTheme } from '@/hooks/use-theme';
import { toUserMessage } from '@/lib/errors';
import { formatBerat, formatRupiah, formatTanggal } from '@/lib/format';

const GREEN = '#1E8E3E';

export default function BerandaScreen() {
  const { user } = useAuth();
  const theme = useTheme();
  const { data, error, loading } = useFocusQuery((db) => getDashboard(db), []);

  return (
    <Screen scroll>
      <ThemedText type="subtitle">Halo, {user?.nama ?? ''}</ThemedText>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button title="+ Setoran" onPress={() => router.push('/setoran/baru')} />
        </View>
        <View style={styles.flex}>
          <Button title="+ Penarikan" variant="secondary" onPress={() => router.push('/penarikan/baru')} />
        </View>
      </View>
      {error ? (
        <EmptyState message={toUserMessage(error)} />
      ) : !data ? (
        loading ? <EmptyState message="Memuat..." /> : null
      ) : (
        <>
          <View style={styles.grid}>
            <StatCard label="Nasabah Aktif" value={String(data.totalNasabahAktif)} />
            <StatCard label="Total Saldo" value={formatRupiah(data.totalSaldo)} />
            <StatCard label="Setoran Bulan Ini" value={formatRupiah(data.setoranBulanIni)} />
            <StatCard label="Berat Bulan Ini" value={formatBerat(data.beratBulanIniGram)} />
          </View>
          <ThemedText type="smallBold">Transaksi terakhir</ThemedText>
          {data.transaksiTerakhir.length === 0 ? (
            <EmptyState message="Belum ada transaksi" />
          ) : (
            data.transaksiTerakhir.map((t) => {
              const setoran = t.tipe === 'setoran';
              const batal = t.status === 'dibatalkan';
              return (
                <ListRow
                  key={t.id}
                  title={`${setoran ? 'Setoran' : 'Penarikan'} · ${t.nasabahNama}`}
                  subtitle={formatTanggal(t.tanggal) + (batal ? ' · Dibatalkan' : '')}
                  onPress={() => router.push({ pathname: '/transaksi/[id]', params: { id: String(t.id) } })}
                  right={
                    <ThemedText
                      type="smallBold"
                      style={[{ color: setoran ? GREEN : theme.danger }, batal && styles.strike]}>
                      {setoran ? '+' : '\u2212'}{formatRupiah(t.total)}
                    </ThemedText>
                  }
                />
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  strike: { textDecorationLine: 'line-through' },
});
