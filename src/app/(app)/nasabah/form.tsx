import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/features/auth/auth-context';
import { createNasabah, getNasabah, updateNasabah } from '@/features/nasabah/service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { AppError, toUserMessage } from '@/lib/errors';

export default function NasabahFormScreen() {
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  const editing = idParam !== undefined;
  const id = Number(idParam);
  const validId = Number.isInteger(id) && id > 0;
  const { user } = useAuth();
  const db = useDb();
  const { pending, run } = useAction();
  const [nama, setNama] = useState('');
  const [noHp, setNoHp] = useState('');
  const [alamat, setAlamat] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(!editing);

  useEffect(() => {
    if (!editing) return;
    if (!validId) return;
    let active = true;
    getNasabah(db, id)
      .then((n) => {
        if (!active) return;
        setNama(n.nama);
        setNoHp(n.noHp ?? '');
        setAlamat(n.alamat ?? '');
        setReady(true);
      })
      .catch((e) => active && setLoadError(toUserMessage(e)));
    return () => {
      active = false;
    };
  }, [db, editing, id, validId]);

  if (editing && !validId) return <Screen><EmptyState message="Nasabah tidak ditemukan" /></Screen>;
  if (loadError) return <Screen><EmptyState message={loadError} /></Screen>;
  if (!ready) return <Screen><EmptyState message="Memuat..." /></Screen>;

  async function submit() {
    if (!user) return;
    setErrors({});
    try {
      const input = { nama, noHp, alamat };
      const saved = await run(() => (editing ? updateNasabah(db, user, id, input) : createNasabah(db, user, input)));
      if (!saved) return;
      if (editing) router.back();
      else router.replace({ pathname: '/nasabah/[id]', params: { id: String(saved.id) } });
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  return (
    <Screen scroll>
      <TextField label="Nama" value={nama} onChangeText={setNama} error={errors.nama} />
      <TextField label="No. HP" value={noHp} onChangeText={setNoHp} keyboardType="phone-pad" error={errors.noHp} />
      <TextField label="Alamat" value={alamat} onChangeText={setAlamat} multiline style={{ minHeight: 96, textAlignVertical: 'top', paddingVertical: 12 }} error={errors.alamat} />
      <Button title="Simpan" loading={pending} onPress={submit} />
    </Screen>
  );
}
