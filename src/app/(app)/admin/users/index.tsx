import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { ResetPasswordPanel } from '@/components/reset-password-panel';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/auth-context';
import { expoHasher } from '@/features/auth/expo-hasher';
import type { User } from '@/features/auth/types';
import { listUsers, resetPassword, setUserAktif } from '@/features/auth/users-service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { useFocusQuery } from '@/hooks/use-focus-query';
import { toUserMessage } from '@/lib/errors';

export default function UsersScreen() {
  const { user: me } = useAuth();
  const db = useDb();
  const { pending, run } = useAction();
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const { data, error, loading, reload } = useFocusQuery((d) => (me ? listUsers(d, me) : Promise.resolve([])), [me?.id]);

  function openActions(target: User) {
    if (!me || target.id === me.id) return;
    Alert.alert(target.nama, `${target.username} · ${target.aktif ? 'Aktif' : 'Nonaktif'}`, [
      { text: 'Reset Password', onPress: () => setResetTarget(target) },
      {
        text: target.aktif ? 'Nonaktifkan' : 'Aktifkan',
        style: target.aktif ? 'destructive' : 'default',
        onPress: async () => {
          const done = await run(
            async () => {
              await setUserAktif(db, me, target.id, !target.aktif);
              return true;
            },
            target.aktif
              ? { confirm: { title: 'Nonaktifkan user?', message: `${target.nama} tidak akan bisa masuk lagi.` } }
              : undefined,
          );
          if (done) reload();
        },
      },
      { text: 'Batal', style: 'cancel' },
    ]);
  }

  async function submitReset(newPassword: string) {
    if (!me || !resetTarget) return undefined;
    const target = resetTarget;
    const done = await run(
      async () => {
        await resetPassword(db, expoHasher, me, target.id, newPassword);
        return true;
      },
      { confirm: { title: 'Reset password?', message: `Ganti password ${target.nama}?` } },
    );
    if (done) {
      setResetTarget(null);
      Alert.alert('Berhasil', `Password ${target.nama} sudah diganti.`);
    }
    return done;
  }

  return (
    <Screen>
      <Button title="+ Tambah Petugas" onPress={() => router.push('/admin/users/form')} />
      {resetTarget ? (
        <ResetPasswordPanel
          key={resetTarget.id}
          nama={resetTarget.nama}
          pending={pending}
          onSubmit={submitReset}
          onCancel={() => setResetTarget(null)}
        />
      ) : null}
      {error ? (
        <EmptyState message={toUserMessage(error)} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(u) => String(u.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={loading ? undefined : <EmptyState message="Belum ada user" />}
          renderItem={({ item }) => (
            <ListRow
              title={item.nama}
              subtitle={`${item.username} · ${item.role === 'admin' ? 'Admin' : 'Petugas'}`}
              onPress={item.id === me?.id ? undefined : () => openActions(item)}
              right={
                <ThemedText type="small" themeColor="textSecondary">
                  {item.id === me?.id ? 'Anda' : item.aktif ? 'Aktif' : 'Nonaktif'}
                </ThemedText>
              }
            />
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: Spacing.two } });
