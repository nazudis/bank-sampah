import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="akun/ganti-password" options={{ title: 'Ganti Password' }} />
      <Stack.Screen name="nasabah/[id]" options={{ title: 'Detail Nasabah' }} />
      <Stack.Screen name="nasabah/form" options={{ title: 'Form Nasabah' }} />
      {/* Task 13: tambahkan <Stack.Protected guard={user?.role === 'admin'}> berisi screen `admin`. */}
    </Stack>
  );
}
