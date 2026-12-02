import { InfraError } from '@/application/ports/usage-guard';

export const REDIS_OP_TIMEOUT_MS = 1000;

export async function withTimeout<T>(p: Promise<T>, ms = REDIS_OP_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new InfraError(`redis timeout ${ms}ms`)), ms); });
  try {
    return await Promise.race([p, timeout]);
  } catch (e) {
    throw e instanceof InfraError ? e : new InfraError(String(e));
  } finally {
    clearTimeout(timer);
  }
}
