import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_VIEWPORT_BREAKPOINTS, classifyViewport } from "../../src/viewport/classify.js";

describe("./viewport classifyViewport", () => {
  it("[V1] [V2] enforces inclusive lower bounds, window aspect, and INVALID_ARGUMENT on invalid breakpoints", () => {
    assert.deepEqual(DEFAULT_VIEWPORT_BREAKPOINTS, { medium: 600, expanded: 840 });

    assert.deepEqual(classifyViewport({ width: 599, height: 800 }), {
      widthClass: "compact",
      aspect: "portrait",
      isCompact: true,
      isMedium: false,
      isExpanded: false,
    });
    assert.deepEqual(classifyViewport({ width: 600, height: 600 }), {
      widthClass: "medium",
      aspect: "square",
      isCompact: false,
      isMedium: true,
      isExpanded: false,
    });
    assert.deepEqual(classifyViewport({ width: 840, height: 600 }), {
      widthClass: "expanded",
      aspect: "landscape",
      isCompact: false,
      isMedium: false,
      isExpanded: true,
    });

    for (const bad of [
      { medium: 0, expanded: 840 },
      { medium: 700, expanded: 700 },
      { medium: Number.NaN, expanded: 840 },
      { medium: 600, expanded: Number.POSITIVE_INFINITY },
    ]) {
      assert.throws(
        () => classifyViewport({ width: 400, height: 800 }, bad),
        (err: unknown) => (err as { code?: string }).code === "INVALID_ARGUMENT",
      );
    }
  });
});
