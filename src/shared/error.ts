import type { RnFoundationErrorCode } from "../types/common.js";

const ERROR_BRAND = Symbol.for("@zealakit/rn-foundation/error-brand");

export class RnFoundationError extends Error {
  readonly code: RnFoundationErrorCode;
  readonly details?: unknown;

  constructor(
    code: RnFoundationErrorCode,
    message: string,
    options?: { cause?: unknown; details?: unknown } | undefined,
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = "RnFoundationError";
    this.code = code;
    if (options?.details !== undefined) {
      this.details = options.details;
    }
    Object.defineProperty(this, ERROR_BRAND, {
      value: true,
      enumerable: false,
      configurable: false,
      writable: false,
    });
  }

  static [Symbol.hasInstance](value: unknown): boolean {
    return isRnFoundationError(value);
  }
}

export function isRnFoundationError(value: unknown): value is RnFoundationError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (value as Record<symbol, unknown>)[ERROR_BRAND] === true;
}
