import { AsyncLocalStorage } from "node:async_hooks";

const deadline = new AsyncLocalStorage<number>();

export class DeadlineExceeded extends Error {}

export function withinBudget<T>(milliseconds: number, work: () => Promise<T>): Promise<T> {
  return deadline.run(Date.now() + milliseconds, work);
}

export function remainingTime(): number | undefined {
  const end = deadline.getStore();
  return end === undefined ? undefined : Math.max(0, end - Date.now());
}

export function externalTimeout(defaultTimeout: number): number {
  const remaining = remainingTime();
  if (remaining === 0) throw new DeadlineExceeded();
  return Math.min(remaining ?? defaultTimeout, defaultTimeout);
}

export function budgetSignal(): AbortSignal | undefined {
  if (remainingTime() === undefined) return undefined;
  return AbortSignal.timeout(externalTimeout(Infinity));
}
