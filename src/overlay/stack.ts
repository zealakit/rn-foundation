import { BackHandler } from "react-native";
import { devWarn } from "../shared/env.js";
import { createOverlayEntryId } from "../shared/id.js";
import { invokeSafe } from "../shared/safe-call.js";
import type { Cleanup } from "../types/common.js";
import type {
  BackPolicy,
  OverlayEntryHandle,
  OverlayEntryOptions,
  OverlaySnapshotEntry,
  OverlayStack,
  OverlayStackOptions,
  OverlayStackSnapshot,
} from "./types.js";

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

type InternalEntry = {
  readonly id: string;
  label: string | undefined;
  modal: boolean;
  backPolicy: BackPolicy;
  onRequestDismiss: (() => void) | undefined;
};

type OverlayStackLifecycle = {
  suspend(): void;
  resume(): void;
};

const internalLifecycles = new WeakMap<OverlayStack, OverlayStackLifecycle>();

export function getOverlayStackLifecycle(stack: OverlayStack): OverlayStackLifecycle | undefined {
  return internalLifecycles.get(stack);
}

const INERT_HANDLE: OverlayEntryHandle = {
  id: "",
  update() {},
  release() {},
};

export function createOverlayStack(options?: OverlayStackOptions | undefined): OverlayStack {
  let entries: InternalEntry[] = [];
  let interceptingCount = 0;
  let active = options?.active ?? true;
  let suspended = false;
  let disposed = false;
  let backSubscription: { remove(): void } | null = null;
  const subscribers = new Set<() => void>();

  function buildSnapshot(): OverlayStackSnapshot {
    const snapshotEntries: OverlaySnapshotEntry[] = [];
    let hasModalOverlay = false;
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]!;
      if (entry.modal) {
        hasModalOverlay = true;
      }
      snapshotEntries.push({
        id: entry.id,
        ...(entry.label !== undefined ? { label: entry.label } : {}),
        modal: entry.modal,
        backPolicy: entry.backPolicy,
        depth: i,
      });
    }
    return {
      entries: snapshotEntries,
      active,
      hasActiveOverlay: snapshotEntries.length > 0,
      hasModalOverlay,
      isInterceptingBack: active && !suspended && interceptingCount > 0,
    };
  }

  let snapshot: OverlayStackSnapshot = buildSnapshot();

  function notify(): void {
    snapshot = buildSnapshot();
    if (subscribers.size === 0) {
      return;
    }
    if (subscribers.size === 1) {
      for (const listener of subscribers) {
        invokeSafe(listener, { module: "overlay", operation: "subscribe" }, options?.onError);
      }
      return;
    }
    for (const listener of Array.from(subscribers)) {
      invokeSafe(listener, { module: "overlay", operation: "subscribe" }, options?.onError);
    }
  }

  function detachBackHandler(): void {
    if (backSubscription !== null) {
      backSubscription.remove();
      backSubscription = null;
    }
  }

  function syncBackHandler(forceReattach = false): void {
    const shouldIntercept = active && !suspended && !disposed && interceptingCount > 0;
    if (!shouldIntercept) {
      detachBackHandler();
      return;
    }
    if (backSubscription === null) {
      backSubscription = BackHandler.addEventListener("hardwareBackPress", handleBackPress);
      return;
    }
    if (forceReattach) {
      detachBackHandler();
      backSubscription = BackHandler.addEventListener("hardwareBackPress", handleBackPress);
    }
  }

  function handleBackPress(): boolean {
    if (!active || suspended || disposed) {
      return false;
    }
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      const entry = entries[i];
      if (!entry || entry.backPolicy === "passthrough") {
        continue;
      }
      if (entry.backPolicy === "block") {
        return true;
      }
      const onDismiss = entry.onRequestDismiss;
      if (typeof onDismiss === "function") {
        invokeSafe(
          onDismiss,
          { module: "overlay", operation: "onRequestDismiss" },
          options?.onError,
        );
      }
      return true;
    }
    return false;
  }

  function register(entryOptions?: OverlayEntryOptions | undefined): OverlayEntryHandle {
    if (disposed) {
      if (
        typeof __DEV__ === "boolean"
          ? __DEV__
          : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
            ? process.env.NODE_ENV !== "production"
            : false
      ) {
        devWarn("OverlayStack.register() called after dispose(); returning inert handle.");
      }
      return INERT_HANDLE;
    }

    const id = createOverlayEntryId();
    const backPolicy = entryOptions?.backPolicy ?? "dismiss";
    const entry: InternalEntry = {
      id,
      label: entryOptions?.label,
      modal: entryOptions?.modal ?? false,
      backPolicy,
      onRequestDismiss: entryOptions?.onRequestDismiss,
    };

    entries.push(entry);
    const isIntercepting = backPolicy !== "passthrough";
    if (isIntercepting) {
      interceptingCount += 1;
    }
    syncBackHandler(isIntercepting);
    notify();

    let released = false;
    return {
      id,
      update(partial) {
        if (released || disposed) return;
        const prevIntercepting = entry.backPolicy !== "passthrough";
        let snapshotChanged = false;

        if ("label" in partial && partial.label !== entry.label) {
          entry.label = partial.label;
          snapshotChanged = true;
        }
        if ("modal" in partial) {
          const nextModal = partial.modal ?? false;
          if (nextModal !== entry.modal) {
            entry.modal = nextModal;
            snapshotChanged = true;
          }
        }
        if ("backPolicy" in partial) {
          const nextPolicy = partial.backPolicy ?? "dismiss";
          if (nextPolicy !== entry.backPolicy) {
            entry.backPolicy = nextPolicy;
            snapshotChanged = true;
          }
        }
        if ("onRequestDismiss" in partial) {
          entry.onRequestDismiss = partial.onRequestDismiss;
        }

        const nextIntercepting = entry.backPolicy !== "passthrough";
        if (prevIntercepting !== nextIntercepting) {
          interceptingCount += nextIntercepting ? 1 : -1;
          syncBackHandler(nextIntercepting);
        }
        if (snapshotChanged) {
          notify();
        }
      },
      release() {
        if (released) {
          if (
            typeof __DEV__ === "boolean"
              ? __DEV__
              : typeof process !== "undefined" && typeof process.env?.NODE_ENV === "string"
                ? process.env.NODE_ENV !== "production"
                : false
          ) {
            devWarn(`OverlayEntryHandle.release() called more than once for "${id}".`);
          }
          return;
        }
        released = true;
        if (disposed) return;
        const idx = entries.findIndex((item) => item.id === id);
        if (idx !== -1) {
          const removed = entries[idx]!;
          if (removed.backPolicy !== "passthrough") {
            interceptingCount -= 1;
          }
          entries.splice(idx, 1);
          syncBackHandler(false);
          notify();
        }
      },
    };
  }

  function setActive(nextActive: boolean): void {
    if (disposed || active === nextActive) {
      return;
    }
    active = nextActive;
    syncBackHandler(false);
    notify();
  }

  function subscribe(listener: () => void): Cleanup {
    if (disposed) {
      return () => {};
    }
    subscribers.add(listener);
    let unsubscribed = false;
    return () => {
      if (unsubscribed) return;
      unsubscribed = true;
      subscribers.delete(listener);
    };
  }

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    suspended = false;
    detachBackHandler();
    entries = [];
    interceptingCount = 0;
    subscribers.clear();
    snapshot = buildSnapshot();
  }

  const stack: OverlayStack = {
    register,
    setActive,
    handleBackPress,
    getSnapshot: () => snapshot,
    subscribe,
    dispose,
  };

  internalLifecycles.set(stack, {
    suspend() {
      if (disposed || suspended) return;
      suspended = true;
      detachBackHandler();
      if (active && interceptingCount > 0) {
        notify();
      }
    },
    resume() {
      if (disposed || !suspended) return;
      suspended = false;
      syncBackHandler(false);
      if (active && interceptingCount > 0) {
        notify();
      }
    },
  });

  return stack;
}
