export interface SessionStore {
  get(): Promise<number | null>;
  set(userId: number): Promise<void>;
  clear(): Promise<void>;
}
