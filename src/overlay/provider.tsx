import type * as React from "react";
import { createContext, createElement, useEffect, useRef } from "react";
import { devError, devWarn } from "../shared/env.js";
import { createOverlayStack, getOverlayStackLifecycle } from "./stack.js";
import type { OverlayProviderProps, OverlayStack } from "./types.js";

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

export const OverlayStackContext = createContext<OverlayStack | null>(null);

export function OverlayProvider({
  stack,
  active,
  onError,
  children,
}: OverlayProviderProps): React.JSX.Element {
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const internalStackRef = useRef<OverlayStack | null>(null);
  const warnedDualPropRef = useRef(false);

  let resolvedStack: OverlayStack;
  if (stack !== undefined) {
    resolvedStack = stack;
    if (active !== undefined && !warnedDualPropRef.current) {
      warnedDualPropRef.current = true;
      if (
        typeof __DEV__ === "boolean"
          ? __DEV__
          : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
            ? process.env.NODE_ENV !== "production"
            : false
      ) {
        devWarn(
          "<OverlayProvider> received both `stack` and `active` props; syncing `stack.setActive(active)`.",
        );
      }
    }
  } else {
    if (internalStackRef.current === null) {
      internalStackRef.current = createOverlayStack({
        active: active ?? true,
        onError: (err, ctx) => {
          if (typeof onErrorRef.current === "function") {
            onErrorRef.current(err, ctx);
            return;
          }
          if (
            typeof __DEV__ === "boolean"
              ? __DEV__
              : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
                ? process.env.NODE_ENV !== "production"
                : false
          ) {
            devError(`${ctx.module}.${ctx.operation} callback threw`, err);
          }
        },
      });
    }
    resolvedStack = internalStackRef.current;
  }

  const isExternal = stack !== undefined;

  useEffect(() => {
    if (isExternal) {
      if (active !== undefined) {
        resolvedStack.setActive(active);
      }
      return;
    }
    resolvedStack.setActive(active ?? true);
  }, [isExternal, resolvedStack, active]);

  useEffect(() => {
    if (isExternal) {
      return;
    }
    const lifecycle = getOverlayStackLifecycle(resolvedStack);
    lifecycle?.resume();
    return () => {
      lifecycle?.suspend();
    };
  }, [isExternal, resolvedStack]);

  return createElement(OverlayStackContext.Provider, { value: resolvedStack }, children);
}
