import { useCallback, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { RnFoundationError } from "../shared/error.js";
import { OverlayStackContext } from "./provider.js";
import type {
  OverlayEntryHandle,
  OverlayEntryOptions,
  OverlayStack,
  OverlayStackSnapshot,
} from "./types.js";

const INACTIVE_LAYER: { readonly isTopmost: boolean; readonly depth: number } = Object.freeze({
  isTopmost: false,
  depth: -1,
});

function noopSubscribe(): () => void {
  return () => {};
}

export function useOverlayStack(): OverlayStack {
  const stack = useContext(OverlayStackContext);
  if (stack === null) {
    throw new RnFoundationError(
      "MISSING_PROVIDER",
      "useOverlayStack must be called inside <OverlayProvider>.",
    );
  }
  return stack;
}

export function useOverlaySnapshot(): OverlayStackSnapshot {
  const stack = useOverlayStack();
  return useSyncExternalStore(stack.subscribe, stack.getSnapshot, stack.getSnapshot);
}

export function useOverlayLayer(
  options: OverlayEntryOptions & { readonly active?: boolean | undefined },
): {
  readonly isTopmost: boolean;
  readonly depth: number;
} {
  const stack = useOverlayStack();
  const isActive = options.active ?? true;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const handleRef = useRef<OverlayEntryHandle | null>(null);
  const justRegisteredRef = useRef(false);
  const cachedRef = useRef<{ readonly isTopmost: boolean; readonly depth: number }>(INACTIVE_LAYER);

  const getLayerSnapshot = useCallback((): {
    readonly isTopmost: boolean;
    readonly depth: number;
  } => {
    const handle = handleRef.current;
    if (!isActive || handle === null) {
      return INACTIVE_LAYER;
    }
    const snap = stack.getSnapshot();
    const id = handle.id;
    let depth = -1;
    for (let i = 0; i < snap.entries.length; i += 1) {
      const entry = snap.entries[i];
      if (entry && entry.id === id) {
        depth = entry.depth;
        break;
      }
    }
    if (depth === -1) {
      return INACTIVE_LAYER;
    }
    const isTopmost = depth === snap.entries.length - 1;
    const prev = cachedRef.current;
    if (prev.depth === depth && prev.isTopmost === isTopmost) {
      return prev;
    }
    const next = { isTopmost, depth };
    cachedRef.current = next;
    return next;
  }, [stack, isActive]);

  const subscribe = isActive ? stack.subscribe : noopSubscribe;
  const layerState = useSyncExternalStore(subscribe, getLayerSnapshot, getLayerSnapshot);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    const current = optionsRef.current;
    const handle = stack.register({
      label: current.label,
      modal: current.modal ?? false,
      backPolicy: current.backPolicy ?? "dismiss",
      onRequestDismiss: () => {
        optionsRef.current.onRequestDismiss?.();
      },
    });
    handleRef.current = handle;
    justRegisteredRef.current = true;
    return () => {
      handleRef.current = null;
      cachedRef.current = INACTIVE_LAYER;
      handle.release();
    };
  }, [stack, isActive]);

  useEffect(() => {
    if (!isActive || handleRef.current === null) {
      return;
    }
    if (justRegisteredRef.current) {
      justRegisteredRef.current = false;
      return;
    }
    handleRef.current.update({
      label: options.label,
      modal: options.modal ?? false,
      backPolicy: options.backPolicy ?? "dismiss",
    });
  }, [isActive, options.label, options.modal, options.backPolicy]);

  return layerState;
}
