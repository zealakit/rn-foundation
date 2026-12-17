import type { BridgeErrorCode } from "./bridge.js";

export type Cleanup = () => void;

export type RefObjectLike<T> = {
  readonly current: T | null;
};

export type ErrorContext = {
  readonly module: string;
  readonly operation: string;
};

export type ErrorHandler = (error: unknown, context: ErrorContext) => void;

export type RnFoundationErrorCode = BridgeErrorCode | "INVALID_ARGUMENT" | "MISSING_PROVIDER";
