import { Stack } from 'expo-router';

export default function AdminLayout() {
  return (
    <Stack>
      <Stack.Screen name="jenis-sampah/index" options={{ title: 'Jenis Sampah' }} />
      <Stack.Screen name="jenis-sampah/form" options={{ title: 'Form Jenis Sampah' }} />
      <Stack.Screen name="users/index" options={{ title: 'Kelola User' }} />
      <Stack.Screen name="users/form" options={{ title: 'Tambah Petugas' }} />
      <Stack.Screen name="laporan" options={{ title: 'Laporan Bulanan' }} />
    </Stack>
  );
}
