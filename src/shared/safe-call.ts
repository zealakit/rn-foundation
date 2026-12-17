import type { ErrorContext, ErrorHandler } from "../types/common.js";
import { devError } from "./env.js";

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

export function invokeSafe(
  fn: () => void,
  context: ErrorContext,
  onError?: ErrorHandler | undefined,
): void {
  try {
    fn();
  } catch (error) {
    if (typeof onError === "function") {
      try {
        onError(error, context);
      } catch (handlerError) {
        if (
          typeof __DEV__ === "boolean"
            ? __DEV__
            : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
              ? process.env.NODE_ENV !== "production"
              : false
        ) {
          devError(`${context.module}.${context.operation} onError threw`, handlerError);
        }
      }
      return;
    }
    if (
      typeof __DEV__ === "boolean"
        ? __DEV__
        : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
          ? process.env.NODE_ENV !== "production"
          : false
    ) {
      devError(`${context.module}.${context.operation} callback threw`, error);
    }
  }
}
