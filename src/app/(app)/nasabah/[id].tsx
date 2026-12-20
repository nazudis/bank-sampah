import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { getNasabah, setNasabahAktif } from '@/features/nasabah/service';
import { getSaldo } from '@/features/transaksi/saldo';
import { listTransaksi } from '@/features/transaksi/service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { toUserMessage } from '@/lib/errors';
import { formatRupiah, formatTanggal } from '@/lib/format';

export default function NasabahDetailScreen() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const valid = Number.isInteger(id) && id > 0;
  const { user } = useAuth();
  const db = useDb();
  const { pending, run } = useAction();

  const { data, error, loading, reload } = useFocusQuery(async (d) => {
    if (!valid) return null;
    const [nasabah, saldo, riwayat] = await Promise.all([
      getNasabah(d, id),
      getSaldo(d, id),
      listTransaksi(d, { nasabahId: id }),
    ]);
    return { nasabah, saldo, riwayat };
  }, [id]);

  if (!valid || (!loading && data === null)) return <Screen><EmptyState message="Nasabah tidak ditemukan" /></Screen>;
  if (error) return <Screen><EmptyState message={toUserMessage(error)} /></Screen>;
  if (!data) return <Screen><View /></Screen>;

  const { nasabah, saldo, riwayat } = data;

  function toggleAktif() {
    if (!user) return;
    const target = !nasabah.aktif;
    run(
      async () => {
        await setNasabahAktif(db, user, id, target);
        reload();
      },
      {
        confirm: {
          title: target ? 'Aktifkan nasabah' : 'Nonaktifkan nasabah',
          message: `${target ? 'Aktifkan' : 'Nonaktifkan'} ${nasabah.nama}?`,
        },
      },
    );
  }

  return (
    <Screen scroll>
      <View style={styles.card}>
        <ThemedText type="small" themeColor="textSecondary">Saldo</ThemedText>
        <ThemedText type="title">{formatRupiah(saldo)}</ThemedText>
      </View>
      <View style={styles.info}>
        <ThemedText type="smallBold">{nasabah.nama}{nasabah.aktif ? '' : ' (Nonaktif)'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">Kode: {nasabah.kode}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">No. HP: {nasabah.noHp ?? '-'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">Alamat: {nasabah.alamat ?? '-'}</ThemedText>
      </View>
      {nasabah.aktif ? (
        <View style={styles.actions}>
          <View style={styles.flex}>
            <Button
              title="Setor"
              onPress={() => router.push({ pathname: '/setoran/baru', params: { nasabahId: String(nasabah.id) } })}
            />
          </View>
          <View style={styles.flex}>
            <Button
              title="Tarik"
              onPress={() => router.push({ pathname: '/penarikan/baru', params: { nasabahId: String(nasabah.id) } })}
            />
          </View>
        </View>
      ) : null}
      <Button
        title="Edit"
        variant="secondary"
        onPress={() => router.push({ pathname: '/nasabah/form', params: { id: String(nasabah.id) } })}
      />
      <Button
        title={nasabah.aktif ? 'Nonaktifkan' : 'Aktifkan'}
        variant={nasabah.aktif ? 'danger' : 'primary'}
        loading={pending}
        onPress={toggleAktif}
      />
      <ThemedText type="smallBold">Riwayat transaksi</ThemedText>
      {riwayat.length === 0 ? (
        <EmptyState message="Belum ada transaksi" />
      ) : (
        <View style={styles.list}>
          {riwayat.map((t) => {
            const batal = t.status === 'dibatalkan';
            return (
              <ListRow
                key={t.id}
                title={t.tipe === 'setoran' ? 'Setoran' : 'Penarikan'}
                subtitle={formatTanggal(t.tanggal) + (batal ? ' · Dibatalkan' : '')}
                onPress={() => router.push({ pathname: '/transaksi/[id]', params: { id: String(t.id) } })}
                right={
                  <ThemedText type="smallBold" style={batal ? styles.strike : undefined}>
                    {formatRupiah(t.total)}
                  </ThemedText>
                }
              />
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.one },
  info: { gap: Spacing.one },
  list: { gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  strike: { textDecorationLine: 'line-through' },
});
