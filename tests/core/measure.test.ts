import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  measureInWindow,
  measureInWindowSync,
  measureRelativeTo,
  measureRelativeToSync,
  type MeasurableNodeLike,
} from "../../src/measure/index.js";

describe("./measure", () => {
  it("[M1] [M2] [M3] [M4] [M5] [P3] prefers Fabric sync, enforces matching-API guard on measureRelativeTo, and times out safely", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const fabricNode: MeasurableNodeLike = {
        getBoundingClientRect: () => ({ x: 100, y: 200, width: 80, height: 40 }),
      };
      const containerNode: MeasurableNodeLike = {
        getBoundingClientRect: () => ({ x: 20, y: 50, width: 300, height: 500 }),
      };

      assert.deepEqual(measureInWindowSync({ current: fabricNode }, { offset: { x: 5, y: -10 } }), {
        x: 105,
        y: 190,
        width: 80,
        height: 40,
      });

      assert.deepEqual(measureRelativeToSync({ current: fabricNode }, { current: containerNode }), {
        x: 80,
        y: 150,
        width: 80,
        height: 40,
        windowRect: { x: 100, y: 200, width: 80, height: 40 },
        containerRect: { x: 20, y: 50, width: 300, height: 500 },
      });

      // M4: mixed node (one Fabric sync, one callback-only) must use measureInWindow for BOTH
      let fabricCallbackCalled = 0;
      const mixedTarget: MeasurableNodeLike = {
        getBoundingClientRect: () => ({ x: 999, y: 999, width: 10, height: 10 }),
        measureInWindow: (cb) => {
          fabricCallbackCalled += 1;
          cb(60, 90, 40, 20);
        },
      };
      const legacyContainer: MeasurableNodeLike = {
        measureInWindow: (cb) => cb(10, 20, 200, 400),
      };
      const rel = await measureRelativeTo({ current: mixedTarget }, { current: legacyContainer });
      assert.equal(fabricCallbackCalled, 1);
      assert.equal(rel?.x, 50);
      assert.equal(rel?.y, 70);

      // M2 + M3: hanging callback resolves null after timeoutMs; invalid timeoutMs throws synchronously
      assert.throws(
        () => measureInWindow({ current: fabricNode }, { timeoutMs: 0 }),
        (err: unknown) => (err as { code?: string }).code === "INVALID_ARGUMENT",
      );

      const hangingNode: MeasurableNodeLike = { measureInWindow: () => {} };
      const p = measureInWindow({ current: hangingNode }, { timeoutMs: 250 });
      mock.timers.tick(250);
      assert.equal(await p, null);

      // M3 Non-finite Fabric rect returns null without falling back to measureInWindow
      let fallbackCalled = 0;
      const nanFabricNode: MeasurableNodeLike = {
        getBoundingClientRect: () => ({ x: Number.NaN, y: 0, width: 10, height: 10 }),
        measureInWindow: (cb) => {
          fallbackCalled += 1;
          cb(1, 2, 3, 4);
        },
      };
      assert.equal(await measureInWindow({ current: nanFabricNode }), null);
      assert.equal(fallbackCalled, 0);

      // M3 Ref cleared (unmounted) before callback fires resolves null
      let delayedCb: ((x: number, y: number, w: number, h: number) => void) | undefined;
      const unmountingNode: MeasurableNodeLike = {
        measureInWindow: (cb) => {
          delayedCb = cb;
        },
      };
      const dynamicRef: { current: MeasurableNodeLike | null } = { current: unmountingNode };
      const pUnmount = measureInWindow(dynamicRef);
      dynamicRef.current = null;
      delayedCb?.(10, 20, 30, 40);
      assert.equal(await pUnmount, null);

      // Missing measureInWindow on container short-circuits without invoking target measureInWindow
      let targetCalled = 0;
      const relMissing = await measureRelativeTo(
        {
          current: {
            measureInWindow: () => {
              targetCalled += 1;
            },
          },
        },
        { current: {} },
      );
      assert.equal(relMissing, null);
      assert.equal(targetCalled, 0);
    } finally {
      mock.timers.reset();
    }
  });
});
