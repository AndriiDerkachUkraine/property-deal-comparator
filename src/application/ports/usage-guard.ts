export class InfraError extends Error {}

export interface UsageGuard {
  checkRate(ip: string): Promise<boolean>;
  isBreakerOpen(): Promise<boolean>;
  reserveCall(day: string, cap: number): Promise<boolean>;
  recordFailure(): Promise<void>;
}
