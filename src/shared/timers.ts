export type TimerHandle = unknown;

type TimerHostLike = {
  readonly setTimeout: (callback: () => void, ms: number) => TimerHandle;
  readonly clearTimeout: (handle: TimerHandle) => void;
};

export function scheduleTimeout(callback: () => void, ms: number): TimerHandle {
  return (globalThis as unknown as TimerHostLike).setTimeout(callback, ms);
}

export function cancelTimeout(handle: TimerHandle): void {
  (globalThis as unknown as TimerHostLike).clearTimeout(handle);
}
