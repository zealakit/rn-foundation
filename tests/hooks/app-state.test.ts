import assert from "node:assert/strict";
import { act } from "react";
import { beforeEach, describe, it } from "node:test";
import {
  useAppState,
  useAppStateTransition,
  type AppStateTransition,
} from "../../src/app-state/index.js";
import { __mockRn } from "../mocks/react-native.js";
import { renderHook } from "../helpers/render-hook.js";

describe("./app-state hooks", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[L1] [L2] [L3] [L4] [L5] suppresses iOS inactive flicker, detects background->inactive->active wake, and seeds initial inactive/extension", async () => {
    // L4 initial inactive seeds lastStableState = "unknown" -> initial active does not fire onForeground
    __mockRn.setCurrentAppStateSilent("inactive");
    let foregroundCalls = 0;
    let backgroundCalls = 0;
    const transitions: AppStateTransition[] = [];
    let transitionHookRenders = 0;

    const transHook = await renderHook(
      () => {
        transitionHookRenders += 1;
        return useAppStateTransition({
          onTransition: (t) => transitions.push(t),
          onForeground: () => {
            foregroundCalls += 1;
          },
          onBackground: () => {
            backgroundCalls += 1;
          },
        });
      },
      { strictMode: false },
    );

    assert.equal(transHook.result.current, undefined);
    const initialRenders = transitionHookRenders;

    __mockRn.setAppState("active");
    assert.equal(foregroundCalls, 0);
    assert.equal(transitions.at(-1)?.lastStableState, "unknown");
    assert.equal(transitions.at(-1)?.returnedFromBackground, false);

    // L2 iOS transient active -> inactive -> active does NOT fire onForeground
    __mockRn.setAppState("inactive");
    __mockRn.setAppState("active");
    assert.equal(foregroundCalls, 0);
    assert.equal(transitions.at(-1)?.becameActive, true);
    assert.equal(transitions.at(-1)?.returnedFromBackground, false);
    // L5 zero extra renders on transition hook
    assert.equal(transitionHookRenders, initialRenders);

    // L3 iOS wake background -> inactive -> active fires onForeground
    __mockRn.setAppState("background");
    assert.equal(backgroundCalls, 1);
    __mockRn.setAppState("inactive");
    __mockRn.setAppState("active");
    assert.equal(foregroundCalls, 1);
    assert.equal(transitions.at(-1)?.lastStableState, "background");
    assert.equal(transitions.at(-1)?.returnedFromBackground, true);

    await transHook.unmount();

    // L1 useAppState reads live AppState via useSyncExternalStore
    const stateHook = await renderHook(() => useAppState(), { strictMode: true });
    assert.equal(stateHook.result.current, "active");
    await act(async () => {
      __mockRn.setAppState("background");
    });
    assert.equal(stateHook.result.current, "background");
    await stateHook.unmount();

    // Direct background -> active & error routing for throwing callbacks
    __mockRn.reset();
    __mockRn.setCurrentAppStateSilent("background");
    const hookErrors: unknown[] = [];
    let directFore = 0;
    const errHook = await renderHook(() =>
      useAppStateTransition({
        onForeground: () => {
          directFore += 1;
          throw new Error("fg boom");
        },
        onError: (err) => hookErrors.push(err),
      }),
    );
    __mockRn.setAppState("active");
    assert.equal(directFore, 1);
    assert.equal(hookErrors.length, 1);
    await errHook.unmount();
  });
});
