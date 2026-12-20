import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="akun/ganti-password" options={{ title: 'Ganti Password' }} />
      {/* Task 13: tambahkan <Stack.Protected guard={user?.role === 'admin'}> berisi screen `admin`. */}
    </Stack>
  );
}
