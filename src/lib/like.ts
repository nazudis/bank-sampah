// Dipakai bersama `LIKE ? ESCAPE '\'` agar '%' dan '_' dicari secara literal.
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, '\\$&');
}
