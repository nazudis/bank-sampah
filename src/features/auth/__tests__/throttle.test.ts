import { createLoginThrottle } from '../throttle';

test('terkunci setelah 5 gagal selama 30 detik, lalu terbuka', () => {
  let t = 0;
  const th = createLoginThrottle({ now: () => t });
  for (let i = 0; i < 5; i++) {
    th.check();
    th.recordFailure();
  }
  expect(() => th.check()).toThrow('Coba lagi dalam 30 detik');
  t = 29_001;
  expect(() => th.check()).toThrow('Coba lagi dalam 1 detik');
  t = 30_000;
  expect(() => th.check()).not.toThrow();
});

test('kunci melempar kode LOCKED', () => {
  const th = createLoginThrottle({ now: () => 0 });
  for (let i = 0; i < 5; i++) th.recordFailure();
  expect(() => th.check()).toThrow(expect.objectContaining({ code: 'LOCKED' }));
});

test('hitungan kembali ke 0 setelah kunci berakhir', () => {
  let t = 0;
  const th = createLoginThrottle({ now: () => t });
  for (let i = 0; i < 5; i++) th.recordFailure();
  t = 30_000;
  th.check();
  for (let i = 0; i < 4; i++) th.recordFailure();
  expect(() => th.check()).not.toThrow();
});

test('reset menghapus hitungan gagal', () => {
  const th = createLoginThrottle({ now: () => 0 });
  for (let i = 0; i < 4; i++) th.recordFailure();
  th.reset();
  th.recordFailure();
  expect(() => th.check()).not.toThrow();
});
