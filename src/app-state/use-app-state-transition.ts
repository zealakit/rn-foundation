import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { invokeSafe } from "../shared/safe-call.js";
import type { AppStateValue, StableAppStateValue, UseAppStateTransitionOptions } from "./types.js";

function toInitialStableState(state: AppStateValue): StableAppStateValue {
  return state === "active" || state === "background" ? state : "unknown";
}

export function useAppStateTransition(options: UseAppStateTransitionOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    let previous: AppStateValue = AppState.currentState ?? "unknown";
    let lastStableState: StableAppStateValue = toInitialStableState(previous);

    const sub = AppState.addEventListener("change", (current: AppStateValue) => {
      const prevState = previous;
      const prevStable = lastStableState;
      const returnedFromBackground = prevStable === "background" && current === "active";
      const enteredBackground = prevState !== "background" && current === "background";
      const becameActive = prevState !== "active" && current === "active";
      const becameInactive = prevState === "active" && current === "inactive";

      previous = current;
      if (current === "active" || current === "background" || current === "unknown") {
        lastStableState = current;
      }

      const { onTransition, onForeground, onBackground, onError } = optionsRef.current;

      if (typeof onTransition === "function") {
        const transition = {
          previous: prevState,
          current,
          lastStableState: prevStable,
          returnedFromBackground,
          enteredBackground,
          becameActive,
          becameInactive,
        };
        invokeSafe(
          () => {
            onTransition(transition);
          },
          { module: "app-state", operation: "onTransition" },
          onError,
        );
      }

      if (returnedFromBackground && typeof onForeground === "function") {
        invokeSafe(onForeground, { module: "app-state", operation: "onForeground" }, onError);
      }

      if (enteredBackground && typeof onBackground === "function") {
        invokeSafe(onBackground, { module: "app-state", operation: "onBackground" }, onError);
      }
    });

    return () => {
      sub.remove();
    };
  }, []);
}
