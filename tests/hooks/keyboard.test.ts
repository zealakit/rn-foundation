import assert from "node:assert/strict";
import { act } from "react";
import { beforeEach, describe, it } from "node:test";
import { useKeyboard } from "../../src/keyboard/index.js";
import { __mockRn } from "../mocks/react-native.js";
import { renderHook } from "../helpers/render-hook.js";

describe("./keyboard useKeyboard", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[K1] [K2] [K3] [K4] [K5] seeds state, handles enabled: false, clamps values, tracks iOS/Android events, and reconciles", async () => {
    __mockRn.setPlatformOS("ios");
    __mockRn.setKeyboardState(true, undefined);

    const { result, rerender, unmount } = await renderHook(
      (props: { enabled: boolean }) => useKeyboard({ enabled: props.enabled }),
      { initialProps: { enabled: true }, strictMode: true },
    );

    // K1 fallback when isVisible() is true & metrics() is undefined
    assert.deepEqual(result.current, {
      visible: true,
      phase: "shown",
      height: 0,
      coordinates: null,
      duration: null,
      easing: null,
    });

    // K2 + K3 iOS willShow / didShow / willHide / didHide / willChangeFrame
    await act(async () => {
      __mockRn.emitKeyboard("keyboardWillShow", {
        endCoordinates: { height: 320, width: 390, screenX: 0, screenY: 524 },
        duration: 250,
        easing: "keyboard",
      });
    });
    assert.equal(result.current.visible, true);
    assert.equal(result.current.phase, "showing");
    assert.equal(result.current.height, 320);

    await act(async () => {
      __mockRn.emitKeyboard("keyboardDidShow", {
        endCoordinates: { height: 336, width: 390, screenX: 0, screenY: 508 },
      });
    });
    assert.equal(result.current.phase, "shown");
    assert.equal(result.current.height, 336);
    assert.equal(result.current.duration, 250);

    // Dimensions change preserves duration/easing when height & coords match
    await act(async () => {
      __mockRn.setKeyboardState(true, { height: 336, width: 390, screenX: 0, screenY: 508 });
      __mockRn.setWindowDimensions(390, 844);
    });
    assert.equal(result.current.duration, 250);
    assert.equal(result.current.easing, "keyboard");

    await act(async () => {
      __mockRn.emitKeyboard("keyboardWillChangeFrame", {
        endCoordinates: { height: 280, width: 390, screenX: 0, screenY: 564 },
        duration: 150,
        easing: "easeInEaseOut",
      });
    });
    assert.equal(result.current.height, 280);
    assert.equal(result.current.phase, "shown");

    await act(async () => {
      __mockRn.emitKeyboard("keyboardWillHide", {
        endCoordinates: { height: -10, width: 390, screenX: 0, screenY: 844 },
        duration: 200,
        easing: "keyboard",
      });
    });
    assert.equal(result.current.visible, false);
    assert.equal(result.current.phase, "hiding");
    assert.equal(result.current.height, 0);
    assert.equal(result.current.coordinates?.height, 0);

    // K4 AppState active reconciliation
    await act(async () => {
      __mockRn.setKeyboardState(false, undefined);
      __mockRn.setAppState("active");
    });
    assert.equal(result.current.phase, "hidden");

    // K1 enabled: false removes all listeners and resets to constant hidden snapshot
    await rerender({ enabled: false });
    assert.equal(__mockRn.getKeyboardListenerCount(), 0);
    assert.equal(result.current.visible, false);

    await unmount();

    // Android keyboardDidShow / keyboardDidHide
    __mockRn.reset();
    __mockRn.setPlatformOS("android");
    const androidHook = await renderHook(() => useKeyboard());
    await act(async () => {
      __mockRn.emitKeyboard("keyboardDidShow", {
        endCoordinates: { height: 290, width: 412, screenX: 0, screenY: 600 },
      });
    });
    assert.equal(androidHook.result.current.visible, true);
    assert.equal(androidHook.result.current.phase, "shown");
    assert.equal(androidHook.result.current.height, 290);
    await act(async () => {
      __mockRn.emitKeyboard("keyboardDidHide", {});
    });
    assert.equal(androidHook.result.current.visible, false);
    assert.equal(androidHook.result.current.phase, "hidden");
    await androidHook.unmount();
  });
});
