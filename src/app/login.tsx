import { useState } from 'react';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { useAuth } from '@/features/auth/auth-context';
import { useAction } from '@/hooks/use-action';
import { AppError } from '@/lib/errors';

export default function LoginScreen() {
  const { login } = useAuth();
  const { pending, run } = useAction();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit() {
    setErrors({});
    try {
      await run(() => login(username, password));
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      <ThemedText type="title">Bank Sampah</ThemedText>
      <ThemedText themeColor="textSecondary">Masuk untuk melanjutkan.</ThemedText>
      <TextField
        label="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        autoCorrect={false}
        error={errors.username}
      />
      <TextField label="Password" value={password} onChangeText={setPassword} secureTextEntry error={errors.password} />
      <Button title="Masuk" loading={pending} onPress={submit} />
    </Screen>
  );
}
