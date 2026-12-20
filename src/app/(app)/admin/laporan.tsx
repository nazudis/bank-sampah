import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { StatCard } from '@/components/stat-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { getRekapBulanan } from '@/features/laporan/service';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { toUserMessage } from '@/lib/errors';
import { formatBerat, formatRupiah } from '@/lib/format';

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function currentMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function shift(p: { year: number; month: number }, delta: number) {
  const idx = p.year * 12 + (p.month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export default function LaporanScreen() {
  const { user } = useAuth();
  const [period, setPeriod] = useState(currentMonth);
  const now = currentMonth();
  const isCurrent = period.year * 12 + period.month >= now.year * 12 + now.month;
  const periodKey = `${period.year}-${period.month}`;
  const { data: result, error, loading } = useFocusQuery(
    async (db) => {
      if (!user) throw new Error('no user');
      return { key: periodKey, rekap: await getRekapBulanan(db, user, period.year, period.month) };
    },
    [user?.id, periodKey],
  );
  const data = result?.key === periodKey ? result.rekap : undefined;
  const kosong = data && data.jumlahTransaksiAktif === 0 && data.jumlahDibatalkan === 0;

  return (
    <Screen scroll>
      <View style={styles.nav}>
        <View style={styles.navBtn}>
          <Button title={'\u25C0'} variant="secondary" onPress={() => setPeriod((p) => shift(p, -1))} />
        </View>
        <ThemedText type="smallBold" style={styles.title}>{BULAN[period.month - 1]} {period.year}</ThemedText>
        <View style={styles.navBtn}>
          <Button title={'\u25B6'} variant="secondary" disabled={isCurrent} onPress={() => setPeriod((p) => shift(p, 1))} />
        </View>
      </View>
      {error ? (
        <EmptyState message={toUserMessage(error)} />
      ) : !data ? (
        <EmptyState message="Memuat..." />
      ) : kosong ? (
        <EmptyState message="Tidak ada transaksi di bulan ini" />
      ) : (
        <>
          <View style={styles.grid}>
            <StatCard label="Total Setoran" value={formatRupiah(data.totalSetoran)} />
            <StatCard label="Total Berat" value={formatBerat(data.totalBeratGram)} />
            <StatCard label="Total Penarikan" value={formatRupiah(data.totalPenarikan)} />
            <StatCard label="Transaksi Aktif" value={String(data.jumlahTransaksiAktif)} />
            <StatCard label="Dibatalkan" value={String(data.jumlahDibatalkan)} />
          </View>
          <ThemedText type="smallBold">Per Jenis Sampah</ThemedText>
          {data.perJenis.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">Belum ada setoran</ThemedText>
          ) : (
            data.perJenis.map((j) => (
              <ListRow
                key={j.jenisSampahId}
                title={j.nama}
                subtitle={formatBerat(j.beratGram)}
                right={<ThemedText type="smallBold">{formatRupiah(j.total)}</ThemedText>}
              />
            ))
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  navBtn: { width: 64 },
  title: { flex: 1, textAlign: 'center', fontSize: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
