import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { AppError } from '@/lib/errors';

type Props = {
  nama: string;
  pending: boolean;
  onSubmit: (newPassword: string) => Promise<boolean | undefined>;
  onCancel: () => void;
};

/** Form kecil untuk menetapkan password baru bagi user lain. */
export function ResetPasswordPanel({ nama, pending, onSubmit, onCancel }: Props) {
  const theme = useTheme();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  async function submit() {
    setError(undefined);
    try {
      await onSubmit(password);
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setError(e.fieldErrors.newPassword);
      else throw e;
    }
  }

  return (
    <View style={[styles.wrap, { backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold">Reset Password: {nama}</ThemedText>
      <TextField
        label="Password baru"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        error={error}
      />
      <Button title="Simpan Password" loading={pending} onPress={submit} />
      <Button title="Batal" variant="secondary" disabled={pending} onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.three },
});
