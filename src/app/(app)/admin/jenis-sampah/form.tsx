import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { useAuth } from '@/features/auth/auth-context';
import {
  createJenisSampah,
  getJenisSampah,
  setJenisSampahAktif,
  updateJenisSampah,
} from '@/features/jenis-sampah/service';
import { useAction } from '@/hooks/use-action';
import { useDb } from '@/hooks/use-db';
import { AppError, toUserMessage } from '@/lib/errors';
import { parseRupiah } from '@/lib/parse';

export default function JenisSampahFormScreen() {
  const { id: idParam } = useLocalSearchParams<{ id?: string }>();
  const editing = idParam !== undefined;
  const id = Number(idParam);
  const validId = Number.isInteger(id) && id > 0;
  const { user } = useAuth();
  const db = useDb();
  const { pending, run } = useAction();
  const [nama, setNama] = useState('');
  const [harga, setHarga] = useState('');
  const [aktif, setAktif] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ready, setReady] = useState(!editing);

  useEffect(() => {
    if (!editing || !validId) return;
    let active = true;
    getJenisSampah(db, id)
      .then((j) => {
        if (!active) return;
        setNama(j.nama);
        setHarga(String(j.hargaPerKg));
        setAktif(j.aktif);
        setReady(true);
      })
      .catch((e) => active && setLoadError(toUserMessage(e)));
    return () => {
      active = false;
    };
  }, [db, editing, id, validId]);

  if (editing && !validId) return <Screen><EmptyState message="Jenis sampah tidak ditemukan" /></Screen>;
  if (loadError) return <Screen><EmptyState message={loadError} /></Screen>;
  if (!ready) return <Screen><EmptyState message="Memuat..." /></Screen>;

  async function submit() {
    if (!user) return;
    const hargaPerKg = parseRupiah(harga);
    if (hargaPerKg === null) {
      setErrors({ hargaPerKg: 'Harga tidak valid, contoh: 10.000' });
      return;
    }
    setErrors({});
    try {
      const input = { nama, hargaPerKg };
      const saved = await run(() => (editing ? updateJenisSampah(db, user, id, input) : createJenisSampah(db, user, input)));
      if (saved) router.back();
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) setErrors(e.fieldErrors);
      else throw e;
    }
  }

  async function toggleAktif() {
    if (!user) return;
    const next = !aktif;
    const done = await run(
      async () => {
        await setJenisSampahAktif(db, user, id, next);
        return true;
      },
      { confirm: { title: next ? 'Aktifkan' : 'Nonaktifkan', message: `${next ? 'Aktifkan' : 'Nonaktifkan'} jenis sampah "${nama}"?` } },
    );
    if (done) router.back();
  }

  return (
    <Screen scroll>
      <TextField label="Nama" value={nama} onChangeText={setNama} error={errors.nama} />
      <TextField
        label="Harga per kg (Rp)"
        value={harga}
        onChangeText={setHarga}
        keyboardType="number-pad"
        error={errors.hargaPerKg}
      />
      <Button title="Simpan" loading={pending} onPress={submit} />
      {editing ? (
        <Button title={aktif ? 'Nonaktifkan' : 'Aktifkan'} variant={aktif ? 'danger' : 'secondary'} disabled={pending} onPress={toggleAktif} />
      ) : null}
    </Screen>
  );
}
