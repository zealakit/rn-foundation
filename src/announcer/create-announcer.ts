import { AccessibilityInfo, AppState, Platform } from "react-native";
import { RnFoundationError } from "../shared/error.js";
import { invokeSafe } from "../shared/safe-call.js";
import { cancelTimeout, scheduleTimeout, type TimerHandle } from "../shared/timers.js";
import type { AnnounceOptions, AnnouncerHandle } from "./types.js";

type AnnouncerLifecycle = {
  suspend(): void;
  resume(): void;
};

const internalLifecycles = new WeakMap<AnnouncerHandle, AnnouncerLifecycle>();

export function getAnnouncerLifecycle(handle: AnnouncerHandle): AnnouncerLifecycle | undefined {
  return internalLifecycles.get(handle);
}

function dispatchAnnouncement(message: string, queue: boolean): void {
  if (
    Platform.OS === "ios" &&
    typeof AccessibilityInfo.announceForAccessibilityWithOptions === "function"
  ) {
    AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue });
    return;
  }
  AccessibilityInfo.announceForAccessibility(message);
}

export function createAnnouncer(): AnnouncerHandle {
  let pendingTimer: TimerHandle | null = null;
  let appStateSub: { remove(): void } | null = null;
  let disposed = false;

  function detachAppState(): void {
    if (appStateSub !== null) {
      appStateSub.remove();
      appStateSub = null;
    }
  }

  function cancelPending(): void {
    if (pendingTimer !== null) {
      cancelTimeout(pendingTimer);
      pendingTimer = null;
    }
    detachAppState();
  }

  function ensureAppStateListener(): void {
    if (appStateSub !== null) return;
    appStateSub = AppState.addEventListener("change", (nextState: string) => {
      if (nextState !== "active") {
        cancelPending();
      }
    });
  }

  function announce(message: string, options?: AnnounceOptions | undefined): void {
    const delayMs = options?.delayMs ?? 0;
    if (typeof delayMs !== "number" || !Number.isFinite(delayMs) || delayMs < 0) {
      throw new RnFoundationError(
        "INVALID_ARGUMENT",
        `delayMs must be a finite number >= 0; received ${String(options?.delayMs)}.`,
      );
    }

    if (disposed) {
      return;
    }
    if (typeof message !== "string" || message.trim().length === 0) {
      return;
    }

    if (AppState.currentState !== "active") {
      cancelPending();
      return;
    }

    const queue = options?.queue ?? true;
    if (delayMs === 0) {
      cancelPending();
      dispatchAnnouncement(message, queue);
      return;
    }

    if (pendingTimer !== null) {
      cancelTimeout(pendingTimer);
      pendingTimer = null;
    }

    ensureAppStateListener();
    pendingTimer = scheduleTimeout(() => {
      pendingTimer = null;
      detachAppState();
      if (disposed || AppState.currentState !== "active") {
        return;
      }
      invokeSafe(
        () => {
          dispatchAnnouncement(message, queue);
        },
        { module: "announcer", operation: "announce" },
      );
    }, delayMs);
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    cancelPending();
  }

  const handle: AnnouncerHandle = {
    announce,
    cancelPending,
    dispose,
  };

  internalLifecycles.set(handle, {
    suspend() {
      if (disposed) return;
      cancelPending();
    },
    resume() {
      // No-op: suspend only clears in-flight timers for StrictMode remounts.
    },
  });

  return handle;
}
