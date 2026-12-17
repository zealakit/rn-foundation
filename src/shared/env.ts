declare const __DEV__: boolean | undefined;
declare const process:
  | {
      readonly env?:
        | {
            readonly NODE_ENV?: string | undefined;
          }
        | undefined;
    }
  | undefined;

type ConsoleHostLike = {
  readonly console?:
    | {
        readonly warn?: ((...args: readonly unknown[]) => void) | undefined;
        readonly error?: ((...args: readonly unknown[]) => void) | undefined;
      }
    | undefined;
};

export function isDev(): boolean {
  return typeof __DEV__ === "boolean"
    ? __DEV__
    : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
      ? process.env.NODE_ENV !== "production"
      : false;
}

export function devWarn(message: string): void {
  if (
    typeof __DEV__ === "boolean"
      ? __DEV__
      : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
        ? process.env.NODE_ENV !== "production"
        : false
  ) {
    (globalThis as ConsoleHostLike).console?.warn?.(`[@zealakit/rn-foundation] ${message}`);
  }
}

export function devError(message: string, error?: unknown): void {
  if (
    typeof __DEV__ === "boolean"
      ? __DEV__
      : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
        ? process.env.NODE_ENV !== "production"
        : false
  ) {
    (globalThis as ConsoleHostLike).console?.error?.(`[@zealakit/rn-foundation] ${message}`, error);
  }
}
