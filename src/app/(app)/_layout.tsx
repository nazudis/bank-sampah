import { Stack } from 'expo-router';

import { useAuth } from '@/features/auth/auth-context';

export default function AppLayout() {
  const { user } = useAuth();
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="akun/ganti-password" options={{ title: 'Ganti Password' }} />
      <Stack.Screen name="nasabah/[id]" options={{ title: 'Detail Nasabah' }} />
      <Stack.Screen name="nasabah/form" options={{ title: 'Form Nasabah' }} />
      <Stack.Screen name="setoran/baru" options={{ title: 'Setoran Baru' }} />
      <Stack.Screen name="penarikan/baru" options={{ title: 'Penarikan Baru' }} />
      <Stack.Screen name="transaksi/[id]" options={{ title: 'Detail Transaksi' }} />
      <Stack.Protected guard={user?.role === 'admin'}>
        <Stack.Screen name="admin" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
