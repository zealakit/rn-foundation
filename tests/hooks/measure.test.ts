import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { useMeasure, type MeasurableNodeLike } from "../../src/measure/index.js";
import { renderHook } from "../helpers/render-hook.js";

describe("./measure useMeasure", () => {
  it("[M6] shares one sequence token across measure/measureRelativeTo, resets mount flag on StrictMode remount, and cancels pending timers", async () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const { result, unmount } = await renderHook(() => useMeasure(), { strictMode: true });

      const pendingCallbacks: Array<(x: number, y: number, w: number, h: number) => void> = [];
      const node: MeasurableNodeLike = {
        measureInWindow: (cb) => {
          pendingCallbacks.push(cb);
        },
      };
      const container: MeasurableNodeLike = {
        measureInWindow: (cb) => cb(0, 0, 300, 600),
      };

      result.current.ref(node);

      // Overlapping calls: 1st superseded and resolved null immediately
      const p1 = result.current.measure({ timeoutMs: 500 });
      const p2 = result.current.measureRelativeTo({ current: container });
      pendingCallbacks[1]?.(50, 60, 30, 40);

      assert.equal(await p1, null);
      assert.equal((await p2)?.x, 50);

      // Unmount immediately resolves & cancels in-flight measurement timer
      const p3 = result.current.measure({ timeoutMs: 1000 });
      await unmount();
      assert.equal(await p3, null);
    } finally {
      mock.timers.reset();
    }
  });
});
