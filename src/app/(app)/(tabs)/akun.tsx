import { router } from 'expo-router';

import { Button } from '@/components/button';
import { ListRow } from '@/components/list-row';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/features/auth/auth-context';
import { can } from '@/features/auth/permissions';
import { useAction } from '@/hooks/use-action';

export default function AkunScreen() {
  const { user, logout } = useAuth();
  const { pending, run } = useAction();

  return (
    <Screen scroll>
      <ThemedText type="title">Akun</ThemedText>
      <ListRow title={user?.nama ?? '-'} subtitle={`${user?.username ?? '-'} · ${user?.role === 'admin' ? 'Admin' : 'Petugas'}`} />
      <Button title="Ganti Password" variant="secondary" onPress={() => router.push('/akun/ganti-password')} />
      {user && can(user, 'jenisSampah.manage') ? (
        <Button title="Jenis Sampah" variant="secondary" onPress={() => router.push('/admin/jenis-sampah')} />
      ) : null}
      {user && can(user, 'user.manage') ? (
        <Button title="Kelola User" variant="secondary" onPress={() => router.push('/admin/users')} />
      ) : null}
      {user && can(user, 'laporan.view') ? (
        <Button title="Laporan" variant="secondary" onPress={() => router.push('/admin/laporan')} />
      ) : null}
      <Button
        title="Keluar"
        variant="danger"
        loading={pending}
        onPress={() =>
          run(logout, { confirm: { title: 'Keluar', message: 'Anda yakin ingin keluar?' } })
        }
      />
    </Screen>
  );
}
