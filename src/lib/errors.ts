export type AppErrorCode =
  | 'VALIDATION'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'AUTH_FAILED'
  | 'LOCKED'
  | 'INSUFFICIENT_BALANCE';

export class AppError extends Error {
  code: AppErrorCode;
  fieldErrors?: Record<string, string>;

  constructor(code: AppErrorCode, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    Object.setPrototypeOf(this, AppError.prototype);
    this.name = 'AppError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function toUserMessage(e: unknown): string {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return 'Terjadi kesalahan, coba lagi.';
}
