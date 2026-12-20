import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { useEffect } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { migrate } from '@/db/migrations';
import { AuthProvider, useAuth } from '@/features/auth/auth-context';
import { adaptDb } from '@/hooks/use-db';
import { AppError, toUserMessage } from '@/lib/errors';

SplashScreen.preventAutoHideAsync();

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hide();
  }, []);
  const message = error instanceof AppError ? toUserMessage(error) : 'Terjadi kesalahan, coba lagi.';
  return (
    <ThemedView style={styles.error}>
      <ThemedText type="subtitle">Terjadi masalah</ThemedText>
      <ThemedText>{message}</ThemedText>
      <Button title="Coba lagi" onPress={retry} />
    </ThemedView>
  );
}

function SplashController() {
  const { status } = useAuth();
  useEffect(() => {
    if (status !== 'loading') SplashScreen.hide();
  }, [status]);
  return null;
}

function RootNavigator() {
  const { status } = useAuth();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'needs-setup'}>
        <Stack.Screen name="setup-admin" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signed-out'}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signed-in'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <SQLiteProvider databaseName="bank-sampah.db" onInit={(raw) => migrate(adaptDb(raw))}>
        <AuthProvider>
          <SplashController />
          <RootNavigator />
        </AuthProvider>
      </SQLiteProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
});
