import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/features/auth/auth-context';
import { expoHasher } from '@/features/auth/expo-hasher';
import { createPetugas } from '@/features/auth/users-service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { AppError } from '@/lib/errors';

export default function UserFormScreen() {
  const { user } = useAuth();
  const db = useDb();
  const { pending, run } = useAction();
  const [nama, setNama] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit() {
    if (!user) return;
    setErrors({});
    try {
      const saved = await run(() => createPetugas(db, expoHasher, user, { nama, username, password }));
      if (saved) router.back();
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      <TextField label="Nama" value={nama} onChangeText={setNama} error={errors.nama} />
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        error={errors.username}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        error={errors.password}
      />
      <Button title="Simpan" loading={pending} onPress={submit} />
    </Screen>
  );
}
