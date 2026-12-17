import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { AppStateValue } from "./types.js";

function subscribeAppState(listener: () => void): () => void {
  const sub = AppState.addEventListener("change", listener);
  return () => {
    sub.remove();
  };
}

function getAppStateSnapshot(): AppStateValue {
  return AppState.currentState ?? "unknown";
}

export function useAppState(): AppStateValue {
  return useSyncExternalStore(subscribeAppState, getAppStateSnapshot, getAppStateSnapshot);
}
