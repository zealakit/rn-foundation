import { useEffect, useRef } from "react";
import type { RefObjectLike } from "../types/common.js";
import {
  measureInWindowInternal,
  measureInWindowSync,
  measureRelativeToInternal,
  measureRelativeToSync,
  type MeasureCancelRegistrar,
} from "./measure.js";
import type {
  MeasurableNodeLike,
  MeasurableRef,
  MeasureOptions,
  Offset2D,
  RelativeRect,
  WindowRect,
} from "./types.js";

export function useMeasure<T extends MeasurableNodeLike = MeasurableNodeLike>(): {
  readonly ref: MeasurableRef<T>;
  measure(options?: MeasureOptions | undefined): Promise<WindowRect | null>;
  measureRelativeTo(
    containerRef: RefObjectLike<MeasurableNodeLike>,
    options?: MeasureOptions | undefined,
  ): Promise<RelativeRect | null>;
  measureSync(options?: { readonly offset?: Offset2D | undefined } | undefined): WindowRect | null;
  measureRelativeToSync(
    containerRef: RefObjectLike<MeasurableNodeLike>,
    options?: { readonly offset?: Offset2D | undefined } | undefined,
  ): RelativeRect | null;
} {
  const nodeRef = useRef<T | null>(null);
  const isMountedRef = useRef(true);
  const seqRef = useRef(0);
  const activeCancelsRef = useRef(new Set<() => void>());
  const apiRef = useRef<{
    readonly ref: MeasurableRef<T>;
    measure(options?: MeasureOptions | undefined): Promise<WindowRect | null>;
    measureRelativeTo(
      containerRef: RefObjectLike<MeasurableNodeLike>,
      options?: MeasureOptions | undefined,
    ): Promise<RelativeRect | null>;
    measureSync(
      options?: { readonly offset?: Offset2D | undefined } | undefined,
    ): WindowRect | null;
    measureRelativeToSync(
      containerRef: RefObjectLike<MeasurableNodeLike>,
      options?: { readonly offset?: Offset2D | undefined } | undefined,
    ): RelativeRect | null;
  } | null>(null);

  if (apiRef.current === null) {
    const cancelAllPending = () => {
      if (activeCancelsRef.current.size === 0) return;
      for (const cancel of Array.from(activeCancelsRef.current)) {
        cancel();
      }
      activeCancelsRef.current.clear();
    };

    const registerCancel: MeasureCancelRegistrar = (cancel) => {
      activeCancelsRef.current.add(cancel);
      return () => {
        activeCancelsRef.current.delete(cancel);
      };
    };

    const callbackRef = ((node: T | null) => {
      nodeRef.current = node;
    }) as ((node: T | null) => void) & { current: T | null };

    Object.defineProperty(callbackRef, "current", {
      get: () => nodeRef.current,
      enumerable: true,
    });

    const ref = callbackRef as MeasurableRef<T>;

    apiRef.current = {
      ref,
      measure(options) {
        seqRef.current += 1;
        const token = seqRef.current;
        cancelAllPending();
        return measureInWindowInternal(
          ref,
          options,
          () => !isMountedRef.current || seqRef.current !== token,
          registerCancel,
        );
      },
      measureRelativeTo(containerRef, options) {
        seqRef.current += 1;
        const token = seqRef.current;
        cancelAllPending();
        return measureRelativeToInternal(
          ref,
          containerRef,
          options,
          () => !isMountedRef.current || seqRef.current !== token,
          registerCancel,
        );
      },
      measureSync(options) {
        return measureInWindowSync(ref, options);
      },
      measureRelativeToSync(containerRef, options) {
        return measureRelativeToSync(ref, containerRef, options);
      },
    };
  }

  useEffect(() => {
    isMountedRef.current = true;
    const activeCancels = activeCancelsRef.current;
    return () => {
      isMountedRef.current = false;
      seqRef.current += 1;
      for (const cancel of Array.from(activeCancels)) {
        cancel();
      }
      activeCancels.clear();
    };
  }, []);

  return apiRef.current;
}
