import { useCallback, useSyncExternalStore } from "react";
import { Dimensions } from "react-native";
import { DEFAULT_VIEWPORT_BREAKPOINTS, classifyViewport, validateBreakpoints } from "./classify.js";
import type { UseViewportClassOptions, ViewportSnapshot } from "./types.js";

function subscribeDimensions(listener: () => void): () => void {
  const sub = Dimensions.addEventListener("change", listener);
  return () => {
    sub.remove();
  };
}

export function useViewportClass(options?: UseViewportClassOptions | undefined): ViewportSnapshot {
  const medium = options?.breakpoints?.medium ?? DEFAULT_VIEWPORT_BREAKPOINTS.medium;
  const expanded = options?.breakpoints?.expanded ?? DEFAULT_VIEWPORT_BREAKPOINTS.expanded;

  validateBreakpoints({ medium, expanded });

  const getSnapshot = useCallback((): ViewportSnapshot => {
    const win = Dimensions.get("window");
    return classifyViewport(win, { medium, expanded });
  }, [medium, expanded]);

  return useSyncExternalStore(subscribeDimensions, getSnapshot, getSnapshot);
}
