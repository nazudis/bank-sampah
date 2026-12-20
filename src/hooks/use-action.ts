import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { AppError, toUserMessage } from '@/lib/errors';

type RunOptions = { confirm?: { title: string; message: string } };

function confirmDialog(title: string, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Batal', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Lanjut', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export function useAction() {
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  const run = useCallback(async <T,>(fn: () => Promise<T>, opts?: RunOptions): Promise<T | undefined> => {
    if (busy.current) return undefined;
    busy.current = true;
    try {
      if (opts?.confirm && !(await confirmDialog(opts.confirm.title, opts.confirm.message))) return undefined;
      setPending(true);
      return await fn();
    } catch (e) {
      if (e instanceof AppError && e.fieldErrors) throw e;
      Alert.alert('Gagal', toUserMessage(e));
      return undefined;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);

  return { pending, run };
}
