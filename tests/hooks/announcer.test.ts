import assert from "node:assert/strict";
import { act } from "react";
import { beforeEach, describe, it, mock } from "node:test";
import { useAnnouncer, useScreenReaderEnabled } from "../../src/announcer/index.js";
import { __mockRn } from "../mocks/react-native.js";
import { renderHook } from "../helpers/render-hook.js";

describe("./announcer React hooks", () => {
  beforeEach(() => {
    __mockRn.reset();
  });

  it("[N4] [N5] keeps useAnnouncer facade alive across StrictMode, cancels timers on unmount, and prevents screenReaderChanged race", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const ann = await renderHook(() => useAnnouncer(), { strictMode: true });
      ann.result.current.announce("Ready");
      assert.deepEqual(__mockRn.getAnnouncements(), [{ message: "Ready", queue: true }]);

      // Delayed announcement is cancelled on unmount
      __mockRn.clearAnnouncements();
      ann.result.current.announce("Late", { delayMs: 100 });
      await ann.unmount();
      mock.timers.tick(150);
      assert.equal(__mockRn.getAnnouncements().length, 0);
    } finally {
      mock.timers.reset();
    }

    // N5 rejection caught without throwing or logging
    __mockRn.setScreenReaderReject(new Error("platform unavailable"));
    const sr = await renderHook(() => useScreenReaderEnabled(), { strictMode: true });
    assert.equal(sr.result.current, false);

    await act(async () => {
      __mockRn.emitScreenReaderChanged(true);
    });
    assert.equal(sr.result.current, true);
    await sr.unmount();

    // Slow initial isScreenReaderEnabled() must not overwrite an earlier screenReaderChanged event
    __mockRn.reset();
    let resolveInitial!: (value: boolean) => void;
    __mockRn.setScreenReaderAsync(
      () =>
        new Promise<boolean>((resolve) => {
          resolveInitial = resolve;
        }),
    );
    const raceSr = await renderHook(() => useScreenReaderEnabled(), { strictMode: false });
    await act(async () => {
      __mockRn.emitScreenReaderChanged(true);
    });
    assert.equal(raceSr.result.current, true);
    await act(async () => {
      resolveInitial(false);
    });
    assert.equal(raceSr.result.current, true);
    await raceSr.unmount();
  });
});
