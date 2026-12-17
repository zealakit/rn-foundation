import { useEffect, useState } from "react";
import { AppState, Dimensions, Keyboard, Platform } from "react-native";
import type {
  KeyboardCoordinates,
  KeyboardPhase,
  KeyboardState,
  UseKeyboardOptions,
} from "./types.js";

const HIDDEN_KEYBOARD_STATE: KeyboardState = {
  visible: false,
  phase: "hidden",
  height: 0,
  coordinates: null,
  duration: null,
  easing: null,
};

type RawCoordinates = {
  readonly height?: unknown;
  readonly width?: unknown;
  readonly screenX?: unknown;
  readonly screenY?: unknown;
};

type RawKeyboardEvent = {
  readonly endCoordinates?: RawCoordinates | undefined;
  readonly duration?: unknown;
  readonly easing?: unknown;
};

function clampNonNegative(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function normalizeCoordinates(raw: RawCoordinates | undefined): KeyboardCoordinates | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  return {
    height: clampNonNegative(raw.height),
    width: clampNonNegative(raw.width),
    screenX: clampNonNegative(raw.screenX),
    screenY: clampNonNegative(raw.screenY),
  };
}

function areCoordinatesEqual(
  a: KeyboardCoordinates | null,
  b: KeyboardCoordinates | null,
): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return (
    a.height === b.height &&
    a.width === b.width &&
    a.screenX === b.screenX &&
    a.screenY === b.screenY
  );
}

function areStatesEqual(a: KeyboardState, b: KeyboardState): boolean {
  return (
    a.visible === b.visible &&
    a.phase === b.phase &&
    a.height === b.height &&
    a.duration === b.duration &&
    a.easing === b.easing &&
    areCoordinatesEqual(a.coordinates, b.coordinates)
  );
}

function readSeedState(): KeyboardState {
  const isVisible =
    typeof Keyboard.isVisible === "function" ? Keyboard.isVisible() === true : false;
  if (!isVisible) {
    return HIDDEN_KEYBOARD_STATE;
  }
  const metrics = typeof Keyboard.metrics === "function" ? Keyboard.metrics() : undefined;
  if (metrics === null || metrics === undefined) {
    return {
      visible: true,
      phase: "shown",
      height: 0,
      coordinates: null,
      duration: null,
      easing: null,
    };
  }
  const coords = normalizeCoordinates(metrics as RawCoordinates);
  return {
    visible: true,
    phase: "shown",
    height: coords?.height ?? 0,
    coordinates: coords,
    duration: null,
    easing: null,
  };
}

function reconcileSeedState(prev: KeyboardState): KeyboardState {
  const next = readSeedState();
  if (
    prev.visible &&
    next.visible &&
    prev.height === next.height &&
    areCoordinatesEqual(prev.coordinates, next.coordinates) &&
    (prev.duration !== null || prev.easing !== null)
  ) {
    return {
      visible: next.visible,
      phase: next.phase,
      height: next.height,
      coordinates: next.coordinates,
      duration: prev.duration,
      easing: prev.easing,
    };
  }
  return next;
}

export function useKeyboard(options?: UseKeyboardOptions | undefined): KeyboardState {
  const enabled = options?.enabled ?? true;
  const [state, setState] = useState<KeyboardState>(() =>
    enabled ? readSeedState() : HIDDEN_KEYBOARD_STATE,
  );

  useEffect(() => {
    if (!enabled) {
      setState((prev) =>
        areStatesEqual(prev, HIDDEN_KEYBOARD_STATE) ? prev : HIDDEN_KEYBOARD_STATE,
      );
      return;
    }

    const updateIfChanged = (next: KeyboardState | ((prev: KeyboardState) => KeyboardState)) => {
      setState((prev) => {
        const resolved = typeof next === "function" ? next(prev) : next;
        return areStatesEqual(prev, resolved) ? prev : resolved;
      });
    };

    updateIfChanged(readSeedState());

    const subs: Array<{ remove(): void }> = [];

    if (Platform.OS === "ios") {
      subs.push(
        Keyboard.addListener("keyboardWillShow", (rawEvent: unknown) => {
          const ev = (rawEvent ?? {}) as RawKeyboardEvent;
          const coordinates = normalizeCoordinates(ev.endCoordinates);
          const height = coordinates?.height ?? 0;
          updateIfChanged({
            visible: true,
            phase: "showing",
            height,
            coordinates,
            duration:
              typeof ev.duration === "number" && Number.isFinite(ev.duration)
                ? clampNonNegative(ev.duration)
                : null,
            easing: typeof ev.easing === "string" ? ev.easing : null,
          });
        }),
      );

      subs.push(
        Keyboard.addListener("keyboardDidShow", (rawEvent: unknown) => {
          const ev = (rawEvent ?? {}) as RawKeyboardEvent;
          const coordinates = normalizeCoordinates(ev.endCoordinates);
          updateIfChanged((prev) => ({
            visible: true,
            phase: "shown",
            height: coordinates ? coordinates.height : prev.height,
            coordinates: coordinates ?? prev.coordinates,
            duration:
              typeof ev.duration === "number" && Number.isFinite(ev.duration)
                ? clampNonNegative(ev.duration)
                : prev.duration,
            easing: typeof ev.easing === "string" ? ev.easing : prev.easing,
          }));
        }),
      );

      subs.push(
        Keyboard.addListener("keyboardWillHide", (rawEvent: unknown) => {
          const ev = (rawEvent ?? {}) as RawKeyboardEvent;
          const coordinates = normalizeCoordinates(ev.endCoordinates);
          updateIfChanged({
            visible: false,
            phase: "hiding",
            height: 0,
            coordinates,
            duration:
              typeof ev.duration === "number" && Number.isFinite(ev.duration)
                ? clampNonNegative(ev.duration)
                : null,
            easing: typeof ev.easing === "string" ? ev.easing : null,
          });
        }),
      );

      subs.push(
        Keyboard.addListener("keyboardDidHide", () => {
          updateIfChanged(HIDDEN_KEYBOARD_STATE);
        }),
      );

      subs.push(
        Keyboard.addListener("keyboardWillChangeFrame", (rawEvent: unknown) => {
          const ev = (rawEvent ?? {}) as RawKeyboardEvent;
          const coordinates = normalizeCoordinates(ev.endCoordinates);
          const height = coordinates?.height ?? 0;
          updateIfChanged((prev) => {
            const phase: KeyboardPhase =
              height > 0
                ? prev.phase === "showing"
                  ? "showing"
                  : "shown"
                : prev.phase === "hiding"
                  ? "hiding"
                  : "hidden";
            return {
              visible: height > 0,
              phase,
              height,
              coordinates,
              duration:
                typeof ev.duration === "number" && Number.isFinite(ev.duration)
                  ? clampNonNegative(ev.duration)
                  : null,
              easing: typeof ev.easing === "string" ? ev.easing : null,
            };
          });
        }),
      );
    } else {
      subs.push(
        Keyboard.addListener("keyboardDidShow", (rawEvent: unknown) => {
          const ev = (rawEvent ?? {}) as RawKeyboardEvent;
          const coordinates = normalizeCoordinates(ev.endCoordinates);
          updateIfChanged({
            visible: true,
            phase: "shown",
            height: coordinates?.height ?? 0,
            coordinates,
            duration: null,
            easing: null,
          });
        }),
      );

      subs.push(
        Keyboard.addListener("keyboardDidHide", () => {
          updateIfChanged(HIDDEN_KEYBOARD_STATE);
        }),
      );
    }

    subs.push(
      AppState.addEventListener("change", (nextState: string) => {
        if (nextState === "active" && typeof Keyboard.isVisible === "function") {
          updateIfChanged(reconcileSeedState);
        }
      }),
    );

    subs.push(
      Dimensions.addEventListener("change", () => {
        if (typeof Keyboard.isVisible === "function") {
          updateIfChanged(reconcileSeedState);
        }
      }),
    );

    return () => {
      for (const sub of subs) {
        sub.remove();
      }
    };
  }, [enabled]);

  return enabled ? state : HIDDEN_KEYBOARD_STATE;
}
