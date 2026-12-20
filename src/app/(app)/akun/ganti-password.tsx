import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/features/auth/auth-context';
import { useAction } from '@/hooks/use-action';
import { AppError } from '@/lib/errors';

export default function GantiPasswordScreen() {
  const { changePassword } = useAuth();
  const { pending, run } = useAction();
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit() {
    if (newPw !== confirm) {
      setErrors({ confirm: 'Konfirmasi password tidak sama' });
      return;
    }
    setErrors({});
    try {
      const done = await run(async () => {
        await changePassword(oldPw, newPw);
        return true;
      });
      if (done) {
        Alert.alert('Berhasil', 'Password sudah diganti.');
        router.back();
      }
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      <TextField label="Password lama" value={oldPw} onChangeText={setOldPw} secureTextEntry error={errors.oldPassword} />
      <TextField label="Password baru" value={newPw} onChangeText={setNewPw} secureTextEntry error={errors.newPassword} />
      <TextField
        label="Konfirmasi password baru"
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        error={errors.confirm}
      />
      <Button title="Simpan" loading={pending} onPress={submit} />
    </Screen>
  );
}
