import { useState } from 'react';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/features/auth/auth-context';
import { useAction } from '@/hooks/use-action';
import { AppError } from '@/lib/errors';

export default function SetupAdminScreen() {
  const { setupAdmin } = useAuth();
  const { pending, run } = useAction();
  const [nama, setNama] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit() {
    if (password !== confirm) {
      setErrors({ confirm: 'Konfirmasi password tidak sama' });
      return;
    }
    setErrors({});
    try {
      await run(() => setupAdmin({ nama, username, password }));
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      <ThemedText type="title">Buat Akun Admin</ThemedText>
      <ThemedText themeColor="textSecondary">Akun pertama ini akan menjadi admin Bank Sampah.</ThemedText>
      <TextField label="Nama" value={nama} onChangeText={setNama} error={errors.nama} />
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        error={errors.username}
      />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry error={errors.password} />
      <TextField
        label="Konfirmasi password"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        error={errors.confirm}
      />
      <Button title="Simpan" loading={pending} onPress={submit} />
    </Screen>
  );
}
